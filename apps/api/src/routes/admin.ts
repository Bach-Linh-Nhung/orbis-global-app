import { Router } from 'express';
import { db, logAudit, createDatabaseBackup, listDatabaseBackups, getDatabaseSizeKb } from '../db/database.js';
import { generateId, hashPassword } from '../utils/security.js';
import { requireAuth, requireCompanyAccess, requirePermission, type AuthRequest } from '../middleware/auth.js';
import { COMPANY_TIERS, hasCompanyPermission, normalizeCompanyRole } from '../utils/rbac.js';
import { getTelemetry } from '../utils/telemetry.js';
import { getProductionReadiness } from '../utils/env.js';
import { getIntegrationsStatus } from '../services/payments.js';
import { getAccountingSummary, runAdminExecutiveCopilot } from '../services/adminAi.js';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireCompanyAccess);

// Global Executive Overview & Moderation Data (strictly scoped by caller's Company Tier 1–4!)
adminRouter.get('/dashboard', (req: AuthRequest, res) => {
  const role = req.user!.role;
  const tier = normalizeCompanyRole(role)!;
  const canFinance = hasCompanyPermission(role, 'view_finance');
  const canAds = hasCompanyPermission(role, 'manage_ads');
  const canAudit = hasCompanyPermission(role, 'view_audit_logs');
  const canUsers = hasCompanyPermission(role, 'manage_users_safety') || hasCompanyPermission(role, 'manage_staff_rbac');

  const metrics = {
    totalUsers: (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c,
    totalBusinesses: (db.prepare('SELECT COUNT(*) as c FROM businesses').get() as { c: number }).c,
    totalVerticals: (db.prepare('SELECT COUNT(*) as c FROM categories WHERE is_active = 1').get() as { c: number }).c,
    totalCities: (db.prepare('SELECT COUNT(*) as c FROM cities WHERE is_active = 1').get() as { c: number }).c,
    totalLanguages: (db.prepare('SELECT COUNT(*) as c FROM languages WHERE is_active = 1').get() as { c: number }).c,
    totalReviews: (db.prepare('SELECT COUNT(*) as c FROM reviews').get() as { c: number }).c,
    flaggedReviews: (db.prepare("SELECT COUNT(*) as c FROM reviews WHERE moderation_status = 'flagged'").get() as { c: number }).c,
    totalGmvUsd: canFinance
      ? Number(
          (
            db.prepare("SELECT COALESCE(SUM(total_usd), 0) as s FROM orders WHERE status != 'refunded'").get() as { s: number }
          ).s.toFixed(2)
        )
      : null,
    platformRevenueUsd: canFinance
      ? Number(
          (
            db.prepare("SELECT COALESCE(SUM(platform_fee_usd), 0) as s FROM orders WHERE status != 'refunded'").get() as { s: number }
          ).s.toFixed(2)
        )
      : null,
    adRevenueUsd: canFinance
      ? Number((db.prepare('SELECT COALESCE(SUM(spent_usd), 0) as s FROM ad_campaigns').get() as { s: number }).s.toFixed(2))
      : null,
    saasRevenueUsd: canFinance
      ? Number((db.prepare("SELECT COALESCE(SUM(monthly_price_usd), 0) as s FROM subscriptions WHERE status = 'active'").get() as { s: number }).s.toFixed(2))
      : null,
    cplRevenueUsd: canFinance
      ? Number((db.prepare('SELECT COALESCE(SUM(lead_fee_usd), 0) as s FROM cpl_leads').get() as { s: number }).s.toFixed(2))
      : null,
    creatorAffiliatePayoutUsd: canFinance
      ? Number((db.prepare('SELECT COALESCE(SUM(creator_payout_usd), 0) as s FROM creator_earnings').get() as { s: number }).s.toFixed(2))
      : null,
    openDisputes: (db.prepare("SELECT COUNT(*) as c FROM disputes WHERE status = 'open'").get() as { c: number }).c,
  };

  const users = canUsers
    ? db
        .prepare('SELECT id, email, name, handle, role, level, reputation_points, trust_score, is_verified_creator, is_suspended, created_at FROM users ORDER BY created_at DESC')
        .all()
    : [];

  const businesses = db
    .prepare(
      `SELECT b.id, b.name, b.district, b.rating, b.review_count, b.verification_status, b.ranking_badges,
              c.name as category_name, ci.name as city_name
       FROM businesses b
       JOIN categories c ON b.category_id = c.id
       JOIN cities ci ON b.city_id = ci.id
       ORDER BY b.created_at DESC`
    )
    .all();

  const flaggedReviews = db
    .prepare(
      `SELECT r.*, u.name as author_name, u.email as author_email, b.name as business_name
       FROM reviews r
       JOIN users u ON r.user_id = u.id
       JOIN businesses b ON r.business_id = b.id
       WHERE r.moderation_status = 'flagged' OR r.fraud_score >= 30
       ORDER BY r.fraud_score DESC, r.created_at DESC`
    )
    .all() as Array<Record<string, unknown>>;

  const categories = db.prepare('SELECT * FROM categories ORDER BY sort_order ASC, name ASC').all() as Array<Record<string, unknown>>;
  const cities = db
    .prepare('SELECT ci.*, co.name as country_name, co.currency_code FROM cities ci JOIN countries co ON ci.country_code = co.code')
    .all();
  const languages = db.prepare('SELECT * FROM languages').all();
  const ads = canAds
    ? db
        .prepare(
          `SELECT ac.*, b.name as business_name
           FROM ad_campaigns ac JOIN businesses b ON ac.business_id = b.id
           ORDER BY ac.created_at DESC`
        )
        .all()
    : [];
  const disputes = db
    .prepare(
      `SELECT d.*, u.name as customer_name, b.name as business_name
       FROM disputes d JOIN users u ON d.user_id = u.id JOIN businesses b ON d.business_id = b.id
       ORDER BY d.created_at DESC`
    )
    .all();
  const aiFeedback = db.prepare('SELECT * FROM ai_feedback ORDER BY created_at DESC LIMIT 20').all();
  const transactions = canFinance
    ? db
        .prepare(
          `SELECT o.id, o.order_type, o.subtotal_usd, o.discount_usd, o.total_usd, o.platform_fee_usd,
                  ROUND(o.total_usd - o.platform_fee_usd, 2) as net_merchant_usd,
                  o.redemption_code, o.status, o.created_at,
                  u.name as customer_name, b.name as business_name
           FROM orders o
           JOIN users u ON o.user_id = u.id
           JOIN businesses b ON o.business_id = b.id
           ORDER BY o.created_at DESC LIMIT 40`
        )
        .all()
    : [];
  const auditLogs = canAudit ? db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 50').all() : [];

  res.json({
    rbac: {
      currentTier: tier,
      tiersMatrix: COMPANY_TIERS,
    },
    metrics,
    users,
    businesses: businesses.map((b) => ({
      ...(b as Record<string, unknown>),
      ranking_badges: JSON.parse(String((b as Record<string, unknown>).ranking_badges || '[]')),
    })),
    flaggedReviews: flaggedReviews.map((r) => ({ ...r, fraud_reasons: JSON.parse(String(r.fraud_reasons || '[]')) })),
    categories: categories.map((c) => ({ ...c, schema_config: JSON.parse(String(c.schema_config || '{}')) })),
    cities,
    languages,
    ads,
    disputes,
    transactions,
    aiFeedback,
    auditLogs,
  });
});

// L1 ONLY — Dynamic Vertical Builder (Add / Toggle Vertical)
adminRouter.post('/categories', requirePermission('manage_verticals_global'), (req: AuthRequest, res) => {
  const { name, slug, icon, color, bookingFlow, ratingDimensions, filters, attributeFields } = req.body as {
    name?: string;
    slug?: string;
    icon?: string;
    color?: string;
    bookingFlow?: string;
    ratingDimensions?: string[];
    filters?: string[];
    attributeFields?: string[];
  };
  if (!name || !slug) {
    res.status(400).json({ error: 'Category name and slug are required' });
    return;
  }
  const cleanSlug = slug.toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  const id = `cat_${cleanSlug}_${Date.now().toString(36)}`;
  const schemaConfig = {
    ratingDimensions: ratingDimensions && ratingDimensions.length > 0 ? ratingDimensions : ['Quality', 'Service', 'Value'],
    filters: filters && filters.length > 0 ? filters : ['Verified', 'Instant Booking', 'Top Rated'],
    attributeFields: attributeFields && attributeFields.length > 0 ? attributeFields : ['License', 'Warranty', 'Hours'],
  };

  db.prepare(
    `INSERT INTO categories (id, slug, name, icon, color, booking_flow, sort_order, is_active, schema_config)
     VALUES (?, ?, ?, ?, ?, ?, 99, 1, ?)`
  ).run(id, cleanSlug, name.trim(), icon || 'Layers', color || '#6366F1', bookingFlow || 'time_slot_appointment', JSON.stringify(schemaConfig));

  logAudit(req.user!.sub, req.user!.role, 'VERTICAL_CREATED', 'category', id, { name, slug: cleanSlug });
  res.status(201).json({ id, slug: cleanSlug, name, schema_config: schemaConfig });
});

adminRouter.patch('/categories/:id', requirePermission('manage_verticals_global'), (req: AuthRequest, res) => {
  const id = String(req.params.id);
  const { isActive } = req.body as { isActive?: boolean };
  if (typeof isActive !== 'boolean') {
    res.status(400).json({ error: 'isActive boolean required' });
    return;
  }
  db.prepare('UPDATE categories SET is_active = ? WHERE id = ?').run(isActive ? 1 : 0, id);
  logAudit(req.user!.sub, req.user!.role, 'VERTICAL_TOGGLED', 'category', id, { isActive });
  res.json({ ok: true, isActive });
});

// L1 ONLY — Launch new city globally
adminRouter.post('/cities', requirePermission('manage_verticals_global'), (req: AuthRequest, res) => {
  const { name, nativeName, countryCode, lat, lng, tagline } = req.body as Record<string, string | number>;
  if (!name || !countryCode) {
    res.status(400).json({ error: 'name and countryCode are required' });
    return;
  }
  const cc = String(countryCode).toUpperCase();
  const countryExists = db.prepare('SELECT code FROM countries WHERE code = ?').get(cc);
  if (!countryExists) {
    res.status(400).json({ error: `Unsupported countryCode "${cc}". Use an active market code.` });
    return;
  }
  const slug = String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const id = `city_${slug}_${Date.now().toString(36)}`;
  db.prepare(
    `INSERT INTO cities (id, country_code, name, native_name, slug, lat, lng, hero_image, tagline, is_featured, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1)`
  ).run(
    id,
    cc,
    String(name),
    String(nativeName || name),
    slug,
    Number(lat || 0),
    Number(lng || 0),
    'https://images.unsplash.com/photo-1477959858617-67f85cf4f1df?auto=format&fit=crop&w=1200&q=80',
    String(tagline || 'Newly launched global destination on Orbis')
  );
  logAudit(req.user!.sub, req.user!.role, 'CITY_ADDED', 'city', id, { name, countryCode: cc });
  res.status(201).json({ id, slug });
});

// L1 ONLY — Add / Toggle language
adminRouter.post('/languages', requirePermission('manage_verticals_global'), (req: AuthRequest, res) => {
  const { code, name, nativeName, isRtl } = req.body as { code?: string; name?: string; nativeName?: string; isRtl?: boolean };
  if (!code || !name) {
    res.status(400).json({ error: 'Language code and name are required' });
    return;
  }
  db.prepare('INSERT OR REPLACE INTO languages (code, name, native_name, is_rtl, is_active) VALUES (?, ?, ?, ?, 1)').run(
    code.toLowerCase(),
    name,
    nativeName || name,
    isRtl ? 1 : 0
  );
  logAudit(req.user!.sub, req.user!.role, 'LANGUAGE_ADDED', 'language', code);
  res.status(201).json({ code });
});

// L1 ONLY — Onboard new 4-Tier Company Staff Member
adminRouter.post('/staff', requirePermission('manage_staff_rbac'), (req: AuthRequest, res) => {
  const { name, email, password, role } = req.body as {
    name?: string;
    email?: string;
    password?: string;
    role?: 'super_admin' | 'ops_director' | 'trust_manager' | 'support_staff';
  };
  if (!name || !email || !role || !['super_admin', 'ops_director', 'trust_manager', 'support_staff'].includes(role)) {
    res.status(400).json({ error: 'name, email, and a valid 4-tier company role are required' });
    return;
  }
  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email.toLowerCase());
  if (exists) {
    res.status(409).json({ error: 'Email already exists' });
    return;
  }
  const tier = normalizeCompanyRole(role)!;
  const id = generateId('emp');
  const handle = `@${name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10) || 'staff'}${Math.floor(Math.random() * 900 + 100)}`;
  db.prepare(
    `INSERT INTO users (id, email, password_hash, name, handle, avatar, bio, role, level, reputation_points, membership_tier, trust_score)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 6, 1000, ?, 100)`
  ).run(
    id,
    email.toLowerCase(),
    hashPassword(password || 'Orbis123!'),
    name.trim(),
    handle,
    `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(name.trim())}`,
    tier.titleEn,
    role,
    `L${tier.level} Staff`
  );
  logAudit(req.user!.sub, req.user!.role, 'COMPANY_STAFF_CREATED', 'user', id, { email: email.toLowerCase(), role, tierLevel: tier.level });
  res.status(201).json({ id, email: email.toLowerCase(), role, tierLevel: tier.level });
});

// L1–L4 — Moderate Flagged Review (Approve / Reject)
adminRouter.patch('/reviews/:id/moderate', requirePermission('moderate_fraud'), (req: AuthRequest, res) => {
  const id = String(req.params.id);
  const { status } = req.body as { status?: 'approved' | 'rejected' };
  if (status !== 'approved' && status !== 'rejected') {
    res.status(400).json({ error: 'Status must be approved or rejected' });
    return;
  }
  const rev = db.prepare('SELECT business_id FROM reviews WHERE id = ?').get(id) as { business_id: string } | undefined;
  if (!rev) {
    res.status(404).json({ error: 'Review not found' });
    return;
  }
  db.prepare('UPDATE reviews SET moderation_status = ? WHERE id = ?').run(status, id);

  const stats = db
    .prepare("SELECT AVG(overall_rating) as avg_r, COUNT(*) as cnt FROM reviews WHERE business_id = ? AND moderation_status = 'approved'")
    .get(rev.business_id) as { avg_r: number | null; cnt: number };
  db.prepare('UPDATE businesses SET rating = ?, review_count = ? WHERE id = ?').run(
    Number((stats.avg_r || 0).toFixed(2)),
    stats.cnt,
    rev.business_id
  );

  logAudit(req.user!.sub, req.user!.role, 'REVIEW_MODERATED', 'review', id, { status });
  res.json({ ok: true, status });
});

// L1–L3 for Verification, L1–L2 for Ranking Awards
adminRouter.patch('/businesses/:id', requirePermission('verify_merchants'), (req: AuthRequest, res) => {
  const id = String(req.params.id);
  const { verificationStatus, rankingBadges } = req.body as { verificationStatus?: string; rankingBadges?: string[] };
  if (rankingBadges && !hasCompanyPermission(req.user!.role, 'award_rankings')) {
    res.status(403).json({ error: 'Only Level 1–2 Executives/Directors can award official ranking badges' });
    return;
  }
  const biz = db.prepare('SELECT owner_id, name FROM businesses WHERE id = ?').get(id) as { owner_id: string; name: string } | undefined;
  if (verificationStatus) {
    db.prepare('UPDATE businesses SET verification_status = ? WHERE id = ?').run(verificationStatus, id);
  }
  if (rankingBadges) {
    db.prepare('UPDATE businesses SET ranking_badges = ? WHERE id = ?').run(JSON.stringify(rankingBadges), id);
  }
  if (biz) {
    db.prepare(
      `INSERT INTO notifications (id, user_id, type, title, message, link)
       VALUES (?, ?, 'merchant', ?, ?, '/merchant')`
    ).run(
      generateId('ntf'),
      biz.owner_id,
      `Business Updated · ${biz.name}`,
      verificationStatus
        ? `Admin set verification status of ${biz.name} to "${verificationStatus}".`
        : `${biz.name} was awarded ranking badge(s): ${(rankingBadges || []).join(', ')}`
    );
  }
  logAudit(req.user!.sub, req.user!.role, 'BUSINESS_ADMIN_UPDATED', 'business', id, { verificationStatus, rankingBadges });
  res.json({ ok: true });
});

// L1 for Role/RBAC reassignment; L1–L3 for Verify Creator / Suspend non-executive users
adminRouter.patch('/users/:id', requirePermission('manage_users_safety'), (req: AuthRequest, res) => {
  const id = String(req.params.id);
  const { role, isSuspended, isVerifiedCreator } = req.body as { role?: string; isSuspended?: boolean; isVerifiedCreator?: boolean };

  const target = db.prepare('SELECT role FROM users WHERE id = ?').get(id) as { role: string } | undefined;
  if (!target) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  // Only Level 1 Super Admin can assign/change roles
  if (role && !hasCompanyPermission(req.user!.role, 'manage_staff_rbac')) {
    res.status(403).json({ error: 'Only Level 1 Super Admin can change user or company staff roles' });
    return;
  }

  // Non-L1 cannot suspend company executives/directors
  const targetTier = normalizeCompanyRole(target.role);
  const callerTier = normalizeCompanyRole(req.user!.role)!;
  if (typeof isSuspended === 'boolean' && targetTier && targetTier.level <= callerTier.level) {
    res.status(403).json({ error: 'Cannot suspend a company member of equal or higher tier' });
    return;
  }

  if (role) db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, id);
  if (typeof isSuspended === 'boolean') db.prepare('UPDATE users SET is_suspended = ? WHERE id = ?').run(isSuspended ? 1 : 0, id);
  if (typeof isVerifiedCreator === 'boolean') {
    db.prepare('UPDATE users SET is_verified_creator = ? WHERE id = ?').run(isVerifiedCreator ? 1 : 0, id);
  }
  logAudit(req.user!.sub, req.user!.role, 'USER_ADMIN_UPDATED', 'user', id, { role, isSuspended, isVerifiedCreator });
  res.json({ ok: true });
});

// L1–L2 ONLY — Pause/Resume Sponsored Ad Campaign
adminRouter.patch('/ads/:id', requirePermission('manage_ads'), (req: AuthRequest, res) => {
  const id = String(req.params.id);
  const { status } = req.body as { status?: string };
  db.prepare('UPDATE ad_campaigns SET status = ? WHERE id = ?').run(status || 'paused', id);
  logAudit(req.user!.sub, req.user!.role, 'AD_STATUS_CHANGED', 'ad_campaign', id, { status });
  res.json({ ok: true });
});

// L1–L4 — Resolve dispute (notifies customer)
adminRouter.patch('/disputes/:id', requirePermission('resolve_disputes'), (req: AuthRequest, res) => {
  const id = String(req.params.id);
  const { status, resolutionNote } = req.body as { status?: string; resolutionNote?: string };
  const note = resolutionNote || 'Resolved by Orbis Trust & Safety';
  const dsp = db
    .prepare('SELECT d.user_id, b.name as business_name FROM disputes d JOIN businesses b ON d.business_id = b.id WHERE d.id = ?')
    .get(id) as { user_id: string; business_name: string } | undefined;
  db.prepare('UPDATE disputes SET status = ?, resolution_note = ? WHERE id = ?').run(status || 'resolved', note, id);
  if (dsp) {
    db.prepare(
      `INSERT INTO notifications (id, user_id, type, title, message, link)
       VALUES (?, ?, 'dispute', ?, ?, '/profile')`
    ).run(generateId('ntf'), dsp.user_id, `Dispute Resolved · ${dsp.business_name}`, note);
  }
  logAudit(req.user!.sub, req.user!.role, 'DISPUTE_RESOLVED', 'dispute', id, { status });
  res.json({ ok: true });
});

// L1 ONLY — Production Readiness, Telemetry & Backup Status
adminRouter.get('/system/health', requirePermission('view_audit_logs'), (_req: AuthRequest, res) => {
  res.json({
    telemetry: getTelemetry(),
    dbSizeKb: getDatabaseSizeKb(),
    readiness: getProductionReadiness(),
    integrations: getIntegrationsStatus(),
    backups: listDatabaseBackups(),
  });
});

// L1 ONLY — Trigger Live Hot SQLite Backup Snapshot (VACUUM INTO)
adminRouter.post('/system/backup', requirePermission('view_audit_logs'), (req: AuthRequest, res) => {
  const backup = createDatabaseBackup();
  logAudit(req.user!.sub, req.user!.role, 'DB_BACKUP_CREATED', 'system', backup.filename, { sizeKb: backup.sizeKb });
  res.status(201).json({ backup, backups: listDatabaseBackups() });
});

// L1–L4 — Live Executive & Accounting AI Copilot (strictly RBAC-scoped to caller's tier!)
adminRouter.post('/ai/assistant', async (req: AuthRequest, res) => {
  const { question, lang } = req.body as { question?: string; lang?: string };
  if (!question || !question.trim()) {
    res.status(400).json({ error: 'Question is required' });
    return;
  }
  const result = await runAdminExecutiveCopilot({
    question: question.trim(),
    role: req.user!.role,
    lang,
  });
  res.json(result);
});

// L1–L2 ONLY — Structured Accounting & Merchant Settlement P&L Summary
adminRouter.get('/accounting/summary', requirePermission('view_finance'), (_req: AuthRequest, res) => {
  res.json(getAccountingSummary());
});

// L1–L2 ONLY — Export Excel-ready UTF-8 CSV Accounting Settlement Ledger
adminRouter.get('/accounting/export.csv', requirePermission('view_finance'), (req: AuthRequest, res) => {
  const rows = db
    .prepare(
      `SELECT o.redemption_code, o.created_at, o.order_type, u.name as customer_name, b.name as business_name,
              o.subtotal_usd, o.discount_usd, o.total_usd, o.platform_fee_usd,
              ROUND(o.total_usd - o.platform_fee_usd, 2) as net_merchant_usd, o.status
       FROM orders o
       JOIN users u ON o.user_id = u.id
       JOIN businesses b ON o.business_id = b.id
       ORDER BY o.created_at DESC`
    )
    .all() as Array<Record<string, unknown>>;

  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const header = [
    'Code',
    'Timestamp',
    'Order Type',
    'Customer',
    'Merchant',
    'Subtotal USD',
    'Discount USD',
    'Gross GMV USD',
    'Orbis Fee 8% USD',
    'Net Merchant Payable 92% USD',
    'Status',
  ].join(',');
  const lines = rows.map((r) =>
    [
      r.redemption_code,
      r.created_at,
      r.order_type,
      r.customer_name,
      r.business_name,
      r.subtotal_usd,
      r.discount_usd,
      r.total_usd,
      r.platform_fee_usd,
      r.net_merchant_usd,
      r.status,
    ]
      .map(esc)
      .join(',')
  );

  logAudit(req.user!.sub, req.user!.role, 'ACCOUNTING_CSV_EXPORTED', 'accounting', 'ledger', { rows: rows.length });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="orbis-accounting-ledger.csv"');
  res.send(`\uFEFF${header}\n${lines.join('\n')}`);
});
