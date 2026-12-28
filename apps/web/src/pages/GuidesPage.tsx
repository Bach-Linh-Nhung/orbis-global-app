import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Award, Star, ShieldCheck, MapPin, RotateCcw } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import { TranslatableText } from '../components/TranslatableText';
import type { Business } from '../types';

const GUIDES_UI: Record<
  string,
  {
    subtitle: string;
    reset: string;
    errTitle: string;
    retry: string;
    emptyTitle: string;
    emptyDesc: string;
    showAll: string;
    sponsored: string;
    trust: string;
    perPerson: string;
  }
> = {
  vi: {
    subtitle: 'Xếp hạng độc lập từ đánh giá xác thực và chỉ số tin cậy — không chịu ảnh hưởng quảng cáo.',
    reset: 'Đặt lại',
    errTitle: 'Chưa thể tải bảng xếp hạng lúc này',
    retry: 'Thử lại',
    emptyTitle: 'Không có địa điểm phù hợp bộ lọc hiện tại',
    emptyDesc: 'Một số danh hiệu chỉ áp dụng tại các thành phố nhất định. Hãy đặt lại bộ lọc để xem toàn bộ bảng xếp hạng.',
    showAll: 'Xem tất cả bảng xếp hạng',
    sponsored: 'Đang tài trợ',
    trust: 'Tin cậy',
    perPerson: '/ người',
  },
  en: {
    subtitle: 'Independent rankings scored on verified visits and trust index — zero paid ad influence.',
    reset: 'Reset',
    errTitle: 'Could not load rankings right now',
    retry: 'Retry',
    emptyTitle: 'No venues match this filter combination yet',
    emptyDesc: 'Some distinctions are awarded in specific cities. Reset filters to view the full global leaderboard.',
    showAll: 'Show All Rankings',
    sponsored: 'Sponsored',
    trust: 'Trust',
    perPerson: 'avg',
  },
  ja: {
    subtitle: '認証済みレビューと信頼指数に基づく独立ランキング（広告の影響なし）。',
    reset: 'リセット',
    errTitle: 'ランキングを読み込めませんでした',
    retry: '再試行',
    emptyTitle: '条件に一致する施設がありません',
    emptyDesc: '一部の賞は特定都市のみ対象です。フィルターをリセットして全体をご覧ください。',
    showAll: 'すべてのランキングを見る',
    sponsored: '広告',
    trust: '信頼度',
    perPerson: '平均',
  },
  ko: {
    subtitle: '검증된 방문 리뷰와 신뢰 지수 기반의 독립 랭킹 (광고 영향 없음).',
    reset: '초기화',
    errTitle: '랭킹을 불러올 수 없습니다',
    retry: '다시 시도',
    emptyTitle: '선택한 필터와 일치하는 장소가 없습니다',
    emptyDesc: '일부 등급은 특정 도시에만 부여됩니다. 필터를 초기화해 전체 랭킹을 확인하세요.',
    showAll: '전체 랭킹 보기',
    sponsored: '스폰서',
    trust: '신뢰도',
    perPerson: '평균',
  },
  zh: {
    subtitle: '基于真实到店评价与可信度指数的独立榜单 — 不受付费广告影响。',
    reset: '重置',
    errTitle: '暂时无法加载榜单',
    retry: '重试',
    emptyTitle: '暂无符合当前筛选条件的商户',
    emptyDesc: '部分荣誉仅授予特定城市。请重置筛选条件查看全球完整榜单。',
    showAll: '查看全部榜单',
    sponsored: '赞助',
    trust: '可信度',
    perPerson: '人均',
  },
  fr: {
    subtitle: 'Classements indépendants basés sur les avis vérifiés et l’indice de confiance — sans influence publicitaire.',
    reset: 'Réinitialiser',
    errTitle: 'Impossible de charger les classements',
    retry: 'Réessayer',
    emptyTitle: 'Aucun établissement ne correspond à ces filtres',
    emptyDesc: 'Certaines distinctions concernent des villes spécifiques. Réinitialisez les filtres pour tout afficher.',
    showAll: 'Tout afficher',
    sponsored: 'Sponsorisé',
    trust: 'Confiance',
    perPerson: 'moy.',
  },
  es: {
    subtitle: 'Clasificaciones independientes basadas en reseñas verificadas e índice de confianza — sin influencia publicitaria.',
    reset: 'Restablecer',
    errTitle: 'No se pudieron cargar las clasificaciones',
    retry: 'Reintentar',
    emptyTitle: 'No hay lugares que coincidan con estos filtros',
    emptyDesc: 'Algunas distinciones se otorgan en ciudades concretas. Restablezca los filtros para ver todo.',
    showAll: 'Ver todo',
    sponsored: 'Patrocinado',
    trust: 'Confianza',
    perPerson: 'prom.',
  },
  de: {
    subtitle: 'Unabhängige Rankings auf Basis verifizierter Bewertungen und Vertrauensindex — ohne Werbeeinfluss.',
    reset: 'Zurücksetzen',
    errTitle: 'Rankings konnten nicht geladen werden',
    retry: 'Erneut versuchen',
    emptyTitle: 'Keine Einträge für diese Filterkombination',
    emptyDesc: 'Einige Auszeichnungen gelten nur für bestimmte Städte. Filter zurücksetzen, um alle anzuzeigen.',
    showAll: 'Alle anzeigen',
    sponsored: 'Gesponsert',
    trust: 'Vertrauen',
    perPerson: 'Ø',
  },
  ar: {
    subtitle: 'تصنيفات مستقلة مبنية على المراجعات الموثقة ومؤشر الثقة — دون أي تأثير إعلاني.',
    reset: 'إعادة ضبط',
    errTitle: 'تعذر تحميل التصنيفات حالياً',
    retry: 'إعادة المحاولة',
    emptyTitle: 'لا توجد أماكن مطابقة لهذا التصفية',
    emptyDesc: 'بعض الأوسمة مخصصة لمدن محددة. أعد ضبط الفلاتر لعرض القائمة الكاملة.',
    showAll: 'عرض كل التصنيفات',
    sponsored: 'ممول',
    trust: 'الثقة',
    perPerson: 'متوسط',
  },
  th: {
    subtitle: 'การจัดอันดับอิสระจากรีวิวที่ยืนยันแล้วและดัชนีความน่าเชื่อถือ — ปราศจากโฆษณาแทรกแซง',
    reset: 'รีเซ็ต',
    errTitle: 'ไม่สามารถโหลดอันดับได้ในขณะนี้',
    retry: 'ลองใหม่',
    emptyTitle: 'ไม่พบสถานที่ที่ตรงกับตัวกรองนี้',
    emptyDesc: 'รางวัลบางประเภทมอบให้เฉพาะบางเมือง กรุณารีเซ็ตตัวกรองเพื่อดูทั้งหมด',
    showAll: 'แสดงอันดับทั้งหมด',
    sponsored: 'ผู้สนับสนุน',
    trust: 'ความน่าเชื่อถือ',
    perPerson: 'เฉลี่ย',
  },
};

export const GuidesPage: React.FC = () => {
  const { cities, categories, selectedCityId, selectedLang, price, t, catName, notify } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const guideFilter = searchParams.get('guide') || 'all';
  const catFilter = searchParams.get('category') || 'all';
  const cityFilter = searchParams.get('city') ?? (selectedCityId || 'all');

  const [items, setItems] = useState<Business[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const pillsScrollRef = useRef<HTMLDivElement | null>(null);
  const pillRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const requestSeqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (guideFilter === 'all') {
      pillsScrollRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
    } else {
      pillRefs.current[guideFilter]?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
    }
  }, [guideFilter]);

  const ui = GUIDES_UI[selectedLang] || GUIDES_UI.en;

  const updateFilter = (key: 'guide' | 'category' | 'city', val: string) => {
    const next = new URLSearchParams(searchParams);
    if (key === 'city') {
      if (val === 'all' && selectedCityId === 'all') next.delete('city');
      else next.set('city', val || 'all');
    } else if (!val || val === 'all') {
      next.delete(key);
    } else {
      next.set(key, val);
    }
    setSearchParams(next, { replace: true });
  };

  const fetchRankings = React.useCallback(() => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = ++requestSeqRef.current;

    setLoading(true);
    setLoadError(null);
    const qs = new URLSearchParams();
    if (cityFilter !== 'all') qs.set('cityId', cityFilter);
    if (catFilter !== 'all') qs.set('categorySlug', catFilter);
    if (guideFilter !== 'all') qs.set('guide', guideFilter);
    apiRequest<{ items: Business[] }>(`/meta/rankings?${qs.toString()}`, { signal: controller.signal })
      .then((res) => {
        if (seq !== requestSeqRef.current) return;
        setItems(res.items || []);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (seq !== requestSeqRef.current) return;
        const msg = err instanceof Error ? err.message : ui.errTitle;
        setLoadError(msg);
        notify(msg, 'error');
        setItems([]);
      })
      .finally(() => {
        if (seq === requestSeqRef.current) setLoading(false);
      });
  }, [cityFilter, catFilter, guideFilter, notify, ui.errTitle]);

  useEffect(() => {
    fetchRankings();
    return () => abortRef.current?.abort();
  }, [fetchRankings]);

  const resetFilters = () => {
    setSearchParams(selectedCityId !== 'all' ? { city: 'all' } : {}, { replace: true });
  };

  const hasActiveFilters = cityFilter !== 'all' || catFilter !== 'all' || guideFilter !== 'all';

  const spotlightEat = items.find((b) => b.ranking_badges.some((g) => /must-eat/i.test(g))) || items.find((b) => b.category_slug === 'dining');
  const spotlightVisit = items.find((b) => b.ranking_badges.some((g) => /must-visit/i.test(g))) || items.find((b) => b.category_slug !== 'dining');

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-6 py-3.5 sm:py-5 pb-24 lg:pb-12 space-y-3.5">
      {/* Compact Header + Dianping-Style 2-Card Spotlight Strip (Must-Eat & Top Spots) */}
      <section className="p-3.5 sm:p-5 rounded-2xl bg-white dark:bg-zinc-900/95 border border-stone-200/80 dark:border-zinc-800 shadow-2xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-lg sm:text-2xl font-display font-bold text-stone-900 dark:text-white tracking-tight">
              {t('guidesTitle')}
            </h1>
            <p data-no-translate="true" className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 line-clamp-1">
              {ui.subtitle}
            </p>
          </div>
          <span
            key={loading ? 'loading' : 'loaded'}
            data-no-translate="true"
            className="text-xs font-semibold text-stone-500 dark:text-stone-400 tabular-nums shrink-0"
          >
            {loading ? t('authPleaseWait') : `${items.length} ${t('rankedVenuesLabel')}`}
          </span>
        </div>

        {/* 2 Side-by-Side Spotlight Cards (Dianping MUST-EAT LIST & TOP SPOTS) */}
        {!loading && items.length > 0 && (spotlightEat || spotlightVisit) && (
          <div data-no-translate="true" className="grid grid-cols-2 gap-2.5">
            {spotlightEat && (
              <button
                type="button"
                onClick={() => updateFilter('guide', 'Must-Eat')}
                className="text-start p-2.5 rounded-2xl bg-gradient-to-br from-rose-50/90 via-amber-50/50 to-white dark:from-zinc-800/90 dark:to-zinc-900 border border-rose-200/60 dark:border-zinc-700/80 hover:border-rose-400 transition cursor-pointer"
              >
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-400 truncate">
                  ★ {t('mustEat')} · 2026
                </div>
                <div className="flex items-center gap-2 mt-1.5">
                  <img
                    src={spotlightEat.cover_image}
                    alt={spotlightEat.name}
                    className="w-11 h-11 rounded-xl object-cover shrink-0 bg-stone-100 dark:bg-zinc-800"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-stone-900 dark:text-white truncate">{spotlightEat.name}</div>
                    <div className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold mt-0.5 tabular-nums">
                      ★ {Number(spotlightEat.rating).toFixed(1)} · #{spotlightEat.rank}
                    </div>
                  </div>
                </div>
              </button>
            )}
            {spotlightVisit && (
              <button
                type="button"
                onClick={() => updateFilter('guide', 'Must-Visit')}
                className="text-start p-2.5 rounded-2xl bg-gradient-to-br from-teal-50/90 via-emerald-50/40 to-white dark:from-zinc-800/90 dark:to-zinc-900 border border-teal-200/60 dark:border-zinc-700/80 hover:border-teal-500 transition cursor-pointer"
              >
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-teal-700 dark:text-teal-400 truncate">
                  ◆ {t('mustVisit')} · 2026
                </div>
                <div className="flex items-center gap-2 mt-1.5">
                  <img
                    src={spotlightVisit.cover_image}
                    alt={spotlightVisit.name}
                    className="w-11 h-11 rounded-xl object-cover shrink-0 bg-stone-100 dark:bg-zinc-800"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-stone-900 dark:text-white truncate">{spotlightVisit.name}</div>
                    <div className="text-[11px] text-teal-700 dark:text-teal-300 font-semibold mt-0.5 tabular-nums">
                      ★ {Number(spotlightVisit.rating).toFixed(1)} · #{spotlightVisit.rank}
                    </div>
                  </div>
                </div>
              </button>
            )}
          </div>
        )}

        {/* 6 Ranking Guide Pills (Horizontally scrollable with right-fade cue on mobile, wrapped on desktop) */}
        <div className="relative">
          <div
            ref={pillsScrollRef}
            data-no-translate="true"
            className="flex items-center gap-2 overflow-x-auto no-scrollbar pe-8 sm:pe-0 sm:flex-wrap"
          >
            {[
              { id: 'all', label: t('allRankings') },
              { id: 'Must-Visit', label: `★ ${t('mustVisit')}` },
              { id: 'Must-Eat', label: `★ ${t('mustEat')}` },
              { id: 'Must-Stay', label: `★ ${t('mustStay')}` },
              { id: 'Must-Shop', label: `★ ${selectedLang === 'vi' ? 'Top Mua Sắm' : selectedLang === 'en' ? 'Must-Shop' : catName('shopping', 'Must-Shop')}` },
              { id: 'Pinnacle', label: `◆ ${t('pinnacleDiamond')}` },
            ].map((g) => {
              const active = guideFilter === g.id;
              return (
                <button
                  ref={(el) => {
                    pillRefs.current[g.id] = el;
                  }}
                  type="button"
                  key={g.id}
                  aria-pressed={active}
                  onClick={() => updateFilter('guide', g.id)}
                  className={`px-3.5 py-2 min-h-[36px] rounded-full text-[13px] font-semibold whitespace-nowrap shrink-0 transition cursor-pointer ${
                    active
                      ? 'bg-teal-700 dark:bg-teal-600 text-white shadow-2xs'
                      : 'bg-stone-100 dark:bg-zinc-800 text-stone-700 dark:text-stone-300 hover:bg-stone-200/80 dark:hover:bg-zinc-700'
                  }`}
                >
                  {g.label}
                </button>
              );
            })}
          </div>
          <div className="sm:hidden pointer-events-none absolute inset-y-0 end-0 w-7 bg-gradient-to-l from-white dark:from-zinc-900/95" />
        </div>

        {/* Two Independent Filters: City + Vertical + Reset */}
        <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 pt-2 border-t border-stone-100 dark:border-zinc-800/80">
          <select
            aria-label={t('allCities')}
            value={cityFilter}
            onChange={(e) => updateFilter('city', e.target.value)}
            className="w-full sm:w-auto px-3.5 py-2.5 min-h-[40px] rounded-xl bg-stone-50 dark:bg-zinc-800/80 border border-stone-200/80 dark:border-zinc-700 text-[13px] font-semibold text-stone-800 dark:text-stone-100 cursor-pointer"
          >
            <option value="all">{t('allCities')}</option>
            {cities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.id === 'city_hcmc' && selectedLang === 'vi' ? 'TP. Hồ Chí Minh' : c.name}
              </option>
            ))}
          </select>

          <select
            aria-label={t('allVerticals')}
            value={catFilter}
            onChange={(e) => updateFilter('category', e.target.value)}
            className="w-full sm:w-auto px-3.5 py-2.5 min-h-[40px] rounded-xl bg-stone-50 dark:bg-zinc-800/80 border border-stone-200/80 dark:border-zinc-700 text-[13px] font-semibold text-stone-800 dark:text-stone-100 cursor-pointer"
          >
            <option value="all">{t('allVerticals')}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>
                {catName(c.slug, c.name)}
              </option>
            ))}
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[40px] rounded-xl bg-stone-100 dark:bg-zinc-800 hover:bg-stone-200 dark:hover:bg-zinc-700 text-[13px] font-semibold text-stone-700 dark:text-stone-200 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> {ui.reset}
            </button>
          )}
        </div>
      </section>

      {/* Leaderboard 2-Column Dianping-Style Vertical 3:4 Feed (3 cols on Desktop) */}
      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="aspect-[3/4] rounded-2xl bg-stone-200/70 dark:bg-zinc-800/80 animate-pulse" />
          ))}
        </div>
      ) : loadError ? (
        <div className="p-8 sm:p-10 rounded-2xl bg-white dark:bg-zinc-900 border border-rose-200 dark:border-rose-900 text-center space-y-3">
          <div className="font-display font-bold text-base text-stone-900 dark:text-white">{ui.errTitle}</div>
          <p className="text-xs text-stone-500 max-w-md mx-auto">{loadError}</p>
          <button
            type="button"
            onClick={fetchRankings}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> {ui.retry}
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="p-8 sm:p-10 rounded-2xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-center space-y-3">
          <Award className="w-9 h-9 text-teal-600 dark:text-teal-400 mx-auto" />
          <div className="font-display font-bold text-base text-stone-900 dark:text-white">{ui.emptyTitle}</div>
          <p className="text-xs text-stone-500 dark:text-stone-400 max-w-md mx-auto">{ui.emptyDesc}</p>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> {ui.showAll}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-4">
          {items.map((item) => (
            <article
              key={item.id}
              className="relative flex flex-col rounded-2xl overflow-hidden bg-white dark:bg-zinc-900 border border-stone-200/80 dark:border-zinc-800 hover:border-teal-600/50 dark:hover:border-teal-500/50 hover:shadow-md transition group"
            >
              {/* Tall 3:4 Dianping-style Visual Cover */}
              <div className="relative aspect-[3/4] w-full overflow-hidden bg-stone-100 dark:bg-zinc-800">
                <img
                  src={item.cover_image}
                  alt={item.name}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/65 via-black/20 to-transparent pointer-events-none" />

                {/* Top-Left Rank Badge */}
                <div
                  className={`absolute top-2 start-2 px-2 py-0.5 rounded-full text-xs font-extrabold tabular-nums shadow-sm ${
                    (item.rank || 99) <= 3
                      ? 'bg-amber-400 text-stone-950'
                      : 'bg-stone-900/80 text-white backdrop-blur-sm'
                  }`}
                >
                  #{item.rank}
                </div>

                {/* Top-Right Rating Pill */}
                <div className="absolute top-2 end-2 inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-stone-900/80 text-amber-300 text-xs font-bold tabular-nums backdrop-blur-sm">
                  <Star className="w-3 h-3 fill-amber-400 text-amber-400" /> {Number(item.rating).toFixed(1)}
                </div>

                {/* Bottom-Left Distinction / Sponsored Pill */}
                <div className="absolute bottom-2 inset-x-2 flex flex-wrap items-center gap-1">
                  {item.is_sponsored ? (
                    <span
                      data-no-translate="true"
                      className="relative z-10 text-[10px] px-2 py-0.5 rounded-full bg-white/90 dark:bg-zinc-900/90 text-stone-700 dark:text-stone-200 font-semibold"
                    >
                      {ui.sponsored}
                    </span>
                  ) : item.ranking_badges[0] ? (
                    <span className="relative z-10 text-[10px] px-2 py-0.5 rounded-full bg-amber-400/95 text-stone-950 font-bold truncate max-w-full">
                      {item.ranking_badges[0]}
                    </span>
                  ) : null}
                </div>
              </div>

              {/* Card Body */}
              <div className="p-2.5 sm:p-3.5 flex-1 flex flex-col gap-1.5">
                <h3
                  data-no-translate="true"
                  className="font-display font-bold text-[13px] sm:text-sm text-stone-900 dark:text-white group-hover:text-teal-700 dark:group-hover:text-teal-400 line-clamp-2 leading-snug"
                >
                  <Link to={`/place/${item.slug}`} className="after:absolute after:inset-0 focus:outline-none">
                    {item.name}
                  </Link>
                </h3>

                <div className="relative z-10">
                  <TranslatableText
                    text={item.tagline}
                    sourceLang={item.description_lang}
                    compact
                    className="text-xs sm:text-[13px] text-stone-500 dark:text-stone-400 line-clamp-2 leading-snug"
                  />
                </div>

                <div className="mt-auto pt-1.5 border-t border-stone-100 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-1 text-[11px] sm:text-xs text-stone-600 dark:text-stone-400">
                  <span className="inline-flex items-center gap-0.5 truncate max-w-[58%]">
                    <MapPin className="w-3 h-3 text-rose-500 shrink-0" />
                    <span className="truncate">
                      {item.district} · {item.city_id === 'city_hcmc' && selectedLang === 'vi' ? 'TP.HCM' : item.city_name}
                    </span>
                  </span>
                  <span data-no-translate="true" className="tabular-nums font-bold text-stone-800 dark:text-stone-200 shrink-0">
                    {price(item.avg_spend_usd)}
                  </span>
                </div>

                <div className="flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400">
                  <span data-no-translate="true" className="inline-flex items-center gap-0.5 text-emerald-700 dark:text-emerald-400 font-semibold">
                    <ShieldCheck className="w-3 h-3" /> {ui.trust} {item.trust_index}%
                  </span>
                  <span data-no-translate="true">{item.review_count} {t('reviews')}</span>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
