import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const configuredDbPath = process.env.DATABASE_PATH || process.env.ORBIS_DB_PATH;
const DB_PATH = configuredDbPath
  ? path.resolve(process.cwd(), configuredDbPath)
  : path.join(DATA_DIR, 'orbis.sqlite');

export const dbPath = DB_PATH;
export const db = new DatabaseSync(DB_PATH);

export function getBackupDir(): string {
  const dir = path.resolve(path.dirname(DB_PATH), 'backups');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

export function createDatabaseBackup(): { filename: string; path: string; sizeKb: number; createdAt: string } {
  const dir = getBackupDir();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `orbis-backup-${stamp}.sqlite`;
  const target = path.join(dir, filename);
  const safeTarget = target.replace(/'/g, "''");
  db.exec(`VACUUM INTO '${safeTarget}'`);
  const stat = fs.statSync(target);
  return {
    filename,
    path: target,
    sizeKb: Number((stat.size / 1024).toFixed(1)),
    createdAt: new Date().toISOString(),
  };
}

export function listDatabaseBackups(): Array<{ filename: string; sizeKb: number; createdAt: string }> {
  const dir = getBackupDir();
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.sqlite'))
    .map((filename) => {
      const stat = fs.statSync(path.join(dir, filename));
      return {
        filename,
        sizeKb: Number((stat.size / 1024).toFixed(1)),
        createdAt: stat.mtime.toISOString(),
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 15);
}

export function getDatabaseSizeKb(): number {
  try {
    return Number((fs.statSync(DB_PATH).size / 1024).toFixed(1));
  } catch {
    return 0;
  }
}

export function initializeDatabase(): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA synchronous = NORMAL;

    CREATE TABLE IF NOT EXISTS countries (
      code TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      native_name TEXT NOT NULL,
      currency_code TEXT NOT NULL,
      currency_symbol TEXT NOT NULL,
      exchange_rate_to_usd REAL NOT NULL DEFAULT 1.0,
      default_lang TEXT NOT NULL DEFAULT 'en',
      distance_unit TEXT NOT NULL DEFAULT 'km',
      timezone TEXT NOT NULL DEFAULT 'UTC',
      payment_methods TEXT NOT NULL DEFAULT '[]',
      compliance_regime TEXT NOT NULL DEFAULT 'GDPR',
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS cities (
      id TEXT PRIMARY KEY,
      country_code TEXT NOT NULL REFERENCES countries(code),
      name TEXT NOT NULL,
      native_name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      hero_image TEXT NOT NULL,
      tagline TEXT NOT NULL DEFAULT '',
      is_featured INTEGER NOT NULL DEFAULT 1,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS languages (
      code TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      native_name TEXT NOT NULL,
      is_rtl INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      icon TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '#E11D48',
      parent_id TEXT REFERENCES categories(id),
      booking_flow TEXT NOT NULL DEFAULT 'time_slot_appointment',
      sort_order INTEGER NOT NULL DEFAULT 100,
      is_active INTEGER NOT NULL DEFAULT 1,
      schema_config TEXT NOT NULL DEFAULT '{}'
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      handle TEXT UNIQUE NOT NULL,
      avatar TEXT NOT NULL DEFAULT '',
      bio TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT 'consumer',
      level INTEGER NOT NULL DEFAULT 1,
      reputation_points INTEGER NOT NULL DEFAULT 100,
      membership_tier TEXT NOT NULL DEFAULT 'Explorer',
      preferred_lang TEXT NOT NULL DEFAULT 'en',
      preferred_currency TEXT NOT NULL DEFAULT 'USD',
      preferred_city_id TEXT REFERENCES cities(id),
      trust_score REAL NOT NULL DEFAULT 85.0,
      is_verified_creator INTEGER NOT NULL DEFAULT 0,
      is_suspended INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS user_follows (
      follower_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      following_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (follower_id, following_id)
    );

    CREATE TABLE IF NOT EXISTS user_favorites (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      collection_name TEXT NOT NULL DEFAULT 'Saved Places',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, business_id)
    );

    CREATE TABLE IF NOT EXISTS businesses (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      owner_id TEXT NOT NULL REFERENCES users(id),
      category_id TEXT NOT NULL REFERENCES categories(id),
      city_id TEXT NOT NULL REFERENCES cities(id),
      name TEXT NOT NULL,
      local_name TEXT NOT NULL DEFAULT '',
      tagline TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL,
      description_lang TEXT NOT NULL DEFAULT 'en',
      address TEXT NOT NULL,
      district TEXT NOT NULL DEFAULT '',
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      website TEXT NOT NULL DEFAULT '',
      opening_hours TEXT NOT NULL DEFAULT '{}',
      price_tier INTEGER NOT NULL DEFAULT 2,
      avg_spend_usd REAL NOT NULL DEFAULT 30,
      cover_image TEXT NOT NULL,
      gallery TEXT NOT NULL DEFAULT '[]',
      tags TEXT NOT NULL DEFAULT '[]',
      vertical_attributes TEXT NOT NULL DEFAULT '{}',
      ranking_badges TEXT NOT NULL DEFAULT '[]',
      rating REAL NOT NULL DEFAULT 0,
      review_count INTEGER NOT NULL DEFAULT 0,
      trust_index REAL NOT NULL DEFAULT 95.0,
      verification_status TEXT NOT NULL DEFAULT 'verified',
      is_open_now INTEGER NOT NULL DEFAULT 1,
      supports_queue INTEGER NOT NULL DEFAULT 0,
      supports_instant_pay INTEGER NOT NULL DEFAULT 1,
      instant_pay_discount_pct INTEGER NOT NULL DEFAULT 5,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS business_branches (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      branch_name TEXT NOT NULL,
      address TEXT NOT NULL,
      district TEXT NOT NULL DEFAULT '',
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      opening_hours TEXT NOT NULL DEFAULT '09:00 - 22:00',
      is_primary INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS business_services (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      price_usd REAL NOT NULL,
      duration_min INTEGER NOT NULL DEFAULT 60,
      image TEXT NOT NULL DEFAULT '',
      is_featured INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS vouchers (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      original_price_usd REAL NOT NULL,
      sale_price_usd REAL NOT NULL,
      stock INTEGER NOT NULL DEFAULT 100,
      sold_count INTEGER NOT NULL DEFAULT 0,
      valid_days INTEGER NOT NULL DEFAULT 90,
      terms TEXT NOT NULL DEFAULT 'Valid all days. Instant refund anytime before redemption.',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      overall_rating REAL NOT NULL,
      dimension_scores TEXT NOT NULL DEFAULT '{}',
      content TEXT NOT NULL,
      detected_lang TEXT NOT NULL DEFAULT 'en',
      photos TEXT NOT NULL DEFAULT '[]',
      video_url TEXT NOT NULL DEFAULT '',
      spend_usd REAL DEFAULT NULL,
      tags TEXT NOT NULL DEFAULT '[]',
      is_verified_visit INTEGER NOT NULL DEFAULT 0,
      helpful_count INTEGER NOT NULL DEFAULT 0,
      fraud_score REAL NOT NULL DEFAULT 0,
      fraud_reasons TEXT NOT NULL DEFAULT '[]',
      moderation_status TEXT NOT NULL DEFAULT 'approved',
      merchant_reply TEXT DEFAULT NULL,
      merchant_reply_at TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS review_helpful (
      review_id TEXT NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      PRIMARY KEY (review_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS business_questions (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      question TEXT NOT NULL,
      detected_lang TEXT NOT NULL DEFAULT 'en',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS business_answers (
      id TEXT PRIMARY KEY,
      question_id TEXT NOT NULL REFERENCES business_questions(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      answer TEXT NOT NULL,
      is_verified_visitor INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS community_posts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      business_id TEXT REFERENCES businesses(id) ON DELETE SET NULL,
      city_id TEXT REFERENCES cities(id),
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      media_type TEXT NOT NULL DEFAULT 'photo',
      media_urls TEXT NOT NULL DEFAULT '[]',
      topics TEXT NOT NULL DEFAULT '[]',
      itinerary_steps TEXT NOT NULL DEFAULT '[]',
      likes_count INTEGER NOT NULL DEFAULT 0,
      saves_count INTEGER NOT NULL DEFAULT 0,
      comments_count INTEGER NOT NULL DEFAULT 0,
      views_count INTEGER NOT NULL DEFAULT 120,
      is_sponsored_disclosure INTEGER NOT NULL DEFAULT 0,
      fraud_score REAL NOT NULL DEFAULT 0,
      moderation_status TEXT NOT NULL DEFAULT 'approved',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS post_comments (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS post_likes (
      post_id TEXT NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      PRIMARY KEY (post_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      branch_id TEXT REFERENCES business_branches(id),
      service_id TEXT REFERENCES business_services(id),
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      booking_type TEXT NOT NULL DEFAULT 'time_slot_appointment',
      booking_date TEXT NOT NULL,
      booking_time TEXT NOT NULL,
      party_size INTEGER NOT NULL DEFAULT 1,
      notes TEXT NOT NULL DEFAULT '',
      contact_phone TEXT NOT NULL DEFAULT '',
      total_estimate_usd REAL NOT NULL DEFAULT 0,
      confirmation_code TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'confirmed',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS queue_tickets (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      ticket_number TEXT NOT NULL,
      party_size INTEGER NOT NULL DEFAULT 2,
      ahead_count INTEGER NOT NULL DEFAULT 4,
      est_wait_min INTEGER NOT NULL DEFAULT 15,
      status TEXT NOT NULL DEFAULT 'waiting',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      voucher_id TEXT REFERENCES vouchers(id),
      order_type TEXT NOT NULL DEFAULT 'voucher',
      quantity INTEGER NOT NULL DEFAULT 1,
      subtotal_usd REAL NOT NULL,
      discount_usd REAL NOT NULL DEFAULT 0,
      total_usd REAL NOT NULL,
      currency_code TEXT NOT NULL DEFAULT 'USD',
      payment_method TEXT NOT NULL DEFAULT 'orbis_pay_card',
      payment_intent_id TEXT DEFAULT NULL,
      payment_provider TEXT NOT NULL DEFAULT 'orbis_sandbox',
      platform_fee_usd REAL NOT NULL DEFAULT 0,
      redemption_code TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'paid',
      refund_reason TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS idempotency_keys (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      endpoint TEXT NOT NULL,
      idem_key TEXT NOT NULL,
      request_hash TEXT NOT NULL DEFAULT '',
      status_code INTEGER NOT NULL,
      response_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, endpoint, idem_key)
    );

    CREATE TABLE IF NOT EXISTS payment_intents (
      intent_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      business_id TEXT DEFAULT NULL,
      amount_cents INTEGER NOT NULL,
      currency TEXT NOT NULL,
      provider TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ad_campaigns (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      campaign_type TEXT NOT NULL DEFAULT 'search_boost',
      target_keywords TEXT NOT NULL DEFAULT '[]',
      daily_budget_usd REAL NOT NULL DEFAULT 25,
      spent_usd REAL NOT NULL DEFAULT 0,
      cpc_bid_usd REAL NOT NULL DEFAULT 0.45,
      impressions INTEGER NOT NULL DEFAULT 0,
      clicks INTEGER NOT NULL DEFAULT 0,
      conversions INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS creator_missions (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      mission_type TEXT NOT NULL DEFAULT 'review',
      reward_points INTEGER NOT NULL DEFAULT 100,
      reward_badge TEXT NOT NULL DEFAULT '',
      business_id TEXT REFERENCES businesses(id),
      is_free_trial INTEGER NOT NULL DEFAULT 0,
      slots_total INTEGER NOT NULL DEFAULT 50,
      slots_claimed INTEGER NOT NULL DEFAULT 12,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS user_missions (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      mission_id TEXT NOT NULL REFERENCES creator_missions(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'claimed',
      claimed_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, mission_id)
    );

    CREATE TABLE IF NOT EXISTS merchant_staff (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      user_email TEXT NOT NULL,
      staff_name TEXT NOT NULL,
      staff_role TEXT NOT NULL DEFAULT 'manager',
      permissions TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL DEFAULT 'system',
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      link TEXT NOT NULL DEFAULT '/',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS translations_cache (
      source_hash TEXT NOT NULL,
      source_lang TEXT NOT NULL,
      target_lang TEXT NOT NULL,
      translated_text TEXT NOT NULL,
      provider TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (source_hash, target_lang)
    );

    CREATE TABLE IF NOT EXISTS ai_feedback (
      id TEXT PRIMARY KEY,
      user_id TEXT REFERENCES users(id),
      feature TEXT NOT NULL,
      target_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS disputes (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      business_id TEXT NOT NULL REFERENCES businesses(id),
      order_id TEXT REFERENCES orders(id),
      category TEXT NOT NULL DEFAULT 'service_quality',
      description TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      resolution_note TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_id TEXT,
      actor_role TEXT NOT NULL DEFAULT 'system',
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      metadata TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS subscriptions (
      id TEXT PRIMARY KEY,
      subscriber_type TEXT NOT NULL,
      subscriber_id TEXT NOT NULL,
      plan_code TEXT NOT NULL,
      monthly_price_usd REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      started_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS cpl_leads (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      booking_id TEXT REFERENCES bookings(id),
      vertical_slug TEXT NOT NULL,
      lead_fee_usd REAL NOT NULL DEFAULT 12.0,
      status TEXT NOT NULL DEFAULT 'qualified',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS creator_earnings (
      id TEXT PRIMARY KEY,
      creator_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      order_id TEXT REFERENCES orders(id),
      business_id TEXT REFERENCES businesses(id),
      source_type TEXT NOT NULL DEFAULT 'affiliate_voucher',
      gross_order_usd REAL NOT NULL DEFAULT 0,
      creator_payout_usd REAL NOT NULL DEFAULT 0,
      platform_net_usd REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'settled',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS checkins (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      city_id TEXT NOT NULL REFERENCES cities(id),
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS direct_messages (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      customer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      sender_role TEXT NOT NULL DEFAULT 'customer',
      body TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_businesses_city_cat ON businesses(city_id, category_id);
    CREATE INDEX IF NOT EXISTS idx_businesses_rating ON businesses(rating DESC);
    CREATE INDEX IF NOT EXISTS idx_reviews_business ON reviews(business_id, moderation_status);
    CREATE INDEX IF NOT EXISTS idx_posts_city ON community_posts(city_id, moderation_status);
    CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
    CREATE INDEX IF NOT EXISTS idx_bookings_user ON bookings(user_id);
    CREATE INDEX IF NOT EXISTS idx_bookings_business ON bookings(business_id);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);
    CREATE INDEX IF NOT EXISTS idx_creator_earnings_creator ON creator_earnings(creator_id);
    CREATE INDEX IF NOT EXISTS idx_cpl_leads_business ON cpl_leads(business_id);
    CREATE INDEX IF NOT EXISTS idx_checkins_user ON checkins(user_id);
    CREATE INDEX IF NOT EXISTS idx_messages_biz ON direct_messages(business_id, customer_id);
  `);

  // Safe idempotent column migrations for existing databases
  const safeAddColumn = (table: string, colDef: string) => {
    try {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${colDef}`);
    } catch {
      // column already exists
    }
  };
  safeAddColumn('users', 'is_plus_member INTEGER NOT NULL DEFAULT 0');
  safeAddColumn('businesses', "saas_plan TEXT NOT NULL DEFAULT 'starter'");
  safeAddColumn('orders', 'referred_by_creator_id TEXT DEFAULT NULL');
  safeAddColumn('orders', 'payment_intent_id TEXT DEFAULT NULL');
  safeAddColumn('orders', "payment_provider TEXT NOT NULL DEFAULT 'orbis_sandbox'");
  safeAddColumn('idempotency_keys', "request_hash TEXT NOT NULL DEFAULT ''");
  try {
    db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_payment_intent ON orders(payment_intent_id) WHERE payment_intent_id IS NOT NULL');
  } catch {
    // ignore if legacy duplicate exists
  }
}

export function logAudit(
  actorId: string | null,
  actorRole: string,
  action: string,
  entityType: string,
  entityId: string,
  metadata: Record<string, unknown> = {}
): void {
  const id = `aud_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  db.prepare(
    `INSERT INTO audit_logs (id, actor_id, actor_role, action, entity_type, entity_id, metadata)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, actorId, actorRole, action, entityType, entityId, JSON.stringify(metadata));
}
