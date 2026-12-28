import { db, getDatabaseSizeKb, listDatabaseBackups } from '../db/database.js';
import { hasCompanyPermission, normalizeCompanyRole } from '../utils/rbac.js';
import { getTelemetry } from '../utils/telemetry.js';
import { getProductionReadiness } from '../utils/env.js';

export interface AdminAiHighlight {
  label: string;
  value: string;
  tone?: 'neutral' | 'positive' | 'warning' | 'danger';
}

export interface AdminAiTable {
  title: string;
  columns: string[];
  rows: string[][];
}

export interface AdminAiAction {
  label: string;
  targetTab: string;
}

export interface AdminAiResponse {
  question: string;
  topic: string;
  engine: 'gemini-2.0-flash-grounded' | 'orbis-live-sql-copilot';
  answer: string;
  highlights: AdminAiHighlight[];
  table?: AdminAiTable;
  suggestedActions: AdminAiAction[];
  generatedAt: string;
}

function fmtUsd(n: number): string {
  return `$${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function getAccountingSummary() {
  const orderTotals = db
    .prepare(
      `SELECT
        COUNT(*) as total_orders,
        SUM(CASE WHEN status = 'refunded' THEN 1 ELSE 0 END) as refunded_count,
        COALESCE(SUM(CASE WHEN status = 'refunded' THEN total_usd ELSE 0 END), 0) as refunded_usd,
        COALESCE(SUM(CASE WHEN status != 'refunded' THEN total_usd ELSE 0 END), 0) as gmv_usd,
        COALESCE(SUM(CASE WHEN status != 'refunded' THEN platform_fee_usd ELSE 0 END), 0) as o2o_fee_usd,
        COALESCE(SUM(CASE WHEN status != 'refunded' THEN (total_usd - platform_fee_usd) ELSE 0 END), 0) as merchant_net_usd
       FROM orders`
    )
    .get() as {
    total_orders: number;
    refunded_count: number;
    refunded_usd: number;
    gmv_usd: number;
    o2o_fee_usd: number;
    merchant_net_usd: number;
  };

  const adRev = (db.prepare('SELECT COALESCE(SUM(spent_usd), 0) as s FROM ad_campaigns').get() as { s: number }).s;
  const saasRev = (db.prepare("SELECT COALESCE(SUM(monthly_price_usd), 0) as s FROM subscriptions WHERE status = 'active'").get() as { s: number }).s;
  const cplRev = (db.prepare('SELECT COALESCE(SUM(lead_fee_usd), 0) as s FROM cpl_leads').get() as { s: number }).s;
  const creatorPayout = (db.prepare('SELECT COALESCE(SUM(creator_payout_usd), 0) as s FROM creator_earnings').get() as { s: number }).s;

  const merchantSettlements = db
    .prepare(
      `SELECT b.name as business_name, ci.name as city_name,
              COUNT(o.id) as orders_count,
              COALESCE(SUM(CASE WHEN o.status != 'refunded' THEN o.total_usd ELSE 0 END), 0) as gmv_usd,
              COALESCE(SUM(CASE WHEN o.status != 'refunded' THEN o.platform_fee_usd ELSE 0 END), 0) as fee_usd,
              COALESCE(SUM(CASE WHEN o.status != 'refunded' THEN (o.total_usd - o.platform_fee_usd) ELSE 0 END), 0) as net_payout_usd
       FROM businesses b
       JOIN cities ci ON b.city_id = ci.id
       LEFT JOIN orders o ON o.business_id = b.id
       GROUP BY b.id
       HAVING gmv_usd > 0
       ORDER BY gmv_usd DESC
       LIMIT 12`
    )
    .all() as Array<{
    business_name: string;
    city_name: string;
    orders_count: number;
    gmv_usd: number;
    fee_usd: number;
    net_payout_usd: number;
  }>;

  const grossPlatformRev = Number((orderTotals.o2o_fee_usd + adRev + saasRev + cplRev).toFixed(2));
  const netPlatformRevAfterCreator = Number(Math.max(0, grossPlatformRev - creatorPayout).toFixed(2));

  return {
    totalOrders: orderTotals.total_orders || 0,
    refundedCount: orderTotals.refunded_count || 0,
    refundedUsd: Number((orderTotals.refunded_usd || 0).toFixed(2)),
    gmvUsd: Number((orderTotals.gmv_usd || 0).toFixed(2)),
    o2oFeeUsd: Number((orderTotals.o2o_fee_usd || 0).toFixed(2)),
    merchantNetPayableUsd: Number((orderTotals.merchant_net_usd || 0).toFixed(2)),
    adRevUsd: Number(adRev.toFixed(2)),
    saasRevUsd: Number(saasRev.toFixed(2)),
    cplRevUsd: Number(cplRev.toFixed(2)),
    creatorPayoutUsd: Number(creatorPayout.toFixed(2)),
    grossPlatformRevUsd: grossPlatformRev,
    netPlatformRevUsd: netPlatformRevAfterCreator,
    merchantSettlements,
  };
}

export async function runAdminExecutiveCopilot(params: {
  question: string;
  role: string;
  lang?: string;
}): Promise<AdminAiResponse> {
  const q = params.question.trim();
  const lower = q.toLowerCase();
  const isVi =
    params.lang === 'vi' ||
    /[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỷỹỵ]/i.test(q) ||
    /\b(kế toán|doanh thu|đối soát|báo cáo|công việc|nhân sự|gian lận|khiếu nại|doanh nghiệp|hệ thống|sao lưu|bao nhiêu|tổng hợp|hôm nay|cần làm|quảng cáo|đặt lịch)\b/i.test(lower);

  const canFinance = hasCompanyPermission(params.role, 'view_finance');
  const canAudit = hasCompanyPermission(params.role, 'view_audit_logs');
  const canUsers = hasCompanyPermission(params.role, 'manage_users_safety') || hasCompanyPermission(params.role, 'manage_staff_rbac');
  const tier = normalizeCompanyRole(params.role);

  // Pull live operational metrics from SQLite
  const counts = {
    users: (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c,
    businesses: (db.prepare('SELECT COUNT(*) as c FROM businesses').get() as { c: number }).c,
    pendingBiz: (db.prepare("SELECT COUNT(*) as c FROM businesses WHERE verification_status != 'verified'").get() as { c: number }).c,
    verticals: (db.prepare('SELECT COUNT(*) as c FROM categories WHERE is_active = 1').get() as { c: number }).c,
    cities: (db.prepare('SELECT COUNT(*) as c FROM cities WHERE is_active = 1').get() as { c: number }).c,
    flaggedReviews: (db.prepare("SELECT COUNT(*) as c FROM reviews WHERE moderation_status = 'flagged'").get() as { c: number }).c,
    openDisputes: (db.prepare("SELECT COUNT(*) as c FROM disputes WHERE status = 'open'").get() as { c: number }).c,
    totalBookings: (db.prepare('SELECT COUNT(*) as c FROM bookings').get() as { c: number }).c,
    activeBookings: (db.prepare("SELECT COUNT(*) as c FROM bookings WHERE status IN ('confirmed', 'checked_in')").get() as { c: number }).c,
    directChats: (db.prepare('SELECT COUNT(*) as c FROM direct_messages').get() as { c: number }).c,
    checkins: (db.prepare('SELECT COUNT(*) as c FROM checkins').get() as { c: number }).c,
  };

  const accounting = canFinance ? getAccountingSummary() : null;
  const telemetry = getTelemetry();
  const backups = canAudit ? listDatabaseBackups() : [];
  const readiness = canAudit ? getProductionReadiness() : null;

  // Intent classification
  const wantsAccounting = /(kế toán|doanh thu|đối soát|lợi nhuận|thuế|tiền|p&l|gmv|hoa hồng|hoàn tiền|trả đối tác|revenue|accounting|finance|settlement|payout|refund|profit|commission|ledger|saas|mrr|cpl)/i.test(lower);
  const wantsFraudOrDispute = /(gian lận|spam|khiếu nại|tranh chấp|kiểm duyệt|chờ duyệt|fraud|dispute|moderat|flagged|abuse)/i.test(lower);
  const wantsStaff = /(nhân sự|phân quyền|cấp|tài khoản|staff|rbac|user|team|employee|role|tier)/i.test(lower);
  const wantsMerchantOrBooking = /(doanh nghiệp|cửa hàng|quán|đối tác|đặt lịch|booking|merchant|venue|business|top|xếp hạng|verify|xác minh)/i.test(lower);
  const wantsAds = /(quảng cáo|ads|cpc|chiến dịch|campaign|click|impressions)/i.test(lower);
  const wantsSystem = /(hệ thống|sao lưu|backup|go-live|server|ram|lỗi|stripe|gemini|health|audit|nhật ký)/i.test(lower);

  let topic = 'executive_brief';
  let answer = '';
  let highlights: AdminAiHighlight[] = [];
  let table: AdminAiTable | undefined;
  let suggestedActions: AdminAiAction[] = [];

  if (wantsAccounting) {
    topic = 'accounting_settlement';
    if (!canFinance || !accounting) {
      answer = isVi
        ? `Tài khoản hiện tại (${tier?.titleVi || params.role}) không có quyền xem sổ kế toán & tài chính. Theo chính sách phân quyền 4 cấp, chỉ Cấp 1 (Super Admin) và Cấp 2 (Giám đốc Vận hành & Tài chính) được truy vấn số liệu doanh thu và đối soát.`
        : `Your current role (${tier?.titleEn || params.role}) does not hold financial permission. Only Level 1 (Super Admin) and Level 2 (Operations & Finance Director) can query accounting and settlement ledgers.`;
      highlights = [{ label: isVi ? 'Quyền yêu cầu' : 'Required Tier', value: 'L1 – L2', tone: 'warning' }];
      suggestedActions = [{ label: isVi ? 'Xem Phân quyền 4 cấp' : 'View 4-Tier RBAC', targetTab: 'rbac' }];
    } else {
      answer = isVi
        ? `Báo cáo Kế toán & Đối soát trực tiếp từ sổ cái ORBIS:\n• Tổng GMV đơn hợp lệ: ${fmtUsd(accounting.gmvUsd)} (${accounting.totalOrders} đơn, trong đó ${accounting.refundedCount} đơn hoàn tiền trị giá ${fmtUsd(accounting.refundedUsd)}).\n• Tổng doanh thu nền tảng (5 dòng thu): ${fmtUsd(accounting.grossPlatformRevUsd)} gồm Phí O2O 8% (${fmtUsd(accounting.o2oFeeUsd)}), Quảng cáo CPC (${fmtUsd(accounting.adRevUsd)}), SaaS & Orbis Plus (${fmtUsd(accounting.saasRevUsd)}), và Khách tiềm năng CPL (${fmtUsd(accounting.cplRevUsd)}).\n• Công nợ phải trả Đối tác (92% O2O): ${fmtUsd(accounting.merchantNetPayableUsd)} | Chi trả Hoa hồng Creator (5%): ${fmtUsd(accounting.creatorPayoutUsd)} → Doanh thu ròng sau chia sẻ Creator: ${fmtUsd(accounting.netPlatformRevUsd)}.`
        : `Live Accounting & Settlement Report from the ORBIS ledger:\n• Valid Gross Volume (GMV): ${fmtUsd(accounting.gmvUsd)} across ${accounting.totalOrders} orders (${accounting.refundedCount} refunded totaling ${fmtUsd(accounting.refundedUsd)}).\n• Gross Platform Revenue (5 streams): ${fmtUsd(accounting.grossPlatformRevUsd)} — O2O 8% Fee (${fmtUsd(accounting.o2oFeeUsd)}), CPC Ads (${fmtUsd(accounting.adRevUsd)}), SaaS + Orbis Plus (${fmtUsd(accounting.saasRevUsd)}), and CPL Leads (${fmtUsd(accounting.cplRevUsd)}).\n• Merchant Net Payable (92%): ${fmtUsd(accounting.merchantNetPayableUsd)} | Creator Affiliate Payout (5%): ${fmtUsd(accounting.creatorPayoutUsd)} → Net Platform Revenue: ${fmtUsd(accounting.netPlatformRevUsd)}.`;

      highlights = [
        { label: isVi ? 'Tổng GMV hợp lệ' : 'Valid GMV', value: fmtUsd(accounting.gmvUsd), tone: 'neutral' },
        { label: isVi ? 'Doanh thu ròng ORBIS' : 'Net Platform Rev', value: fmtUsd(accounting.netPlatformRevUsd), tone: 'positive' },
        { label: isVi ? 'Phải trả Đối tác (92%)' : 'Merchant Payable', value: fmtUsd(accounting.merchantNetPayableUsd), tone: 'warning' },
        { label: isVi ? 'Hoàn tiền' : 'Refunded', value: `${accounting.refundedCount} (${fmtUsd(accounting.refundedUsd)})`, tone: 'danger' },
      ];

      if (accounting.merchantSettlements.length > 0) {
        table = {
          title: isVi ? 'Bảng đối soát công nợ theo từng Doanh nghiệp' : 'Merchant Settlement Breakdown',
          columns: isVi ? ['Doanh nghiệp', 'Thành phố', 'Số đơn', 'GMV', 'Phí 8%', 'Thực trả 92%'] : ['Merchant', 'City', 'Orders', 'GMV', '8% Fee', 'Net Payout'],
          rows: accounting.merchantSettlements.map((m) => [
            m.business_name,
            m.city_name,
            String(m.orders_count),
            fmtUsd(m.gmv_usd),
            fmtUsd(m.fee_usd),
            fmtUsd(m.net_payout_usd),
          ]),
        };
      }
      suggestedActions = [
        { label: isVi ? 'Mở Sổ Kế Toán & Đối soát' : 'Open Accounting Ledger', targetTab: 'transactions' },
        { label: isVi ? 'Xem Quảng cáo CPC' : 'Review CPC Ads', targetTab: 'global' },
      ];
    }
  } else if (wantsFraudOrDispute) {
    topic = 'trust_safety';
    const flaggedRows = db
      .prepare(
        `SELECT r.fraud_score, r.content, b.name as business_name, u.name as author_name
         FROM reviews r JOIN businesses b ON r.business_id = b.id JOIN users u ON r.user_id = u.id
         WHERE r.moderation_status = 'flagged'
         ORDER BY r.fraud_score DESC LIMIT 8`
      )
      .all() as Array<{ fraud_score: number; content: string; business_name: string; author_name: string }>;

    answer = isVi
      ? `Tình hình An toàn & Kiểm duyệt hiện tại:\n• Có ${counts.flaggedReviews} đánh giá bị AI Anti-Fraud gắn cờ nghi gian lận/spam đang chờ duyệt.\n• Có ${counts.openDisputes} khiếu nại khách hàng đang mở cần phản hồi.\n• Có ${counts.pendingBiz} doanh nghiệp chưa hoàn tất xác minh KYC.`
      : `Current Trust & Safety status:\n• ${counts.flaggedReviews} review(s) flagged by AI Anti-Fraud awaiting moderation.\n• ${counts.openDisputes} open customer dispute(s) requiring resolution.\n• ${counts.pendingBiz} business(es) pending KYC verification.`;

    highlights = [
      { label: isVi ? 'Review chờ duyệt AI' : 'Flagged Reviews', value: String(counts.flaggedReviews), tone: counts.flaggedReviews > 0 ? 'danger' : 'positive' },
      { label: isVi ? 'Khiếu nại đang mở' : 'Open Disputes', value: String(counts.openDisputes), tone: counts.openDisputes > 0 ? 'warning' : 'positive' },
      { label: isVi ? 'DN chờ xác minh' : 'Pending KYC', value: String(counts.pendingBiz), tone: 'neutral' },
    ];

    if (flaggedRows.length > 0) {
      table = {
        title: isVi ? 'Danh sách đánh giá rủi ro cao đang chờ xử lý' : 'Flagged High-Risk Reviews',
        columns: isVi ? ['Địa điểm', 'Tác giả', 'Điểm rủi ro', 'Nội dung trích yếu'] : ['Venue', 'Author', 'Fraud Score', 'Excerpt'],
        rows: flaggedRows.map((r) => [r.business_name, r.author_name, `${r.fraud_score}/100`, r.content.slice(0, 68)]),
      };
    }
    suggestedActions = [
      { label: isVi ? 'Xử lý Chống gian lận AI' : 'Open AI Fraud Queue', targetTab: 'moderation' },
      { label: isVi ? 'Mở Khiếu nại' : 'Open Disputes', targetTab: 'disputes' },
    ];
  } else if (wantsStaff) {
    topic = 'people_rbac';
    if (!canUsers) {
      answer = isVi
        ? `Tài khoản Cấp 4 không có quyền xem danh sách nhân sự hay tài khoản người dùng.`
        : `Level 4 accounts do not have permission to inspect the company staff directory.`;
    } else {
      const staffRows = db
        .prepare(
          `SELECT name, email, role, trust_score, is_suspended
           FROM users
           WHERE role IN ('super_admin', 'admin', 'ops_director', 'trust_manager', 'support_staff', 'moderator')
           ORDER BY role ASC`
        )
        .all() as Array<{ name: string; email: string; role: string; trust_score: number; is_suspended: number }>;

      const roleCounts = db
        .prepare('SELECT role, COUNT(*) as c FROM users GROUP BY role')
        .all() as Array<{ role: string; c: number }>;

      const summaryStr = roleCounts.map((r) => `${r.role}: ${r.c}`).join(' · ');
      answer = isVi
        ? `Hệ thống hiện có tổng cộng ${counts.users} tài khoản (${summaryStr}), trong đó có ${staffRows.length} nhân sự nội bộ công ty thuộc mô hình phân quyền 4 cấp.`
        : `There are ${counts.users} total accounts (${summaryStr}), including ${staffRows.length} internal company staff members under the 4-tier RBAC hierarchy.`;

      highlights = [
        { label: isVi ? 'Tổng tài khoản' : 'Total Users', value: String(counts.users), tone: 'neutral' },
        { label: isVi ? 'Nhân sự công ty' : 'Company Staff', value: String(staffRows.length), tone: 'positive' },
      ];
      table = {
        title: isVi ? 'Danh sách Nhân sự Công ty 4 Cấp' : '4-Tier Company Staff Roster',
        columns: isVi ? ['Họ tên', 'Email', 'Cấp quyền', 'Trạng thái'] : ['Name', 'Email', 'Tier Role', 'Status'],
        rows: staffRows.map((s) => [s.name, s.email, s.role.toUpperCase(), s.is_suspended ? 'Suspended' : 'Active']),
      };
      suggestedActions = [{ label: isVi ? 'Mở Phân quyền & Nhân sự' : 'Open RBAC & Staff', targetTab: 'rbac' }];
    }
  } else if (wantsAds) {
    topic = 'ads_performance';
    if (!hasCompanyPermission(params.role, 'manage_ads')) {
      answer = isVi ? 'Chỉ nhân sự Cấp 1–2 được phép xem báo cáo chiến dịch quảng cáo.' : 'Only Level 1–2 staff can view Sponsored Ads performance.';
    } else {
      const ads = db
        .prepare(
          `SELECT ac.title, b.name as business_name, ac.impressions, ac.clicks, ac.spent_usd, ac.status
           FROM ad_campaigns ac JOIN businesses b ON ac.business_id = b.id ORDER BY ac.spent_usd DESC`
        )
        .all() as Array<{ title: string; business_name: string; impressions: number; clicks: number; spent_usd: number; status: string }>;
      const totalSpent = ads.reduce((s, a) => s + a.spent_usd, 0);
      const totalClicks = ads.reduce((s, a) => s + a.clicks, 0);
      const totalImpr = ads.reduce((s, a) => s + a.impressions, 0);
      const ctr = totalImpr > 0 ? ((totalClicks / totalImpr) * 100).toFixed(2) : '0.00';

      answer = isVi
        ? `Tổng hợp Quảng cáo Tài trợ (Orbis Promote CPC): hiện có ${ads.length} chiến dịch, đạt ${totalImpr.toLocaleString()} lượt hiển thị, ${totalClicks.toLocaleString()} lượt nhấp (CTR trung bình ${ctr}%), mang về doanh thu quảng cáo ${fmtUsd(totalSpent)}.`
        : `Sponsored Ads (CPC) overview: ${ads.length} campaign(s) generated ${totalImpr.toLocaleString()} impressions, ${totalClicks.toLocaleString()} clicks (${ctr}% avg CTR), and ${fmtUsd(totalSpent)} in ad revenue.`;
      highlights = [
        { label: isVi ? 'Doanh thu Ads' : 'Ad Revenue', value: fmtUsd(totalSpent), tone: 'positive' },
        { label: 'CTR', value: `${ctr}%`, tone: 'neutral' },
        { label: isVi ? 'Tổng Clicks' : 'Total Clicks', value: totalClicks.toLocaleString(), tone: 'neutral' },
      ];
      table = {
        title: isVi ? 'Hiệu suất chiến dịch Quảng cáo' : 'Ad Campaign Performance',
        columns: isVi ? ['Doanh nghiệp', 'Hiển thị', 'Clicks', 'Chi tiêu', 'Trạng thái'] : ['Merchant', 'Impressions', 'Clicks', 'Spend', 'Status'],
        rows: ads.map((a) => [a.business_name, a.impressions.toLocaleString(), a.clicks.toLocaleString(), fmtUsd(a.spent_usd), a.status.toUpperCase()]),
      };
      suggestedActions = [{ label: isVi ? 'Quản trị Thị trường & Ads' : 'Open Markets & Ads', targetTab: 'global' }];
    }
  } else if (wantsMerchantOrBooking) {
    topic = 'merchants_bookings';
    const topBiz = db
      .prepare(
        `SELECT b.name, ci.name as city_name, c.name as category_name, b.rating, b.review_count, b.verification_status
         FROM businesses b JOIN cities ci ON b.city_id = ci.id JOIN categories c ON b.category_id = c.id
         ORDER BY b.rating DESC, b.review_count DESC LIMIT 8`
      )
      .all() as Array<{ name: string; city_name: string; category_name: string; rating: number; review_count: number; verification_status: string }>;

    answer = isVi
      ? `Hệ sinh thái hiện có ${counts.businesses} địa điểm thuộc ${counts.verticals} ngành nghề tại ${counts.cities} thành phố (${counts.pendingBiz} địa điểm đang chờ xác minh). Tổng cộng có ${counts.totalBookings} lịch đặt (${counts.activeBookings} lịch đang hoạt động), ${counts.checkins} lượt Check-In và ${counts.directChats} tin nhắn chat trực tiếp với cửa hàng.`
      : `The ecosystem spans ${counts.businesses} venues across ${counts.verticals} verticals and ${counts.cities} cities (${counts.pendingBiz} pending KYC). There are ${counts.totalBookings} total bookings (${counts.activeBookings} active), ${counts.checkins} check-ins, and ${counts.directChats} direct customer-merchant messages.`;

    highlights = [
      { label: isVi ? 'Tổng địa điểm' : 'Total Venues', value: String(counts.businesses), tone: 'neutral' },
      { label: isVi ? 'Lịch đang hoạt động' : 'Active Bookings', value: `${counts.activeBookings}/${counts.totalBookings}`, tone: 'positive' },
      { label: isVi ? 'Chờ xác minh' : 'Pending KYC', value: String(counts.pendingBiz), tone: counts.pendingBiz > 0 ? 'warning' : 'positive' },
    ];
    table = {
      title: isVi ? 'Top Doanh nghiệp xếp hạng cao nhất' : 'Top Performing Merchants',
      columns: isVi ? ['Tên địa điểm', 'Ngành nghề', 'Thành phố', 'Điểm', 'Trạng thái'] : ['Venue', 'Vertical', 'City', 'Rating', 'KYC'],
      rows: topBiz.map((b) => [b.name, b.category_name, b.city_name, `★ ${Number(b.rating).toFixed(2)} (${b.review_count})`, b.verification_status.toUpperCase()]),
    };
    suggestedActions = [{ label: isVi ? 'Mở Doanh nghiệp & Top' : 'Open Merchants', targetTab: 'businesses' }];
  } else if (wantsSystem) {
    topic = 'system_ops';
    if (!canAudit || !readiness) {
      answer = isVi ? 'Thông tin hạ tầng, sao lưu DB và Go-Live chỉ mở cho Cấp 1 (Super Admin).' : 'System health, backups and Go-Live readiness require Level 1 (Super Admin).';
    } else {
      const readyCount = readiness.checks.filter((c) => c.ready).length;
      const missingItems = readiness.checks.filter((c) => !c.ready).map((c) => `• ${c.label}: ${c.action}`).join('\n');
      answer = isVi
        ? `Tình trạng hệ thống & Sẵn sàng Go-Live:\n• Uptime: ${telemetry.uptimeSec}s | Độ trễ trung bình: ${telemetry.avgLatencyMs} ms | RAM: ${telemetry.memoryRssMb} MB | DB: ${getDatabaseSizeKb()} KB | Lỗi 5xx: ${telemetry.error5xxCount}.\n• Đã lưu ${backups.length} bản sao lưu nóng SQLite.\n• Mức độ sẵn sàng Go-Live: ${readyCount}/${readiness.checks.length} tiêu chí đạt.${missingItems ? `\n\nCác mục cần cấu hình trước khi mở rộng công khai:\n${missingItems}` : ''}`
        : `System Health & Go-Live Readiness:\n• Uptime: ${telemetry.uptimeSec}s | Avg Latency: ${telemetry.avgLatencyMs} ms | RAM: ${telemetry.memoryRssMb} MB | DB: ${getDatabaseSizeKb()} KB | 5xx Errors: ${telemetry.error5xxCount}.\n• ${backups.length} hot SQLite backup snapshot(s) available.\n• Go-Live Readiness: ${readyCount}/${readiness.checks.length} checks ready.`;
      highlights = [
        { label: 'Uptime / Latency', value: `${telemetry.uptimeSec}s · ${telemetry.avgLatencyMs}ms`, tone: 'positive' },
        { label: '5xx Errors', value: String(telemetry.error5xxCount), tone: telemetry.error5xxCount === 0 ? 'positive' : 'danger' },
        { label: 'DB Snapshots', value: String(backups.length), tone: 'neutral' },
        { label: 'Go-Live Ready', value: `${readyCount}/${readiness.checks.length}`, tone: readyCount === readiness.checks.length ? 'positive' : 'warning' },
      ];
      suggestedActions = [{ label: isVi ? 'Mở Nhật ký & Sao lưu DB' : 'Open System & Backup', targetTab: 'system' }];
    }
  } else {
    // Default: Complete Daily CEO Executive Work Briefing!
    topic = 'executive_brief';
    const urgentTasks: string[] = [];
    if (counts.flaggedReviews > 0) urgentTasks.push(isVi ? `Duyệt ${counts.flaggedReviews} đánh giá bị AI gắn cờ gian lận` : `Moderate ${counts.flaggedReviews} AI-flagged review(s)`);
    if (counts.openDisputes > 0) urgentTasks.push(isVi ? `Giải quyết ${counts.openDisputes} khiếu nại khách hàng đang mở` : `Resolve ${counts.openDisputes} open customer dispute(s)`);
    if (counts.pendingBiz > 0) urgentTasks.push(isVi ? `Xác minh KYC cho ${counts.pendingBiz} doanh nghiệp mới` : `Verify KYC for ${counts.pendingBiz} business(es)`);

    const finLineVi = accounting
      ? `• Tài chính & Kế toán: GMV ${fmtUsd(accounting.gmvUsd)} | Tổng doanh thu 5 dòng thu ${fmtUsd(accounting.grossPlatformRevUsd)} | Phải trả đối tác ${fmtUsd(accounting.merchantNetPayableUsd)} | Doanh thu ròng ${fmtUsd(accounting.netPlatformRevUsd)}.\n`
      : '';
    const finLineEn = accounting
      ? `• Finance & Accounting: GMV ${fmtUsd(accounting.gmvUsd)} | 5-Stream Revenue ${fmtUsd(accounting.grossPlatformRevUsd)} | Merchant Payable ${fmtUsd(accounting.merchantNetPayableUsd)} | Net Revenue ${fmtUsd(accounting.netPlatformRevUsd)}.\n`
      : '';

    answer = isVi
      ? `Báo cáo Tổng hợp Điều hành ORBIS (cập nhật trực tiếp từ CSDL):\n${finLineVi}• Vận hành: ${counts.businesses} địa điểm (${counts.verticals} ngành, ${counts.cities} thành phố) · ${counts.activeBookings} lịch đặt hoạt động · ${counts.users} tài khoản.\n• Việc cần ưu tiên xử lý ngay: ${urgentTasks.length > 0 ? urgentTasks.join('; ') : 'Không có tồn đọng khẩn cấp — hệ thống vận hành ổn định!'}\n• Hệ thống: Độ trễ ${telemetry.avgLatencyMs}ms · 0 lỗi 5xx (${telemetry.error5xxCount}) · ${backups.length} bản sao lưu DB.`
      : `ORBIS Live Executive Work Briefing:\n${finLineEn}• Operations: ${counts.businesses} venues (${counts.verticals} verticals, ${counts.cities} cities) · ${counts.activeBookings} active bookings · ${counts.users} users.\n• Priority Action Items: ${urgentTasks.length > 0 ? urgentTasks.join('; ') : 'All clear — zero urgent backlog!'}\n• Health: ${telemetry.avgLatencyMs}ms avg latency · ${telemetry.error5xxCount} 5xx errors · ${backups.length} DB snapshot(s).`;

    highlights = [
      ...(accounting
        ? [
            { label: isVi ? 'Tổng GMV' : 'GMV', value: fmtUsd(accounting.gmvUsd), tone: 'neutral' as const },
            { label: isVi ? 'Doanh thu ORBIS' : 'Platform Rev', value: fmtUsd(accounting.grossPlatformRevUsd), tone: 'positive' as const },
          ]
        : []),
      { label: isVi ? 'Việc cần duyệt' : 'Pending Queue', value: String(counts.flaggedReviews + counts.openDisputes), tone: counts.flaggedReviews + counts.openDisputes > 0 ? 'danger' : 'positive' },
      { label: isVi ? 'Địa điểm / Lịch đặt' : 'Venues / Bookings', value: `${counts.businesses} / ${counts.totalBookings}`, tone: 'neutral' },
    ];
    suggestedActions = [
      ...(canFinance ? [{ label: isVi ? 'Mở Kế toán & Đối soát' : 'Open Accounting', targetTab: 'transactions' }] : []),
      { label: isVi ? 'Xử lý Gian lận AI' : 'AI Fraud Queue', targetTab: 'moderation' },
      ...(canAudit ? [{ label: isVi ? 'Hệ thống & Sao lưu' : 'System & Backup', targetTab: 'system' }] : []),
    ];
  }

  // Optional Commercial Gemini 2.0 Flash Executive Reasoning Layer (grounded strictly in real live SQL metrics!)
  let engine: AdminAiResponse['engine'] = 'orbis-live-sql-copilot';
  const geminiKey = process.env.GEMINI_API_KEY;
  if (geminiKey) {
    try {
      const groundingContext = JSON.stringify({
        counts,
        accounting: accounting
          ? {
              gmvUsd: accounting.gmvUsd,
              grossPlatformRevUsd: accounting.grossPlatformRevUsd,
              netPlatformRevUsd: accounting.netPlatformRevUsd,
              merchantNetPayableUsd: accounting.merchantNetPayableUsd,
              o2oFeeUsd: accounting.o2oFeeUsd,
              adRevUsd: accounting.adRevUsd,
              saasRevUsd: accounting.saasRevUsd,
              cplRevUsd: accounting.cplRevUsd,
              creatorPayoutUsd: accounting.creatorPayoutUsd,
              refundedCount: accounting.refundedCount,
              refundedUsd: accounting.refundedUsd,
            }
          : 'RESTRICTED_FOR_ROLE',
        telemetry,
        backupsCount: backups.length,
      });
      const gRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: `You are ORBIS AI Chief-of-Staff & Accountant. Answer the founder's question concisely in ${isVi ? 'Vietnamese' : 'English'} using ONLY these verified live database metrics (never invent numbers):\n${groundingContext}\n\nQuestion: "${q}"`,
                  },
                ],
              },
            ],
          }),
        }
      );
      if (gRes.ok) {
        const gJson = (await gRes.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
        const txt = gJson.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (txt) {
          answer = txt;
          engine = 'gemini-2.0-flash-grounded';
        }
      }
    } catch {
      // Seamless fallback to deterministic SQL Copilot
    }
  }

  return {
    question: q,
    topic,
    engine,
    answer,
    highlights,
    table,
    suggestedActions,
    generatedAt: new Date().toISOString(),
  };
}
