import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { X, Sparkles, Send, Star, ShieldCheck, ArrowUpRight, Flag } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import type { Business } from '../types';

interface ConciergeResponse {
  query: string;
  detectedLang: string;
  extractedIntent: { city: string; categories: string[]; budget: string };
  reply: string;
  recommendations: Array<{
    business: Business;
    matchScore: number;
    reasons: string[];
  }>;
  explainability: string;
}

const SAMPLE_PROMPTS_EN = [
  'Find a relaxing organic spa or herbal massage in Ho Chi Minh City',
  'Tìm phòng khám nha khoa quốc tế uy tín cho người nước ngoài ở Sài Gòn',
  'Luxury ryokan hotel with onsen in Tokyo for anniversary',
  'EV ceramic detailing lab in Dubai with transparent pricing',
  'Best traveler gym with cold plunge and sauna in New York',
];

const SAMPLE_PROMPTS_VI = [
  'Tìm phòng khám nha khoa quốc tế uy tín cho người nước ngoài ở Sài Gòn',
  'Tìm spa thư giãn hữu cơ hoặc massage thảo mộc tại TP.HCM',
  'Tìm quán cà phê specialty & brunch yên tĩnh ở Quận 1',
  'Trung tâm chăm sóc xe điện ceramic uy tín tại Quận 7',
  'Studio Pilates hoặc phòng tập cao cấp tại Phú Mỹ Hưng',
];

export const AuraAiModal: React.FC = () => {
  const { auraOpen, setAuraOpen, selectedCityId, selectedLang, price, notify, catName, t } = useApp();
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<ConciergeResponse | null>(null);
  const resultLangRef = useRef<string | null>(null);

  useEffect(() => {
    if (!auraOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAuraOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [auraOpen, setAuraOpen]);

  const runSearch = useCallback(async (promptText: string) => {
    const cleanPrompt = promptText.trim();
    if (!cleanPrompt) return;
    setQuery('');
    setLoading(true);
    setErrorMsg(null);
    const reqLang = selectedLang;
    try {
      const payload = JSON.stringify({
        query: cleanPrompt,
        cityId: selectedCityId === 'all' ? undefined : selectedCityId,
        targetLang: reqLang,
      });
      let data: ConciergeResponse;
      try {
        data = await apiRequest<ConciergeResponse>('/meta/ai/concierge', { method: 'POST', body: payload });
      } catch {
        await new Promise((r) => setTimeout(r, 400));
        data = await apiRequest<ConciergeResponse>('/meta/ai/concierge', { method: 'POST', body: payload });
      }
      resultLangRef.current = reqLang;
      setResult(data);
    } catch (err) {
      setQuery(cleanPrompt);
      const msg = err instanceof Error ? err.message : 'Aura AI is temporarily busy. Please try again.';
      setErrorMsg(msg);
      notify(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, [selectedCityId, selectedLang, notify]);

  useEffect(() => {
    if (auraOpen && result?.query && resultLangRef.current && resultLangRef.current !== selectedLang) {
      void runSearch(result.query);
    }
  }, [selectedLang, auraOpen, result, runSearch]);

  if (!auraOpen) return null;

  const reportError = async () => {
    await apiRequest('/businesses/ai-feedback', {
      method: 'POST',
      body: JSON.stringify({
        feature: 'aura_concierge',
        targetId: result?.query || 'concierge',
        reason: 'relevance_feedback',
        details: 'User flagged concierge recommendation for quality review',
      }),
    });
    notify('Feedback recorded — Orbis AI team will review this recommendation.', 'info');
  };

  const isVi = selectedLang === 'vi';
  const AURA_UI: Record<string, { title: string; sub: string; detected: string; city: string; vertical: string; budget: string; flex: string; report: string; ph: string; ask: string; close: string }> = {
    vi: { title: 'Trợ lý AI Orbis Aura', sub: 'Khám phá dịch vụ địa phương đa ngôn ngữ · Tách biệt quảng cáo', detected: 'Ngôn ngữ:', city: 'Thành phố:', vertical: 'Ngành nghề:', budget: 'Ngân sách:', flex: 'Linh hoạt', report: 'Báo sai sót AI', ph: 'Nhập nhu cầu của bạn (dịch vụ, thành phố, ngân sách...)', ask: 'Hỏi', close: 'Đóng trợ lý AI' },
    en: { title: 'Orbis Aura AI Concierge', sub: 'Multilingual natural-language discovery across all 16+ service verticals · Zero ad bias', detected: 'Detected:', city: 'City:', vertical: 'Vertical:', budget: 'Budget:', flex: 'Flexible', report: 'Report', ph: 'Describe what you need (any service, city, budget, or language)...', ask: 'Ask', close: 'Close Aura AI' },
    ja: { title: 'Orbis Aura AI コンシェルジュ', sub: '16分野以上の多言語自然検索 · 広告の影響なし', detected: '検出言語:', city: '都市:', vertical: '分野:', budget: '予算:', flex: '柔軟', report: '誤りを報告', ph: 'ご希望のサービス、都市、予算などを入力...', ask: '質問', close: '閉じる' },
    ko: { title: 'Orbis Aura AI 컨시어지', sub: '16개 이상 업종 다국어 자연어 검색 · 광고 배제', detected: '감지 언어:', city: '도시:', vertical: '분야:', budget: '예산:', flex: '유연함', report: '오류 신고', ph: '원하는 서비스, 도시, 예산을 입력하세요...', ask: '질문', close: '닫기' },
    zh: { title: 'Orbis Aura AI 礼宾助手', sub: '覆盖 16+ 行业的多语言自然搜索 · 无广告干预', detected: '检测语言:', city: '城市:', vertical: '行业:', budget: '预算:', flex: '灵活', report: '报告错误', ph: '描述您的需求（服务、城市、预算...）', ask: '提问', close: '关闭' },
    fr: { title: 'Conciergerie IA Orbis Aura', sub: 'Recherche multilingue dans 16+ secteurs · Sans biais publicitaire', detected: 'Langue :', city: 'Ville :', vertical: 'Secteur :', budget: 'Budget :', flex: 'Flexible', report: 'Signaler', ph: 'Décrivez votre besoin (service, ville, budget...)...', ask: 'Demander', close: 'Fermer' },
    es: { title: 'Conserje IA Orbis Aura', sub: 'Búsqueda multilingüe en 16+ sectores · Sin sesgo publicitario', detected: 'Idioma:', city: 'Ciudad:', vertical: 'Sector:', budget: 'Presupuesto:', flex: 'Flexible', report: 'Reportar', ph: 'Describe lo que necesitas (servicio, ciudad, presupuesto...)...', ask: 'Preguntar', close: 'Cerrar' },
    de: { title: 'Orbis Aura KI-Concierge', sub: 'Mehrsprachige Suche in 16+ Branchen · Ohne Werbeeinfluss', detected: 'Erkannt:', city: 'Stadt:', vertical: 'Branche:', budget: 'Budget:', flex: 'Flexibel', report: 'Melden', ph: 'Beschreiben Sie Ihren Bedarf (Service, Stadt, Budget...)...', ask: 'Fragen', close: 'Schließen' },
    ar: { title: 'مساعد أوربس أورا الذكي', sub: 'بحث متعدد اللغات في أكثر من 16 قطاعاً · دون تحيز إعلاني', detected: 'اللغة:', city: 'المدينة:', vertical: 'القطاع:', budget: 'الميزانية:', flex: 'مرن', report: 'إبلاغ', ph: 'صف ما تحتاجه (الخدمة، المدينة، الميزانية...)...', ask: 'اسأل', close: 'إغلاق' },
    th: { title: 'ผู้ช่วย AI Orbis Aura', sub: 'ค้นหาบริการท้องถิ่นหลายภาษา 16+ หมวด · ไร้โฆษณาแทรกแซง', detected: 'ภาษา:', city: 'เมือง:', vertical: 'หมวดหมู่:', budget: 'งบประมาณ:', flex: 'ยืดหยุ่น', report: 'แจ้งข้อผิดพลาด', ph: 'ระบุความต้องการของคุณ (บริการ เมือง งบประมาณ...)...', ask: 'ถาม', close: 'ปิด' },
  };
  const ui = AURA_UI[selectedLang] || AURA_UI.en;

  return (
    <div data-no-translate="true" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm">
      <div className="relative w-full max-w-2xl max-h-[88vh] flex flex-col rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-indigo-600 via-violet-600 to-rose-500 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-white/15 backdrop-blur">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-bold text-lg leading-tight">
                {ui.title}
              </h2>
              <p className="text-xs text-white/85">
                {ui.sub}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAuraOpen(false)}
            aria-label={ui.close}
            className="p-2 rounded-full hover:bg-white/15 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {!result && (
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2.5">
                {isVi
                  ? 'Hỏi bằng bất kỳ ngôn ngữ nào (Tiếng Việt, Anh, Trung, Nhật, Hàn...)'
                  : 'Try asking in any language (English, Vietnamese, Chinese, Japanese, Arabic...)'}
              </div>
              <div className="flex flex-wrap gap-2">
                {(isVi ? SAMPLE_PROMPTS_VI : SAMPLE_PROMPTS_EN).map((p) => (
                  <button
                    key={p}
                    onClick={() => runSearch(p)}
                    className="text-start text-xs px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 transition cursor-pointer"
                  >
                    “{p}”
                  </button>
                ))}
              </div>
            </div>
          )}

          {loading && (
            <div className="py-12 text-center space-y-2">
              <Sparkles className="w-8 h-8 text-indigo-500 mx-auto animate-spin" />
              <div className="text-sm font-medium text-slate-600 dark:text-slate-300">
                {({
                  vi: 'Trợ lý AI Aura đang phân tích nhu cầu, đánh giá xác thực và địa điểm phù hợp...',
                  ja: 'Aura AI がご要望・認証済みレビュー・候補施設を分析しています...',
                  ko: 'Aura AI가 요청 내용, 검증된 리뷰 및 맞춤 장소를 분석하고 있습니다...',
                  zh: 'Aura AI 正在分析您的需求、真实评价与匹配商户...',
                  fr: 'Aura AI analyse votre demande, les avis vérifiés et les lieux disponibles...',
                  es: 'Aura AI está analizando su solicitud, reseñas verificadas y disponibilidad...',
                  de: 'Aura AI analysiert Ihre Anfrage, verifizierte Bewertungen und Verfügbarkeit...',
                  ar: 'يقوم Aura AI بتحليل طلبك والمراجعات الموثقة والأماكن المتاحة...',
                  th: 'Aura AI กำลังวิเคราะห์ความต้องการ รีวิวจริง และสถานที่ที่เหมาะสม...',
                }[selectedLang] || 'Aura AI is analyzing cross-language intent, verified reviews & local availability...')}
              </div>
            </div>
          )}

          {errorMsg && !loading && (
            <div className="p-5 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 space-y-3 text-center">
              <div className="text-sm font-bold text-rose-700 dark:text-rose-300">
                {isVi ? `Trợ lý AI chưa thể xử lý yêu cầu (${errorMsg})` : `Aura AI could not complete this request (${errorMsg})`}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {isVi ? 'Kết nối bị gián đoạn tạm thời. Vui lòng bấm Thử lại bên dưới.' : 'Your connection to the server was interrupted. Click Retry below to run your search again.'}
              </p>
              <button
                type="button"
                onClick={() => runSearch(query || (isVi ? SAMPLE_PROMPTS_VI[0] : SAMPLE_PROMPTS_EN[0]))}
                className="px-4 py-2 rounded-xl bg-stone-900 dark:bg-white text-white dark:text-stone-950 text-xs font-bold cursor-pointer"
              >
                {isVi ? 'Thử lại' : 'Retry Search'}
              </button>
            </div>
          )}

          {result && !loading && (
            <div className="space-y-4">
              {/* Extracted Intent Pills */}
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-semibold">
                  {ui.detected} {result.detectedLang.toUpperCase()}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium">
                  {ui.city}{' '}
                  {result.extractedIntent.city.startsWith('Global')
                    ? t('allCities')
                    : isVi && result.extractedIntent.city === 'Ho Chi Minh City'
                    ? 'TP. Hồ Chí Minh'
                    : result.extractedIntent.city}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium">
                  {ui.vertical}{' '}
                  {result.extractedIntent.categories.map((c) => (c === 'All Verticals' ? t('allVerticals') : catName(c, c))).join(', ')}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium">
                  {ui.budget}{' '}
                  {result.extractedIntent.budget === 'Flexible'
                    ? ui.flex
                    : result.extractedIntent.budget}
                </span>
              </div>

              <div className="p-4 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-900 text-sm text-slate-800 dark:text-slate-100">
                {result.reply}
              </div>

              {/* Ranked Recommendations */}
              <div className="space-y-3">
                {result.recommendations.map((rec) => (
                  <Link
                    key={rec.business.id}
                    to={`/place/${rec.business.slug}`}
                    onClick={() => setAuraOpen(false)}
                    className="flex gap-3 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-indigo-400 bg-white dark:bg-slate-900/80 transition group"
                  >
                    <img
                      src={rec.business.cover_image}
                      alt={rec.business.name}
                      className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div data-no-translate="true" className="font-semibold text-sm text-slate-900 dark:text-white group-hover:text-indigo-600 line-clamp-2 leading-snug">
                          {rec.business.name}
                        </div>
                        <ArrowUpRight className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-stone-400 mt-1">
                        <span className="inline-flex items-center gap-0.5 font-bold text-amber-500 shrink-0">
                          <Star className="w-3.5 h-3.5 fill-amber-400" /> {Number(rec.business.rating).toFixed(1)}
                        </span>
                        <span>· {catName(rec.business.category_slug, rec.business.category_name)}</span>
                        <span>· {isVi && rec.business.city_id === 'city_hcmc' ? 'TP. Hồ Chí Minh' : rec.business.city_name}</span>
                      </div>
                      <div data-no-translate="true" className="mt-1 text-xs font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                        {price(rec.business.avg_spend_usd)}{' '}
                        <span className="font-normal text-[11px] text-slate-500 dark:text-stone-400">
                          {rec.business.category_slug === 'hotels'
                            ? ({ vi: '/ đêm', ja: '/泊', ko: '/박', zh: '/晚', fr: '/ nuit', es: '/ noche', de: '/ Nacht', ar: '/ ليلة', th: '/ คืน' }[selectedLang] || '/ night')
                            : rec.business.category_slug === 'kids_parks' || rec.business.category_slug === 'entertainment'
                              ? ({ vi: '/ vé', ja: '/枚', ko: '/매', zh: '/张', fr: '/ billet', es: '/ entrada', de: '/ Ticket', ar: '/ تذكرة', th: '/ ใบ' }[selectedLang] || '/ ticket')
                              : ({ vi: '/ người', ja: '/名', ko: '/인', zh: '/人', fr: '/ pers.', es: '/ pers.', de: '/ Pers.', ar: '/ شخص', th: '/ ท่าน' }[selectedLang] || '/ guest')}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {rec.reasons.map((r, i) => {
                          const isUnverified = /(chưa xác minh|unverified)/i.test(r);
                          const isMismatch = /(không khớp|chưa khớp|khác thành phố|khác quận|ngoài ngân sách|does not match|different|above budget|予算超過|예산 초과|超出预算|hors budget)/i.test(r);
                          const badgeCls = isUnverified
                            ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                            : isMismatch
                              ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'
                              : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300';
                          const prefix = isUnverified ? '? ' : isMismatch ? '✕ ' : '✓ ';
                          return (
                            <span
                              key={i}
                              className={`text-[11px] px-2 py-0.5 rounded-md font-medium ${badgeCls}`}
                            >
                              {prefix}{r}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  </Link>
                ))}
              </div>

              {/* Explainability & Report Control */}
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
                <div className="flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>{result.explainability}</span>
                </div>
                <button
                  onClick={reportError}
                  className="inline-flex items-center gap-1 text-slate-500 hover:text-rose-600 shrink-0 cursor-pointer"
                >
                  <Flag className="w-3.5 h-3.5" /> {ui.report}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Input Footer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runSearch(query);
          }}
          className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex gap-2"
        >
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={ui.ph}
            className="flex-1 px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button
            type="submit"
            disabled={loading}
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Send className="w-4 h-4" /> {ui.ask}
          </button>
        </form>
      </div>
    </div>
  );
};
