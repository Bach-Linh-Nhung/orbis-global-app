import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, FileText, Scale, Sparkles, Download, Trash2, ArrowLeft } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import { TranslatableText } from '../components/TranslatableText';

export const LegalPage: React.FC = () => {
  const { user, selectedLang, notify, logout, setAuthModalOpen } = useApp();
  const [tab, setTab] = useState<'terms' | 'privacy' | 'merchant' | 'ai'>('terms');
  const [exporting, setExporting] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const isVi = selectedLang === 'vi';

  const LEGAL_UI: Record<string, {
    back: string; badge: string; title: string; subtitle: string;
    tabs: { terms: string; privacy: string; merchant: string; ai: string };
    headings: { terms: string; privacy: string; merchant: string; ai: string };
    statusNotice: string; viewOriginal: string; viewLocalized: string;
  }> = {
    vi: {
      back: 'Quay lại Hồ sơ',
      badge: 'Trung tâm Pháp lý, Bảo mật & Tuân thủ Toàn cầu ORBIS',
      title: 'Điều khoản, Quyền riêng tư & Tuân thủ Pháp luật',
      subtitle: 'Tuân thủ Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15 (hiệu lực 01/01/2026), Luật Trí tuệ nhân tạo 134/2025/QH15, Luật Bảo vệ quyền lợi người tiêu dùng 19/2023/QH15, GDPR (EU) và chuẩn App Store / Google Play.',
      tabs: { terms: 'Điều khoản dịch vụ', privacy: 'Dữ liệu cá nhân (Luật 91/2025)', merchant: 'Chính sách Doanh nghiệp & Đối soát', ai: 'Minh bạch AI & Quảng cáo' },
      headings: { terms: '1. Điều khoản sử dụng nền tảng ORBIS', privacy: '2. Chính sách Bảo vệ Dữ liệu cá nhân (Luật 91/2025/QH15 & GDPR)', merchant: '3. Chính sách Đối tác Doanh nghiệp & Đối soát', ai: '4. Minh bạch AI & Quảng cáo Tài trợ (Luật AI 134/2025/QH15)' },
      statusNotice: '',
      viewOriginal: 'Xem bản gốc (EN)',
      viewLocalized: 'Xem bản tiếng Việt',
    },
    en: {
      back: 'Back to Profile',
      badge: 'ORBIS Trust, Legal & Global Compliance Center',
      title: 'Policies, Privacy & App Store Compliance',
      subtitle: 'Compliant with Vietnam Personal Data Protection Law 91/2025/QH15, AI Law 134/2025/QH15, GDPR (EU), PDPA (SG/TH), APPI (JP), Apple App Store Guideline 5.1.1(v), and Google Play Data Safety.',
      tabs: { terms: 'Terms of Service', privacy: 'Privacy & Data Rights (GDPR)', merchant: 'Merchant & Settlement Policy', ai: 'AI & Ads Transparency' },
      headings: { terms: '1. ORBIS Platform Terms of Service', privacy: '2. Global Privacy Charter & User Rights (PDPA / GDPR / APPI)', merchant: '3. Merchant Partner & Settlement Agreement', ai: '4. AI Explainability & Sponsored Ads Charter' },
      statusNotice: '',
      viewOriginal: 'View Original',
      viewLocalized: 'View English',
    },
    ja: {
      back: 'プロフィールに戻る',
      badge: 'ORBIS 法務・プライバシー・グローバルコンプライアンス',
      title: '利用規約・プライバシー・法令遵守センター',
      subtitle: '日本の個人情報保護法（APPI）、EU GDPR、ベトナム個人情報保護法 91/2025/QH15・AI法 134/2025/QH15、App Store / Google Play 基準に準拠しています。',
      tabs: { terms: '利用規約', privacy: '個人情報・プライバシー権', merchant: '加盟店・精算ポリシー', ai: 'AI透明性・広告表記' },
      headings: { terms: '1. ORBIS プラットフォーム利用規約', privacy: '2. グローバルプライバシー憲章・個人データ権利', merchant: '3. 加盟店パートナー・精算ポリシー', ai: '4. AI説明責任・スポンサー広告憲章' },
      statusNotice: '※現在、日本語の法的要約を表示しています。正式な法的原文（英語）は右のボタンから確認できます。',
      viewOriginal: '原文（英語）を表示',
      viewLocalized: '日本語要約を表示',
    },
    ko: {
      back: '프로필로 돌아가기',
      badge: 'ORBIS 법무·개인정보·글로벌 컴플라이언스 센터',
      title: '이용약관, 개인정보 보호 및 규정 준수',
      subtitle: '개인정보 보호법(GDPR, APPI, PDPA, 베트남 법 91/2025/QH15), AI 법 134/2025/QH15 및 앱스토어 정책을 준수합니다.',
      tabs: { terms: '서비스 이용약관', privacy: '개인정보 및 데이터 권리', merchant: '파트너 및 정산 정책', ai: 'AI 투명성 및 광고 원칙' },
      headings: { terms: '1. ORBIS 플랫폼 이용약관', privacy: '2. 글로벌 개인정보 보호 헌장 및 이용자 권리', merchant: '3. 가맹점 파트너 및 정산 정책', ai: '4. AI 설명 가능성 및 스폰서 광고 원칙' },
      statusNotice: '※현재 한국어 법적 요약을 표시하고 있습니다. 공식 원문(영어)은 옆 버튼으로 확인할 수 있습니다.',
      viewOriginal: '원문(영어) 보기',
      viewLocalized: '한국어 요약 보기',
    },
    zh: {
      back: '返回个人中心',
      badge: 'ORBIS 法务、隐私与全球合规中心',
      title: '服务条款、隐私权与合规说明',
      subtitle: '符合欧盟 GDPR、新加坡/泰国 PDPA、日本 APPI、越南个人数据保护法 91/2025/QH15 与 AI 法 134/2025/QH15 及应用商店规范。',
      tabs: { terms: '服务条款', privacy: '隐私与数据权利', merchant: '商户合作与结算政策', ai: 'AI 透明度与广告规范' },
      headings: { terms: '1. ORBIS 平台服务条款', privacy: '2. 全球隐私宪章与用户数据权利', merchant: '3. 商户合作与结算协议', ai: '4. AI 可解释性与赞助广告准则' },
      statusNotice: '※当前显示中文法律摘要，如需查看英文正式原文请点击右侧按钮。',
      viewOriginal: '查看英文原文',
      viewLocalized: '查看中文摘要',
    },
    fr: {
      back: 'Retour au profil',
      badge: 'Centre Juridique, Confidentialité & Conformité ORBIS',
      title: 'Conditions, Confidentialité & Conformité',
      subtitle: 'Conforme au RGPD (UE), PDPA, APPI, à la loi sur les données personnelles 91/2025/QH15, à la loi IA 134/2025/QH15 et aux directives App Store.',
      tabs: { terms: 'Conditions d’utilisation', privacy: 'Confidentialité & Droits', merchant: 'Politique Partenaires & Règlement', ai: 'Transparence IA & Publicités' },
      headings: { terms: '1. Conditions générales de la plateforme ORBIS', privacy: '2. Charte de confidentialité et droits des utilisateurs', merchant: '3. Accord Partenaire Marchand & Règlement', ai: '4. Charte d’explicabilité IA et annonces sponsorisées' },
      statusNotice: 'Résumé juridique en français affiché. Vous pouvez consulter le texte original anglais via le bouton ci-contre.',
      viewOriginal: 'Voir l’original (EN)',
      viewLocalized: 'Voir le résumé (FR)',
    },
    es: {
      back: 'Volver al perfil',
      badge: 'Centro Legal, Privacidad y Cumplimiento ORBIS',
      title: 'Términos, Privacidad y Cumplimiento Global',
      subtitle: 'Cumple con GDPR (UE), PDPA, APPI, Ley de Datos Personales 91/2025/QH15, Ley de IA 134/2025/QH15 y normas de App Store.',
      tabs: { terms: 'Términos de servicio', privacy: 'Privacidad y derechos', merchant: 'Política comercial y liquidación', ai: 'Transparencia de IA y anuncios' },
      headings: { terms: '1. Términos de servicio de la plataforma ORBIS', privacy: '2. Carta global de privacidad y derechos de datos', merchant: '3. Acuerdo de socios comerciales y liquidación', ai: '4. Carta de explicabilidad de IA y anuncios patrocinados' },
      statusNotice: 'Se muestra el resumen legal en español. Puede consultar el texto original en inglés con el botón adjunto.',
      viewOriginal: 'Ver original (EN)',
      viewLocalized: 'Ver resumen (ES)',
    },
    de: {
      back: 'Zurück zum Profil',
      badge: 'ORBIS Recht, Datenschutz & Compliance-Center',
      title: 'Richtlinien, Datenschutz & Compliance',
      subtitle: 'Konform mit DSGVO (EU), PDPA, APPI, Datenschutzgesetz 91/2025/QH15, KI-Gesetz 134/2025/QH15 sowie App-Store-Richtlinien.',
      tabs: { terms: 'Nutzungsbedingungen', privacy: 'Datenschutz & Rechte', merchant: 'Händler- & Abrechnungsrichtlinie', ai: 'KI-Transparenz & Werbung' },
      headings: { terms: '1. Nutzungsbedingungen der ORBIS-Plattform', privacy: '2. Globale Datenschutzcharta & Nutzerrechte', merchant: '3. Händlerpartner- & Abrechnungsvereinbarung', ai: '4. Charta für KI-Erklärbarkeit & gesponserte Anzeigen' },
      statusNotice: 'Deutsche rechtliche Zusammenfassung wird angezeigt. Das englische Original kann über die Schaltfläche angezeigt werden.',
      viewOriginal: 'Original (EN) anzeigen',
      viewLocalized: 'Zusammenfassung (DE)',
    },
    ar: {
      back: 'العودة إلى الملف الشخصي',
      badge: 'مركز أوربس القانوني والخصوصية والامتثال العالمي',
      title: 'الشروط والخصوصية والامتثال التنظيمي',
      subtitle: 'متوافق مع اللائحة الأوروبية GDPR وقوانين حماية البيانات والذكاء الاصطناعي ومعايير متاجر التطبيقات العالمية.',
      tabs: { terms: 'شروط الخدمة', privacy: 'الخصوصية وحقوق البيانات', merchant: 'سياسة الشركاء والتسوية', ai: 'شفافية الذكاء الاصطناعي والإعلانات' },
      headings: { terms: '1. شروط استخدام منصة أوربس', privacy: '2. ميثاق الخصوصية العالمي وحقوق البيانات', merchant: '3. اتفاقية شركاء الأعمال والتسوية المالية', ai: '4. ميثاق شفافية الذكاء الاصطناعي والإعلانات الممولة' },
      statusNotice: 'يتم عرض الملخص القانوني باللغة العربية. يمكنك عرض النص الإنجليزي الأصلي عبر الزر المجاور.',
      viewOriginal: 'عرض النص الأصلي (EN)',
      viewLocalized: 'عرض الملخص (AR)',
    },
    th: {
      back: 'กลับไปยังโปรไฟล์',
      badge: 'ศูนย์กฎหมาย ความเป็นส่วนตัว และการปฏิบัติตามข้อกำหนด ORBIS',
      title: 'ข้อกำหนด ความเป็นส่วนตัว และการปฏิบัติตามกฎหมาย',
      subtitle: 'สอดคล้องกับ PDPA, GDPR (EU), APPI, กฎหมายคุ้มครองข้อมูลส่วนบุคคล 91/2025/QH15, กฎหมาย AI 134/2025/QH15 และมาตรฐาน App Store',
      tabs: { terms: 'ข้อกำหนดการให้บริการ', privacy: 'ความเป็นส่วนตัวและสิทธิ์ข้อมูล', merchant: 'นโยบายร้านค้าและการชำระเงิน', ai: 'ความโปร่งใส AI และโฆษณา' },
      headings: { terms: '1. ข้อกำหนดการใช้งานแพลตฟอร์ม ORBIS', privacy: '2. กฎบัตรความเป็นส่วนตัวสากลและสิทธิ์ข้อมูลผู้ใช้', merchant: '3. ข้อตกลงพันธมิตรร้านค้าและการชำระเงิน', ai: '4. กฎบัตรความโปร่งใสของ AI และโฆษณาสนับสนุน' },
      statusNotice: 'กำลังแสดงสรุปข้อกำหนดภาษาไทย สามารถดูต้นฉบับภาษาอังกฤษได้จากปุ่มด้านข้าง',
      viewOriginal: 'ดูต้นฉบับ (EN)',
      viewLocalized: 'ดูสรุปภาษาไทย',
    },
  };
  const ui = LEGAL_UI[selectedLang] || LEGAL_UI.en;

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
        <ArrowLeft className="w-4 h-4" /> {ui.back}
      </Link>

      <div className="p-6 rounded-3xl bg-gradient-to-br from-slate-900 to-indigo-950 text-white space-y-2">
        <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-400">
          <ShieldCheck className="w-4 h-4" /> {ui.badge}
        </div>
        <h1 className="text-2xl font-display font-extrabold">{ui.title}</h1>
        <p className="text-xs text-slate-300">{ui.subtitle}</p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {[
          { id: 'terms', label: ui.tabs.terms, icon: FileText },
          { id: 'privacy', label: ui.tabs.privacy, icon: ShieldCheck },
          { id: 'merchant', label: ui.tabs.merchant, icon: Scale },
          { id: 'ai', label: ui.tabs.ai, icon: Sparkles },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              type="button"
              key={item.id}
              onClick={() => setTab(item.id as typeof tab)}
              className={`inline-flex items-center justify-start gap-1.5 px-2.5 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-bold cursor-pointer transition text-start leading-snug ${
                tab === item.id
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950'
                  : 'bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" /> <span className="whitespace-normal break-words">{item.label}</span>
            </button>
          );
        })}
      </div>

      {ui.statusNotice && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200">
          <span>{ui.statusNotice}</span>
          <button
            type="button"
            onClick={() => setShowOriginal((v) => !v)}
            className="px-3 py-1 rounded-full bg-white dark:bg-zinc-900 border border-amber-300 dark:border-amber-700 font-bold text-[11px] cursor-pointer"
          >
            {showOriginal ? ui.viewLocalized : ui.viewOriginal}
          </button>
        </div>
      )}

      {tab === 'terms' && (
        <div className="p-6 rounded-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 space-y-3 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">{ui.headings.terms}</h2>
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
          ) : selectedLang !== 'en' && !showOriginal ? (
            <div className="space-y-3">
              <TranslatableText sourceLang="en" compact allowAuto text="Marketplace Intermediary Role: ORBIS operates as a multi-vertical local discovery, reservation, and commerce platform connecting consumers with independent verified merchants across dining, hospitality, wellness, healthcare, automotive, home services, and lifestyle verticals." />
              <TranslatableText sourceLang="en" compact allowAuto text="Anytime Unused Voucher Refund Guarantee: Unused group-buy vouchers purchased through ORBIS may be refunded instantly prior to on-site QR redemption. Merchant disputes can be escalated directly to Trust & Safety from Profile > Orders." />
              <TranslatableText sourceLang="en" compact allowAuto text="Authentic Community Conduct: Paid fake reviews, brigading, spam links, or undisclosed commercial promotions are strictly prohibited and subject to automated AI Anti-Fraud quarantine and account suspension." />
            </div>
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
          <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">{ui.headings.privacy}</h2>
          {isVi ? (
            <>
              <p>
                <strong>Mục đích & Bảo mật dữ liệu:</strong> ORBIS chỉ thu thập dữ liệu tối thiểu phục vụ xác thực tài khoản, đặt chỗ và cá nhân hóa trải nghiệm. Mật khẩu được băm bằng thuật toán <code>scrypt</code>; phiên đăng nhập dùng JWT ký số HS256; thông tin thẻ thanh toán không lưu trên máy chủ ORBIS.
              </p>
              <p>
                <strong>Quyền của chủ thể dữ liệu theo Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 (hiệu lực từ 01/01/2026) &amp; GDPR:</strong> Bạn có quyền yêu cầu xem, tải toàn bộ bản sao dữ liệu cá nhân (hồ sơ, lịch đặt, đơn hàng, đánh giá, check-in) hoặc yêu cầu xóa/ẩn danh tài khoản ngay lập tức bên dưới.
              </p>
            </>
          ) : selectedLang !== 'en' && !showOriginal ? (
            <div className="space-y-3">
              <TranslatableText sourceLang="en" compact allowAuto text="Data Minimized & Protected: Passwords are salted and hashed with cryptographic scrypt; session tokens use signed HS256 JWT; payment cards are processed exclusively via PCI-DSS Level 1 gateways (Stripe) without raw card storage on ORBIS servers." />
              <TranslatableText sourceLang="en" compact allowAuto text="Your GDPR / PDPA / Law 91/2025/QH15 Rights: You may download a complete machine-readable copy of your personal profile, bookings, orders, reviews, and check-ins, or request immediate self-service account anonymization below." />
            </div>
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
          <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">{ui.headings.merchant}</h2>
          {isVi ? (
            <>
              <p>
                <strong>Phí sàn & Đối soát minh bạch:</strong> Giao dịch Voucher O2O và Thanh toán nhanh áp dụng mức phí nền tảng công khai theo hợp đồng đối tác thương mại. Khi đơn hàng phát sinh từ liên kết giới thiệu của Nhà sáng tạo nội dung (Moments), hoa hồng được tự động chia sẻ từ phần phí nền tảng — Doanh nghiệp không bị thu thêm chi phí ngoài hợp đồng.
              </p>
              <p>
                <strong>Gói SaaS & Quảng cáo tự nguyện:</strong> Niêm yết cơ bản hoàn toàn miễn phí. Các gói Business Pro, Enterprise, quảng cáo CPC và Lead CPL đều có bảng thống kê hiệu quả theo thời gian thực.
              </p>
            </>
          ) : selectedLang !== 'en' && !showOriginal ? (
            <div className="space-y-3">
              <TranslatableText sourceLang="en" compact allowAuto text="Transparent Settlement Policy: Standard O2O Voucher & Instant Pay transactions follow transparent platform settlement terms set out in each commercial partner agreement. When a conversion originates from a Creator Moments referral link, creator attribution is funded from the platform settlement share — with zero extra cost to the Merchant." />
              <TranslatableText sourceLang="en" compact allowAuto text="Merchant SaaS & Optional Promotions: Starter listings are free. Optional Business Pro, Enterprise SaaS plans, CPC Sponsored Ads, and high-ticket CPL Leads are billed transparently with real-time ROI dashboards." />
            </div>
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
          <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">{ui.headings.ai}</h2>
          {isVi ? (
            <>
              <p>
                <strong>Tách biệt tuyệt đối giữa Tự nhiên & Tài trợ:</strong> Các vị trí trả phí luôn được gắn nhãn "Được tài trợ" rõ ràng (tuân thủ Luật Bảo vệ quyền lợi người tiêu dùng 19/2023/QH15) và không bao giờ ảnh hưởng đến điểm đánh giá, Bảng xếp hạng hay kết quả Trợ lý AI Orbis Aura.
              </p>
              <p>
                <strong>AI có giải thích & Giới hạn ngành nhạy cảm:</strong> Mọi bản tóm tắt AI đều hiển thị chỉ số tin cậy, tỷ lệ tích cực/trung lập và nút báo cáo sai sót. Với nhóm ngành Y tế/Nha khoa/Thẩm mỹ, AI chỉ tổng hợp thông tin cơ sở niêm yết và không thay thế chẩn đoán của bác sĩ có chứng chỉ hành nghề.
              </p>
            </>
          ) : selectedLang !== 'en' && !showOriginal ? (
            <div className="space-y-3">
              <TranslatableText sourceLang="en" compact allowAuto text="Strict Organic vs. Sponsored Separation: Paid Sponsored placements are always labeled explicitly and strictly excluded from organic ratings, Must-Visit Rankings, and Orbis Aura AI recommendations." />
              <TranslatableText sourceLang="en" compact allowAuto text="Explainable AI & Human Override: Every AI review consensus displays sentiment breakdowns, confidence scores, and a 1-click Report Inaccuracy control reviewed by Trust & Safety staff." />
            </div>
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
