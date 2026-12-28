import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  Mic,
  Camera,
  SlidersHorizontal,
  Award,
  MapPin,
  X,
  Sparkles,
  Languages,
  Flame,
  Navigation,
  Heart,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import { IconGlyph } from '../components/IconGlyph';
import { BusinessCard } from '../components/BusinessCard';
import type { Business } from '../types';

// ORBIS Quiet Luxury Medallions (Warm Champagne Ivory in Light · Obsidian & Brushed Gold in Dark)
const LUXURY_MEDALLION_CLASS =
  'from-[#FCF9F2] via-[#F7EFE0] to-[#EFE2C8] border-[#DFCFAF] text-stone-800 shadow-[0_2px_10px_rgba(28,25,23,0.05)] dark:from-[#1B1B20] dark:via-[#17171B] dark:to-[#121215] dark:border-[#D4AF37]/35 dark:text-[#F3E1B0] dark:shadow-[0_4px_14px_rgba(0,0,0,0.45)]';

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

let EXPLORE_CACHE: { key: string; items: Business[]; sponsored: Business[] } | null = null;

export const ExplorePage: React.FC = () => {
  const {
    user,
    categories,
    cities,
    selectedCityId,
    setSelectedCityId,
    selectedLang,
    setAuraOpen,
    setAuthModalOpen,
    price,
    t,
    catName,
    notify,
  } = useApp();

  const isVi = selectedLang === 'vi';
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [priceTier, setPriceTier] = useState<string>('all');
  const [sort, setSort] = useState<string>('recommended');
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [showAllVerticals, setShowAllVerticals] = useState(false);

  const initialKey = `${selectedCityId}::${selectedCategory}::${priceTier}::${sort}::${query}`;
  const [businesses, setBusinesses] = useState<Business[]>(() =>
    EXPLORE_CACHE && EXPLORE_CACHE.key === initialKey ? EXPLORE_CACHE.items : []
  );
  const [sponsored, setSponsored] = useState<Business[]>(() =>
    EXPLORE_CACHE && EXPLORE_CACHE.key === initialKey ? EXPLORE_CACHE.sponsored : []
  );
  const [allSnapshot, setAllSnapshot] = useState<Business[]>(() => (EXPLORE_CACHE ? EXPLORE_CACHE.items : []));
  const [loading, setLoading] = useState(() => !(EXPLORE_CACHE && EXPLORE_CACHE.key === initialKey));
  const [listening, setListening] = useState(false);
  const [visualHint, setVisualHint] = useState<string | null>(null);

  // Menu Translate quick drawer
  const [menuTranslatorOpen, setMenuTranslatorOpen] = useState(false);
  const [menuInput, setMenuInput] = useState('');
  const [menuResult, setMenuResult] = useState('');
  const [translatingMenu, setTranslatingMenu] = useState(false);
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeCategoryObj = categories.find((c) => c.slug === selectedCategory);
  // Crisp 2×4 (8 large icons) by default — zero truncation on 390px mobile!
  const visibleCategories = showAllVerticals ? categories : categories.slice(0, 8);
  const activeCity = cities.find((c) => c.id === selectedCityId);

  const fetchBusinesses = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (query.trim()) qs.set('q', query.trim());
      if (selectedCityId && selectedCityId !== 'all') qs.set('cityId', selectedCityId);
      if (selectedCategory !== 'all') qs.set('categorySlug', selectedCategory);
      if (priceTier !== 'all') qs.set('priceTier', priceTier);
      qs.set('sort', sort);
      if (userCoords) {
        qs.set('lat', String(userCoords.lat));
        qs.set('lng', String(userCoords.lng));
      }
      const data = await apiRequest<{ items: Business[]; sponsored: Business[] }>(`/businesses?${qs.toString()}`);
      setBusinesses(data.items);
      setSponsored(data.sponsored);
      EXPLORE_CACHE = {
        key: `${selectedCityId}::${selectedCategory}::${priceTier}::${sort}::${query}`,
        items: data.items,
        sponsored: data.sponsored,
      };
      if (selectedCategory === 'all' && !query.trim() && priceTier === 'all' && data.items.length > 0) {
        setAllSnapshot(data.items);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [query, selectedCityId, selectedCategory, priceTier, sort, userCoords]);

  useEffect(() => {
    if (!query.trim()) {
      fetchBusinesses();
      return;
    }
    const timer = setTimeout(() => {
      fetchBusinesses();
    }, 180);
    return () => clearTimeout(timer);
  }, [fetchBusinesses, query]);

  // Clear stale Menu Translate output whenever UI language changes so old language never masquerades as new
  useEffect(() => {
    setMenuResult('');
  }, [selectedLang]);

  const handleTranslateMenu = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!menuInput.trim()) return;
    setTranslatingMenu(true);
    const payload = JSON.stringify({ text: menuInput.trim(), targetLang: selectedLang, sourceLang: 'auto' });
    try {
      let res: { translatedText: string };
      try {
        res = await apiRequest<{ translatedText: string }>('/meta/translate', { method: 'POST', body: payload });
      } catch {
        await new Promise((r) => setTimeout(r, 400));
        res = await apiRequest<{ translatedText: string }>('/meta/translate', { method: 'POST', body: payload });
      }
      setMenuResult(res.translatedText);
    } catch (err) {
      setMenuResult('');
      notify(
        err instanceof Error
          ? `${err.message} — ${isVi ? 'vui lòng bấm Dịch lại.' : 'please try again.'}`
          : isVi
          ? 'Không thể kết nối máy chủ dịch thuật.'
          : 'Translation service unavailable.',
        'error'
      );
    } finally {
      setTranslatingMenu(false);
    }
  };

  const handleVoiceSearch = () => {
    const SpeechRec =
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
    if (!SpeechRec) {
      notify(
        isVi
          ? 'Trình duyệt không hỗ trợ micro trực tiếp — hãy nhập từ khóa hoặc bấm nút AI bên cạnh.'
          : 'Browser microphone unavailable — type a keyword or tap AI.',
        'info'
      );
      return;
    }
    try {
      const recognition = new (SpeechRec as new () => {
        lang: string;
        start: () => void;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
      })();
      recognition.lang = isVi ? 'vi-VN' : 'en-US';
      setListening(true);
      recognition.onresult = (event) => {
        setQuery(event.results[0][0].transcript);
      };
      recognition.onerror = () => {
        setListening(false);
        notify(isVi ? 'Không truy cập được micro — hãy gõ tìm kiếm hoặc dùng AI.' : 'Microphone access denied.', 'info');
      };
      recognition.onend = () => setListening(false);
      recognition.start();
    } catch {
      setListening(false);
      notify(isVi ? 'Không khởi động được nhận diện giọng nói trên trình duyệt này.' : 'Voice search unavailable.', 'info');
    }
  };

  const handleImageSearch = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    const fname = file.name.toLowerCase();

    // Try native BarcodeDetector if available for real QR scanning
    const BarcodeDetectorCtor = (window as unknown as { BarcodeDetector?: new (opts: { formats: string[] }) => { detect: (img: ImageBitmap) => Promise<Array<{ rawValue?: string }>> } }).BarcodeDetector;
    if (BarcodeDetectorCtor) {
      try {
        const bitmap = await createImageBitmap(file);
        const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
        const codes = await detector.detect(bitmap);
        bitmap.close?.();
        const raw = codes?.[0]?.rawValue?.trim();
        if (raw) {
          setQuery(raw);
          setVisualHint(`QR: ${raw}`);
          notify(isVi ? `Đã quét mã QR: ${raw}` : `QR detected: ${raw}`, 'success');
          return;
        }
      } catch {
        // Fall through to honest feedback below
      }
    }

    let inferredCat = 'all';
    if (/(spa|massage|onsen|wellness)/.test(fname)) inferredCat = 'spa';
    else if (/(hotel|resort|room|ryokan)/.test(fname)) inferredCat = 'hotels';
    else if (/(car|ev|auto|wash)/.test(fname)) inferredCat = 'auto';
    else if (/(pet|dog|cat|vet)/.test(fname)) inferredCat = 'pets';
    else if (/(gym|yoga|pilates|fitness)/.test(fname)) inferredCat = 'fitness';
    else if (/(clinic|dental|doctor)/.test(fname)) inferredCat = 'healthcare';
    else if (/(hair|salon|nail|beauty)/.test(fname)) inferredCat = 'beauty';
    else if (/(food|sushi|coffee|dinner)/.test(fname)) inferredCat = 'dining';
    if (inferredCat !== 'all') {
      setSelectedCategory(inferredCat);
      setVisualHint(file.name);
    } else {
      setVisualHint(null);
      notify(
        isVi
          ? 'Không tìm thấy mã QR trong ảnh. Vui lòng nhập từ khóa hoặc dùng Trợ lý AI để tìm địa điểm.'
          : 'No QR code detected in image. Please type keywords or use AI Concierge.',
        'info'
      );
    }
  };

  const refLat = userCoords?.lat ?? activeCity?.lat ?? 10.7769;
  const refLng = userCoords?.lng ?? activeCity?.lng ?? 106.7009;
  const rankPool = allSnapshot.length > 0 ? allSnapshot : businesses;
  const mustEatVenue = rankPool.find((b) => b.category_slug === 'dining') || rankPool[0];
  const topSpotVenue = rankPool.find((b) => b.category_slug !== 'dining') || rankPool[1] || rankPool[0];

  const hasActiveFilters = Boolean(query || selectedCategory !== 'all' || priceTier !== 'all');

  return (
    <div className="max-w-[1140px] mx-auto px-3 sm:px-5 py-4 space-y-5 overflow-x-hidden">
      {/* 1. Overflow-Free Coral-Teal Search Bar with Integrated AI, Menu Translate & QR/Camera */}
      <section className="flex items-center gap-2 min-w-0">
        <div className="flex-1 min-w-0 flex items-center gap-1.5 bg-white dark:bg-zinc-900 rounded-full px-3 py-2 border-2 border-teal-700 dark:border-teal-500 shadow-sm">
          <Search className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('searchPlaceholder')}
            className="flex-1 bg-transparent text-xs sm:text-sm text-stone-900 dark:text-white placeholder:text-stone-400 focus:outline-none min-w-0"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label={isVi ? 'Xóa từ khóa tìm kiếm' : 'Clear search query'}
              className="p-1 text-stone-400 hover:text-stone-700 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={handleVoiceSearch}
            title={t('voiceSearch')}
            aria-label={t('voiceSearch')}
            className={`p-1 rounded-full cursor-pointer shrink-0 ${listening ? 'bg-rose-600 text-white animate-pulse' : 'text-stone-500 hover:text-teal-700'}`}
          >
            <Mic className="w-4 h-4" />
          </button>
          <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImageSearch} className="hidden" />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title={isVi ? 'Quét ảnh / QR' : 'Visual / QR Scan'}
            aria-label={isVi ? 'Quét ảnh / QR' : 'Visual / QR Scan'}
            className="p-1 rounded-full text-stone-500 hover:text-teal-700 cursor-pointer shrink-0"
          >
            <Camera className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setMenuTranslatorOpen((v) => !v)}
            title={
              ({ vi: 'Dịch Menu', fr: 'Traduire le menu', ja: 'メニュー翻訳', ko: '메뉴 번역', zh: '菜单翻译', es: 'Traducir menú', de: 'Menü übersetzen', ar: 'ترجمة القائمة', th: 'แปลเมนู' }[selectedLang] || 'Translate Menu')
            }
            aria-label={
              ({ vi: 'Dịch Menu', fr: 'Traduire le menu', ja: 'メニュー翻訳', ko: '메뉴 번역', zh: '菜单翻译', es: 'Traducir menú', de: 'Menü übersetzen', ar: 'ترجمة القائمة', th: 'แปลเมนู' }[selectedLang] || 'Translate Menu')
            }
            className="p-1 rounded-full text-stone-500 hover:text-rose-600 cursor-pointer shrink-0"
          >
            <Languages className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setAuraOpen(true)}
          data-no-translate="true"
          className="shrink-0 inline-flex items-center gap-1 px-3 py-2.5 rounded-full bg-gradient-to-r from-rose-500 to-teal-700 hover:from-rose-600 hover:to-teal-800 text-white text-xs font-bold shadow-sm cursor-pointer transition"
          title="Orbis Aura AI"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>AI</span>
        </button>
      </section>

      {visualHint && (
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-700 text-white text-xs font-medium">
          <Camera className="w-3.5 h-3.5" /> {visualHint}
          <button type="button" onClick={() => setVisualHint(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Inline Quick Menu Translator Drawer */}
      {menuTranslatorOpen && (() => {
        const MENU_UI: Record<string, { title: string; close: string; ph: string }> = {
          vi: { title: 'Dịch nhanh thực đơn / bảng giá nước ngoài', close: 'Đóng Dịch Menu', ph: 'Nhập tên món (vd: 大トロおまかせ, 味噌ラーメン...)' },
          en: { title: 'Quick Menu & Price List Translator', close: 'Close Menu Translator', ph: 'Paste menu item...' },
          ja: { title: 'メニュー・料金表クイック翻訳', close: '翻訳を閉じる', ph: '料理名を入力 (例: phở bò, 大トロおまかせ...)' },
          ko: { title: '메뉴판·가격표 빠른 번역', close: '번역 닫기', ph: '메뉴 입력 (예: phở bò, 大トロおまかせ...)' },
          zh: { title: '菜单与价目表快速翻译', close: '关闭翻译', ph: '输入菜品名称...' },
          fr: { title: 'Traducteur rapide de menu et tarifs', close: 'Fermer le traducteur', ph: 'Collez un plat du menu (ex. 大トロおまかせ)...' },
          es: { title: 'Traductor rápido de menús y precios', close: 'Cerrar traductor', ph: 'Pega un plato del menú...' },
          de: { title: 'Schnellübersetzer für Speisekarten & Preise', close: 'Übersetzer schließen', ph: 'Menüpunkt einfügen...' },
          ar: { title: 'مترجم سريع للقوائم والأسعار', close: 'إغلاق المترجم', ph: 'الصق اسم الطبق...' },
          th: { title: 'แปลเมนูและราคาแบบด่วน', close: 'ปิดตัวแปลเมนู', ph: 'วางชื่อเมนู...' },
        };
        const mui = MENU_UI[selectedLang] || MENU_UI.en;
        return (
        <form
          onSubmit={handleTranslateMenu}
          data-no-translate="true"
          className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-teal-200 dark:border-zinc-700 shadow-md space-y-2.5"
        >
          <div className="flex items-center justify-between text-xs font-bold">
            <span>
              {mui.title}{' '}
              <span className="ms-1 px-1.5 py-0.5 rounded bg-teal-50 dark:bg-zinc-800 text-teal-700 dark:text-teal-300 text-[10px]">
                → {selectedLang.toUpperCase()}
              </span>
            </span>
            <button
              type="button"
              onClick={() => setMenuTranslatorOpen(false)}
              aria-label={mui.close}
              className="text-stone-400 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={menuInput}
              onChange={(e) => setMenuInput(e.target.value)}
              placeholder={mui.ph}
              className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-xs"
            />
            <button type="submit" disabled={translatingMenu} className="px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-bold cursor-pointer shrink-0">
              {translatingMenu ? '...' : t('translate')}
            </button>
          </div>
          {menuResult && <div className="text-xs p-2.5 rounded-xl bg-teal-50 dark:bg-zinc-800 text-stone-800 dark:text-stone-100">{menuResult}</div>}
        </form>
        );
      })()}

      {/* 2. Clean 2×4 Large Category Icon Grid (8 spacious tiles — zero truncation on 390px!) */}
      <section className="bg-white dark:bg-zinc-900/90 rounded-3xl p-4 border border-stone-200/70 dark:border-zinc-800 shadow-2xs space-y-3">
        <div className="grid grid-cols-4 gap-x-2 gap-y-3.5">
          {visibleCategories.map((cat) => {
            const active = selectedCategory === cat.slug;
            return (
              <button
                type="button"
                key={cat.id}
                onClick={() => setSelectedCategory(active ? 'all' : cat.slug)}
                className="flex flex-col items-center gap-2 group cursor-pointer"
              >
                <div
                  className={`w-13 h-13 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center border transition-all duration-200 group-hover:-translate-y-0.5 ${
                    active
                      ? 'bg-gradient-to-br from-stone-900 via-stone-800 to-stone-950 border-[#D4AF37] text-[#F6E3B4] shadow-lg shadow-stone-900/25 dark:from-[#D4AF37] dark:via-[#C59B38] dark:to-[#9F7822] dark:text-stone-950'
                      : `bg-gradient-to-br ${LUXURY_MEDALLION_CLASS}`
                  }`}
                >
                  <IconGlyph name={cat.icon} className="w-6 h-6 sm:w-7 sm:h-7" active={active} />
                </div>
                <span
                  className={`text-xs leading-[1.35] text-center line-clamp-2 px-0.5 ${
                    active ? 'font-semibold text-rose-600 dark:text-rose-400' : 'font-medium text-stone-700 dark:text-stone-200'
                  }`}
                >
                  {catName(cat.slug, cat.name)}
                </span>
              </button>
            );
          })}
        </div>

        {categories.length > 8 && (
          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={() => setShowAllVerticals((v) => !v)}
              data-no-translate="true"
              className="text-xs font-semibold text-teal-700 hover:text-rose-600 dark:text-teal-400 cursor-pointer"
            >
              {showAllVerticals
                ? isVi ? 'Thu gọn danh mục ▲' : 'Show fewer verticals ▲'
                : isVi ? `Xem thêm ${categories.length - 8} ngành nghề ▼` : `View all ${categories.length} verticals ▼`}
            </button>
          </div>
        )}
      </section>

      {/* 3. 2 Side-by-Side Ranking Cards (TOP ĂN UỐNG & ĐIỂM NỔI BẬT with Real Distance km) */}
      {!hasActiveFilters && mustEatVenue && topSpotVenue && (
        <section data-no-translate="true" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Link
            to="/guides?guide=Must-Eat"
            className="flex items-center gap-3 p-3 rounded-2xl bg-gradient-to-r from-rose-50/90 to-white dark:from-zinc-900 dark:to-zinc-900 border border-rose-200/80 dark:border-zinc-800 hover:border-rose-400 transition group"
          >
            <img src={mustEatVenue.cover_image} alt={mustEatVenue.name} className="w-16 h-16 rounded-xl object-cover shrink-0" />
            <div className="min-w-0 flex-1">
              <div data-no-translate="true" className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                <Flame className="w-3.5 h-3.5" /> {t('mustEatBanner')}
              </div>
              <div className="font-display font-bold text-sm text-stone-900 dark:text-white truncate group-hover:text-rose-600">
                {mustEatVenue.name}
              </div>
              <div className="flex items-center gap-2 text-[11px] text-stone-500 dark:text-stone-400 mt-0.5 tabular-nums">
                <span className="font-bold text-amber-500">★ {Number(mustEatVenue.rating).toFixed(1)}</span>
                <span>·</span>
                <span className="inline-flex items-center gap-0.5">
                  <Navigation className="w-3 h-3 text-teal-600" /> {haversineKm(refLat, refLng, mustEatVenue.lat, mustEatVenue.lng).toFixed(1)} km
                </span>
              </div>
            </div>
          </Link>

          <Link
            to="/guides?guide=Must-Visit"
            className="flex items-center gap-3 p-3 rounded-2xl bg-gradient-to-r from-teal-50/90 to-white dark:from-zinc-900 dark:to-zinc-900 border border-teal-200/80 dark:border-zinc-800 hover:border-teal-500 transition group"
          >
            <img src={topSpotVenue.cover_image} alt={topSpotVenue.name} className="w-16 h-16 rounded-xl object-cover shrink-0" />
            <div className="min-w-0 flex-1">
              <div data-no-translate="true" className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                <Award className="w-3.5 h-3.5" /> {t('topSpotsBanner')}
              </div>
              <div className="font-display font-bold text-sm text-stone-900 dark:text-white truncate group-hover:text-teal-700">
                {topSpotVenue.name}
              </div>
              <div className="flex items-center gap-2 text-[11px] text-stone-500 dark:text-stone-400 mt-0.5 tabular-nums">
                <span className="font-bold text-amber-500">★ {Number(topSpotVenue.rating).toFixed(1)}</span>
                <span>·</span>
                <span className="inline-flex items-center gap-0.5">
                  <Navigation className="w-3 h-3 text-teal-600" /> {haversineKm(refLat, refLng, topSpotVenue.lat, topSpotVenue.lng).toFixed(1)} km
                </span>
              </div>
            </div>
          </Link>
        </section>
      )}

      {/* 4. Sponsored Highlights (Compact, Clearly Labeled) */}
      {sponsored.length > 0 && !hasActiveFilters && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {sponsored.slice(0, 2).map((biz) => (
            <Link
              key={`sp_${biz.id}`}
              to={`/place/${biz.slug}`}
              className="flex items-center gap-3 p-2.5 rounded-2xl bg-white dark:bg-zinc-900 border border-stone-200/80 dark:border-zinc-800 hover:border-teal-600 transition"
            >
              <div className="relative w-20 h-16 rounded-xl overflow-hidden shrink-0">
                <img src={biz.cover_image} alt={biz.name} className="w-full h-full object-cover" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h3 data-no-translate="true" className="font-display font-semibold text-sm text-stone-900 dark:text-white truncate">
                    {biz.name}
                  </h3>
                  <span className="shrink-0 px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[11px] font-semibold tracking-wider uppercase whitespace-nowrap">
                    {t('sponsored')}
                  </span>
                </div>
                <div className="text-[11px] text-stone-500 truncate">
                  {catName(biz.category_slug, biz.category_name)} · {biz.district}
                </div>
                <div className="flex items-center justify-between mt-1 text-xs font-bold">
                  <span className="text-amber-500">★ {Number(biz.rating).toFixed(1)}</span>
                  <span className="text-stone-900 dark:text-white tabular-nums">{price(biz.avg_spend_usd)}</span>
                </div>
              </div>
            </Link>
          ))}
        </section>
      )}

      {/* 5. 2-Column Discovery Feed + Multi-Currency + Filter Bar */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <h1 className="font-display font-bold text-[22px] sm:text-2xl leading-[1.3] text-stone-900 dark:text-white">
              {activeCategoryObj ? catName(activeCategoryObj.slug, activeCategoryObj.name) : t('discoverHeading')}
            </h1>
            <span className="text-xs font-medium text-stone-400 tabular-nums">{businesses.length}</span>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-xs">
              <SlidersHorizontal className="w-3 h-3 text-stone-400" />
              <select
                aria-label="Sort venues"
                value={sort}
                onChange={(e) => setSort(e.target.value)}
                className="bg-transparent font-medium text-stone-700 dark:text-stone-200 focus:outline-none cursor-pointer"
              >
                <option value="recommended">{t('sortRecommended')}</option>
                <option value="rating">{t('sortRating')}</option>
                <option value="reviews">{t('sortReviews')}</option>
                <option value="price_asc">{t('sortPriceAsc')}</option>
                <option value="price_desc">{t('sortPriceDesc')}</option>
              </select>
            </div>

            <select
              aria-label="Filter by price"
              value={priceTier}
              onChange={(e) => setPriceTier(e.target.value)}
              className="px-2.5 py-1 rounded-full bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-xs font-medium text-stone-700 dark:text-stone-200 cursor-pointer"
            >
              <option value="all">{t('anyPrice')}</option>
              <option value="1">$</option>
              <option value="2">$$</option>
              <option value="3">$$$</option>
              <option value="4">$$$$</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setSelectedCategory('all');
                  setPriceTier('all');
                  setVisualHint(null);
                }}
                className="px-2.5 py-1 rounded-full bg-rose-600 text-white text-xs font-bold cursor-pointer"
              >
                {t('reset')}
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="rounded-2xl bg-white dark:bg-zinc-900 overflow-hidden animate-pulse border border-stone-200/70 dark:border-zinc-800">
                <div className="aspect-[3/4] bg-stone-200 dark:bg-zinc-800" />
                <div className="p-3 space-y-2">
                  <div className="h-4 bg-stone-200 dark:bg-zinc-800 rounded w-3/4" />
                  <div className="h-3 bg-stone-200 dark:bg-zinc-800 rounded w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : businesses.length === 0 ? (
          <div className="p-10 rounded-3xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-center space-y-3">
            <p className="text-sm text-stone-500">{t('noResults')}</p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSelectedCityId('all');
                setSelectedCategory('all');
                setPriceTier('all');
              }}
              className="px-4 py-2 rounded-full bg-rose-600 text-white text-xs font-bold cursor-pointer"
            >
              {t('showAll')}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            {businesses.map((biz) => {
              const liked = Boolean(likedIds[biz.id]);
              return (
                <div key={biz.id} className="flex flex-col">
                  <BusinessCard business={biz} />
                  <div data-no-translate="true" className="flex items-center justify-between px-1.5 pt-1 text-xs text-stone-500 dark:text-stone-400">
                    <span className="inline-flex items-center gap-1 truncate">
                      <MapPin className="w-3 h-3 text-teal-600 shrink-0" />
                      {haversineKm(refLat, refLng, biz.lat, biz.lng).toFixed(1)} km
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (!user) {
                          setAuthModalOpen(true);
                          notify(isVi ? 'Vui lòng đăng nhập để thả tim & lưu địa điểm.' : 'Please sign in to like venues.', 'info');
                          return;
                        }
                        setLikedIds((p) => ({ ...p, [biz.id]: !p[biz.id] }));
                      }}
                      className={`inline-flex items-center gap-0.5 cursor-pointer ${liked ? 'text-rose-600 font-bold' : 'hover:text-rose-600'}`}
                    >
                      <Heart className={`w-3.5 h-3.5 ${liked ? 'fill-rose-600' : ''}`} />
                      <span>{biz.review_count + (liked ? 1 : 0)}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
