import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Award, Star, ShieldCheck, MapPin, RotateCcw } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import type { Business } from '../types';

export const GuidesPage: React.FC = () => {
  const { cities, categories, selectedCityId, selectedLang, price, t, catName, notify } = useApp();
  const [searchParams] = useSearchParams();
  const [guideFilter, setGuideFilter] = useState(() => searchParams.get('guide') || 'all');
  const [catFilter, setCatFilter] = useState('all');
  const [cityFilter, setCityFilter] = useState(selectedCityId);
  const [items, setItems] = useState<Business[]>([]);
  const [methodology, setMethodology] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    setCityFilter(selectedCityId);
  }, [selectedCityId]);

  const fetchRankings = React.useCallback(() => {
    setLoading(true);
    setLoadError(null);
    const qs = new URLSearchParams();
    if (cityFilter !== 'all') qs.set('cityId', cityFilter);
    if (catFilter !== 'all') qs.set('categorySlug', catFilter);
    if (guideFilter !== 'all') qs.set('guide', guideFilter);
    apiRequest<{ items: Business[]; methodology: string }>(`/meta/rankings?${qs.toString()}`)
      .then((res) => {
        setItems(res.items || []);
        setMethodology(res.methodology || '');
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : 'Failed to load rankings';
        setLoadError(msg);
        notify(msg, 'error');
        setItems([]);
      })
      .finally(() => setLoading(false));
  }, [cityFilter, catFilter, guideFilter, notify]);

  useEffect(() => {
    fetchRankings();
  }, [fetchRankings]);

  const resetFilters = () => {
    setCityFilter('all');
    setCatFilter('all');
    setGuideFilter('all');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 pb-24 lg:pb-12 space-y-5">
      {/* Obsidian & Champagne Gold Michelin-Style Pinnacle Header */}
      <div className="p-6 sm:p-8 rounded-[28px] bg-stone-950 text-white shadow-xl border border-stone-800">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/12 border border-amber-400/30 text-amber-300 text-[11px] font-semibold tracking-wider mb-3">
          <Award className="w-3.5 h-3.5" /> ORBIS TRUST RANKINGS &amp; PINNACLE GUIDES
        </div>
        <h1 className="text-2xl sm:text-[28px] font-display font-bold leading-[1.3]">
          {t('guidesTitle')}
        </h1>
        <p data-no-translate="true" className="text-xs sm:text-sm text-stone-300 mt-2 max-w-2xl leading-relaxed">
          {selectedLang === 'vi'
            ? 'Bảng xếp hạng ORBIS kết hợp đánh giá từ lượt ghé thăm xác thực, chỉ số tin cậy chống review ảo và chấm điểm đa chiều. Vị trí xếp hạng hoàn toàn độc lập, không bị ảnh hưởng bởi chi phí tài trợ.'
            : methodology ||
              'Curated rankings scored strictly on verified visits, anti-fraud trust index, and multi-dimensional reviews — zero paid ad influence.'}
        </p>

        {/* Guide Filter Pills */}
        <div data-no-translate="true" className="flex flex-wrap gap-2 mt-5">
          {[
            { id: 'all', label: t('allRankings') },
            { id: 'Must-Visit', label: `★ ${t('mustVisit')}` },
            { id: 'Must-Eat', label: `★ ${t('mustEat')}` },
            { id: 'Must-Stay', label: `★ ${t('mustStay')}` },
            { id: 'Must-Shop', label: `★ ${catName('shopping', 'Must-Shop')}` },
            { id: 'Pinnacle', label: `◆ ${t('pinnacleDiamond')}` },
          ].map((g) => (
            <button
              type="button"
              key={g.id}
              aria-pressed={guideFilter === g.id}
              onClick={() => setGuideFilter(g.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                guideFilter === g.id ? 'bg-amber-400 text-slate-950 shadow-sm' : 'bg-white/10 hover:bg-white/20 text-white'
              }`}
            >
              {g.label}
            </button>
          ))}
        </div>
      </div>

      {/* City & Vertical Filters + Live Count */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2.5">
          <select
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            className="px-3.5 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-xs font-semibold"
          >
            <option value="all">All Global Cities</option>
            {cities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="px-3.5 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-xs font-semibold"
          >
            <option value="all">{t('allVerticals')}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>
                {catName(c.slug, c.name)}
              </option>
            ))}
          </select>

          {(cityFilter !== 'all' || catFilter !== 'all' || guideFilter !== 'all') && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Filters
            </button>
          )}
        </div>

        <span key={loading ? 'loading' : 'loaded'} data-no-translate="true" className="text-xs font-semibold text-slate-500 tabular-nums">
          {loading
            ? t('authPleaseWait')
            : `${items.length} ${t('rankedVenuesLabel')}`}
        </span>
      </div>

      {/* Leaderboard List or Error / Empty State */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-stone-200/70 dark:bg-zinc-800 animate-pulse" />
          ))}
        </div>
      ) : loadError ? (
        <div className="p-10 rounded-3xl bg-white dark:bg-zinc-900 border border-rose-200 dark:border-rose-900 text-center space-y-3">
          <div className="font-display font-bold text-base text-stone-900 dark:text-white">
            Could not load rankings right now
          </div>
          <p className="text-xs text-stone-500 max-w-md mx-auto">{loadError}</p>
          <button
            type="button"
            onClick={fetchRankings}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-stone-900 dark:bg-white text-white dark:text-stone-950 text-xs font-bold cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Retry
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="p-10 rounded-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-center space-y-3">
          <Award className="w-10 h-10 text-amber-400 mx-auto" />
          <div className="font-display font-bold text-base text-slate-900 dark:text-white">
            No venues match this City + Guide filter combination yet
          </div>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Some badges (such as Must-Stay, Must-Shop, or Pinnacle Diamond) are currently awarded in specific global cities. Switch to All Global Cities to view the full leaderboard.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Show All Global Rankings
          </button>
        </div>
      ) : (
        <div className="space-y-3.5">
          {items.map((item) => (
            <Link
              key={item.id}
              to={`/place/${item.slug}`}
              className="flex flex-col sm:flex-row items-start sm:items-center gap-4 p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 hover:border-amber-400 transition group"
            >
              <div
                className={`w-11 h-11 rounded-2xl flex items-center justify-center font-display font-extrabold text-lg shrink-0 ${
                  (item.rank || 99) <= 3
                    ? 'bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 shadow'
                    : 'bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                #{item.rank}
              </div>

              <img
                src={item.cover_image}
                alt={item.name}
                className="w-full sm:w-28 h-36 sm:h-20 rounded-xl object-cover shrink-0"
              />

              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 data-no-translate="true" className="font-display font-bold text-base text-stone-900 dark:text-white group-hover:text-rose-600">
                    {item.name}
                  </h3>
                  {item.is_sponsored ? (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-stone-100 dark:bg-zinc-800 text-stone-600 dark:text-stone-300 font-semibold">
                      {selectedLang === 'vi' ? 'Đang tài trợ' : 'Sponsored'}
                    </span>
                  ) : null}
                  {item.ranking_badges.map((b) => (
                    <span
                      key={b}
                      className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 font-bold"
                    >
                      {b}
                    </span>
                  ))}
                </div>
                <p className="text-xs text-slate-500 mt-1 line-clamp-1">{item.tagline}</p>
                <div className="flex flex-wrap items-center gap-3 mt-2 text-xs text-slate-600 dark:text-slate-400">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{catName(item.category_slug, item.category_name)}</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-rose-500" /> {item.district}, {item.city_name}
                  </span>
                  <span data-no-translate="true">{price(item.avg_spend_usd)} {selectedLang === 'vi' ? '/ người' : 'avg'}</span>
                  <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                    <ShieldCheck className="w-3.5 h-3.5" /> Trust {item.trust_index}%
                  </span>
                </div>
              </div>

              <div className="flex sm:flex-col items-center sm:items-end justify-between w-full sm:w-auto gap-1 shrink-0">
                <div className="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 font-extrabold text-sm tabular-nums">
                  <Star className="w-4 h-4 fill-amber-400" /> {Number(item.rating).toFixed(1)}
                </div>
                <div data-no-translate="true" className="text-[11px] text-slate-500 dark:text-stone-400">{item.review_count} {t('reviews')}</div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
};
