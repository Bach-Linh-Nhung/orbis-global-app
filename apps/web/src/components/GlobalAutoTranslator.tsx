import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';

// Persistent client-side cache: `${targetLang}::${coreText}` -> translatedText
const CLIENT_TRANSLATION_CACHE = new Map<string, string>();
// Track original text per DOM Text node so language switching NEVER double-translates!
const ORIGINAL_TEXT_MAP = new WeakMap<Text, string>();
const LAST_WRITTEN_MAP = new WeakMap<Text, string>();
const ORIGINAL_PLACEHOLDER_MAP = new WeakMap<HTMLElement, string>();
const LAST_PLACEHOLDER_MAP = new WeakMap<HTMLElement, string>();

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'CODE', 'PRE', 'SVG', 'PATH', 'IFRAME']);

// Instant client-side dictionary for common Vietnamese UI phrases (0ms flicker-free rendering)
const INSTANT_VI_UI: Record<string, string> = {
  'ORBIS Member Wallet & Profile': 'Ví Thành Viên & Hồ Sơ ORBIS',
  'Orbis Plus VIP Membership': 'Gói Hội Viên Orbis Plus VIP',
  'Upgrade to Orbis Plus': 'Nâng cấp Orbis Plus',
  'Active Orbis Plus VIP': 'Đang dùng Orbis Plus VIP',
  'Merchant App': 'Cổng Doanh nghiệp',
  'Admin App': 'Trang Quản trị',
  'Switch: Merchant': 'Đổi sang: Doanh nghiệp',
  'Switch: Admin': 'Đổi sang: Quản trị',
  'Copy Code': 'Sao chép mã',
  'Anytime Refund': 'Hoàn tiền mọi lúc',
  'Report Issue': 'Báo cáo sự cố',
  'Cancel': 'Hủy',
  'Mark all read': 'Đánh dấu đã đọc tất cả',
  'Paid': 'Đã thanh toán',
  'paid': 'Đã thanh toán',
  'redeemed': 'Đã sử dụng',
  'refunded': 'Đã hoàn tiền',
  'confirmed': 'Đã xác nhận',
  'completed': 'Hoàn thành',
  'cancelled': 'Đã hủy',
  'checked_in': 'Đã nhận chỗ',
  'Saved': 'Tiết kiệm',
  'Favorites': 'Đã lưu',
  'District 1': 'Quận 1',
  'District 1, Ho Chi Minh City': 'Quận 1, TP. Hồ Chí Minh',
  'District 2, Ho Chi Minh City': 'Quận 2, TP. Hồ Chí Minh',
  'District 3, Ho Chi Minh City': 'Quận 3, TP. Hồ Chí Minh',
  'Central, Ho Chi Minh City': 'Trung tâm, TP. Hồ Chí Minh',
  'Vouchers': 'Voucher QR',
  'Bookings': 'Đặt lịch',
  'Passport': 'Hộ chiếu',
  'Notifications': 'Thông báo',
  'Orbis Instant Pay': 'Thanh toán nhanh Orbis',
  'Trust': 'Độ tin cậy',
  'pts': 'điểm',
  'Guests': 'Khách',
  'Queue': 'Xếp hàng',
  'ahead': 'người phía trước',
  'min': 'phút',
  'Orbis Must-Visit 2026': 'Top Đáng Đến 2026',
  'Orbis Must-Eat 2026': 'Top Ẩm Thực 2026',
  'Orbis Must-Stay 2026': 'Top Lưu Trú 2026',
  'Orbis Must-Shop 2026': 'Top Mua Sắm 2026',
  'Pinnacle 3-Diamond': 'Đỉnh Cao 3 Kim Cương',
  'Pinnacle 2-Diamond': 'Đỉnh Cao 2 Kim Cương',
  'Pinnacle 1-Diamond': 'Đỉnh Cao 1 Kim Cương',
  'Top Wellness HCMC': 'Top Spa TP.HCM',
  'Top Tokyo Attraction': 'Điểm Đến Hàng Đầu Tokyo',
  'Seoul K-Beauty Icon': 'Biểu Tượng Làm Đẹp Seoul',
  'Verified Medical Excellence': 'Y Tế Chuẩn Quốc Tế',
  'Top Rated Home Services': 'Dịch Vụ Gia Đình Hàng Đầu',
  'Best Family Venue SG': 'Điểm Gia Đình Đẹp Nhất SG',
  'Top NYC Fitness': 'Top Thể Hình NYC',
  'Verified Pet Care Leader': 'Chăm Sóc Thú Cưng Uy Tín',
  'Top Auto Lab Dubai': 'Chăm Sóc Xe Hàng Đầu Dubai',
  'Paris Editorial Choice': 'Bình Chọn Biên Tập Paris',
  'Verified Education Excellence': 'Giáo Dục Chuẩn Quốc Tế',
  'Trending Nightlife Seoul': 'Giải Trí Nổi Bật Seoul',
  'Top Remote Workspace': 'Không Gian Làm Việc Hàng Đầu',
  'Following Creators': 'Nhà sáng tạo đang theo dõi',
  'City Explorer Passport & Badges': 'Hộ chiếu Khám phá Thành phố & Huy hiệu',
  'No vouchers or Instant Pay orders yet.': 'Chưa có voucher hoặc đơn thanh toán nhanh nào.',
  'Terms, Privacy, Data Export & Account Controls': 'Điều khoản, Quyền riêng tư, Xuất dữ liệu & Tài khoản',
  'ORBIS Global Super-App v1.0 · GDPR / PDPA & App Store Compliant': 'Siêu ứng dụng ORBIS v1.0 · Tuân thủ GDPR / PDPA & App Store',
  'Sign In / Create Account with Email': 'Đăng nhập / Tạo tài khoản bằng Email',
  'Extra +5% automatic savings on every Voucher & Instant Pay + Priority VIP Remote Queue (-50% wait).': 'Giảm thêm tự động +5% mọi Voucher & Thanh toán nhanh + Ưu tiên xếp hàng VIP (giảm 50% thời gian chờ).',
  'App Frame': 'Khung ĐT',
  'Exit App Frame': 'Thoát khung ĐT',
  'Check-In': 'Check-In',
  'Chat': 'Nhắn tin',
  'Compare PK': 'So sánh PK',
  'Route': 'Chỉ đường',
  'Open': 'Mở',
  'My GPS': 'Vị trí GPS',
  'All Global Cities': 'Tất cả thành phố toàn cầu',
  'World View (All Cities)': 'Toàn thế giới (Mọi thành phố)',
  'All Rankings': 'Tất cả bảng xếp hạng',
  'Reset Filters': 'Đặt lại bộ lọc',
  'Show All Global Rankings': 'Xem toàn bộ Bảng Xếp Hạng Toàn Cầu',
  'Overview': 'Tổng quan',
  '4-Tier RBAC & Users': 'Phân quyền & Users',
  'AI Fraud Queue': 'Chống gian lận AI',
  'Disputes': 'Khiếu nại',
  'Merchants & Awards': 'Doanh nghiệp & Top',
  'Finance & Settlement': 'Tài chính & Đối soát',
  'Global Markets & Ads': 'Thị trường & Ads',
  'Dynamic Verticals': 'Ngành nghề động',
  'Audit Logs': 'Nhật ký hệ thống',
  'System, Go-Live & Backup': 'Hệ thống & Sao lưu',
  'Refresh': 'Làm mới',
  'Platform GMV': 'Tổng GMV',
  'Total Platform Revenue': 'Tổng doanh thu',
  'Verified Ecosystem': 'Hệ sinh thái',
  'Trust & Safety Queue': 'Cần kiểm duyệt',
  'Action Center': 'Xử lý nhanh',
  'Open Ledger': 'Mở sổ cái',
  'Manage Staff': 'Quản lý nhân sự',
  'Revenue Architecture (5 Active Streams)': 'Cấu trúc doanh thu (5 dòng thu)',
  '4-Tier Corporate Permission Matrix': 'Ma trận phân quyền 4 cấp',
  'O2O Fee (8%)': 'Phí O2O 8%',
  'Ads (CPC)': 'Ads CPC',
  'SaaS + VIP': 'SaaS + VIP',
  'CPL Leads': 'CPL Leads',
  'Command Center': 'Ban điều hành',
  'Accounting & Growth': 'Kế toán & Tăng trưởng',
  'Operations & Trust': 'Vận hành & An toàn',
  'People & System': 'Nhân sự & Hệ thống',
  'AI Copilot & Accountant': 'Trợ lý AI & Kế toán',
  'Accounting & Settlement': 'Kế toán & Đối soát',
  'System, Audit & Backup': 'Hệ thống & Sao lưu',
  'Ask AI Accountant': 'Hỏi AI Kế toán',
  'Export Excel CSV': 'Xuất sổ CSV',
  'Ask AI': 'Hỏi AI',
  'Executive': 'Điều hành',
  'Trust & Operations': 'Kiểm duyệt & Vận hành',
  'Revenue & Growth': 'Doanh thu & Tăng trưởng',
  'Governance & Infra': 'Quản trị & Hạ tầng',
  'Capability': 'Quyền hạn chức năng',
  'Approve': 'Duyệt',
  'Reject': 'Từ chối',
  'Verify': 'Xác minh',
  'Suspend': 'Tạm khóa',
  'Reinstate': 'Mở khóa',
  'Resolve Case': 'Giải quyết',
  'Closed': 'Đã đóng',
  'Pause': 'Tạm dừng',
  'Resume': 'Tiếp tục',
  'Signed in as': 'Đang đăng nhập:',
  'Bookings, QR & SaaS': 'Đặt lịch, QR & SaaS',
  'Services & Vouchers': 'Dịch vụ & Voucher',
  'Services, Vouchers & Branches': 'Dịch vụ, Voucher & Chi nhánh',
  'Reviews & Replies': 'Đánh giá & Phản hồi',
  'Customer Chat': 'Tin nhắn khách hàng',
  'Orbis Promote Ads': 'Quảng cáo Promote',
  'Orbis Promote (Sponsored Ads)': 'Quảng cáo Orbis Promote',
  'Staff & 4-Tier RBAC': 'Nhân sự 4 cấp',
  '+ New Business': '+ Thêm doanh nghiệp',
  'Register Business': 'Đăng ký doanh nghiệp',
  'Operations': 'Vận hành',
  'Customer Engagement': 'Khách hàng',
  'Growth & Team': 'Tăng trưởng & Nhân sự',
  'Directions in Google Maps': 'Chỉ đường Google Maps',
  'All Topics': 'Tất cả chủ đề',
  'Publish Moment': 'Đăng khoảnh khắc',
  'Follow': 'Theo dõi',
  'Top Local Curators': 'Top Nhà đánh giá địa phương',
  'Insider Free Trials & Missions': 'Trải nghiệm miễn phí & Nhiệm vụ',
  'Join / Apply': 'Tham gia / Đăng ký',
  'Sponsored': 'Tài trợ',
  'Verified Business': 'Doanh nghiệp xác thực',
  'Merchant Portal': 'Cổng Doanh nghiệp',
  'Terms of Service': 'Điều khoản dịch vụ',
  'Privacy & Data Rights (GDPR)': 'Quyền riêng tư & Dữ liệu (GDPR)',
  'Merchant & Settlement Policy': 'Chính sách Doanh nghiệp & Đối soát',
  'AI & Ads Transparency': 'Minh bạch AI & Quảng cáo',
  'Back to Profile': 'Quay lại Hồ sơ',
  'Download My Personal Data (JSON)': 'Tải dữ liệu cá nhân (JSON)',
  'Deactivate & Anonymize My Account': 'Xóa & Ẩn danh tài khoản',
  'Reserve a Table': 'Đặt bàn',
  'Take Ticket': 'Lấy số xếp hàng',
  'Book Appointment': 'Đặt lịch hẹn',
  'Book Stay': 'Đặt phòng',
  'Purchase Service': 'Đặt dịch vụ',
  'Healthcare & Clinics': 'Y tế & Nha khoa',
  'Could not load rankings right now': 'Hiện chưa tải được bảng xếp hạng',
  'Retry': 'Thử lại',
  'Service / Package': 'Dịch vụ / Gói',
  'Date': 'Ngày',
  'Time': 'Giờ',
  'Notes': 'Ghi chú',
  'Confirm Table Reservation': 'Xác nhận đặt bàn',
  'Confirm Appointment': 'Xác nhận đặt lịch',
  'Confirm Stay Booking': 'Xác nhận đặt phòng',
  'Confirm Service Order': 'Xác nhận đặt dịch vụ',
  'Bill amount (USD)': 'Số tiền hóa đơn (USD)',
  'Room, allergies...': 'Phòng riêng, dị ứng...',
  'Pay': 'Thanh toán',
  'Live Wait': 'Chờ hiện tại',
  'Group-Buy Vouchers & Packages': 'Voucher & Gói ưu đãi',
  'Services, Menu & Transparent Pricing': 'Dịch vụ, Thực đơn & Bảng giá minh bạch',
  'Key Strengths': 'Điểm mạnh',
  'Watch-Outs': 'Điểm cần lưu ý',
  'Share': 'Chia sẻ',
  'CUISINE': 'Ẩm thực',
  'SIGNATURE DISH': 'Món đặc trưng',
  'DIETARY OPTIONS': 'Tùy chọn ăn uống',
  'DRESS CODE': 'Trang phục',
  'Positive': 'Tích cực',
  'Neutral': 'Trung lập',
  'Critical': 'Cần cải thiện',
  'FREE TRIAL': 'Dùng thử miễn phí',
  'Paid Partnership / Trial Disclosed': 'Hợp tác tài trợ / Dùng thử',
  'Add a comment...': 'Viết bình luận...',
  'Diamond Luminary': 'Hạng Kim Cương',
  'Platinum Creator': 'Hạng Bạch Kim',
  'Gold Insider': 'Hạng Vàng',
  'ORBIS TRUST RANKINGS & PINNACLE GUIDES': 'BẢNG XẾP HẠNG UY TÍN & ĐỈNH CAO ORBIS',
  'Curated rankings scored strictly on verified visits, anti-fraud trust index, and multi-dimensional reviews — zero paid ad influence.': 'Bảng xếp hạng tuyển chọn dựa trên lượt ghé thăm xác thực, chỉ số tin cậy chống gian lận và đánh giá đa chiều — hoàn toàn không chịu ảnh hưởng quảng cáo.',
  'Overview, Deals & Services': 'Tổng quan, Ưu đãi & Dịch vụ',
  'Experience Itinerary': 'Lịch trình trải nghiệm',
  'No mapped venues for this filter. Try switching to World View or All Verticals.': 'Không có địa điểm phù hợp bộ lọc này.',
  '★ Must-Visit': '★ Top Đáng Đến',
  '★ Must-Eat': '★ Top Ẩm Thực',
  '★ Must-Stay': '★ Top Lưu Trú',
  '★ Must-Shop': '★ Top Mua Sắm',
  '◆ Pinnacle Diamond': '◆ Đỉnh Cao Kim Cương',
  'Central': 'Trung tâm',
  'Orbis Aura AI Concierge': 'Trợ lý AI Orbis Aura',
  'Retry Search': 'Thử lại',
  'Find a relaxing organic spa or herbal massage in Ho Chi Minh City': 'Tìm spa thư giãn hữu cơ hoặc massage thảo mộc tại TP.HCM',
  'Luxury ryokan hotel with onsen in Tokyo for anniversary': 'Khách sạn ryokan cao cấp có onsen ở Tokyo cho dịp kỷ niệm',
  'EV ceramic detailing lab in Dubai with transparent pricing': 'Trung tâm chăm sóc xe điện ceramic ở Dubai giá minh bạch',
  'Best traveler gym with cold plunge and sauna in New York': 'Phòng gym tốt nhất có bể ngâm lạnh và sauna ở New York',
};

const ENGLISH_UI_WORDS =
  /\b(the|and|for|with|your|from|this|that|paid|saved|book|books|order|orders|review|reviews|merchant|admin|switch|sign|cancel|refund|report|issue|upgrade|follow|verified|active|pending|status|total|settings|privacy|terms|profile|wallet|account|email|password|search|filter|sort|open|closed|save|saved|check|chat|queue|instant|pay|voucher|vouchers|points|badge|badges|stamps|alerts|notifications|mark|all|read|copy|code|delete|download|export|create|add|edit|remove|close|submit|send|reply|replying|loading|no|yet|anytime|before|redemption|extra|automatic|savings|priority|wait|remote|explore|rankings|global|cities|places|verticals|revenue|platform|system|backup|snapshots|disputes|fraud|staff|users|role|level|trust|score|sponsored|organic|recommended|highest|lowest|nearest|price|duration|date|time|guests|party|notes|select|apply|join|publish|share|comment|helpful|ask|everyone|answer|about|locations|branches|services|menu|pricing|free|trial|trials|missions|leaderboard|curators|studio|commission|conversions|views|earned)\b/i;

function shouldSkipText(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < 2) return true;
  // Pure numbers, currency, ratings, dates, symbols, codes (ORB-XXXX, LV8, $165, 4.9, +84...)
  if (/^[\d\s.,:%$₫¥€£₩฿+\-–—/·•★☆✓⚠🔒▶🌍🏅◆→←#()]+$/.test(trimmed)) return true;
  if (/^ORBIS$/i.test(trimmed)) return true;
  // Never translate URLs, domains, emails, or license codes
  if (/https?:\/\/|\.(com|vn|org|net|io|sg|jp|kr|ae|fr|uk|edu)\b|@/i.test(trimmed)) return true;
  if (/^[A-Z0-9]{2,}-[A-Z0-9-]{2,}$/.test(trimmed)) return true;
  if (/^ORB-[A-Z0-9-]+$/i.test(trimmed)) return true;
  if (/^LV\d+$/i.test(trimmed)) return true;
  if (/^L[1-4]$/i.test(trimmed)) return true;
  if (/^PK$/i.test(trimmed)) return true;
  if (/^[A-Z0-9_]{3,}$/.test(trimmed) && trimmed.includes('_')) return true;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return true;
  if (/^https?:\/\//i.test(trimmed)) return true;
  if (/^@\w+/.test(trimmed)) return true;
  if (/^#/.test(trimmed)) return true;
  return false;
}

function isInsideNoTranslate(node: Node | null): boolean {
  let curr: HTMLElement | null = node instanceof HTMLElement ? node : node?.parentElement || null;
  while (curr) {
    if (SKIP_TAGS.has(curr.tagName)) return true;
    if (curr.getAttribute('data-no-translate') === 'true') return true;
    if (curr.classList?.contains('font-mono')) return true;
    if (curr.classList?.contains('leaflet-container')) return true;
    curr = curr.parentElement;
  }
  return false;
}

// Strip decorative wrapper punctuation GREEDILY around a text node fragment so " · Paid " -> prefix " · ", core "Paid", suffix " "
function splitWrapper(raw: string): { prefix: string; core: string; suffix: string } {
  const m = raw.match(/^([\s·•|()[\]—–\-:✓★◆🏅→←+]*)(.*?)([\s·•|()[\]—–\-:→←]*)$/s);
  if (!m) return { prefix: '', core: raw.trim(), suffix: '' };
  return { prefix: m[1] || '', core: m[2] || '', suffix: m[3] || '' };
}

function detectQuickLang(text: string): string {
  if (/[\u0600-\u06FF]/.test(text)) return 'ar';
  if (/[\uAC00-\uD7AF]/.test(text)) return 'ko';
  if (/[\u3040-\u30FF]/.test(text)) return 'ja';
  if (/[\u0E00-\u0E7F]/.test(text)) return 'th';
  if (/[\u4E00-\u9FFF]/.test(text)) return 'zh';
  // If text contains obvious English UI words, do NOT misclassify it as Vietnamese even if a proper noun has diacritics!
  if (ENGLISH_UI_WORDS.test(text)) {
    const viCommon = (text.match(/\b(và|của|rất|không|nhưng|được|người|dịch vụ|tuyệt|sạch|cấp|quản trị|khám phá|đánh giá|trang|bảng|xếp hạng|nhân sự|doanh nghiệp|thành phố|ngôn ngữ|tài khoản|hồ sơ)\b/gi) || []).length;
    if (viCommon < 2) return 'en';
  }
  const viExclusive = (text.match(/[ăđơưĂĐƠƯạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỷỹỵ]/gi) || []).length;
  const viCommon = (text.match(/\b(và|của|rất|không|nhưng|được|người|dịch|vụ|tuyệt|sạch|cấp|quản|khám|phá|đánh|giá|bạn|tài|khoản|trang|mục|chọn|nhấn)\b/gi) || []).length;
  if (viExclusive >= 2 || viCommon >= 2 || (text.length < 28 && viExclusive >= 1 && !ENGLISH_UI_WORDS.test(text))) return 'vi';
  return 'en';
}

function getInstantLocalTranslation(core: string, targetLang: string): string | null {
  if (targetLang === 'vi' && INSTANT_VI_UI[core]) {
    return INSTANT_VI_UI[core];
  }
  return null;
}

export const GlobalAutoTranslator: React.FC = () => {
  const { selectedLang, autoTranslate } = useApp();
  const location = useLocation();
  const isMutatingRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const activeLangRef = useRef(selectedLang);
  const inFlightKeysRef = useRef(new Set<string>());

  activeLangRef.current = selectedLang;

  useLayoutEffect(() => {
    const root = document.getElementById('root');
    if (!root) return;

    const restoreAllOriginals = () => {
      isMutatingRef.current = true;
      try {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let n: Node | null;
        while ((n = walker.nextNode())) {
          const textNode = n as Text;
          const orig = ORIGINAL_TEXT_MAP.get(textNode);
          if (orig !== undefined && textNode.nodeValue !== orig) {
            textNode.nodeValue = orig;
            LAST_WRITTEN_MAP.delete(textNode);
          }
        }
        root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input[placeholder], textarea[placeholder]').forEach((el) => {
          const orig = ORIGINAL_PLACEHOLDER_MAP.get(el);
          if (orig !== undefined && el.placeholder !== orig) {
            el.placeholder = orig;
            LAST_PLACEHOLDER_MAP.delete(el);
          }
        });
      } finally {
        isMutatingRef.current = false;
      }
    };

    if (!autoTranslate) {
      restoreAllOriginals();
      return;
    }

    const collectAndApply = (lang: string): Array<{ id: string; text: string }> => {
      const toFetchMap = new Map<string, string>();
      isMutatingRef.current = true;
      try {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let n: Node | null;
        while ((n = walker.nextNode())) {
          const textNode = n as Text;
          if (isInsideNoTranslate(textNode)) continue;
          const currentVal = textNode.nodeValue || '';
          const lastWritten = LAST_WRITTEN_MAP.get(textNode);
          let orig = ORIGINAL_TEXT_MAP.get(textNode);

          // If React updated this text node to a brand-new value, record the new original
          if (orig === undefined || (lastWritten !== undefined && currentVal !== lastWritten && currentVal !== orig)) {
            orig = currentVal;
            ORIGINAL_TEXT_MAP.set(textNode, orig);
            LAST_WRITTEN_MAP.delete(textNode);
          }

          const { prefix, core, suffix } = splitWrapper(orig);
          if (!core || shouldSkipText(core)) continue;

          // If already in target language, restore original cleanly
          if (detectQuickLang(core) === lang) {
            if (textNode.nodeValue !== orig) {
              textNode.nodeValue = orig;
            }
            LAST_WRITTEN_MAP.set(textNode, orig);
            continue;
          }

          const cacheKey = `${lang}::${core}`;
          let tr = CLIENT_TRANSLATION_CACHE.get(cacheKey);
          if (!tr) {
            const instant = getInstantLocalTranslation(core, lang);
            if (instant) {
              CLIENT_TRANSLATION_CACHE.set(cacheKey, instant);
              tr = instant;
            }
          }

          if (tr) {
            const nextVal = `${prefix}${tr}${suffix}`;
            if (textNode.nodeValue !== nextVal) {
              textNode.nodeValue = nextVal;
            }
            LAST_WRITTEN_MAP.set(textNode, nextVal);
          } else {
            // Restore original text immediately so stale text from previous language (e.g. zh -> ko) never leaks
            if (textNode.nodeValue !== orig) {
              textNode.nodeValue = orig;
              LAST_WRITTEN_MAP.delete(textNode);
            }
            if (!inFlightKeysRef.current.has(cacheKey) && !toFetchMap.has(core)) {
              toFetchMap.set(core, `t_${toFetchMap.size}`);
            }
          }
        }

        // Also translate input/textarea placeholders
        root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input[placeholder], textarea[placeholder]').forEach((el) => {
          if (isInsideNoTranslate(el)) return;
          const currentPh = el.placeholder || '';
          const lastPh = LAST_PLACEHOLDER_MAP.get(el);
          let orig = ORIGINAL_PLACEHOLDER_MAP.get(el);
          if (orig === undefined || (lastPh !== undefined && currentPh !== lastPh && currentPh !== orig)) {
            orig = currentPh;
            ORIGINAL_PLACEHOLDER_MAP.set(el, orig);
            LAST_PLACEHOLDER_MAP.delete(el);
          }
          const core = orig.trim();
          if (!core || shouldSkipText(core)) return;
          if (detectQuickLang(core) === lang) {
            if (el.placeholder !== orig) el.placeholder = orig;
            LAST_PLACEHOLDER_MAP.set(el, orig);
            return;
          }
          const cacheKey = `${lang}::${core}`;
          let tr = CLIENT_TRANSLATION_CACHE.get(cacheKey);
          if (!tr) {
            const instant = getInstantLocalTranslation(core, lang);
            if (instant) {
              CLIENT_TRANSLATION_CACHE.set(cacheKey, instant);
              tr = instant;
            }
          }
          if (tr) {
            if (el.placeholder !== tr) el.placeholder = tr;
            LAST_PLACEHOLDER_MAP.set(el, tr);
          } else {
            if (el.placeholder !== orig) {
              el.placeholder = orig;
              LAST_PLACEHOLDER_MAP.delete(el);
            }
            if (!inFlightKeysRef.current.has(cacheKey) && !toFetchMap.has(core)) {
              toFetchMap.set(core, `t_${toFetchMap.size}`);
            }
          }
        });
      } finally {
        isMutatingRef.current = false;
      }

      return Array.from(toFetchMap.entries()).map(([text, id]) => ({ id, text }));
    };

    const scanAndTranslate = async () => {
      const targetLang = activeLangRef.current;
      const missing = collectAndApply(targetLang);
      if (missing.length === 0) return;

      // Mark keys in-flight to avoid duplicate network calls, NEVER drop completed translations!
      for (const item of missing) {
        inFlightKeysRef.current.add(`${targetLang}::${item.text}`);
      }

      try {
        for (let i = 0; i < missing.length; i += 80) {
          const slice = missing.slice(i, i + 80);
          try {
            const res = await apiRequest<{
              translations: Record<string, { originalText: string; translatedText: string; provider?: string }>;
            }>('/meta/translate', {
              method: 'POST',
              body: JSON.stringify({ targetLang, items: slice }),
            });
            for (const entry of Object.values(res.translations || {})) {
              // Never poison client cache with offline-passthrough failures!
              if (entry?.originalText && entry?.translatedText && entry.provider !== 'offline-passthrough') {
                CLIENT_TRANSLATION_CACHE.set(`${targetLang}::${entry.originalText}`, entry.translatedText);
              }
            }
            // Immediately apply to live DOM if user is still on the same language!
            if (activeLangRef.current === targetLang) {
              collectAndApply(targetLang);
            }
          } catch {
            // Allow retry on next scan
          }
        }
      } finally {
        for (const item of missing) {
          inFlightKeysRef.current.delete(`${targetLang}::${item.text}`);
        }
      }
    };

    const scheduleScan = (delay = 90) => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        scanAndTranslate();
      }, delay);
    };

    // Immediate synchronous cache sweep + async fetch for uncached strings
    collectAndApply(selectedLang);
    scheduleScan(40);
    // Secondary catch-up sweep for delayed async API renders
    const catchupTimer = window.setTimeout(() => {
      scanAndTranslate();
    }, 650);

    const observer = new MutationObserver(() => {
      if (isMutatingRef.current) return;
      scheduleScan(90);
    });
    observer.observe(root, { childList: true, subtree: true, characterData: true });

    return () => {
      observer.disconnect();
      if (timerRef.current) window.clearTimeout(timerRef.current);
      window.clearTimeout(catchupTimer);
      restoreAllOriginals();
    };
  }, [selectedLang, autoTranslate, location.pathname, location.search]);

  return null;
};
