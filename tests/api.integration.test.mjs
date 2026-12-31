import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const API_PORT = 4199;
const BASE = `http://127.0.0.1:${API_PORT}/api`;

let serverProc;
let testDbPath;
let sharedConsumerToken = '';

async function waitForHealth() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`${BASE}/health`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('API server failed to start within timeout');
}

async function req(urlPath, opts = {}) {
  const res = await fetch(`${BASE}${urlPath}`, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

test.before(async () => {
  const apiDir = path.resolve(process.cwd(), 'apps/api');
  testDbPath = path.join(apiDir, 'data', `orbis.test.${Date.now()}.sqlite`);
  serverProc = spawn('node', ['dist/server.js'], {
    cwd: apiDir,
    env: {
      ...process.env,
      PORT: String(API_PORT),
      DATABASE_PATH: testDbPath,
      NODE_ENV: 'development',
    },
    stdio: 'pipe',
  });
  await waitForHealth();
});

test.after(() => {
  if (serverProc) serverProc.kill('SIGTERM');
  for (const suffix of ['', '-wal', '-shm']) {
    try {
      if (testDbPath && fs.existsSync(`${testDbPath}${suffix}`)) fs.unlinkSync(`${testDbPath}${suffix}`);
    } catch {
      // ignore cleanup race
    }
  }
});

test('1. Health & Global Bootstrap (16+ Verticals, 8 Cities, 10 Languages incl. RTL)', async () => {
  const health = await req('/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.status, 'ok');

  const boot = await req('/meta/bootstrap');
  assert.equal(boot.status, 200);
  assert.ok(boot.data.categories.length >= 16, 'Expected at least 16 industry verticals');
  assert.ok(boot.data.cities.length >= 8, 'Expected at least 8 global cities');
  assert.ok(boot.data.languages.length >= 10, 'Expected at least 10 languages');
  const ar = boot.data.languages.find((l) => l.code === 'ar');
  assert.equal(ar.is_rtl, 1, 'Arabic must be configured as RTL');
});

test('2. Omni-Search, Vertical Filtering & Transparent Sponsored Separation', async () => {
  const res = await req('/businesses?categorySlug=spa');
  assert.equal(res.status, 200);
  assert.ok(res.data.items.length >= 1);
  assert.equal(res.data.items[0].category_slug, 'spa');
  assert.equal(res.data.items[0].is_sponsored, false);
  if (res.data.sponsored.length > 0) {
    assert.equal(res.data.sponsored[0].is_sponsored, true);
    assert.equal(res.data.sponsored[0].ad_label, 'Sponsored');
  }
});

test('3. Authentication, RBAC Security & Booking/Voucher/Refund Lifecycle', async () => {
  // Unauthenticated access to admin must be rejected with 401
  const unauthAdmin = await req('/admin/dashboard');
  assert.equal(unauthAdmin.status, 401);

  // Consumer login
  const consumerLogin = await req('/auth/demo-login', {
    method: 'POST',
    body: JSON.stringify({ role: 'consumer' }),
  });
  assert.equal(consumerLogin.status, 200);
  const consumerToken = consumerLogin.data.token;
  sharedConsumerToken = consumerToken;

  // Consumer must be forbidden (403) from Admin Dashboard
  const forbiddenAdmin = await req('/admin/dashboard', {
    headers: { Authorization: `Bearer ${consumerToken}` },
  });
  assert.equal(forbiddenAdmin.status, 403);

  // Create Booking
  const bk = await req('/commerce/bookings', {
    method: 'POST',
    headers: { Authorization: `Bearer ${consumerToken}` },
    body: JSON.stringify({
      businessId: 'biz_sen_spa',
      bookingDate: '2027-01-15',
      bookingTime: '16:00',
      partySize: 2,
      notes: 'Integration test booking',
    }),
  });
  assert.equal(bk.status, 201);
  assert.ok(bk.data.confirmationCode.startsWith('ORB-BK-'));

  // Server MUST reject past booking dates (400)
  const pastBk = await req('/commerce/bookings', {
    method: 'POST',
    headers: { Authorization: `Bearer ${consumerToken}` },
    body: JSON.stringify({
      businessId: 'biz_shoreditch_atelier',
      bookingDate: '2020-01-01',
      bookingTime: '14:00',
      partySize: 2,
    }),
  });
  assert.equal(pastBk.status, 400);

  // Purchase Voucher -> Anytime Refund
  const ord = await req('/commerce/orders', {
    method: 'POST',
    headers: { Authorization: `Bearer ${consumerToken}` },
    body: JSON.stringify({
      businessId: 'biz_sen_spa',
      voucherId: 'vch_biz_sen_spa_1',
      orderType: 'voucher',
      quantity: 1,
    }),
  });
  assert.equal(ord.status, 201);
  assert.ok(ord.data.redemptionCode.startsWith('ORB-'));

  const ref = await req(`/commerce/orders/${ord.data.id}/refund`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${consumerToken}` },
    body: JSON.stringify({ reason: 'Automated test refund' }),
  });
  assert.equal(ref.status, 200);
  assert.equal(ref.data.status, 'refunded');

  // Remote Queue Ticket
  const q = await req('/commerce/queue', {
    method: 'POST',
    headers: { Authorization: `Bearer ${consumerToken}` },
    body: JSON.stringify({ businessId: 'biz_saigon_hearth', partySize: 4 }),
  });
  assert.equal(q.status, 201);
  assert.ok(q.data.ticketNumber);
});

test('4. AI Anti-Fraud Review Detection, AI Concierge & Real Translation Engine', async () => {
  const consumerLogin = await req('/auth/demo-login', {
    method: 'POST',
    body: JSON.stringify({ role: 'consumer' }),
  });
  const token = consumerLogin.data.token;

  // Submit obvious spam review -> MUST be auto-flagged by AI Anti-Fraud
  const spamRev = await req('/businesses/biz_sen_spa/reviews', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      overallRating: 5,
      content: 'GUARANTEED #1 DM FOR PROMO https://spam.example.com whatsapp me +84999888777 free voucher click',
    }),
  });
  assert.equal(spamRev.status, 201);
  assert.equal(spamRev.data.moderationStatus, 'flagged');
  assert.ok(spamRev.data.fraudAssessment.fraudScore >= 55);

  // Aura AI Concierge natural language search
  const aura = await req('/meta/ai/concierge', {
    method: 'POST',
    body: JSON.stringify({ query: 'Find a luxury ryokan hotel with onsen in Tokyo', targetLang: 'en' }),
  });
  assert.equal(aura.status, 200);
  assert.ok(aura.data.recommendations.length > 0);
  assert.equal(aura.data.recommendations[0].business.id, 'biz_kurokawa_tokyo');

  // Real Translation API
  const tr = await req('/meta/translate', {
    method: 'POST',
    body: JSON.stringify({ text: 'Không gian sạch sẽ và dịch vụ tuyệt vời', targetLang: 'en' }),
  });
  assert.equal(tr.status, 200);
  assert.equal(tr.data.sourceLang, 'vi');
  assert.ok(tr.data.translatedText.length > 0);
});

test('5. Merchant Portal & Admin Dynamic Vertical Expansion (Zero Rebuild)', async () => {
  const merchantLogin = await req('/auth/demo-login', {
    method: 'POST',
    body: JSON.stringify({ role: 'merchant' }),
  });
  const mToken = merchantLogin.data.token;

  const mOverview = await req('/merchant/overview', {
    headers: { Authorization: `Bearer ${mToken}` },
  });
  assert.equal(mOverview.status, 200);
  assert.ok(mOverview.data.businesses.length >= 1);

  // Admin creates a brand-new vertical dynamically
  const adminLogin = await req('/auth/demo-login', {
    method: 'POST',
    body: JSON.stringify({ role: 'admin' }),
  });
  const aToken = adminLogin.data.token;

  const newCat = await req('/admin/categories', {
    method: 'POST',
    headers: { Authorization: `Bearer ${aToken}` },
    body: JSON.stringify({
      name: 'Legal & Notary Services',
      slug: `legal-notary-${Date.now()}`,
      bookingFlow: 'consultation_lead',
      ratingDimensions: ['Expertise', 'Clarity', 'Speed'],
      filters: ['Certified Notary', 'Multilingual', 'Same-Day'],
    }),
  });
  assert.equal(newCat.status, 201);
  assert.equal(newCat.data.schema_config.ratingDimensions.length, 3);

  // Verify new vertical immediately appears in public bootstrap
  const bootAfter = await req('/meta/bootstrap');
  assert.ok(bootAfter.data.categories.some((c) => c.id === newCat.data.id));
});

test('6. Full Cross-Role Data Sync Chains (Consumer ↔ Merchant ↔ Admin ↔ Notifications)', async () => {
  const cLogin = await req('/auth/demo-login', { method: 'POST', body: JSON.stringify({ role: 'consumer' }) });
  const mLogin = await req('/auth/demo-login', { method: 'POST', body: JSON.stringify({ role: 'merchant' }) });
  const aLogin = await req('/auth/demo-login', { method: 'POST', body: JSON.stringify({ role: 'admin' }) });
  const cAuth = { Authorization: `Bearer ${cLogin.data.token}` };
  const mAuth = { Authorization: `Bearer ${mLogin.data.token}` };
  const aAuth = { Authorization: `Bearer ${aLogin.data.token}` };

  // Chain A: Consumer buys voucher -> Merchant redeems exact QR -> Consumer sees redeemed & notification -> refund blocked
  const buy = await req('/commerce/orders', {
    method: 'POST',
    headers: cAuth,
    body: JSON.stringify({ businessId: 'biz_sen_spa', voucherId: 'vch_biz_sen_spa_1', orderType: 'voucher', quantity: 1 }),
  });
  assert.equal(buy.status, 201);
  const qrCode = buy.data.redemptionCode;

  const redeem = await req('/merchant/redeem', {
    method: 'POST',
    headers: mAuth,
    body: JSON.stringify({ redemptionCode: qrCode }),
  });
  assert.equal(redeem.status, 200);
  assert.equal(redeem.data.status, 'redeemed');

  const blockedRefund = await req(`/commerce/orders/${buy.data.id}/refund`, {
    method: 'POST',
    headers: cAuth,
    body: JSON.stringify({ reason: 'Try refund after redeem' }),
  });
  assert.equal(blockedRefund.status, 400);

  // Chain B: Consumer books -> Merchant marks completed -> Consumer sees completed + notification
  const bk = await req('/commerce/bookings', {
    method: 'POST',
    headers: cAuth,
    body: JSON.stringify({ businessId: 'biz_sen_spa', bookingDate: '2026-12-31', bookingTime: '11:00', partySize: 1 }),
  });
  assert.equal(bk.status, 201);

  const bkUpd = await req(`/merchant/bookings/${bk.data.id}/status`, {
    method: 'PATCH',
    headers: mAuth,
    body: JSON.stringify({ status: 'completed' }),
  });
  assert.equal(bkUpd.status, 200);

  const cBookings = await req('/commerce/bookings/my', { headers: cAuth });
  const syncedBk = cBookings.data.bookings.find((b) => b.id === bk.data.id);
  assert.equal(syncedBk.status, 'completed');

  // Chain C: Consumer reviews -> Merchant replies -> Public POI page shows reply
  const rev = await req('/businesses/biz_sen_spa/reviews', {
    method: 'POST',
    headers: cAuth,
    body: JSON.stringify({ overallRating: 5, content: 'Cross-chain verified spa visit — spotless cedar sauna and attentive therapist!' }),
  });
  assert.equal(rev.status, 201);
  assert.equal(rev.data.isVerifiedVisit, true);

  const reply = await req(`/merchant/reviews/${rev.data.id}/reply`, {
    method: 'POST',
    headers: mAuth,
    body: JSON.stringify({ reply: 'Thank you so much for visiting Sen Botanical Sanctuary!' }),
  });
  assert.equal(reply.status, 200);

  const poiDetail = await req('/businesses/biz_sen_spa');
  const syncedRev = poiDetail.data.reviews.find((r) => r.id === rev.data.id);
  assert.equal(syncedRev.merchant_reply, 'Thank you so much for visiting Sen Botanical Sanctuary!');

  // Chain D: Merchant adds Branch & Service -> immediately visible on Public POI page
  const newBranch = await req('/merchant/businesses/biz_sen_spa/branches', {
    method: 'POST',
    headers: mAuth,
    body: JSON.stringify({ branchName: 'Thao Dien Garden Annex', address: '12 Xuan Thuy, Thu Duc', openingHours: '09:00 - 22:00' }),
  });
  assert.equal(newBranch.status, 201);
  const poiAfterBranch = await req('/businesses/biz_sen_spa');
  assert.ok(poiAfterBranch.data.branches.some((b) => b.id === newBranch.data.id));

  // Chain E: Consumer files Dispute -> Admin sees & resolves -> Consumer receives notification
  const dsp = await req('/commerce/disputes', {
    method: 'POST',
    headers: cAuth,
    body: JSON.stringify({ businessId: 'biz_sen_spa', orderId: buy.data.id, description: 'Cross-flow dispute check' }),
  });
  assert.equal(dsp.status, 201);

  const resolve = await req(`/admin/disputes/${dsp.data.id}`, {
    method: 'PATCH',
    headers: aAuth,
    body: JSON.stringify({ status: 'resolved', resolutionNote: 'Resolved cross-flow dispute with voucher credit.' }),
  });
  assert.equal(resolve.status, 200);

  const cMe = await req('/auth/me', { headers: cAuth });
  assert.ok(cMe.data.notifications.some((n) => n.title.includes('Voucher Redeemed')));
  assert.ok(cMe.data.notifications.some((n) => n.title.includes('Booking COMPLETED')));
  assert.ok(cMe.data.notifications.some((n) => n.title.includes('Merchant Replied')));
  assert.ok(cMe.data.notifications.some((n) => n.title.includes('Dispute Resolved')));
});

test('7. 4-Tier Company RBAC Hierarchy Enforcement (L1 Super Admin -> L4 Support Staff)', async () => {
  const l1 = await req('/auth/demo-login', { method: 'POST', body: JSON.stringify({ role: 'super_admin' }) });
  const l2 = await req('/auth/demo-login', { method: 'POST', body: JSON.stringify({ role: 'ops_director' }) });
  const l3 = await req('/auth/demo-login', { method: 'POST', body: JSON.stringify({ role: 'trust_manager' }) });
  const l4 = await req('/auth/demo-login', { method: 'POST', body: JSON.stringify({ role: 'support_staff' }) });

  const h1 = { Authorization: `Bearer ${l1.data.token}` };
  const h2 = { Authorization: `Bearer ${l2.data.token}` };
  const h3 = { Authorization: `Bearer ${l3.data.token}` };
  const h4 = { Authorization: `Bearer ${l4.data.token}` };

  // L4 Support Staff: CAN open dashboard, CANNOT see finance/auditLogs/users, gets 403 on Ads & Verticals & Verify Merchant
  const d4 = await req('/admin/dashboard', { headers: h4 });
  assert.equal(d4.status, 200);
  assert.equal(d4.data.rbac.currentTier.level, 4);
  assert.equal(d4.data.metrics.totalGmvUsd, null);
  assert.equal(d4.data.transactions.length, 0);
  assert.equal(d4.data.auditLogs.length, 0);

  const l4Ad = await req('/admin/ads/ad_1', { method: 'PATCH', headers: h4, body: JSON.stringify({ status: 'paused' }) });
  assert.equal(l4Ad.status, 403);
  const l4Verify = await req('/admin/businesses/biz_sen_spa', { method: 'PATCH', headers: h4, body: JSON.stringify({ verificationStatus: 'verified' }) });
  assert.equal(l4Verify.status, 403);

  // L3 Trust Manager: CAN verify merchant, gets 403 on Award Ranking, Ads, Finance & Vertical creation
  const d3 = await req('/admin/dashboard', { headers: h3 });
  assert.equal(d3.data.rbac.currentTier.level, 3);
  assert.equal(d3.data.metrics.totalGmvUsd, null);
  const l3Verify = await req('/admin/businesses/biz_sen_spa', { method: 'PATCH', headers: h3, body: JSON.stringify({ verificationStatus: 'verified' }) });
  assert.equal(l3Verify.status, 200);
  const l3Award = await req('/admin/businesses/biz_sen_spa', { method: 'PATCH', headers: h3, body: JSON.stringify({ rankingBadges: ['Orbis Must-Visit 2026'] }) });
  assert.equal(l3Award.status, 403);
  const l3Ad = await req('/admin/ads/ad_1', { method: 'PATCH', headers: h3, body: JSON.stringify({ status: 'paused' }) });
  assert.equal(l3Ad.status, 403);

  // L2 Ops & Finance Director: CAN see Finance/Transactions & manage Ads & Award Rankings, gets 403 on Verticals, Staff Onboarding & Audit Logs
  const d2 = await req('/admin/dashboard', { headers: h2 });
  assert.equal(d2.data.rbac.currentTier.level, 2);
  assert.ok(d2.data.metrics.totalGmvUsd !== null);
  assert.equal(d2.data.auditLogs.length, 0);
  const l2Ad = await req('/admin/ads/ad_1', { method: 'PATCH', headers: h2, body: JSON.stringify({ status: 'paused' }) });
  assert.equal(l2Ad.status, 200);
  const l2Cat = await req('/admin/categories', { method: 'POST', headers: h2, body: JSON.stringify({ name: 'Blocked Cat', slug: 'blocked-cat' }) });
  assert.equal(l2Cat.status, 403);
  const l2Staff = await req('/admin/staff', { method: 'POST', headers: h2, body: JSON.stringify({ name: 'Test', email: 'blocked@orbis.app', role: 'support_staff' }) });
  assert.equal(l2Staff.status, 403);

  // L1 Super Admin: FULL access including creating new Tier 1–4 company staff & viewing Audit Logs
  const d1 = await req('/admin/dashboard', { headers: h1 });
  assert.equal(d1.data.rbac.currentTier.level, 1);
  assert.ok(d1.data.auditLogs.length > 0);
  const l1Staff = await req('/admin/staff', {
    method: 'POST',
    headers: h1,
    body: JSON.stringify({ name: 'Minh Tâm (L3)', email: `staff_${Date.now()}@orbis.app`, role: 'trust_manager' }),
  });
  assert.equal(l1Staff.status, 201);
  assert.equal(l1Staff.data.tierLevel, 3);
});

test('8. Full 6-Stream Monetization Engine (Orbis Plus + Merchant SaaS + CPL Leads + Creator Affiliate)', async () => {
  const cLogin = await req('/auth/demo-login', { method: 'POST', body: JSON.stringify({ role: 'consumer' }) });
  const crLogin = await req('/auth/demo-login', { method: 'POST', body: JSON.stringify({ role: 'creator' }) });
  const mLogin = await req('/auth/demo-login', { method: 'POST', body: JSON.stringify({ role: 'merchant' }) });
  const aLogin = await req('/auth/demo-login', { method: 'POST', body: JSON.stringify({ role: 'super_admin' }) });
  const cAuth = { Authorization: `Bearer ${cLogin.data.token}` };
  const crAuth = { Authorization: `Bearer ${crLogin.data.token}` };
  const mAuth = { Authorization: `Bearer ${mLogin.data.token}` };
  const aAuth = { Authorization: `Bearer ${aLogin.data.token}` };

  // 1. Consumer upgrades to Orbis Plus ($7.99/mo) -> gets +5% extra Instant Pay savings & VIP Queue
  const plus = await req('/commerce/plus/subscribe', { method: 'POST', headers: cAuth });
  assert.equal(plus.status, 201);
  assert.equal(plus.data.monthlyPriceUsd, 7.99);

  // 2. Consumer books Healthcare (high-ticket vertical) -> auto-bills $18 CPL Lead
  const cplBk = await req('/commerce/bookings', {
    method: 'POST',
    headers: cAuth,
    body: JSON.stringify({ businessId: 'biz_lumina_clinic', bookingDate: '2027-01-15', bookingTime: '10:00', partySize: 1 }),
  });
  assert.equal(cplBk.status, 201);
  assert.equal(cplBk.data.cplLeadFeeUsd, 18);

  // 3. Consumer buys via Creator referral (?ref=usr_creator1) -> stacks Orbis Plus +5% AND pays 5% Affiliate to Creator!
  const affOrder = await req('/commerce/orders', {
    method: 'POST',
    headers: cAuth,
    body: JSON.stringify({
      businessId: 'biz_sen_spa',
      orderType: 'instant_pay',
      billAmountUsd: 100,
      referredByCreatorId: 'usr_creator1',
    }),
  });
  assert.equal(affOrder.status, 201);
  assert.equal(affOrder.data.plusDiscountApplied, true);
  // 8% merchant + 5% Plus = 13% off -> $87 paid; 5% affiliate = $4.35
  assert.equal(affOrder.data.totalUsd, 87);
  assert.equal(affOrder.data.creatorPayoutUsd, 4.35);

  const studio = await req('/community/creator-studio', { headers: crAuth });
  assert.equal(studio.status, 200);
  assert.ok(studio.data.totals.totalEarnedUsd >= 4.35);

  // 4. Merchant upgrades SaaS plan to Enterprise ($149/mo)
  const planUp = await req('/merchant/businesses/biz_lumina_clinic/plan', {
    method: 'POST',
    headers: mAuth,
    body: JSON.stringify({ planCode: 'enterprise' }),
  });
  assert.equal(planUp.status, 200);
  assert.equal(planUp.data.monthlyPriceUsd, 149);

  // 5. Admin Finance Dashboard reflects all 5 platform revenue streams accurately
  const dash = await req('/admin/dashboard', { headers: aAuth });
  assert.equal(dash.status, 200);
  assert.ok(dash.data.metrics.saasRevenueUsd >= 149 + 7.99);
  assert.ok(dash.data.metrics.cplRevenueUsd >= 18);
  assert.ok(dash.data.metrics.creatorAffiliatePayoutUsd >= 4.35);
});

test('9. Check-In Passport, Direct Chat, Stripe Adapter & Super Admin Merchant Access', async () => {
  const cLogin = await req('/auth/demo-login', { method: 'POST', body: JSON.stringify({ role: 'consumer' }) });
  const aLogin = await req('/auth/demo-login', { method: 'POST', body: JSON.stringify({ role: 'super_admin' }) });
  const cAuth = { Authorization: `Bearer ${cLogin.data.token}` };
  const aAuth = { Authorization: `Bearer ${aLogin.data.token}` };

  // Super Admin MUST now access Merchant Overview & Workspace seamlessly (no 403/404!)
  const mOv = await req('/merchant/overview', { headers: aAuth });
  assert.equal(mOv.status, 200);
  assert.ok(mOv.data.businesses.length >= 10);

  // Check-In Passport & City Stamps
  const chk = await req('/commerce/checkins', {
    method: 'POST',
    headers: cAuth,
    body: JSON.stringify({ businessId: 'biz_sen_spa' }),
  });
  assert.equal(chk.status, 201);
  assert.ok(chk.data.badgeEarned.includes('Ho Chi Minh City'));

  // Direct Customer <-> Merchant Chat
  const msg = await req('/commerce/messages/biz_sen_spa', {
    method: 'POST',
    headers: cAuth,
    body: JSON.stringify({ body: 'Do you have a couples suite at 5pm today?' }),
  });
  assert.equal(msg.status, 201);

  const mReply = await req('/merchant/businesses/biz_sen_spa/messages/reply', {
    method: 'POST',
    headers: aAuth,
    body: JSON.stringify({ customerId: cLogin.data.user.id, body: 'Yes! Suite 3 is available at 5pm.' }),
  });
  assert.equal(mReply.status, 201);

  const thread = await req('/commerce/messages/biz_sen_spa', { headers: cAuth });
  assert.equal(thread.status, 200);
  assert.equal(thread.data.messages.length, 2);

  // Stripe / PaymentIntent & Integration Status
  const pi = await req('/commerce/payments/intent', {
    method: 'POST',
    headers: cAuth,
    body: JSON.stringify({ amountUsd: 49, currency: 'usd', description: 'Orbis Business Pro' }),
  });
  assert.equal(pi.status, 201);
  assert.ok(pi.data.intentId.startsWith('pi_'));
});

test('10. Production Readiness, Live Hot DB Backup & GDPR Export/Delete Compliance', async () => {
  const adminLogin = await req('/auth/demo-login', {
    method: 'POST',
    body: JSON.stringify({ role: 'super_admin' }),
  });
  const aAuth = { Authorization: `Bearer ${adminLogin.data.token}` };

  // L1 System Health & Production Readiness Checklist
  const health = await req('/admin/system/health', { headers: aAuth });
  assert.equal(health.status, 200);
  assert.ok(Array.isArray(health.data.readiness.checks));
  assert.ok(health.data.readiness.checks.length >= 5);

  // L1 Live Hot SQLite Backup Snapshot (VACUUM INTO)
  const snap = await req('/admin/system/backup', { method: 'POST', headers: aAuth });
  assert.equal(snap.status, 201);
  assert.ok(snap.data.backup.filename.endsWith('.sqlite'));
  assert.ok(snap.data.backup.sizeKb > 0);

  // Register a real consumer -> Export GDPR Data -> Self-Delete Account (App Store 5.1.1v)
  const email = `gdpr_${Date.now()}@orbis-test.com`;
  const reg = await req('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, password: 'StrongPassword123!', name: 'GDPR Tester', role: 'consumer' }),
  });
  assert.equal(reg.status, 201);
  const uAuth = { Authorization: `Bearer ${reg.data.token}` };

  const exp = await req('/auth/export-data', { headers: uAuth });
  assert.equal(exp.status, 200);
  assert.equal(exp.data.profile.email, email);

  const del = await req('/auth/account', { method: 'DELETE', headers: uAuth });
  assert.equal(del.status, 200);
  assert.equal(del.data.deleted, true);

  // Deleted account can no longer access authenticated endpoints
  const afterDel = await req('/auth/me', { headers: uAuth });
  assert.equal(afterDel.status, 403);
});

test('11. Admin AI Executive & Accounting Copilot + Accounting CSV Export + L4 Finance Isolation', async () => {
  const l1 = await req('/auth/demo-login', { method: 'POST', body: JSON.stringify({ role: 'super_admin' }) });
  const l4 = await req('/auth/demo-login', { method: 'POST', body: JSON.stringify({ role: 'support_staff' }) });
  const l1Auth = { Authorization: `Bearer ${l1.data.token}` };
  const l4Auth = { Authorization: `Bearer ${l4.data.token}` };

  // L1 asks AI Accountant about live revenue & merchant payables
  const accAi = await req('/admin/ai/assistant', {
    method: 'POST',
    headers: l1Auth,
    body: JSON.stringify({ question: 'Tổng hợp kế toán, doanh thu 5 dòng thu & công nợ phải trả đối tác?', lang: 'vi' }),
  });
  assert.equal(accAi.status, 200);
  assert.equal(accAi.data.topic, 'accounting_settlement');
  assert.ok(accAi.data.highlights.length >= 3);
  assert.ok(accAi.data.answer.includes('$'));

  // L1 asks daily executive work briefing
  const briefAi = await req('/admin/ai/assistant', {
    method: 'POST',
    headers: l1Auth,
    body: JSON.stringify({ question: 'Báo cáo nhanh tình hình công việc hôm nay?', lang: 'vi' }),
  });
  assert.equal(briefAi.status, 200);
  assert.equal(briefAi.data.topic, 'executive_brief');

  // L4 asking accounting question is strictly blocked by RBAC (no financial leakage via AI!)
  const l4AccAi = await req('/admin/ai/assistant', {
    method: 'POST',
    headers: l4Auth,
    body: JSON.stringify({ question: 'Tổng hợp doanh thu kế toán?', lang: 'vi' }),
  });
  assert.equal(l4AccAi.status, 200);
  assert.ok(!l4AccAi.data.answer.includes('$'));

  // L1 exports UTF-8 CSV accounting ledger; L4 gets 403
  const csvRes = await fetch(`${BASE}/admin/accounting/export.csv`, { headers: l1Auth });
  assert.equal(csvRes.status, 200);
  const csvText = await csvRes.text();
  assert.ok(csvText.includes('Gross GMV USD'));
  assert.ok(csvText.includes('Orbis Fee 8% USD'));

  const l4Csv = await fetch(`${BASE}/admin/accounting/export.csv`, { headers: l4Auth });
  assert.equal(l4Csv.status, 403);
});

test('12. 10-Language i18n Key Parity, Aura JA/KO Intent, Spa Search Scoping & Menu Translate', async () => {
  const fs = await import('node:fs');
  const i18nSrc = fs.readFileSync(new URL('../apps/web/src/i18n/translations.ts', import.meta.url), 'utf8');
  const langs = ['en', 'vi', 'zh', 'ja', 'ko', 'ar', 'fr', 'es', 'de', 'th'];
  for (const code of langs) {
    assert.ok(i18nSrc.includes(`\n  ${code}: {`), `Missing UI_TRANSLATIONS block for ${code}`);
    assert.ok(i18nSrc.includes(`authSignIn:`), `Missing authSignIn key`);
    assert.ok(i18nSrc.includes(`profileTitle:`), `Missing profileTitle key`);
  }

  // Aura JA & KO must return strictly Lumina (no 5 unrelated venues, no 제외했습니다)
  const jaAura = await fetch(`${BASE}/meta/ai/concierge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: 'ホーチミン市で外国人向けの歯科クリニックを探しています', targetLang: 'ja' }),
  }).then((r) => r.json());
  assert.equal(jaAura.extractedIntent.city, 'Ho Chi Minh City');
  assert.deepEqual(jaAura.extractedIntent.categories, ['healthcare']);
  assert.equal(jaAura.recommendations.length, 1);

  const koAura = await fetch(`${BASE}/meta/ai/concierge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: '호찌민시에서 외국인을 위한 국제 치과를 찾아주세요', targetLang: 'ko' }),
  }).then((r) => r.json());
  assert.equal(koAura.extractedIntent.city, 'Ho Chi Minh City');
  assert.deepEqual(koAura.extractedIntent.categories, ['healthcare']);
  assert.equal(koAura.recommendations.length, 1);
  assert.ok(!koAura.reply.includes('제외했습니다'));
  assert.ok(!koAura.reply.includes('자비를 베풀어'));

  // Search "spa" in HCMC excludes pets; "spa thú cưng" includes pets
  const spaRes = await fetch(`${BASE}/businesses?cityId=city_hcmc&q=spa`).then((r) => r.json());
  assert.ok(spaRes.items.every((b) => b.category_slug !== 'pets'));
  const petSpaRes = await fetch(`${BASE}/businesses?cityId=city_hcmc&q=${encodeURIComponent('spa thú cưng')}`).then((r) => r.json());
  assert.ok(petSpaRes.items.some((b) => b.category_slug === 'pets'));
});

test('13. Payment Failure Guard, Order/Booking Idempotency, Webhook Signature & Prod Security Guard', async () => {
  const login = await req('/auth/demo-login', {
    method: 'POST',
    body: JSON.stringify({ persona: 'consumer' }),
  });
  const token = login.data.token;

  // 1. Duplicate Idempotency-Key on POST /commerce/bookings must return same booking ID
  const bkKey = `idem_bk_${Date.now()}`;
  const bkBody = JSON.stringify({
    businessId: 'biz_saigon_hearth',
    bookingDate: '2027-06-15',
    bookingTime: '19:00',
    partySize: 2,
  });
  const bk1 = await req('/commerce/bookings', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Idempotency-Key': bkKey },
    body: bkBody,
  });
  const bk2 = await req('/commerce/bookings', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Idempotency-Key': bkKey },
    body: bkBody,
  });
  assert.equal(bk1.status, 201);
  assert.equal(bk2.status, 201);
  assert.equal(bk1.data.id, bk2.data.id);
  assert.equal(bk1.data.confirmationCode, bk2.data.confirmationCode);

  // 2. Duplicate Idempotency-Key on POST /commerce/orders must return same order ID
  const ordKey = `idem_ord_${Date.now()}`;
  const ordBody = JSON.stringify({
    businessId: 'biz_sen_spa',
    voucherId: 'vch_biz_sen_spa_1',
    orderType: 'voucher',
    quantity: 1,
  });
  const ord1 = await req('/commerce/orders', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Idempotency-Key': ordKey },
    body: ordBody,
  });
  const ord2 = await req('/commerce/orders', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Idempotency-Key': ordKey },
    body: ordBody,
  });
  assert.equal(ord1.status, 201);
  assert.equal(ord2.status, 201);
  assert.equal(ord1.data.id, ord2.data.id);

  // 3. Unverified / invalid paymentIntentId MUST fail (never falsely mark paid)
  const badPay = await req('/commerce/orders', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      businessId: 'biz_sen_spa',
      voucherId: 'vch_biz_sen_spa_1',
      orderType: 'voucher',
      quantity: 1,
      paymentIntentId: 'pi_fake_invalid_123',
    }),
  });
  assert.equal(badPay.status, 502);

  // 4. Signed webhook rejects missing/invalid signature with 401
  const badHook = await req('/commerce/webhooks/stripe', {
    method: 'POST',
    headers: { 'Stripe-Signature': 't=123,v1=bad' },
    body: JSON.stringify({ type: 'payment_intent.succeeded' }),
  });
  assert.equal(badHook.status, 401);

  // 5. Production server MUST refuse to boot with weak/missing JWT_SECRET
  const { spawnSync } = await import('node:child_process');
  const apiDir = path.resolve(process.cwd(), 'apps/api');
  const prodCheck = spawnSync('node', ['dist/server.js'], {
    cwd: apiDir,
    env: { ...process.env, NODE_ENV: 'production', JWT_SECRET: 'weak', PORT: '4299' },
    timeout: 4000,
    encoding: 'utf8',
  });
  assert.notEqual(prodCheck.status, 0);

  // 6. Concurrent POST /commerce/orders with same Idempotency-Key must only create 1 order (409 or same ID)
  const concKey = `idem_conc_${Date.now()}`;
  const concBody = JSON.stringify({
    businessId: 'biz_sen_spa',
    voucherId: 'vch_biz_sen_spa_1',
    orderType: 'voucher',
    quantity: 1,
  });
  const [c1, c2] = await Promise.all([
    req('/commerce/orders', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Idempotency-Key': concKey }, body: concBody }),
    req('/commerce/orders', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Idempotency-Key': concKey }, body: concBody }),
  ]);
  assert.ok(c1.status === 201 || c2.status === 201);
  if (c1.status === 201 && c2.status === 201) {
    assert.equal(c1.data.id, c2.data.id);
  } else {
    assert.ok(c1.status === 409 || c2.status === 409);
  }

  // 7. Same Idempotency-Key with DIFFERENT payload must be rejected (409)
  const diffPayload = await req('/commerce/orders', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Idempotency-Key': ordKey },
    body: JSON.stringify({
      businessId: 'biz_saigon_hearth',
      orderType: 'instant_pay',
      billAmountUsd: 50,
    }),
  });
  assert.equal(diffPayload.status, 409);

  // 8. Reusing another order's paymentIntentId OR another user's paymentIntentId MUST be blocked
  const reuseIntent = await req('/commerce/orders', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      businessId: 'biz_sen_spa',
      voucherId: 'vch_biz_sen_spa_1',
      orderType: 'voucher',
      quantity: 1,
      paymentIntentId: ord1.data.paymentIntentId,
    }),
  });
  assert.equal(reuseIntent.status, 409);

  const { signToken } = await import('../apps/api/dist/utils/security.js');
  const creatorToken = signToken({ sub: 'usr_creator1', role: 'creator', email: 'kenji@orbis.app' });
  const creatorIntent = await req('/commerce/payments/intent', {
    method: 'POST',
    headers: { Authorization: `Bearer ${creatorToken}` },
    body: JSON.stringify({ amountUsd: 35, businessId: 'biz_sen_spa' }),
  });
  assert.equal(creatorIntent.status, 201);

  const stealIntent = await req('/commerce/orders', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      businessId: 'biz_sen_spa',
      voucherId: 'vch_biz_sen_spa_1',
      orderType: 'voucher',
      quantity: 1,
      paymentIntentId: creatorIntent.data.intentId,
    }),
  });
  assert.equal(stealIntent.status, 403);
});

test('14. Vietnamese Search (nha khoa / khách sạn), Aura District/City Precision & Sen Service Duration Consistency', async () => {
  // 01a: "nha khoa" returns Lumina
  const dental = await req(`/businesses?q=${encodeURIComponent('nha khoa')}`);
  assert.equal(dental.status, 200);
  assert.ok(dental.data.items.some((b) => b.slug === 'lumina-international-medical-dental-hcmc'));

  // 01b: "khách sạn" returns Kurokawa and excludes shopping/pets
  const hotels = await req(`/businesses?q=${encodeURIComponent('khách sạn')}`);
  assert.equal(hotels.status, 200);
  assert.ok(hotels.data.items.some((b) => b.slug === 'kurokawa-aoyama-ryokan-onsen-tokyo'));
  assert.ok(!hotels.data.items.some((b) => b.category_slug === 'pets' || b.category_slug === 'shopping'));

  // 02: Aura Q1 Spa query must not mark Maison Béatrice (District 2 / beauty) as exactMatch or Spa vertical
  const auraQ1 = await req('/meta/ai/concierge', {
    method: 'POST',
    body: JSON.stringify({ query: 'Tìm spa ở Quận 1 TP.HCM dưới 1500000 VND', targetLang: 'vi' }),
  });
  assert.equal(auraQ1.status, 200);
  const maison = auraQ1.data.recommendations.find((r) => r.business.slug.includes('maison-beatrice'));
  if (maison) {
    assert.equal(maison.exactMatch, false);
    assert.ok(!maison.reasons.some((rs) => rs.includes('Đúng ngành nghề: Spa')));
  }

  // 03: Aura Hanoi Dental query must recognize Hà Nội (never Toàn cầu) and mark fallback as exactMatch: false
  const auraHanoi = await req('/meta/ai/concierge', {
    method: 'POST',
    body: JSON.stringify({ query: 'Tìm nha khoa ở Hà Nội dưới 500000 VND', targetLang: 'vi' }),
  });
  assert.equal(auraHanoi.status, 200);
  assert.equal(auraHanoi.data.extractedIntent.city, 'Hà Nội');
  assert.ok(auraHanoi.data.reply.includes('Hà Nội'));
  assert.ok(auraHanoi.data.recommendations.every((r) => r.exactMatch === false));

  // 05: Sen Botanical 120-min couples ritual must not contradict with "75-min"
  const sen = await req('/businesses/sen-botanical-sanctuary-spa-hcmc');
  assert.equal(sen.status, 200);
  const couples = sen.data.services.find((s) => (s.name || '').includes('Couples Thermal Sanctuary Ritual'));
  assert.ok(couples);
  assert.equal(couples.duration_min, 120);
  assert.ok(!couples.description.includes('75-min'));
});

test('15. ORB-01/02/03 Aura Multi-Currency (JPY / 万越南盾), No-Diacritic VN (duoi 100k), ISO Cert & Non-Existent Proper Name', async () => {
  // ORB-01a: Tokyo restaurants under 5000 JPY must NOT parse as $5,000 USD
  const jpy = await req('/meta/ai/concierge', {
    method: 'POST',
    body: JSON.stringify({ query: 'Find restaurants in Tokyo under 5000 JPY', targetLang: 'en' }),
  });
  assert.equal(jpy.status, 200);
  assert.ok(jpy.data.extractedIntent.budget.includes('JPY'));
  assert.ok(!jpy.data.extractedIntent.budget.includes('$5,000'));
  const ginza = jpy.data.recommendations.find((r) => r.business.slug.includes('ginza'));
  if (ginza) assert.equal(ginza.exactMatch, false);

  // ORB-01b: Chinese 150万越南盾 must parse as 1.500.000 VND (NOT $150)
  const wan = await req('/meta/ai/concierge', {
    method: 'POST',
    body: JSON.stringify({ query: '胡志明市第一郡的水疗，预算150万越南盾以内', targetLang: 'zh' }),
  });
  assert.equal(wan.status, 200);
  assert.ok(wan.data.extractedIntent.budget.includes('1.500.000 VND'));

  // ORB-02: No-diacritics VN "spa Q1 re duoi 100k" must parse 100.000 VND & not match Sen ($48)
  const noDiac = await req('/meta/ai/concierge', {
    method: 'POST',
    body: JSON.stringify({ query: 'spa Q1 re duoi 100k', targetLang: 'vi' }),
  });
  assert.equal(noDiac.status, 200);
  assert.ok(noDiac.data.extractedIntent.budget.includes('100.000 VND'));
  assert.ok(noDiac.data.recommendations.every((r) => r.exactMatch === false));

  // ORB-03a: Dental ISO 99999 must exclude pets & mark exactMatch: false
  const iso = await req('/meta/ai/concierge', {
    method: 'POST',
    body: JSON.stringify({ query: 'Tìm nha khoa Sài Gòn có chứng nhận ISO 99999', targetLang: 'vi' }),
  });
  assert.equal(iso.status, 200);
  assert.ok(!iso.data.recommendations.some((r) => r.business.category_slug === 'pets'));
  assert.ok(iso.data.recommendations.every((r) => r.exactMatch === false));

  // ORB-03b: Non-existent venue name "Sao Sao Không Tồn Tại 12345" must mark exactMatch: false
  const fakeName = await req('/meta/ai/concierge', {
    method: 'POST',
    body: JSON.stringify({ query: 'Tìm nhà hàng Sao Sao Không Tồn Tại 12345 ở TP.HCM', targetLang: 'vi' }),
  });
  assert.equal(fakeName.status, 200);
  assert.ok(fakeName.data.recommendations.every((r) => r.exactMatch === false));
});

test('16. ORB-10/11 Aura No-Diacritic Q1 1500k Parity & Education Level Matching (Tiểu học)', async () => {
  // ORB-10: "spa Q1 re duoi 1500k" must NOT treat "Q1 re duoi 1500k" as proper name -> Sen exactMatch === true
  const q1NoDiac = await req('/meta/ai/concierge', {
    method: 'POST',
    body: JSON.stringify({ query: 'spa Q1 re duoi 1500k', targetLang: 'vi' }),
  });
  assert.equal(q1NoDiac.status, 200);
  assert.ok(q1NoDiac.data.extractedIntent.budget.includes('1.500.000 VND'));
  const senNoDiac = q1NoDiac.data.recommendations.find((r) => r.business.slug.includes('sen-botanical'));
  assert.ok(senNoDiac);
  assert.equal(senNoDiac.exactMatch, true);

  // Parity with accented query
  const q1Accented = await req('/meta/ai/concierge', {
    method: 'POST',
    body: JSON.stringify({ query: 'spa Quận 1 rẻ dưới 1500k', targetLang: 'vi' }),
  });
  assert.equal(q1Accented.status, 200);
  const senAcc = q1Accented.data.recommendations.find((r) => r.business.slug.includes('sen-botanical'));
  assert.ok(senAcc && senAcc.exactMatch === true);

  // ORB-11: "Tìm trường tiểu học tại London" must NOT mark Bloomsbury (Teens 14+ & Adults) as exactMatch
  const elem = await req('/meta/ai/concierge', {
    method: 'POST',
    body: JSON.stringify({ query: 'Tìm trường tiểu học tại London', targetLang: 'vi' }),
  });
  assert.equal(elem.status, 200);
  assert.ok(elem.data.recommendations.every((r) => r.exactMatch === false));
  assert.ok(elem.data.recommendations.some((r) => r.reasons.some((rs) => rs.includes('Không khớp cấp học'))));
});

test('17. ORB-08/13 Kurokawa Services (Suite vs Onsen Day Pass) & AI Summary Pros Translation', async () => {
  const kuro = await req('/businesses/kurokawa-aoyama-ryokan-onsen-tokyo');
  assert.equal(kuro.status, 200);
  assert.ok(kuro.data.services.some((s) => /suite|tatami/i.test(s.name)));
  assert.ok(kuro.data.services.some((s) => /pass|day-use/i.test(s.name)));
  assert.ok(Array.isArray(kuro.data.aiSummary?.pros) && kuro.data.aiSummary.pros.length > 0);
  // Translation API must translate dynamic positive sentiment phrase to Vietnamese without leaving "worth" or "spotless"
  const tr = await req('/meta/translate', {
    method: 'POST',
    body: JSON.stringify({ text: 'Recurring positive sentiment around "worth", "spotless"', targetLang: 'vi' }),
  });
  assert.equal(tr.status, 200);
  assert.ok(tr.data.translatedText && !/\bworth\b|\bspotless\b/i.test(tr.data.translatedText));
});

test('18. ORB-SEC-01/02 & ORB-QA-01/02: Prod Demo Lock, Live Refund Guard, HCMC Elementary & EV Auto Repair', async () => {
  // ORB-QA-01: "Tìm trường tiểu học ở TP.HCM" must NEVER return HomeCraft / spa / dining / pets
  const hcmcEdu = await req('/meta/ai/concierge', {
    method: 'POST',
    body: JSON.stringify({ query: 'Tìm trường tiểu học ở TP.HCM', targetLang: 'vi' }),
  });
  assert.equal(hcmcEdu.status, 200);
  assert.ok(hcmcEdu.data.recommendations.every((r) => r.exactMatch === false));
  assert.ok(!hcmcEdu.data.recommendations.some((r) => ['home_services', 'spa', 'dining', 'pets'].includes(r.business.category_slug)));

  // ORB-QA-02: "Tìm nơi sửa xe điện Sài Gòn" (accented & unaccented) must strictly scope to `auto` & NEVER return HomeCraft Pro
  for (const q of ['Tìm nơi sửa xe điện Sài Gòn', 'tim noi sua xe dien sai gon']) {
    const ev = await req('/meta/ai/concierge', {
      method: 'POST',
      body: JSON.stringify({ query: q, targetLang: 'vi' }),
    });
    assert.equal(ev.status, 200);
    assert.ok(ev.data.recommendations.length > 0);
    assert.ok(ev.data.recommendations.every((r) => r.business.category_slug === 'auto'));
    assert.ok(!ev.data.recommendations.some((r) => r.business.slug.includes('homecraft')));
  }

  // ORB-SEC-02: Live Stripe intent without STRIPE_SECRET_KEY must throw on refund (never silently succeed)
  const { refundStripePayment } = await import('../apps/api/dist/services/payments.js');
  await assert.rejects(() => refundStripePayment('pi_live_test_missing_key'), /STRIPE_SECRET_KEY is required/i);

  // ORB-SEC-01: Production boot (NODE_ENV=production, ENABLE_DEMO_MODE=false) must NOT allow demo-login or seeded admin@orbis.app/Orbis123!
  const { spawn } = await import('node:child_process');
  const prodPort = 4298;
  const prodDb = path.resolve(process.cwd(), 'apps/api/data/orbis.prodtest.sqlite');
  try { fs.unlinkSync(prodDb); } catch {}
  const prodProc = spawn('node', ['apps/api/dist/server.js'], {
    env: {
      ...process.env,
      NODE_ENV: 'production',
      ENABLE_DEMO_MODE: 'false',
      JWT_SECRET: 'prod_test_strong_secret_key_at_least_32_chars_long',
      PORT: String(prodPort),
      ORBIS_DB_PATH: prodDb,
    },
    stdio: 'ignore',
  });
  try {
    const prodBase = `http://127.0.0.1:${prodPort}/api`;
    let healthy = false;
    for (let i = 0; i < 40; i++) {
      try {
        const h = await fetch(`${prodBase}/health`);
        if (h.ok) { healthy = true; break; }
      } catch {}
      await new Promise((r) => setTimeout(r, 150));
    }
    assert.equal(healthy, true);

    const demoAttempt = await fetch(`${prodBase}/auth/demo-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'super_admin' }),
    });
    assert.equal(demoAttempt.status, 403);

    const adminAttempt = await fetch(`${prodBase}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@orbis.app', password: 'Orbis123!' }),
    });
    assert.ok(adminAttempt.status === 401 || adminAttempt.status === 403);

    const regEmail = `prod_real_${Date.now()}@example.com`;
    const reg = await fetch(`${prodBase}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: regEmail, password: 'RealStrongPassword!2026', name: 'Real Prod User' }),
    });
    assert.equal(reg.status, 201);
    const loginReal = await fetch(`${prodBase}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: regEmail, password: 'RealStrongPassword!2026' }),
    });
    assert.equal(loginReal.status, 200);
  } finally {
    prodProc.kill('SIGTERM');
    try { fs.unlinkSync(prodDb); } catch {}
  }
});

test('19. Sandbox Isolation (ORBIS_ENV=sandbox, 7 Roles, DATABASE_PATH, Block sk_live_) & Prod Demo Lock Even With ENABLE_DEMO_MODE=true', async () => {
  const { spawn, spawnSync } = await import('node:child_process');

  // 1. Sandbox MUST refuse to boot if a live Stripe key (sk_live_...) is configured
  const liveKeySandbox = spawnSync('node', ['apps/api/dist/server.js'], {
    env: {
      ...process.env,
      NODE_ENV: 'staging',
      ORBIS_ENV: 'sandbox',
      JWT_SECRET: 'sandbox_test_strong_secret_key_at_least_32_chars',
      STRIPE_SECRET_KEY: 'sk_live_forbidden_on_sandbox',
      PORT: '4297',
    },
    timeout: 4000,
    encoding: 'utf8',
  });
  assert.notEqual(liveKeySandbox.status, 0);

  // 1b. Production MUST block sandbox payments & sandbox refunds even if ALLOW_SANDBOX_PAYMENTS=true
  const { createPaymentIntent, refundStripePayment } = await import('../apps/api/dist/services/payments.js');
  const prevNodeEnv = process.env.NODE_ENV;
  const prevAllowSb = process.env.ALLOW_SANDBOX_PAYMENTS;
  const prevStripe = process.env.STRIPE_SECRET_KEY;
  try {
    process.env.NODE_ENV = 'production';
    process.env.ALLOW_SANDBOX_PAYMENTS = 'true';
    delete process.env.STRIPE_SECRET_KEY;
    await assert.rejects(
      () => createPaymentIntent({ amountUsd: 25, description: 'Misconfigured prod sandbox test' }),
      /STRIPE_SECRET_KEY/i
    );
    await assert.rejects(
      () => refundStripePayment('pi_orbis_misconfigured_prod'),
      /Sandbox refunds are disabled in production/i
    );
  } finally {
    process.env.NODE_ENV = prevNodeEnv;
    if (prevAllowSb === undefined) delete process.env.ALLOW_SANDBOX_PAYMENTS; else process.env.ALLOW_SANDBOX_PAYMENTS = prevAllowSb;
    if (prevStripe === undefined) delete process.env.STRIPE_SECRET_KEY; else process.env.STRIPE_SECRET_KEY = prevStripe;
  }

  // 2. Production MUST still block demo-login even if BOTH ORBIS_ENV=sandbox AND ENABLE_DEMO_MODE=true
  const prodPort = 4296;
  const prodDb = path.resolve(process.cwd(), 'apps/api/data/orbis.prod_demo_guard.sqlite');
  try { fs.unlinkSync(prodDb); } catch {}
  const prodProc = spawn('node', ['apps/api/dist/server.js'], {
    env: {
      ...process.env,
      NODE_ENV: 'production',
      ORBIS_ENV: 'sandbox',
      ENABLE_DEMO_MODE: 'true',
      JWT_SECRET: 'prod_test_strong_secret_key_at_least_32_chars_long',
      PORT: String(prodPort),
      DATABASE_PATH: prodDb,
    },
    stdio: 'ignore',
  });
  try {
    let ok = false;
    for (let i = 0; i < 40; i++) {
      try { const h = await fetch(`http://127.0.0.1:${prodPort}/api/health`); if (h.ok) { ok = true; break; } } catch {}
      await new Promise((r) => setTimeout(r, 150));
    }
    assert.equal(ok, true);
    const demoBlocked = await fetch(`http://127.0.0.1:${prodPort}/api/auth/demo-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'consumer' }),
    });
    assert.equal(demoBlocked.status, 403);
  } finally {
    prodProc.kill('SIGTERM');
    try { fs.unlinkSync(prodDb); } catch {}
  }

  // 3. Sandbox (ORBIS_ENV=sandbox, NODE_ENV=staging) uses isolated DATABASE_PATH and enables all 7 demo roles
  const sbPort = 4295;
  const sbDb = path.resolve(process.cwd(), 'apps/api/data/orbis.sandbox_test.sqlite');
  try { fs.unlinkSync(sbDb); } catch {}
  const sbProc = spawn('node', ['apps/api/dist/server.js'], {
    env: {
      ...process.env,
      NODE_ENV: 'staging',
      ORBIS_ENV: 'sandbox',
      ENABLE_DEMO_MODE: 'true',
      JWT_SECRET: 'sandbox_test_strong_secret_key_at_least_32_chars',
      PORT: String(sbPort),
      DATABASE_PATH: sbDb,
    },
    stdio: 'ignore',
  });
  try {
    let ok = false;
    for (let i = 0; i < 40; i++) {
      try { const h = await fetch(`http://127.0.0.1:${sbPort}/api/health`); if (h.ok) { ok = true; break; } } catch {}
      await new Promise((r) => setTimeout(r, 150));
    }
    assert.equal(ok, true);
    assert.equal(fs.existsSync(sbDb), true);
    for (const role of ['consumer', 'merchant', 'creator', 'super_admin', 'ops_director', 'trust_manager', 'support_staff']) {
      const r = await fetch(`http://127.0.0.1:${sbPort}/api/auth/demo-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role }),
      });
      assert.equal(r.status, 200);
    }
  } finally {
    sbProc.kill('SIGTERM');
    try { fs.unlinkSync(sbDb); } catch {}
  }
});

test('20. Sandbox QA Regression: Non-Existent Zyxqv999, Exact Kurokawa Aoyama, Typo "nha khia Sai Gon" & Map HTML-Safe Check', async () => {
  // 1. "Tìm địa điểm Zyxqv999 không tồn tại" -> 0 exact matches
  const zyx = await req('/meta/ai/concierge', {
    method: 'POST',
    body: JSON.stringify({ query: 'Tìm địa điểm Zyxqv999 không tồn tại', targetLang: 'vi' }),
  });
  assert.equal(zyx.status, 200);
  assert.ok(zyx.data.recommendations.every((r) => r.exactMatch === false));

  // 2. "Kurokawa Aoyama" -> only Kurokawa exactMatch === true
  const kuro = await req('/meta/ai/concierge', {
    method: 'POST',
    body: JSON.stringify({ query: 'Kurokawa Aoyama', targetLang: 'vi' }),
  });
  assert.equal(kuro.status, 200);
  assert.ok(kuro.data.recommendations[0].business.slug === 'kurokawa-aoyama-ryokan-onsen-tokyo');
  assert.equal(kuro.data.recommendations[0].exactMatch, true);
  for (const rec of kuro.data.recommendations.slice(1)) {
    assert.equal(rec.exactMatch, false);
  }

  // 3. "nha khia Sai Gon" -> 0 exact matches (no false exact match on unrelated HCMC venues)
  const typo = await req('/meta/ai/concierge', {
    method: 'POST',
    body: JSON.stringify({ query: 'nha khia Sai Gon', targetLang: 'vi' }),
  });
  assert.equal(typo.status, 200);
  assert.ok(typo.data.recommendations.every((r) => r.exactMatch === false));

  // 4. Verify GoogleMapsView.tsx & MapExplorerPage.tsx do not use unsafe innerHTML with business data
  const gmapsSrc = fs.readFileSync(path.resolve(process.cwd(), 'apps/web/src/components/GoogleMapsView.tsx'), 'utf8');
  const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'apps/web/src/pages/MapExplorerPage.tsx'), 'utf8');
  assert.equal(gmapsSrc.includes('innerHTML'), false);
  assert.equal(gmapsSrc.includes('AdvancedMarkerElement'), true);
  assert.equal(mapSrc.includes('escapeHtml'), true);
  assert.equal(mapSrc.includes('textContent = biz.name'), true);
});

test('21. Kurokawa AI Executive Summary Offline-Resilient VI Translation, 320px Map Popup & AdvancedMarker Cleanup', async () => {
  // 1. Kurokawa executiveSummary translates deterministically to VI without failing when external MT is busy
  const kuroExec =
    'Based on 3 approved reviews (3 verified visits), Kurokawa Aoyama — Urban Ryokan & Onsen achieves a strong 4.95/5 rating with 100% positive sentiment in Hotels & Stays. Guests highlight Cleanliness while advising minor attention to peak-hour availability.';
  const tr = await req('/meta/translate', {
    method: 'POST',
    body: JSON.stringify({ text: kuroExec, targetLang: 'vi' }),
  });
  assert.equal(tr.status, 200);
  assert.equal(tr.data.provider, 'orbis-vi-curated');
  assert.ok(tr.data.translatedText.includes('Kurokawa Aoyama'));
  assert.ok(tr.data.translatedText.includes('Độ sạch sẽ'));
  assert.ok(tr.data.translatedText.includes('Khách sạn & Lưu trú'));
  assert.ok(tr.data.translatedText.includes('khả năng còn chỗ vào giờ cao điểm'));

  // 2. Verify GoogleMapsView AdvancedMarkerElement cleanup (m.map = null), gmpClickable & addEventListener('gmp-click') + legacy addListener('click')
  const gmapsSrc = fs.readFileSync(path.resolve(process.cwd(), 'apps/web/src/components/GoogleMapsView.tsx'), 'utf8');
  assert.equal(gmapsSrc.includes('m.map = null'), true);
  assert.equal(gmapsSrc.includes('gmpClickable: true'), true);
  assert.equal(gmapsSrc.includes("addEventListener('gmp-click'"), true);
  assert.equal(gmapsSrc.includes("addListener('click'"), true);

  // 3. Verify MapExplorerPage responsive popup maxWidth & AuraAiModal chưa khớp mismatch check
  const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'apps/web/src/pages/MapExplorerPage.tsx'), 'utf8');
  const auraSrc = fs.readFileSync(path.resolve(process.cwd(), 'apps/web/src/components/AuraAiModal.tsx'), 'utf8');
  assert.equal(mapSrc.includes('maxPopupW'), true);
  assert.equal(auraSrc.includes('chưa khớp'), true);
});

test('22. ORB-QA-01..05: Refund Guard, Requires-Action Refund Status, AURA Vertical/City Disambiguation & Korean City', async () => {
  // ORB-QA-01: Paid order without payment_intent_id must return 409 on /orders/:id/refund (never 200/refunded)
  const ordRes = await req('/commerce/orders/my', { headers: { Authorization: `Bearer ${sharedConsumerToken}` } });
  assert.equal(ordRes.status, 200);
  const demoOrder = (ordRes.data.orders || []).find((o) => !o.payment_intent_id && o.status === 'paid');
  assert.ok(demoOrder);
  const refRes = await req(`/commerce/orders/${demoOrder.id}/refund`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${sharedConsumerToken}` },
    body: JSON.stringify({ reason: 'Test missing payment intent guard' }),
  });
  assert.equal(refRes.status, 409);

  // ORB-QA-02: Verify payments.ts maps requires_action -> pending (not succeeded)
  const paySrc = fs.readFileSync(path.resolve(process.cwd(), 'apps/api/src/services/payments.ts'), 'utf8');
  assert.equal(paySrc.includes("if (data.status === 'pending' || data.status === 'requires_action')"), true);

  // ORB-QA-03a: "Tìm spa thú cưng ở Sài Gòn" must scope strictly to pets, NOT spa (Sen)
  const petSpa = await req('/meta/ai/concierge', {
    method: 'POST',
    body: JSON.stringify({ query: 'Tìm spa thú cưng ở Sài Gòn', targetLang: 'vi' }),
  });
  assert.equal(petSpa.status, 200);
  assert.deepEqual(petSpa.data.extractedIntent.categories, ['pets']);
  assert.ok(petSpa.data.recommendations.some((r) => r.business.slug === 'saigon-paws-veterinary-grooming-hcmc' && r.exactMatch));
  assert.equal(petSpa.data.recommendations.every((r) => !r.exactMatch || r.business.category_slug === 'pets'), true);
  assert.equal(petSpa.data.recommendations.some((r) => r.business.slug === 'sen-botanical-sanctuary-spa-hcmc' && r.exactMatch), false);

  // ORB-QA-03b: "Tìm bệnh viện ở Tokyo" must scope to healthcare, NOT auto ('o to' inside 'o tokyo')
  const tokyoMed = await req('/meta/ai/concierge', {
    method: 'POST',
    body: JSON.stringify({ query: 'Tìm bệnh viện ở Tokyo', targetLang: 'vi' }),
  });
  assert.equal(tokyoMed.status, 200);
  assert.deepEqual(tokyoMed.data.extractedIntent.categories, ['healthcare']);
  assert.equal(tokyoMed.data.recommendations.some((r) => r.business.category_slug === 'auto'), false);

  // ORB-QA-04: Korean query with 호찌민시 must recognize Ho Chi Minh City
  const koDental = await req('/meta/ai/concierge', {
    method: 'POST',
    body: JSON.stringify({ query: '호찌민시에서 외국인을 위한 국제 치과를 찾아주세요', targetLang: 'ko' }),
  });
  assert.equal(koDental.status, 200);
  assert.ok(/Ho Chi Minh/i.test(koDental.data.extractedIntent.city));
  assert.ok(koDental.data.recommendations.some((r) => r.business.slug === 'lumina-international-medical-dental-hcmc' && r.exactMatch));

  // ORB-QA-05: Query-named city/district overrides UI cityId dropdown filter ('city_tokyo')
  const hanoiOverride = await req('/meta/ai/concierge', {
    method: 'POST',
    body: JSON.stringify({ query: 'Tìm nha khoa Hà Nội dưới 500.000 VND', cityId: 'city_tokyo', targetLang: 'vi' }),
  });
  assert.equal(hanoiOverride.status, 200);
  assert.ok(/Hà Nội|Hanoi/i.test(hanoiOverride.data.extractedIntent.city));

  const q1Override = await req('/meta/ai/concierge', {
    method: 'POST',
    body: JSON.stringify({ query: 'Tìm spa Quận 1 dưới 1.500.000 VND', cityId: 'city_tokyo', targetLang: 'vi' }),
  });
  assert.equal(q1Override.status, 200);
  assert.ok(/Ho Chi Minh|TP\. Hồ Chí Minh/i.test(q1Override.data.extractedIntent.city));
});
