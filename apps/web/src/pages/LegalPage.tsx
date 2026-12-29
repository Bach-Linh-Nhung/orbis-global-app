import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, FileText, Scale, Sparkles, Download, Trash2, ArrowLeft } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';

export const LegalPage: React.FC = () => {
  const { user, selectedLang, notify, logout, setAuthModalOpen } = useApp();
  const [tab, setTab] = useState<'terms' | 'privacy' | 'merchant' | 'ai'>('terms');
  const [exporting, setExporting] = useState(false);
  const isVi = selectedLang === 'vi';

  const handleExportData = async () => {
    if (!user) {
      setAuthModalOpen(true);
      notify(isVi ? 'Vui lòng đăng nhập để tải dữ liệu cá nhân.' : 'Please sign in to export your personal data.', 'info');
      return;
    }
    setExporting(true);
    try {
      const payload = await apiRequest<Record<string, unknown>>('/auth/export-data');
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `orbis-personal-data-${user.id}.json`;
      a.click();
      URL.revokeObjectURL(url);
      notify(
        isVi
          ? 'Đã xuất dữ liệu cá nhân JSON (tuân thủ Luật 91/2025/QH15 & GDPR)!'
          : 'Personal data JSON exported (GDPR/PDPA compliant)!',
        'success'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Export failed', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    const ok = window.confirm(
      isVi
        ? 'Bạn có chắc chắn muốn xóa & ẩn danh vĩnh viễn tài khoản không? Thao tác này không thể hoàn tác.'
        : 'Are you sure you want to permanently anonymize & deactivate your account? This action cannot be undone.'
    );
    if (!ok) return;
    try {
      const res = await apiRequest<{ message: string }>('/auth/account', { method: 'DELETE' });
      notify(res.message, 'info');
      logout();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Account deletion blocked', 'error');
    }
  };

  return (
    <div data-no-translate="true" className="max-w-4xl mx-auto px-4 sm:px-6 py-6 pb-24 space-y-5">
      <Link to="/profile" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-rose-600">
        <ArrowLeft className="w-4 h-4" /> {isVi ? 'Quay lại Hồ sơ' : 'Back to Profile'}
      </Link>

      <div className="p-6 rounded-3xl bg-gradient-to-br from-slate-900 to-indigo-950 text-white space-y-2">
        <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-400">
          <ShieldCheck className="w-4 h-4" />{' '}
          {isVi ? 'Trung tâm Pháp lý, Bảo mật & Tuân thủ Toàn cầu ORBIS' : 'ORBIS Trust, Legal & Global Compliance Center'}
        </div>
        <h1 className="text-2xl font-display font-extrabold">
          {isVi ? 'Điều khoản, Quyền riêng tư & Tuân thủ Pháp luật' : 'Policies, Privacy & App Store Compliance'}
        </h1>
        <p className="text-xs text-slate-300">
          {isVi
            ? 'Tuân thủ Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15 (hiệu lực 01/01/2026), Luật Trí tuệ nhân tạo 134/2025/QH15, Luật Bảo vệ quyền lợi người tiêu dùng 19/2023/QH15, GDPR (EU) và chuẩn App Store / Google Play.'
            : 'Compliant with Vietnam Personal Data Protection Law 91/2025/QH15, AI Law 134/2025/QH15, GDPR (EU), PDPA (SG/TH), APPI (JP), Apple App Store Guideline 5.1.1(v), and Google Play Data Safety.'}
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {[
          { id: 'terms', label: isVi ? 'Điều khoản dịch vụ' : 'Terms of Service', icon: FileText },
          { id: 'privacy', label: isVi ? 'Dữ liệu cá nhân (Luật 91/2025)' : 'Privacy & Data Rights (GDPR)', icon: ShieldCheck },
          { id: 'merchant', label: isVi ? 'Chính sách Doanh nghiệp & Đối soát' : 'Merchant & Settlement Policy', icon: Scale },
          { id: 'ai', label: isVi ? 'Minh bạch AI & Quảng cáo' : 'AI & Ads Transparency', icon: Sparkles },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              type="button"
              key={item.id}
              onClick={() => setTab(item.id as typeof tab)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition ${
                tab === item.id
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950'
                  : 'bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'terms' && (
        <div className="p-6 rounded-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 space-y-3 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
            {isVi ? '1. Điều khoản sử dụng nền tảng ORBIS' : '1. ORBIS Platform Terms of Service'}
          </h2>
          {isVi ? (
            <>
              <p>
                <strong>Vai trò nền tảng trung gian:</strong> ORBIS là nền tảng khám phá, đặt chỗ, đánh giá và kết nối dịch vụ địa phương đa ngành nghề. Doanh nghiệp đối tác chịu trách nhiệm trực tiếp về chất lượng chuyên môn, giấy phép hành nghề và hóa đơn dịch vụ.
              </p>
              <p>
                <strong>Đảm bảo hoàn tiền Voucher chưa sử dụng:</strong> Voucher mua trên ORBIS nếu chưa quét mã QR sử dụng tại điểm bán được hoàn tiền ngay theo quy trình minh bạch. Mọi tranh chấp đều có thể gửi tới bộ phận An toàn & Tin cậy trong mục Cá nhân &gt; Đơn hàng.
              </p>
              <p>
                <strong>Quy tắc cộng đồng trung thực:</strong> Nghiêm cấm đánh giá giả mạo (fake review), spam liên kết, vu khống hoặc quảng cáo trá hình không công khai. Hệ thống AI chống gian lận sẽ tự động cách ly nội dung vi phạm.
              </p>
            </>
          ) : (
            <>
              <p>
                <strong>Marketplace Intermediary Role:</strong> ORBIS operates as a multi-vertical local discovery, reservation, and commerce platform connecting consumers with independent verified merchants across dining, hospitality, wellness, healthcare, automotive, home services, and lifestyle verticals.
              </p>
              <p>
                <strong>Anytime Unused Voucher Refund Guarantee:</strong> Unused group-buy vouchers purchased through ORBIS may be refunded instantly prior to on-site QR redemption. Merchant disputes can be escalated directly to Trust &amp; Safety from Profile &gt; Orders.
              </p>
              <p>
                <strong>Authentic Community Conduct:</strong> Paid fake reviews, brigading, spam links, or undisclosed commercial promotions are strictly prohibited and subject to automated AI Anti-Fraud quarantine and account suspension.
              </p>
            </>
          )}
        </div>
      )}

      {tab === 'privacy' && (
        <div className="p-6 rounded-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 space-y-4 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
            {isVi
              ? '2. Chính sách Bảo vệ Dữ liệu cá nhân (Luật 91/2025/QH15 & GDPR)'
              : '2. Global Privacy Policy & Data Controls'}
          </h2>
          {isVi ? (
            <>
              <p>
                <strong>Mục đích & Bảo mật dữ liệu:</strong> ORBIS chỉ thu thập dữ liệu tối thiểu phục vụ xác thực tài khoản, đặt chỗ và cá nhân hóa trải nghiệm. Mật khẩu được băm bằng thuật toán <code>scrypt</code>; phiên đăng nhập dùng JWT ký số HS256; thông tin thẻ thanh toán không lưu trên máy chủ ORBIS.
              </p>
              <p>
                <strong>Quyền của chủ thể dữ liệu theo Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 (hiệu lực từ 01/01/2026) &amp; GDPR:</strong> Bạn có quyền yêu cầu xem, tải toàn bộ bản sao dữ liệu cá nhân (hồ sơ, lịch đặt, đơn hàng, đánh giá, check-in) hoặc yêu cầu xóa/ẩn danh tài khoản ngay lập tức bên dưới.
              </p>
            </>
          ) : (
            <>
              <p>
                <strong>Data Minimized &amp; Protected:</strong> Passwords are salted and hashed with cryptographic <code>scrypt</code>; session tokens use signed HS256 JWT; payment cards are processed exclusively via PCI-DSS Level 1 gateways (Stripe) without raw card storage on ORBIS servers.
              </p>
              <p>
                <strong>Your GDPR / PDPA / Law 91/2025/QH15 Rights:</strong> You may download a complete machine-readable copy of your personal profile, bookings, orders, reviews, and check-ins, or request immediate self-service account anonymization below.
              </p>
            </>
          )}
          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              disabled={exporting}
              onClick={handleExportData}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
            >
              <Download className="w-4 h-4" />{' '}
              {exporting
                ? isVi
                  ? 'Đang xuất dữ liệu...'
                  : 'Exporting...'
                : isVi
                  ? 'Tải dữ liệu cá nhân của tôi (JSON)'
                  : 'Download My Personal Data (JSON)'}
            </button>
            <button
              type="button"
              onClick={handleDeleteAccount}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs font-bold cursor-pointer hover:bg-rose-50 dark:hover:bg-rose-950/30"
            >
              <Trash2 className="w-4 h-4" />{' '}
              {isVi ? 'Xóa & Ẩn danh tài khoản của tôi' : 'Deactivate & Anonymize My Account'}
            </button>
          </div>
        </div>
      )}

      {tab === 'merchant' && (
        <div className="p-6 rounded-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 space-y-3 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
            {isVi ? '3. Chính sách Đối tác Doanh nghiệp & Đối soát' : '3. Merchant Partner & Settlement Agreement'}
          </h2>
          {isVi ? (
            <>
              <p>
                <strong>Phí sàn & Đối soát minh bạch:</strong> Giao dịch Voucher O2O và Thanh toán nhanh áp dụng mức phí nền tảng công khai theo hợp đồng đối tác thương mại. Khi đơn hàng phát sinh từ liên kết giới thiệu của Nhà sáng tạo nội dung (Moments), hoa hồng được tự động chia sẻ từ phần phí nền tảng — Doanh nghiệp không bị thu thêm chi phí ngoài hợp đồng.
              </p>
              <p>
                <strong>Gói SaaS & Quảng cáo tự nguyện:</strong> Niêm yết cơ bản hoàn toàn miễn phí. Các gói Business Pro, Enterprise, quảng cáo CPC và Lead CPL đều có bảng thống kê hiệu quả theo thời gian thực.
              </p>
            </>
          ) : (
            <>
              <p>
                <strong>Transparent Settlement Policy:</strong> Standard O2O Voucher &amp; Instant Pay transactions follow transparent platform settlement terms set out in each commercial partner agreement. When a conversion originates from a Creator Moments referral link, creator attribution is funded from the platform settlement share — with zero extra cost to the Merchant.
              </p>
              <p>
                <strong>Merchant SaaS &amp; Optional Promotions:</strong> Starter listings are free. Optional Business Pro, Enterprise SaaS plans, CPC Sponsored Ads, and high-ticket CPL Leads are billed transparently with real-time ROI dashboards.
              </p>
            </>
          )}
        </div>
      )}

      {tab === 'ai' && (
        <div className="p-6 rounded-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 space-y-3 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
            {isVi ? '4. Minh bạch AI & Quảng cáo Tài trợ (Luật AI 134/2025/QH15)' : '4. AI Explainability & Sponsored Ads Charter'}
          </h2>
          {isVi ? (
            <>
              <p>
                <strong>Tách biệt tuyệt đối giữa Tự nhiên & Tài trợ:</strong> Các vị trí trả phí luôn được gắn nhãn "Được tài trợ" rõ ràng (tuân thủ Luật Bảo vệ quyền lợi người tiêu dùng 19/2023/QH15) và không bao giờ ảnh hưởng đến điểm đánh giá, Bảng xếp hạng hay kết quả Trợ lý AI Orbis Aura.
              </p>
              <p>
                <strong>AI có giải thích & Giới hạn ngành nhạy cảm:</strong> Mọi bản tóm tắt AI đều hiển thị chỉ số tin cậy, tỷ lệ tích cực/trung lập và nút báo cáo sai sót. Với nhóm ngành Y tế/Nha khoa/Thẩm mỹ, AI chỉ tổng hợp thông tin cơ sở niêm yết và không thay thế chẩn đoán của bác sĩ có chứng chỉ hành nghề.
              </p>
            </>
          ) : (
            <>
              <p>
                <strong>Strict Organic vs. Sponsored Separation:</strong> Paid Sponsored placements are always labeled explicitly and strictly excluded from organic ratings, Must-Visit Rankings, and Orbis Aura AI recommendations.
              </p>
              <p>
                <strong>Explainable AI &amp; Human Override:</strong> Every AI review consensus displays sentiment breakdowns, confidence scores, and a 1-click Report Inaccuracy control reviewed by Trust &amp; Safety staff.
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
};
