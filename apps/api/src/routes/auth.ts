import { Router } from 'express';
import { z } from 'zod';
import { db, logAudit } from '../db/database.js';
import { hashPassword, verifyPassword, signToken, generateId } from '../utils/security.js';
import { isDemoModeEnabled } from '../utils/env.js';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';

export const authRouter = Router();

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  name: z.string().min(2).max(80),
  role: z.enum(['consumer', 'creator', 'merchant']).optional().default('consumer'),
  preferredLang: z.string().optional().default('en'),
  preferredCurrency: z.string().optional().default('USD'),
});

function sanitizeUser(u: Record<string, unknown>) {
  const { password_hash: _pw, ...safe } = u;
  return safe;
}

authRouter.post('/register', (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid registration details', details: parsed.error.flatten() });
    return;
  }
  const { email, password, name, role, preferredLang, preferredCurrency } = parsed.data;
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email.toLowerCase());
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists' });
    return;
  }

  const id = generateId('usr');
  const handle = `@${name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12) || 'user'}${Math.floor(Math.random() * 900 + 100)}`;
  const pwHash = hashPassword(password);

  db.prepare(
    `INSERT INTO users (id, email, password_hash, name, handle, avatar, role, preferred_lang, preferred_currency, preferred_city_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'city_hcmc')`
  ).run(
    id,
    email.toLowerCase(),
    pwHash,
    name,
    handle,
    `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(name)}`,
    role,
    preferredLang,
    preferredCurrency
  );

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, unknown>;
  const token = signToken({ sub: id, email: email.toLowerCase(), role, name });

  logAudit(id, role, 'USER_REGISTERED', 'user', id, { email: email.toLowerCase() });
  res.status(201).json({ token, user: sanitizeUser(user) });
});

authRouter.post('/login', (req, res) => {
  const { email, password } = req.body as { email?: string; password?: string };
  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required' });
    return;
  }
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email.toLowerCase()) as
    | (Record<string, unknown> & { id: string; email: string; password_hash: string; role: string; name: string; is_suspended: number })
    | undefined;

  if (!user || !verifyPassword(password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password' });
    return;
  }
  if (!isDemoModeEnabled() && process.env.NODE_ENV === 'production' && user.email.endsWith('@orbis.app') && verifyPassword('Orbis123!', user.password_hash)) {
    res.status(403).json({ error: 'Seeded demo credentials are disabled in production mode' });
    return;
  }
  if (user.is_suspended) {
    res.status(403).json({ error: 'Your account has been suspended by Trust & Safety' });
    return;
  }

  const token = signToken({ sub: user.id, email: user.email, role: user.role, name: user.name });
  logAudit(user.id, user.role, 'USER_LOGIN', 'user', user.id);
  res.json({ token, user: sanitizeUser(user) });
});

// Quick Role Switcher for Consumer / Creator / Merchant / 4-Tier Company Staff (toggleable via ENABLE_DEMO_MODE=false)
authRouter.post('/demo-login', (req, res) => {
  if (!isDemoModeEnabled()) {
    res.status(403).json({ error: 'Demo accounts are disabled in production mode. Please sign in with your email and password.' });
    return;
  }
  const { role } = req.body as { role?: string };
  const emailByRole: Record<string, string> = {
    consumer: 'maya@orbis.app',
    creator: 'kenji@orbis.app',
    merchant: 'merchant@orbis.app',
    admin: 'admin@orbis.app',
    super_admin: 'admin@orbis.app',
    ops_director: 'ops@orbis.app',
    trust_manager: 'trust@orbis.app',
    support_staff: 'support@orbis.app',
  };
  const targetEmail = emailByRole[role || 'consumer'] || 'maya@orbis.app';
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(targetEmail) as
    | (Record<string, unknown> & { id: string; email: string; role: string; name: string })
    | undefined;
  if (!user) {
    res.status(404).json({ error: 'Demo account not found' });
    return;
  }
  const token = signToken({ sub: user.id, email: user.email, role: user.role, name: user.name });
  res.json({ token, user: sanitizeUser(user) });
});

authRouter.get('/me', requireAuth, (req: AuthRequest, res) => {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.sub) as Record<string, unknown>;
  const favorites = db
    .prepare(
      `SELECT f.*, b.name, b.slug, b.cover_image, b.rating, b.district, ci.name as city_name, c.name as category_name
       FROM user_favorites f
       JOIN businesses b ON f.business_id = b.id
       JOIN cities ci ON b.city_id = ci.id
       JOIN categories c ON b.category_id = c.id
       WHERE f.user_id = ? ORDER BY f.created_at DESC`
    )
    .all(req.user!.sub);
  const following = db
    .prepare(
      `SELECT u.id, u.name, u.handle, u.avatar, u.level, u.is_verified_creator
       FROM user_follows f JOIN users u ON f.following_id = u.id
       WHERE f.follower_id = ?`
    )
    .all(req.user!.sub);
  const notifications = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 30')
    .all(req.user!.sub);

  res.json({ user: sanitizeUser(user), favorites, following, notifications });
});

authRouter.patch('/me', requireAuth, (req: AuthRequest, res) => {
  const { name, bio, preferred_lang, preferred_currency, preferred_city_id } = req.body as Record<string, string | undefined>;
  db.prepare(
    `UPDATE users SET
      name = COALESCE(?, name),
      bio = COALESCE(?, bio),
      preferred_lang = COALESCE(?, preferred_lang),
      preferred_currency = COALESCE(?, preferred_currency),
      preferred_city_id = COALESCE(?, preferred_city_id)
     WHERE id = ?`
  ).run(name ?? null, bio ?? null, preferred_lang ?? null, preferred_currency ?? null, preferred_city_id ?? null, req.user!.sub);
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.sub) as Record<string, unknown>;
  res.json({ user: sanitizeUser(updated) });
});

authRouter.post('/favorites/:businessId', requireAuth, (req: AuthRequest, res) => {
  const businessId = String(req.params.businessId);
  const { collectionName } = req.body as { collectionName?: string };
  const exists = db
    .prepare('SELECT 1 FROM user_favorites WHERE user_id = ? AND business_id = ?')
    .get(req.user!.sub, businessId);
  if (exists) {
    db.prepare('DELETE FROM user_favorites WHERE user_id = ? AND business_id = ?').run(req.user!.sub, businessId);
    res.json({ saved: false });
  } else {
    db.prepare('INSERT INTO user_favorites (user_id, business_id, collection_name) VALUES (?, ?, ?)').run(
      req.user!.sub,
      businessId,
      collectionName || 'Saved Places'
    );
    res.json({ saved: true });
  }
});

authRouter.post('/follow/:targetUserId', requireAuth, (req: AuthRequest, res) => {
  const targetUserId = String(req.params.targetUserId);
  if (targetUserId === req.user!.sub) {
    res.status(400).json({ error: 'Cannot follow yourself' });
    return;
  }
  const exists = db
    .prepare('SELECT 1 FROM user_follows WHERE follower_id = ? AND following_id = ?')
    .get(req.user!.sub, targetUserId);
  if (exists) {
    db.prepare('DELETE FROM user_follows WHERE follower_id = ? AND following_id = ?').run(req.user!.sub, targetUserId);
    res.json({ following: false });
  } else {
    db.prepare('INSERT INTO user_follows (follower_id, following_id) VALUES (?, ?)').run(req.user!.sub, targetUserId);
    res.json({ following: true });
  }
});

authRouter.post('/notifications/read-all', requireAuth, (req: AuthRequest, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user!.sub);
  res.json({ ok: true });
});

// GDPR / PDPA Personal Data Export (JSON Download)
authRouter.get('/export-data', requireAuth, (req: AuthRequest, res) => {
  const uid = req.user!.sub;
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(uid) as Record<string, unknown> | undefined;
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  const bookings = db.prepare('SELECT * FROM bookings WHERE user_id = ?').all(uid);
  const orders = db.prepare('SELECT * FROM orders WHERE user_id = ?').all(uid);
  const reviews = db.prepare('SELECT * FROM reviews WHERE user_id = ?').all(uid);
  const checkins = db.prepare('SELECT * FROM checkins WHERE user_id = ?').all(uid);
  logAudit(uid, req.user!.role, 'GDPR_DATA_EXPORT', 'user', uid);
  res.json({
    exportedAt: new Date().toISOString(),
    profile: sanitizeUser(user),
    bookings,
    orders,
    reviews,
    checkins,
  });
});

// App Store / Google Play Mandatory Self-Service Account Deactivation & Anonymization
authRouter.delete('/account', requireAuth, (req: AuthRequest, res) => {
  const uid = req.user!.sub;
  if (['usr_admin', 'usr_ops', 'usr_trust', 'usr_support', 'usr_merchant'].includes(uid)) {
    res.status(403).json({ error: 'System/Corporate demo accounts cannot be self-deleted. Register a personal account to test deletion.' });
    return;
  }
  const anonEmail = `deleted_${uid}@anonymized.orbis.app`;
  db.prepare(
    `UPDATE users SET email = ?, name = 'Deleted User', handle = ?, is_suspended = 1, avatar = '' WHERE id = ?`
  ).run(anonEmail, `@deleted_${uid.slice(-6)}`, uid);
  logAudit(uid, req.user!.role, 'ACCOUNT_SELF_DELETED', 'user', uid);
  res.json({ deleted: true, message: 'Your personal profile has been anonymized and deactivated in accordance with GDPR/PDPA.' });
});
