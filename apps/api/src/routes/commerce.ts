import crypto from 'node:crypto';
import { Router } from 'express';
import { db, logAudit } from '../db/database.js';
import { generateId, generateRedemptionCode } from '../utils/security.js';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';
import { isCompanyRole } from '../utils/rbac.js';
import {
  createPaymentIntent,
  getIntegrationsStatus,
  refundStripePayment,
  verifyPaymentIntent,
  verifyStripeWebhookSignature,
} from '../services/payments.js';

export const commerceRouter = Router();

function hashRequestBody(body: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(body || {})).digest('hex');
}

function reserveIdempotency(
  userId: string,
  endpoint: string,
  idemKey: string | undefined,
  body: unknown
): { reserved: true } | { cached: { statusCode: number; body: unknown } } | { conflict: 'payload_mismatch' | 'in_flight' } {
  if (!idemKey || !idemKey.trim()) return { reserved: true };
  const key = idemKey.trim();
  const reqHash = hashRequestBody(body);
  db.exec('BEGIN IMMEDIATE');
  try {
    const existing = db
      .prepare('SELECT request_hash, status_code, response_json FROM idempotency_keys WHERE user_id = ? AND endpoint = ? AND idem_key = ?')
      .get(userId, endpoint, key) as { request_hash: string; status_code: number; response_json: string } | undefined;
    if (existing) {
      db.exec('COMMIT');
      if (existing.request_hash && existing.request_hash !== reqHash) {
        return { conflict: 'payload_mismatch' };
      }
      if (existing.status_code === 0) {
        return { conflict: 'in_flight' };
      }
      return { cached: { statusCode: existing.status_code, body: JSON.parse(existing.response_json) } };
    }
    db.prepare(
      'INSERT INTO idempotency_keys (id, user_id, endpoint, idem_key, request_hash, status_code, response_json) VALUES (?, ?, ?, ?, ?, 0, ?)'
    ).run(generateId('idem'), userId, endpoint, key, reqHash, '{}');
    db.exec('COMMIT');
    return { reserved: true };
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch { /* ignore */ }
    throw err;
  }
}

function completeIdempotency(userId: string, endpoint: string, idemKey: string | undefined, statusCode: number, body: unknown) {
  if (!idemKey || !idemKey.trim()) return;
  db.prepare(
    'UPDATE idempotency_keys SET status_code = ?, response_json = ? WHERE user_id = ? AND endpoint = ? AND idem_key = ?'
  ).run(statusCode, JSON.stringify(body), userId, endpoint, idemKey.trim());
}

function releaseIdempotency(userId: string, endpoint: string, idemKey: string | undefined) {
  if (!idemKey || !idemKey.trim()) return;
  db.prepare('DELETE FROM idempotency_keys WHERE user_id = ? AND endpoint = ? AND idem_key = ? AND status_code = 0').run(
    userId,
    endpoint,
    idemKey.trim()
  );
}

// Create vertical-aware booking (table, appointment, room stay, ticket, home dispatch, consultation)
commerceRouter.post('/bookings', requireAuth, (req: AuthRequest, res) => {
  const idemKey = req.header('Idempotency-Key') || (req.body as { idempotencyKey?: string })?.idempotencyKey;
  const reservation = reserveIdempotency(req.user!.sub, 'POST /bookings', idemKey, req.body);
  if ('cached' in reservation) {
    res.status(reservation.cached.statusCode).json(reservation.cached.body);
    return;
  }
  if ('conflict' in reservation) {
    res.status(409).json({
      error:
        reservation.conflict === 'payload_mismatch'
          ? 'Idempotency-Key already used with different booking details'
          : 'Booking request already in progress',
    });
    return;
  }

  const { businessId, branchId, serviceId, bookingDate, bookingTime, partySize, notes, contactPhone } = req.body as {
    businessId?: string;
    branchId?: string;
    serviceId?: string;
    bookingDate?: string;
    bookingTime?: string;
    partySize?: number;
    notes?: string;
    contactPhone?: string;
  };

  if (!businessId || !bookingDate || !bookingTime) {
    res.status(400).json({ error: 'businessId, bookingDate, and bookingTime are required' });
    return;
  }
  const sizeNum = Number(partySize || 2);
  if (!Number.isFinite(sizeNum) || sizeNum < 1 || sizeNum > 20) {
    res.status(400).json({ error: 'Party size must be between 1 and 20' });
    return;
  }

  const biz = db
    .prepare(
      `SELECT b.id, b.name, b.city_id, b.avg_spend_usd, c.booking_flow, c.slug as category_slug
       FROM businesses b JOIN categories c ON b.category_id = c.id WHERE b.id = ?`
    )
    .get(businessId) as { id: string; name: string; city_id: string; avg_spend_usd: number; booking_flow: string; category_slug: string } | undefined;

  if (!biz) {
    res.status(404).json({ error: 'Business not found' });
    return;
  }

  const CITY_TZ: Record<string, string> = {
    city_hcmc: 'Asia/Ho_Chi_Minh',
    city_tokyo: 'Asia/Tokyo',
    city_seoul: 'Asia/Seoul',
    city_singapore: 'Asia/Singapore',
    city_dubai: 'Asia/Dubai',
    city_nyc: 'America/New_York',
    city_london: 'Europe/London',
    city_paris: 'Europe/Paris',
  };
  const venueTz = CITY_TZ[biz.city_id] || 'UTC';
  const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: venueTz });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(bookingDate) || bookingDate < todayStr) {
    res.status(400).json({ error: 'Booking date cannot be in the past' });
    return;
  }

  let unitPrice = biz.avg_spend_usd;
  if (serviceId) {
    const srv = db.prepare('SELECT price_usd FROM business_services WHERE id = ?').get(serviceId) as { price_usd: number } | undefined;
    if (srv) unitPrice = srv.price_usd;
  }

  const size = Math.max(1, Number(partySize || 1));
  const id = generateId('bk');
  const code = `ORB-BK-${Math.floor(1000 + Math.random() * 9000)}`;

  db.prepare(
    `INSERT INTO bookings
     (id, business_id, branch_id, service_id, user_id, booking_type, booking_date, booking_time, party_size, notes, contact_phone, total_estimate_usd, confirmation_code, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed')`
  ).run(
    id,
    businessId,
    branchId || null,
    serviceId || null,
    req.user!.sub,
    biz.booking_flow,
    bookingDate,
    bookingTime,
    size,
    notes || '',
    contactPhone || '',
    Number((unitPrice * size).toFixed(2)),
    code
  );

  db.prepare(
    `INSERT INTO notifications (id, user_id, type, title, message, link)
     VALUES (?, ?, 'booking', ?, ?, '/profile')`
  ).run(
    generateId('ntf'),
    req.user!.sub,
    `Confirmed · ${biz.name}`,
    `Your booking on ${bookingDate} at ${bookingTime} is confirmed (Code: ${code}).`
  );

  db.prepare('UPDATE users SET reputation_points = reputation_points + 30 WHERE id = ?').run(req.user!.sub);

  // Automatic High-Ticket CPL (Cost-Per-Lead) billing for high-value service verticals
  const CPL_RATES: Record<string, number> = {
    wedding: 35,
    healthcare: 18,
    education: 15,
    auto: 12,
    home: 10,
    shopping: 10,
  };
  const cplFee = CPL_RATES[biz.category_slug] || (biz.booking_flow === 'consultation_lead' ? 15 : 0);
  if (cplFee > 0) {
    db.prepare(
      `INSERT INTO cpl_leads (id, business_id, user_id, booking_id, vertical_slug, lead_fee_usd, status)
       VALUES (?, ?, ?, ?, ?, ?, 'qualified')`
    ).run(generateId('cpl'), businessId, req.user!.sub, id, biz.category_slug, cplFee);
  }

  logAudit(req.user!.sub, req.user!.role, 'BOOKING_CREATED', 'booking', id, { businessId, code, cplFee });

  const bookingPayload = {
    id,
    confirmationCode: code,
    bookingType: biz.booking_flow,
    cplLeadFeeUsd: cplFee,
    status: 'confirmed',
  };
  completeIdempotency(req.user!.sub, 'POST /bookings', idemKey, 201, bookingPayload);
  res.status(201).json(bookingPayload);
});

// List current user's bookings
commerceRouter.get('/bookings/my', requireAuth, (req: AuthRequest, res) => {
  const rows = db
    .prepare(
      `SELECT bk.*, b.name as business_name, b.cover_image, b.address, b.district,
              c.name as category_name, s.name as service_name, br.branch_name
       FROM bookings bk
       JOIN businesses b ON bk.business_id = b.id
       JOIN categories c ON b.category_id = c.id
       LEFT JOIN business_services s ON bk.service_id = s.id
       LEFT JOIN business_branches br ON bk.branch_id = br.id
       WHERE bk.user_id = ?
       ORDER BY bk.created_at DESC`
    )
    .all(req.user!.sub);
  res.json({ bookings: rows });
});

commerceRouter.patch('/bookings/:id/cancel', requireAuth, (req: AuthRequest, res) => {
  const id = String(req.params.id);
  const row = db.prepare('SELECT user_id FROM bookings WHERE id = ?').get(id) as { user_id: string } | undefined;
  if (!row || (row.user_id !== req.user!.sub && !isCompanyRole(req.user!.role))) {
    res.status(404).json({ error: 'Booking not found' });
    return;
  }
  db.prepare("UPDATE bookings SET status = 'cancelled' WHERE id = ?").run(id);
  logAudit(req.user!.sub, req.user!.role, 'BOOKING_CANCELLED', 'booking', id);
  res.json({ status: 'cancelled' });
});

// Remote Live Queue Ticket (排队取号)
commerceRouter.post('/queue', requireAuth, (req: AuthRequest, res) => {
  const { businessId, partySize } = req.body as { businessId?: string; partySize?: number };
  if (!businessId) {
    res.status(400).json({ error: 'businessId is required' });
    return;
  }
  const biz = db.prepare('SELECT id, name FROM businesses WHERE id = ?').get(businessId) as { id: string; name: string } | undefined;
  if (!biz) {
    res.status(404).json({ error: 'Business not found' });
    return;
  }
  const activeCount = (
    db.prepare("SELECT COUNT(*) as cnt FROM queue_tickets WHERE business_id = ? AND status = 'waiting'").get(businessId) as { cnt: number }
  ).cnt;
  const userPlus = db.prepare('SELECT is_plus_member FROM users WHERE id = ?').get(req.user!.sub) as { is_plus_member?: number } | undefined;
  const isPlus = Boolean(userPlus?.is_plus_member);
  const ahead = isPlus ? Math.max(1, Math.floor((activeCount + 3) / 2)) : activeCount + 3;
  const ticketNum = `${isPlus ? 'VIP' : (partySize || 2) <= 2 ? 'A' : 'B'}${String(101 + activeCount).slice(-3)}`;
  const id = generateId('qtk');

  db.prepare(
    `INSERT INTO queue_tickets (id, business_id, user_id, ticket_number, party_size, ahead_count, est_wait_min, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'waiting')`
  ).run(id, businessId, req.user!.sub, ticketNum, partySize || 2, ahead, ahead * 4);

  res.status(201).json({
    id,
    ticketNumber: ticketNum,
    aheadCount: ahead,
    estWaitMin: ahead * 4,
    status: 'waiting',
  });
});

commerceRouter.get('/queue/my', requireAuth, (req: AuthRequest, res) => {
  const rows = db
    .prepare(
      `SELECT q.*, b.name as business_name, b.district
       FROM queue_tickets q JOIN businesses b ON q.business_id = b.id
       WHERE q.user_id = ? ORDER BY q.created_at DESC LIMIT 15`
    )
    .all(req.user!.sub);
  res.json({ tickets: rows });
});

// Purchase Voucher OR Instant Pay (团购 & 买单) with atomic Idempotency + strict payment ownership/uniqueness
commerceRouter.post('/orders', requireAuth, async (req: AuthRequest, res) => {
  const idemKey = req.header('Idempotency-Key') || (req.body as { idempotencyKey?: string })?.idempotencyKey;
  const reservation = reserveIdempotency(req.user!.sub, 'POST /orders', idemKey, req.body);
  if ('cached' in reservation) {
    res.status(reservation.cached.statusCode).json(reservation.cached.body);
    return;
  }
  if ('conflict' in reservation) {
    res.status(409).json({
      error:
        reservation.conflict === 'payload_mismatch'
          ? 'Idempotency-Key already used with different order details'
          : 'Order request already in progress',
    });
    return;
  }

  const abortWithError = (status: number, error: string) => {
    releaseIdempotency(req.user!.sub, 'POST /orders', idemKey);
    res.status(status).json({ error });
  };

  const {
    businessId,
    voucherId,
    orderType = 'voucher',
    quantity = 1,
    billAmountUsd,
    paymentMethod = 'orbis_pay_card',
    paymentIntentId,
    referredByCreatorId,
  } = req.body as {
    businessId?: string;
    voucherId?: string;
    orderType?: 'voucher' | 'instant_pay';
    quantity?: number;
    billAmountUsd?: number;
    paymentMethod?: string;
    paymentIntentId?: string;
    referredByCreatorId?: string;
  };

  if (!businessId) {
    res.status(400).json({ error: 'businessId is required' });
    return;
  }

  const biz = db.prepare('SELECT id, name, instant_pay_discount_pct FROM businesses WHERE id = ?').get(businessId) as
    | { id: string; name: string; instant_pay_discount_pct: number }
    | undefined;
  if (!biz) {
    res.status(404).json({ error: 'Business not found' });
    return;
  }

  const buyer = db.prepare('SELECT is_plus_member FROM users WHERE id = ?').get(req.user!.sub) as { is_plus_member?: number } | undefined;
  const isPlus = Boolean(buyer?.is_plus_member);

  let subtotal = 0;
  let discount = 0;
  let total = 0;
  const qty = Math.max(1, Number(quantity || 1));

  if (orderType === 'voucher') {
    if (!voucherId) {
      res.status(400).json({ error: 'voucherId is required for voucher purchases' });
      return;
    }
    const v = db.prepare('SELECT * FROM vouchers WHERE id = ? AND is_active = 1').get(voucherId) as
      | { id: string; original_price_usd: number; sale_price_usd: number; stock: number }
      | undefined;
    if (!v || v.stock < qty) {
      res.status(400).json({ error: 'Voucher unavailable or out of stock' });
      return;
    }
    subtotal = v.original_price_usd * qty;
    const baseSale = v.sale_price_usd * qty;
    const plusExtra = isPlus ? Number((baseSale * 0.05).toFixed(2)) : 0;
    total = Number((baseSale - plusExtra).toFixed(2));
    discount = Math.max(0, subtotal - total);
  } else {
    if (!billAmountUsd || billAmountUsd <= 0) {
      res.status(400).json({ error: 'Enter a valid bill amount for Instant Pay' });
      return;
    }
    subtotal = Number(billAmountUsd);
    const effectivePct = biz.instant_pay_discount_pct + (isPlus ? 5 : 0);
    discount = Number(((subtotal * effectivePct) / 100).toFixed(2));
    total = Number((subtotal - discount).toFixed(2));
  }

  const expectedCents = Math.max(50, Math.round(total * 100));
  let verifiedPayment: { intentId: string; provider: 'stripe_live' | 'orbis_sandbox'; status: string };
  try {
    if (paymentIntentId) {
      const checked = await verifyPaymentIntent(paymentIntentId);
      if (checked.userId && checked.userId !== req.user!.sub) {
        abortWithError(403, 'Payment intent does not belong to current buyer');
        return;
      }
      if (checked.businessId && checked.businessId !== businessId) {
        abortWithError(400, 'Payment intent does not match target business');
        return;
      }
      if (checked.amountCents < expectedCents || checked.currency !== 'usd') {
        abortWithError(400, 'Payment amount or currency mismatch');
        return;
      }
      verifiedPayment = { intentId: checked.intentId, provider: checked.provider, status: checked.status };
    } else {
      const created = await createPaymentIntent({
        amountUsd: total,
        currency: 'usd',
        description: `ORBIS ${orderType} · ${biz.name}`,
        metadata: { userId: req.user!.sub, businessId, orderType },
      });
      verifiedPayment = { intentId: created.intentId, provider: created.provider, status: created.status };
    }
  } catch (err) {
    abortWithError(502, err instanceof Error ? err.message : 'Payment verification failed');
    return;
  }

  const isPaymentSettled = verifiedPayment.status === 'succeeded';
  const orderStatus = isPaymentSettled ? (orderType === 'instant_pay' ? 'redeemed' : 'paid') : 'pending_payment';
  const platformFee = Number((total * 0.08).toFixed(2));
  const id = generateId('ord');
  const code = generateRedemptionCode();

  // Validate affiliate creator attribution (no self-referral)
  let validCreatorId: string | null = null;
  if (referredByCreatorId && referredByCreatorId !== req.user!.sub) {
    const cr = db.prepare('SELECT id FROM users WHERE id = ?').get(referredByCreatorId) as { id: string } | undefined;
    if (cr) validCreatorId = cr.id;
  }

  let creatorPayoutUsd = 0;
  db.exec('BEGIN IMMEDIATE');
  try {
    const reused = db.prepare('SELECT id FROM orders WHERE payment_intent_id = ?').get(verifiedPayment.intentId) as { id: string } | undefined;
    if (reused) {
      db.exec('ROLLBACK');
      abortWithError(409, 'Payment intent has already been used for another order');
      return;
    }

    db.prepare(
      `INSERT INTO orders
       (id, user_id, business_id, voucher_id, order_type, quantity, subtotal_usd, discount_usd, total_usd, payment_method, payment_intent_id, payment_provider, platform_fee_usd, redemption_code, status, referred_by_creator_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      req.user!.sub,
      businessId,
      voucherId || null,
      orderType,
      qty,
      Number(subtotal.toFixed(2)),
      Number(discount.toFixed(2)),
      Number(total.toFixed(2)),
      paymentMethod,
      verifiedPayment.intentId,
      verifiedPayment.provider,
      platformFee,
      code,
      orderStatus,
      validCreatorId
    );

    if (isPaymentSettled) {
      if (orderType === 'voucher' && voucherId) {
        db.prepare('UPDATE vouchers SET stock = stock - ?, sold_count = sold_count + ? WHERE id = ?').run(qty, qty, voucherId);
      }
      if (validCreatorId) {
        creatorPayoutUsd = Number((total * 0.05).toFixed(2));
        const platformNetUsd = Number(Math.max(0, platformFee - creatorPayoutUsd).toFixed(2));
        db.prepare(
          `INSERT INTO creator_earnings (id, creator_id, order_id, business_id, source_type, gross_order_usd, creator_payout_usd, platform_net_usd, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'settled')`
        ).run(generateId('ce'), validCreatorId, id, businessId, `affiliate_${orderType}`, total, creatorPayoutUsd, platformNetUsd);
        db.prepare('UPDATE users SET reputation_points = reputation_points + 35 WHERE id = ?').run(validCreatorId);
        db.prepare(
          `INSERT INTO notifications (id, user_id, type, title, message, link)
           VALUES (?, ?, 'affiliate', ?, ?, '/community')`
        ).run(
          generateId('ntf'),
          validCreatorId,
          `Affiliate Earned · +$${creatorPayoutUsd.toFixed(2)}`,
          `Your Moments recommendation converted at ${biz.name} ($${total.toFixed(2)} order)!`
        );
      }

      db.prepare(
        `INSERT INTO notifications (id, user_id, type, title, message, link)
         VALUES (?, ?, 'order', ?, ?, '/profile')`
      ).run(
        generateId('ntf'),
        req.user!.sub,
        orderType === 'voucher' ? `Voucher Ready · ${biz.name}` : `Instant Pay Receipt · ${biz.name}`,
        orderType === 'voucher'
          ? `Show code ${code} at the venue to redeem. ${isPlus ? 'Orbis Plus +5% applied! ' : ''}Instant refund available anytime before use.`
          : `Paid $${total.toFixed(2)} (Saved $${discount.toFixed(2)}${isPlus ? ' incl. Orbis Plus +5%' : ''}).`
      );
      db.prepare('UPDATE users SET reputation_points = reputation_points + 50 WHERE id = ?').run(req.user!.sub);
    }
    db.exec('COMMIT');
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch { /* ignore */ }
    abortWithError(409, err instanceof Error ? err.message : 'Order creation conflict');
    return;
  }

  logAudit(req.user!.sub, req.user!.role, isPaymentSettled ? 'ORDER_COMPLETED' : 'ORDER_PENDING_PAYMENT', 'order', id, {
    businessId,
    orderType,
    total,
    paymentIntentId: verifiedPayment.intentId,
    paymentProvider: verifiedPayment.provider,
    validCreatorId,
    creatorPayoutUsd,
  });

  const orderPayload = {
    id,
    redemptionCode: isPaymentSettled ? code : null,
    paymentIntentId: verifiedPayment.intentId,
    paymentProvider: verifiedPayment.provider,
    subtotalUsd: Number(subtotal.toFixed(2)),
    discountUsd: Number(discount.toFixed(2)),
    totalUsd: Number(total.toFixed(2)),
    plusDiscountApplied: isPlus,
    affiliateCreatorId: validCreatorId,
    creatorPayoutUsd,
    status: orderStatus,
  };
  completeIdempotency(req.user!.sub, 'POST /orders', idemKey, 201, orderPayload);
  res.status(201).json(orderPayload);
});

// Subscribe to Orbis Plus Consumer Membership ($7.99/mo)
commerceRouter.post('/plus/subscribe', requireAuth, (req: AuthRequest, res) => {
  const existing = db
    .prepare("SELECT id FROM subscriptions WHERE subscriber_type = 'consumer' AND subscriber_id = ? AND status = 'active'")
    .get(req.user!.sub);
  if (existing) {
    res.json({ alreadyActive: true, planCode: 'orbis_plus', monthlyPriceUsd: 7.99 });
    return;
  }
  const subId = generateId('sub');
  db.prepare(
    `INSERT INTO subscriptions (id, subscriber_type, subscriber_id, plan_code, monthly_price_usd, status)
     VALUES (?, 'consumer', ?, 'orbis_plus', 7.99, 'active')`
  ).run(subId, req.user!.sub);
  db.prepare("UPDATE users SET is_plus_member = 1, membership_tier = 'Orbis Plus VIP', reputation_points = reputation_points + 200 WHERE id = ?").run(
    req.user!.sub
  );
  db.prepare(
    `INSERT INTO notifications (id, user_id, type, title, message, link)
     VALUES (?, ?, 'membership', 'Welcome to Orbis Plus VIP!', 'Enjoy +5% extra savings on Vouchers & Instant Pay plus Priority VIP Queue across all cities.', '/profile')`
  ).run(generateId('ntf'), req.user!.sub);
  logAudit(req.user!.sub, req.user!.role, 'ORBIS_PLUS_SUBSCRIBED', 'subscription', subId, { monthlyPriceUsd: 7.99 });
  res.status(201).json({ id: subId, planCode: 'orbis_plus', monthlyPriceUsd: 7.99, status: 'active' });
});

commerceRouter.get('/orders/my', requireAuth, (req: AuthRequest, res) => {
  const rows = db
    .prepare(
      `SELECT o.*, b.name as business_name, b.cover_image, b.district, v.title as voucher_title
       FROM orders o
       JOIN businesses b ON o.business_id = b.id
       LEFT JOIN vouchers v ON o.voucher_id = v.id
       WHERE o.user_id = ?
       ORDER BY o.created_at DESC`
    )
    .all(req.user!.sub);
  res.json({ orders: rows });
});

// One-click Refund for unredeemed vouchers (Anytime Refund policy like Dianping!)
commerceRouter.post('/orders/:id/refund', requireAuth, async (req: AuthRequest, res) => {
  const id = String(req.params.id);
  const { reason } = req.body as { reason?: string };
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as
    | { id: string; user_id: string; status: string; total_usd: number }
    | undefined;
  if (!order || (order.user_id !== req.user!.sub && !isCompanyRole(req.user!.role))) {
    res.status(404).json({ error: 'Order not found' });
    return;
  }
  if (order.status !== 'paid') {
    res.status(400).json({ error: `Cannot refund order in status "${order.status}"` });
    return;
  }
  const intentId = String((order as { payment_intent_id?: string | null }).payment_intent_id || '').trim();
  if (!intentId) {
    res.status(409).json({
      error: 'Missing payment_intent_id — cannot verify refund with payment provider; escalated for manual reconciliation.',
    });
    return;
  }

  // Atomic lock to prevent concurrent duplicate refunds (idempotency)
  const lockRes = db
    .prepare("UPDATE orders SET status = 'refund_pending' WHERE id = ? AND status = 'paid'")
    .run(id);
  if (lockRes.changes === 0) {
    res.status(409).json({ error: 'Order refund already in progress or processed' });
    return;
  }

  let refundStatus: 'succeeded' | 'pending' = 'succeeded';
  let refundId: string | null = null;
  try {
    const rr = await refundStripePayment(intentId, `refund_${id}`);
    refundStatus = rr.status === 'pending' ? 'pending' : 'succeeded';
    refundId = rr.refundId;
  } catch (err) {
    // Revert lock back to paid when provider explicitly rejects refund before settling
    db.prepare("UPDATE orders SET status = 'paid' WHERE id = ? AND status = 'refund_pending'").run(id);
    res.status(502).json({ error: err instanceof Error ? err.message : 'Refund provider error' });
    return;
  }

  if (refundStatus === 'pending') {
    db.prepare("UPDATE orders SET refund_reason = ? WHERE id = ?").run(
      reason || 'Refund pending confirmation from payment provider',
      id
    );
    logAudit(req.user!.sub, req.user!.role, 'ORDER_REFUND_PENDING', 'order', id, { amount: order.total_usd, refundId });
    res.status(202).json({ status: 'refund_pending', refundId, refundedUsd: order.total_usd });
    return;
  }

  db.prepare("UPDATE orders SET status = 'refunded', refund_reason = ? WHERE id = ?").run(
    reason || 'Customer requested anytime refund before redemption',
    id
  );
  logAudit(req.user!.sub, req.user!.role, 'ORDER_REFUNDED', 'order', id, { amount: order.total_usd, refundId });
  res.json({ status: 'refunded', refundId, refundedUsd: order.total_usd });
});

// Signed Stripe Webhook (verifies HMAC-SHA256 Stripe-Signature before settling pending_payment orders)
commerceRouter.post('/webhooks/stripe', (req, res) => {
  const sigHeader = req.header('Stripe-Signature');
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const rawBody = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});
  if (!verifyStripeWebhookSignature(rawBody, sigHeader, webhookSecret)) {
    res.status(401).json({ error: 'Invalid Stripe webhook signature' });
    return;
  }
  const event = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body) as {
    type?: string;
    data?: { object?: { id?: string; amount_received?: number; currency?: string } };
  };
  const intentId = event.data?.object?.id;
  if (event.type === 'payment_intent.succeeded' && intentId) {
    const ord = db.prepare('SELECT * FROM orders WHERE payment_intent_id = ?').get(intentId) as
      | { id: string; user_id: string; business_id: string; voucher_id: string | null; order_type: string; quantity: number; total_usd: number; platform_fee_usd: number; status: string; referred_by_creator_id: string | null }
      | undefined;
    if (ord && ord.status === 'pending_payment') {
      const expectedCents = Math.max(50, Math.round(ord.total_usd * 100));
      if (Number(event.data?.object?.amount_received || 0) >= expectedCents) {
        const nextStatus = ord.order_type === 'instant_pay' ? 'redeemed' : 'paid';
        db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(nextStatus, ord.id);
        if (ord.order_type === 'voucher' && ord.voucher_id) {
          db.prepare('UPDATE vouchers SET stock = stock - ?, sold_count = sold_count + ? WHERE id = ?').run(ord.quantity, ord.quantity, ord.voucher_id);
        }
        if (ord.referred_by_creator_id) {
          const payout = Number((ord.total_usd * 0.05).toFixed(2));
          const net = Number(Math.max(0, ord.platform_fee_usd - payout).toFixed(2));
          db.prepare(
            `INSERT INTO creator_earnings (id, creator_id, order_id, business_id, source_type, gross_order_usd, creator_payout_usd, platform_net_usd, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'settled')`
          ).run(generateId('ce'), ord.referred_by_creator_id, ord.id, ord.business_id, `affiliate_${ord.order_type}`, ord.total_usd, payout, net);
        }
        logAudit(ord.user_id, 'consumer', 'ORDER_WEBHOOK_SETTLED', 'order', ord.id, { intentId });
      }
    }
  } else if (event.type === 'charge.refunded' && intentId) {
    db.prepare("UPDATE orders SET status = 'refunded' WHERE payment_intent_id = ? AND status = 'paid'").run(intentId);
  }
  res.json({ received: true });
});

// File a dispute
commerceRouter.post('/disputes', requireAuth, (req: AuthRequest, res) => {
  const { businessId, orderId, category, description } = req.body as {
    businessId?: string;
    orderId?: string;
    category?: string;
    description?: string;
  };
  if (!businessId || !description) {
    res.status(400).json({ error: 'businessId and description are required' });
    return;
  }
  const id = generateId('dsp');
  db.prepare(
    'INSERT INTO disputes (id, user_id, business_id, order_id, category, description) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(id, req.user!.sub, businessId, orderId || null, category || 'service_quality', description.trim());
  logAudit(req.user!.sub, req.user!.role, 'DISPUTE_OPENED', 'dispute', id, { businessId });
  res.status(201).json({ id, status: 'open' });
});

// Integration Status (Stripe / Gemini AI / Translation)
commerceRouter.get('/integrations/status', (_req, res) => {
  res.json(getIntegrationsStatus());
});

// Create Stripe / Sandbox Payment Intent
commerceRouter.post('/payments/intent', requireAuth, async (req: AuthRequest, res) => {
  const { amountUsd, currency, description, businessId } = req.body as {
    amountUsd?: number;
    currency?: string;
    description?: string;
    businessId?: string;
  };
  if (!amountUsd || amountUsd <= 0) {
    res.status(400).json({ error: 'Valid amountUsd required' });
    return;
  }
  const intent = await createPaymentIntent({
    amountUsd,
    currency,
    description: description || 'ORBIS Local Services Order',
    metadata: { userId: req.user!.sub, ...(businessId ? { businessId } : {}) },
  });
  res.status(201).json(intent);
});

// City Check-In Passport & Explorer Badges (打卡)
commerceRouter.post('/checkins', requireAuth, (req: AuthRequest, res) => {
  const { businessId, note } = req.body as { businessId?: string; note?: string };
  if (!businessId) {
    res.status(400).json({ error: 'businessId is required' });
    return;
  }
  const biz = db
    .prepare('SELECT b.id, b.name, b.city_id, ci.name as city_name FROM businesses b JOIN cities ci ON b.city_id = ci.id WHERE b.id = ?')
    .get(businessId) as { id: string; name: string; city_id: string; city_name: string } | undefined;
  if (!biz) {
    res.status(404).json({ error: 'Business not found' });
    return;
  }
  const id = generateId('chk');
  db.prepare('INSERT INTO checkins (id, user_id, business_id, city_id, note) VALUES (?, ?, ?, ?, ?)').run(
    id,
    req.user!.sub,
    businessId,
    biz.city_id,
    (note || '').trim()
  );
  db.prepare('UPDATE users SET reputation_points = reputation_points + 25 WHERE id = ?').run(req.user!.sub);
  const cityCount = (
    db.prepare('SELECT COUNT(DISTINCT business_id) as c FROM checkins WHERE user_id = ? AND city_id = ?').get(req.user!.sub, biz.city_id) as { c: number }
  ).c;
  const badgeEarned = cityCount >= 3 ? `${biz.city_name} Master Explorer` : `${biz.city_name} Stamp #${cityCount}`;
  logAudit(req.user!.sub, req.user!.role, 'PLACE_CHECKIN', 'checkin', id, { businessId, cityId: biz.city_id });
  res.status(201).json({ id, cityName: biz.city_name, cityStamps: cityCount, badgeEarned, pointsAwarded: 25 });
});

commerceRouter.get('/checkins/my', requireAuth, (req: AuthRequest, res) => {
  const checkins = db
    .prepare(
      `SELECT ck.*, b.name as business_name, b.slug as business_slug, b.cover_image, ci.name as city_name, c.name as category_name
       FROM checkins ck
       JOIN businesses b ON ck.business_id = b.id
       JOIN cities ci ON ck.city_id = ci.id
       JOIN categories c ON b.category_id = c.id
       WHERE ck.user_id = ?
       ORDER BY ck.created_at DESC LIMIT 40`
    )
    .all(req.user!.sub);
  const cityBadges = db
    .prepare(
      `SELECT ci.id as city_id, ci.name as city_name, ci.country_code, COUNT(DISTINCT ck.business_id) as venues_visited
       FROM checkins ck JOIN cities ci ON ck.city_id = ci.id
       WHERE ck.user_id = ?
       GROUP BY ci.id ORDER BY venues_visited DESC`
    )
    .all(req.user!.sub);
  res.json({ checkins, cityBadges });
});

// Real-Time Customer <-> Merchant Direct Chat (私信)
commerceRouter.get('/messages/:businessId', requireAuth, (req: AuthRequest, res) => {
  const businessId = String(req.params.businessId);
  const messages = db
    .prepare(
      `SELECT m.*, u.name as sender_name, u.avatar as sender_avatar
       FROM direct_messages m JOIN users u ON m.sender_id = u.id
       WHERE m.business_id = ? AND m.customer_id = ?
       ORDER BY m.created_at ASC LIMIT 60`
    )
    .all(businessId, req.user!.sub);
  res.json({ messages });
});

commerceRouter.post('/messages/:businessId', requireAuth, (req: AuthRequest, res) => {
  const businessId = String(req.params.businessId);
  const { body } = req.body as { body?: string };
  if (!body || !body.trim()) {
    res.status(400).json({ error: 'Message body cannot be empty' });
    return;
  }
  const biz = db.prepare('SELECT id, name, owner_id FROM businesses WHERE id = ?').get(businessId) as
    | { id: string; name: string; owner_id: string }
    | undefined;
  if (!biz) {
    res.status(404).json({ error: 'Business not found' });
    return;
  }
  const id = generateId('msg');
  db.prepare(
    `INSERT INTO direct_messages (id, business_id, customer_id, sender_id, sender_role, body)
     VALUES (?, ?, ?, ?, 'customer', ?)`
  ).run(id, businessId, req.user!.sub, req.user!.sub, body.trim());
  db.prepare(
    `INSERT INTO notifications (id, user_id, type, title, message, link)
     VALUES (?, ?, 'chat', ?, ?, '/merchant')`
  ).run(generateId('ntf'), biz.owner_id, `New Customer Message · ${biz.name}`, body.trim().slice(0, 100));
  res.status(201).json({ id, body: body.trim(), senderRole: 'customer' });
});
