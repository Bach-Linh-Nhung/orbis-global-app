import React from 'react';
import { Link } from 'react-router-dom';
import { Star, Award, Scale } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import type { Business } from '../types';

export const BusinessCard: React.FC<{ business: Business }> = ({ business }) => {
  const { price, dist, t, catName, selectedLang, compareList, toggleCompare } = useApp();
  const isCompared = compareList.some((b) => b.id === business.id);
  const isVi = selectedLang === 'vi';
  const locDistrict = isVi
    ? business.district
        .replace('District ', 'Quận ')
        .replace('Thao Dien', 'Thảo Điền')
        .replace('Thu Thiem / Sala', 'Thủ Thiêm / Sala')
        .replace('Binh Thanh', 'Bình Thạnh')
    : business.district;
  const locCity = isVi && business.city_id === 'city_hcmc' ? 'TP. Hồ Chí Minh' : business.city_name;

  const handleSponsoredClick = () => {
    if (business.is_sponsored && business.campaign_id) {
      apiRequest(`/businesses/ads/${business.campaign_id}/click`, { method: 'POST' }).catch(() => {});
    }
  };

  return (
    <Link to={`/place/${business.slug}`} onClick={handleSponsoredClick} className="group block">
      {/* Tall Portrait Social-Editorial Photography (3:4 Super-App Aspect Ratio) */}
      <div className="relative aspect-[3/4] rounded-2xl overflow-hidden bg-stone-200 dark:bg-zinc-800 shadow-sm group-hover:shadow-xl group-hover:shadow-stone-900/10 transition-all duration-300">
        <img
          src={
            business.cover_image.includes('images.unsplash.com')
              ? `${business.cover_image.split('?')[0]}?auto=format&fit=crop&w=720&h=960&crop=faces,center&q=80`
              : business.cover_image
          }
          alt={business.name}
          loading="lazy"
          onError={(e) => {
            e.currentTarget.src = 'https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=1000&q=80';
          }}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 ease-out"
        />
        <div className="absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/35 to-transparent pointer-events-none" />

        {/* Top Bar: Discreet Editorial Badge + Compare Toggle (flex row prevents overlap at 320px/390px) */}
        <div className="absolute inset-x-2 sm:inset-x-3 top-2 sm:top-3 flex items-start justify-between gap-1.5 pointer-events-none">
          {business.ranking_badges?.[0] ? (
            <span className="inline-flex items-start gap-1 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-xl bg-white/92 dark:bg-zinc-950/85 text-stone-900 dark:text-amber-300 text-[10px] sm:text-[11px] font-semibold leading-tight shadow-xs backdrop-blur-md min-w-0 max-w-[calc(100%-2.6rem)]">
              <Award className="w-3 h-3 text-amber-500 shrink-0 mt-0.5" />
              <span className="whitespace-normal break-words">{business.ranking_badges[0]}</span>
            </span>
          ) : (
            <span />
          )}

          {/* Whisper-Quiet Top-Right Compare Toggle */}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              toggleCompare(business);
            }}
            title={
              ({
                vi: 'So sánh đối chiếu (PK)',
                ja: '比較リストに追加（PK）',
                ko: '비교 목록에 추가 (PK)',
                zh: '加入对比 (PK)',
                fr: 'Comparer côte à côte (PK)',
                es: 'Comparar lado a lado (PK)',
                de: 'Direkt vergleichen (PK)',
                ar: 'مقارنة جنباً إلى جنب (PK)',
                th: 'เปรียบเทียบสถานที่ (PK)',
              }[selectedLang] || 'Compare side-by-side (PK)')
            }
            aria-label={
              ({
                vi: 'So sánh đối chiếu (PK)',
                ja: '比較リストに追加（PK）',
                ko: '비교 목록에 추가 (PK)',
                zh: '加入对比 (PK)',
                fr: 'Comparer côte à côte (PK)',
                es: 'Comparar lado a lado (PK)',
                de: 'Direkt vergleichen (PK)',
                ar: 'مقارنة جنباً إلى جنب (PK)',
                th: 'เปรียบเทียบสถานที่ (PK)',
              }[selectedLang] || 'Compare side-by-side (PK)')
            }
            className={`pointer-events-auto shrink-0 inline-flex items-center justify-center gap-1 rounded-full backdrop-blur-md transition cursor-pointer ${
              isCompared
                ? 'px-2 sm:px-2.5 py-0.5 sm:py-1 bg-stone-950 text-amber-300 text-[10px] font-bold shadow'
                : 'w-7 h-7 sm:w-8 sm:h-8 bg-black/35 text-white hover:bg-stone-950/80'
            }`}
          >
            <Scale className="w-3.5 h-3.5" />
            {isCompared && <span>PK</span>}
          </button>
        </div>
      </div>

      {/* Ultra-Clean 3-Line Editorial Caption (Zero Clutter, Zero Redundant Words) */}
      <div className="pt-3 px-0.5 space-y-0.5">
        <div className="flex items-start justify-between gap-1.5">
          <h3
            data-no-translate="true"
            className="font-display font-semibold text-[13.5px] sm:text-base text-stone-900 dark:text-white leading-[1.3] group-hover:text-rose-600 dark:group-hover:text-rose-400 transition-colors line-clamp-2 min-h-[2.6em]"
          >
            {business.name}
          </h3>
          <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-stone-900 dark:text-white shrink-0 tabular-nums">
            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
            {Number(business.rating || 0).toFixed(1)}
          </span>
        </div>

        <div className="text-[13px] font-normal text-stone-500 dark:text-stone-400 truncate">
          {catName(business.category_slug, business.category_name)} · {locDistrict}, {locCity}
          {business.distance_km !== null && business.distance_km !== undefined ? ` · ${dist(business.distance_km)}` : ''}
        </div>

        <div className="pt-1 flex items-center justify-between text-[13px] tabular-nums">
          <div className="flex items-center gap-1 min-w-0">
            <span className="text-sm font-bold text-stone-900 dark:text-white">{price(business.avg_spend_usd)}</span>
            <span className="text-[11px] text-stone-400 shrink-0">
              {business.category_slug === 'hotels'
                ? ({ vi: '/ đêm', ja: '/泊', ko: '/박', zh: '/晚', fr: '/ nuit', es: '/ noche', de: '/ Nacht', ar: '/ ليلة', th: '/ คืน' }[selectedLang] || '/ night')
                : business.category_slug === 'kids_parks' || business.category_slug === 'entertainment'
                  ? ({ vi: '/ vé', ja: '/枚', ko: '/매', zh: '/张', fr: '/ billet', es: '/ entrada', de: '/ Ticket', ar: '/ تذكرة', th: '/ ใบ' }[selectedLang] || '/ ticket')
                  : ({ vi: '/ người', ja: '/名', ko: '/인', zh: '/人', fr: '/ pers.', es: '/ pers.', de: '/ Pers.', ar: '/ شخص', th: '/ ท่าน' }[selectedLang] || '/ guest')}
            </span>
            <span className="text-[12px] text-stone-400 truncate">({business.review_count})</span>
          </div>
          {business.supports_instant_pay ? (
            <span className="text-[13px] font-semibold text-rose-600 dark:text-rose-400">
              -{business.instant_pay_discount_pct}%
            </span>
          ) : null}
        </div>
      </div>
    </Link>
  );
};
