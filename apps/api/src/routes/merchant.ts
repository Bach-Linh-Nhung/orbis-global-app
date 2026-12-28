import { Router } from 'express';
import { db, logAudit } from '../db/database.js';
import { generateId } from '../utils/security.js';
import { requireAuth, requireRole, type AuthRequest } from '../middleware/auth.js';
import { isCompanyRole } from '../utils/rbac.js';
import { generateMerchantInsights } from '../services/ai.js';

export const merchantRouter = Router();

merchantRouter.use(requireAuth, requireRole('merchant', 'admin'));

// Get all businesses owned by this merchant (or all for company staff L1–L4)
merchantRouter.get('/overview', (req: AuthRequest, res) => {
  const isStaff = isCompanyRole(req.user!.role);
  const whereClause = isStaff ? '1=1' : 'b.owner_id = ?';
  const params = isStaff ? [] : [req.user!.sub];

  const businesses = db
    .prepare(
      `SELECT b.*, c.name as category_name, c.slug as category_slug, ci.name as city_name
       FROM businesses b
       JOIN categories c ON b.category_id = c.id
       JOIN cities ci ON b.city_id = ci.id
       WHERE ${whereClause}
       ORDER BY b.created_at DESC`
    )
    .all(...params) as Array<Record<string, unknown>>;

  const bizIds = businesses.map((b) => String(b.id));
  if (bizIds.length === 0) {
    res.json({ businesses: [], stats: { gmvUsd: 0, netPayoutUsd: 0, bookings: 0, activeAds: 0 } });
    return;
  }

  const placeholders = bizIds.map(() => '?').join(',');
  const orderAgg = db
    .prepare(
      `SELECT COUNT(*) as total_orders,
              COALESCE(SUM(CASE WHEN status != 'refunded' THEN total_usd ELSE 0 END), 0) as gmv_usd,
              COALESCE(SUM(CASE WHEN status != 'refunded' THEN platform_fee_usd ELSE 0 END), 0) as fees_usd
       FROM orders WHERE business_id IN (${placeholders})`
    )
    .get(...bizIds) as { total_orders: number; gmv_usd: number; fees_usd: number };

  const bookingCount = (
    db.prepare(`SELECT COUNT(*) as cnt FROM bookings WHERE business_id IN (${placeholders})`).get(...bizIds) as { cnt: number }
  ).cnt;

  const activeAds = (
    db.prepare(`SELECT COUNT(*) as cnt FROM ad_campaigns WHERE business_id IN (${placeholders}) AND status = 'active'`).get(...bizIds) as {
      cnt: number;
    }
  ).cnt;

  res.json({
    businesses: businesses.map((b) => ({
      ...b,
      tags: JSON.parse(String(b.tags || '[]')),
      ranking_badges: JSON.parse(String(b.ranking_badges || '[]')),
      vertical_attributes: JSON.parse(String(b.vertical_attributes || '{}')),
    })),
    stats: {
      totalOrders: orderAgg.total_orders,
      gmvUsd: Number(orderAgg.gmv_usd.toFixed(2)),
      platformFeesUsd: Number(orderAgg.fees_usd.toFixed(2)),
      netPayoutUsd: Number((orderAgg.gmv_usd - orderAgg.fees_usd).toFixed(2)),
      bookings: bookingCount,
      activeAds,
    },
  });
});

// Detailed Merchant Workspace for a specific business
merchantRouter.get('/businesses/:id/workspace', (req: AuthRequest, res) => {
  const id = String(req.params.id);
  const biz = db.prepare('SELECT * FROM businesses WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!biz || (biz.owner_id !== req.user!.sub && !isCompanyRole(req.user!.role))) {
    res.status(404).json({ error: 'Business not found or access denied' });
    return;
  }

  const branches = db.prepare('SELECT * FROM business_branches WHERE business_id = ?').all(id);
  const services = db.prepare('SELECT * FROM business_services WHERE business_id = ? ORDER BY is_featured DESC').all(id);
  const vouchers = db.prepare('SELECT * FROM vouchers WHERE business_id = ? ORDER BY created_at DESC').all(id);
  const bookings = db
    .prepare(
      `SELECT bk.*, u.name as customer_name, u.email as customer_email, s.name as service_name
       FROM bookings bk JOIN users u ON bk.user_id = u.id
       LEFT JOIN business_services s ON bk.service_id = s.id
       WHERE bk.business_id = ? ORDER BY bk.created_at DESC LIMIT 40`
    )
    .all(id);
  const orders = db
    .prepare(
      `SELECT o.*, u.name as customer_name, v.title as voucher_title
       FROM orders o JOIN users u ON o.user_id = u.id
       LEFT JOIN vouchers v ON o.voucher_id = v.id
       WHERE o.business_id = ? ORDER BY o.created_at DESC LIMIT 40`
    )
    .all(id);
  const reviews = db
    .prepare(
      `SELECT r.*, u.name as author_name, u.level as author_level
       FROM reviews r JOIN users u ON r.user_id = u.id
       WHERE r.business_id = ? AND r.moderation_status = 'approved'
       ORDER BY r.created_at DESC`
    )
    .all(id);
  const ads = db.prepare('SELECT * FROM ad_campaigns WHERE business_id = ? ORDER BY created_at DESC').all(id);
  const staff = db.prepare('SELECT * FROM merchant_staff WHERE business_id = ?').all(id);
  const cplLeads = db
    .prepare(
      `SELECT l.*, u.name as customer_name, u.email as customer_email
       FROM cpl_leads l JOIN users u ON l.user_id = u.id
       WHERE l.business_id = ? ORDER BY l.created_at DESC LIMIT 25`
    )
    .all(id);
  const directMessages = db
    .prepare(
      `SELECT m.*, cu.name as customer_name, cu.avatar as customer_avatar, su.name as sender_name
       FROM direct_messages m
       JOIN users cu ON m.customer_id = cu.id
       JOIN users su ON m.sender_id = su.id
       WHERE m.business_id = ?
       ORDER BY m.created_at DESC LIMIT 50`
    )
    .all(id);
  const aiInsights = generateMerchantInsights(id);

  res.json({
    business: {
      ...biz,
      tags: JSON.parse(String(biz.tags || '[]')),
      vertical_attributes: JSON.parse(String(biz.vertical_attributes || '{}')),
    },
    branches,
    services,
    vouchers,
    bookings,
    orders,
    reviews,
    ads: ads.map((a) => ({ ...(a as Record<string, unknown>), target_keywords: JSON.parse(String((a as Record<string, unknown>).target_keywords || '[]')) })),
    staff: staff.map((s) => ({ ...(s as Record<string, unknown>), permissions: JSON.parse(String((s as Record<string, unknown>).permissions || '[]')) })),
    cplLeads,
    directMessages,
    aiInsights,
  });
});

// Merchant reply to customer in Direct Chat
merchantRouter.post('/businesses/:id/messages/reply', (req: AuthRequest, res) => {
  const businessId = String(req.params.id);
  const { customerId, body } = req.body as { customerId?: string; body?: string };
  if (!customerId || !body?.trim()) {
    res.status(400).json({ error: 'customerId and message body are required' });
    return;
  }
  const biz = db.prepare('SELECT id, name, owner_id, slug FROM businesses WHERE id = ?').get(businessId) as
    | { id: string; name: string; owner_id: string; slug: string }
    | undefined;
  if (!biz || (biz.owner_id !== req.user!.sub && !isCompanyRole(req.user!.role))) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }
  const msgId = generateId('msg');
  db.prepare(
    `INSERT INTO direct_messages (id, business_id, customer_id, sender_id, sender_role, body)
     VALUES (?, ?, ?, ?, 'merchant', ?)`
  ).run(msgId, businessId, customerId, req.user!.sub, body.trim());
  db.prepare(
    `INSERT INTO notifications (id, user_id, type, title, message, link)
     VALUES (?, ?, 'chat', ?, ?, ?)`
  ).run(generateId('ntf'), customerId, `Reply from ${biz.name}`, body.trim().slice(0, 100), `/place/${biz.slug}`);
  res.status(201).json({ id: msgId, senderRole: 'merchant' });
});

// Upgrade Merchant SaaS Plan (starter $0 | business_pro $49/mo | enterprise $149/mo)
merchantRouter.post('/businesses/:id/plan', (req: AuthRequest, res) => {
  const id = String(req.params.id);
  const { planCode } = req.body as { planCode?: 'starter' | 'business_pro' | 'enterprise' };
  const PLAN_PRICES: Record<string, number> = { starter: 0, business_pro: 49, enterprise: 149 };
  if (!planCode || !(planCode in PLAN_PRICES)) {
    res.status(400).json({ error: 'Invalid SaaS planCode' });
    return;
  }
  const biz = db.prepare('SELECT owner_id, name FROM businesses WHERE id = ?').get(id) as { owner_id: string; name: string } | undefined;
  if (!biz || (biz.owner_id !== req.user!.sub && !isCompanyRole(req.user!.role))) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }
  db.prepare('UPDATE businesses SET saas_plan = ? WHERE id = ?').run(planCode, id);
  db.prepare("UPDATE subscriptions SET status = 'replaced' WHERE subscriber_type = 'merchant' AND subscriber_id = ? AND status = 'active'").run(id);
  if (PLAN_PRICES[planCode] > 0) {
    db.prepare(
      `INSERT INTO subscriptions (id, subscriber_type, subscriber_id, plan_code, monthly_price_usd, status)
       VALUES (?, 'merchant', ?, ?, ?, 'active')`
    ).run(generateId('sub'), id, planCode, PLAN_PRICES[planCode]);
  }
  logAudit(req.user!.sub, req.user!.role, 'MERCHANT_SAAS_UPDATED', 'business', id, { planCode, monthlyPriceUsd: PLAN_PRICES[planCode] });
  res.json({ ok: true, planCode, monthlyPriceUsd: PLAN_PRICES[planCode] });
});

// Register a new business on Orbis
merchantRouter.post('/businesses', (req: AuthRequest, res) => {
  const { name, localName, categoryId, cityId, tagline, description, address, district, phone, priceTier, avgSpendUsd, coverImage } = req.body as Record<string, unknown>;
  if (!name || !categoryId || !cityId || !address) {
    res.status(400).json({ error: 'name, categoryId, cityId, and address are required' });
    return;
  }
  const city = db.prepare('SELECT lat, lng FROM cities WHERE id = ?').get(String(cityId)) as { lat: number; lng: number } | undefined;
  const id = generateId('biz');
  const slug = `${String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`;
  const lat = (city?.lat || 10.77) + (Math.random() - 0.5) * 0.02;
  const lng = (city?.lng || 106.7) + (Math.random() - 0.5) * 0.02;

  db.prepare(
    `INSERT INTO businesses
     (id, slug, owner_id, category_id, city_id, name, local_name, tagline, description, address, district, lat, lng, phone, price_tier, avg_spend_usd, cover_image, verification_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`
  ).run(
    id,
    slug,
    req.user!.sub,
    String(categoryId),
    String(cityId),
    String(name),
    String(localName || name),
    String(tagline || 'Verified local service partner on Orbis'),
    String(description || 'Newly onboarded business awaiting full verification.'),
    String(address),
    String(district || 'Central'),
    lat,
    lng,
    String(phone || ''),
    Number(priceTier || 2),
    Number(avgSpendUsd || 35),
    String(coverImage || 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1000&q=80')
  );

  db.prepare(
    `INSERT INTO business_branches (id, business_id, branch_name, address, district, lat, lng, phone, is_primary)
     VALUES (?, ?, 'Main Flagship', ?, ?, ?, ?, ?, 1)`
  ).run(generateId('br'), id, String(address), String(district || 'Central'), lat, lng, String(phone || ''));

  logAudit(req.user!.sub, req.user!.role, 'MERCHANT_BUSINESS_REGISTERED', 'business', id, { name });
  res.status(201).json({ id, slug, verificationStatus: 'pending' });
});

// Add branch
merchantRouter.post('/businesses/:id/branches', (req: AuthRequest, res) => {
  const id = String(req.params.id);
  const { branchName, address, district, phone, openingHours } = req.body as Record<string, string>;
  const biz = db.prepare('SELECT owner_id, lat, lng FROM businesses WHERE id = ?').get(id) as
    | { owner_id: string; lat: number; lng: number }
    | undefined;
  if (!biz || (biz.owner_id !== req.user!.sub && !isCompanyRole(req.user!.role))) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }
  const brId = generateId('br');
  db.prepare(
    `INSERT INTO business_branches (id, business_id, branch_name, address, district, lat, lng, phone, opening_hours, is_primary)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
  ).run(brId, id, branchName, address, district || '', biz.lat + 0.01, biz.lng + 0.01, phone || '', openingHours || '09:00 - 21:00');
  res.status(201).json({ id: brId });
});

// Add service/menu item
merchantRouter.post('/businesses/:id/services', (req: AuthRequest, res) => {
  const id = String(req.params.id);
  const { name, description, priceUsd, durationMin } = req.body as {
    name?: string;
    description?: string;
    priceUsd?: number;
    durationMin?: number;
  };
  if (!name || priceUsd === undefined) {
    res.status(400).json({ error: 'name and priceUsd are required' });
    return;
  }
  const srvId = generateId('srv');
  db.prepare(
    'INSERT INTO business_services (id, business_id, name, description, price_usd, duration_min) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(srvId, id, name, description || '', Number(priceUsd), Number(durationMin || 60));
  res.status(201).json({ id: srvId });
});

// Add voucher deal
merchantRouter.post('/businesses/:id/vouchers', (req: AuthRequest, res) => {
  const id = String(req.params.id);
  const { title, description, originalPriceUsd, salePriceUsd, stock } = req.body as Record<string, unknown>;
  if (!title || !originalPriceUsd || !salePriceUsd) {
    res.status(400).json({ error: 'title, originalPriceUsd, and salePriceUsd are required' });
    return;
  }
  const vId = generateId('vch');
  db.prepare(
    'INSERT INTO vouchers (id, business_id, title, description, original_price_usd, sale_price_usd, stock) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(vId, id, String(title), String(description || ''), Number(originalPriceUsd), Number(salePriceUsd), Number(stock || 100));
  res.status(201).json({ id: vId });
});

// Redeem a customer's voucher QR code at the counter (with ownership check + customer notification)
merchantRouter.post('/redeem', (req: AuthRequest, res) => {
  const { redemptionCode } = req.body as { redemptionCode?: string };
  if (!redemptionCode) {
    res.status(400).json({ error: 'redemptionCode is required' });
    return;
  }
  const order = db
    .prepare(
      `SELECT o.*, b.owner_id, b.name as business_name
       FROM orders o JOIN businesses b ON o.business_id = b.id
       WHERE o.redemption_code = ?`
    )
    .get(redemptionCode.trim().toUpperCase()) as
    | { id: string; user_id: string; status: string; total_usd: number; business_id: string; owner_id: string; business_name: string }
    | undefined;
  if (!order) {
    res.status(404).json({ error: 'Voucher code not found' });
    return;
  }
  if (order.owner_id !== req.user!.sub && !isCompanyRole(req.user!.role)) {
    res.status(403).json({ error: 'This voucher belongs to a different merchant' });
    return;
  }
  if (order.status !== 'paid') {
    res.status(400).json({ error: `Voucher cannot be redeemed (current status: ${order.status})` });
    return;
  }
  db.prepare("UPDATE orders SET status = 'redeemed' WHERE id = ?").run(order.id);
  db.prepare(
    `INSERT INTO notifications (id, user_id, type, title, message, link)
     VALUES (?, ?, 'order', ?, ?, '/profile')`
  ).run(
    generateId('ntf'),
    order.user_id,
    `Voucher Redeemed · ${order.business_name}`,
    `Your voucher (${redemptionCode.trim().toUpperCase()}) was successfully redeemed at ${order.business_name}. Leave a Verified Visit review!`
  );
  logAudit(req.user!.sub, req.user!.role, 'VOUCHER_REDEEMED', 'order', order.id, { code: redemptionCode });
  res.json({ ok: true, orderId: order.id, status: 'redeemed', amountUsd: order.total_usd });
});

// Update booking status (with ownership check + live notification to customer)
merchantRouter.patch('/bookings/:bookingId/status', (req: AuthRequest, res) => {
  const bookingId = String(req.params.bookingId);
  const { status } = req.body as { status?: string };
  if (!status || !['confirmed', 'checked_in', 'completed', 'cancelled'].includes(status)) {
    res.status(400).json({ error: 'Invalid booking status' });
    return;
  }
  const bk = db
    .prepare(
      `SELECT bk.id, bk.user_id, bk.confirmation_code, b.owner_id, b.name as business_name
       FROM bookings bk JOIN businesses b ON bk.business_id = b.id
       WHERE bk.id = ?`
    )
    .get(bookingId) as
    | { id: string; user_id: string; confirmation_code: string; owner_id: string; business_name: string }
    | undefined;
  if (!bk) {
    res.status(404).json({ error: 'Booking not found' });
    return;
  }
  if (bk.owner_id !== req.user!.sub && !isCompanyRole(req.user!.role)) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }
  db.prepare('UPDATE bookings SET status = ? WHERE id = ?').run(status, bookingId);
  db.prepare(
    `INSERT INTO notifications (id, user_id, type, title, message, link)
     VALUES (?, ?, 'booking', ?, ?, '/profile')`
  ).run(
    generateId('ntf'),
    bk.user_id,
    `Booking ${status.toUpperCase()} · ${bk.business_name}`,
    `Merchant updated your booking ${bk.confirmation_code} to "${status}".`
  );
  logAudit(req.user!.sub, req.user!.role, 'BOOKING_STATUS_UPDATED', 'booking', bookingId, { status });
  res.json({ ok: true, status });
});

// Reply to customer review (notifies the reviewer!)
merchantRouter.post('/reviews/:reviewId/reply', (req: AuthRequest, res) => {
  const reviewId = String(req.params.reviewId);
  const { reply } = req.body as { reply?: string };
  if (!reply || !reply.trim()) {
    res.status(400).json({ error: 'Reply cannot be empty' });
    return;
  }
  const rev = db
    .prepare(
      `SELECT r.user_id, b.name as business_name, b.slug as business_slug, b.owner_id
       FROM reviews r JOIN businesses b ON r.business_id = b.id
       WHERE r.id = ?`
    )
    .get(reviewId) as { user_id: string; business_name: string; business_slug: string; owner_id: string } | undefined;
  if (!rev) {
    res.status(404).json({ error: 'Review not found' });
    return;
  }
  if (rev.owner_id !== req.user!.sub && !isCompanyRole(req.user!.role)) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }
  db.prepare("UPDATE reviews SET merchant_reply = ?, merchant_reply_at = datetime('now') WHERE id = ?").run(reply.trim(), reviewId);
  db.prepare(
    `INSERT INTO notifications (id, user_id, type, title, message, link)
     VALUES (?, ?, 'review', ?, ?, ?)`
  ).run(
    generateId('ntf'),
    rev.user_id,
    `Merchant Replied · ${rev.business_name}`,
    `${rev.business_name} replied to your review: "${reply.trim().slice(0, 90)}"`,
    `/place/${rev.business_slug}`
  );
  logAudit(req.user!.sub, req.user!.role, 'MERCHANT_REVIEW_REPLY', 'review', reviewId);
  res.json({ ok: true });
});

// Create Sponsored Ad Campaign (推广通 — Strictly labeled Sponsored)
merchantRouter.post('/businesses/:id/ads', (req: AuthRequest, res) => {
  const id = String(req.params.id);
  const { title, campaignType, targetKeywords, dailyBudgetUsd, cpcBidUsd } = req.body as {
    title?: string;
    campaignType?: string;
    targetKeywords?: string[];
    dailyBudgetUsd?: number;
    cpcBidUsd?: number;
  };
  if (!title) {
    res.status(400).json({ error: 'Campaign title is required' });
    return;
  }
  const adId = generateId('ad');
  db.prepare(
    `INSERT INTO ad_campaigns (id, business_id, title, campaign_type, target_keywords, daily_budget_usd, cpc_bid_usd, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'active')`
  ).run(adId, id, title, campaignType || 'search_boost', JSON.stringify(targetKeywords || []), Number(dailyBudgetUsd || 30), Number(cpcBidUsd || 0.5));
  logAudit(req.user!.sub, req.user!.role, 'AD_CAMPAIGN_CREATED', 'ad_campaign', adId, { businessId: id });
  res.status(201).json({ id: adId, status: 'active' });
});

// Add staff member with RBAC role
merchantRouter.post('/businesses/:id/staff', (req: AuthRequest, res) => {
  const id = String(req.params.id);
  const { staffName, userEmail, staffRole, permissions } = req.body as {
    staffName?: string;
    userEmail?: string;
    staffRole?: string;
    permissions?: string[];
  };
  if (!staffName || !userEmail) {
    res.status(400).json({ error: 'staffName and userEmail are required' });
    return;
  }
  const staffId = generateId('stf');
  db.prepare(
    'INSERT INTO merchant_staff (id, business_id, user_email, staff_name, staff_role, permissions) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(staffId, id, userEmail, staffName, staffRole || 'staff', JSON.stringify(permissions || ['manage_bookings']));
  res.status(201).json({ id: staffId });
});
