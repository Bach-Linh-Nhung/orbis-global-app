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
  // Dianping-style 5×2 colorful grid (10 primary verticals + 6 expandable)
  const visibleCategories = showAllVerticals ? categories : categories.slice(0, 10);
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
    <div className="max-w-[1140px] mx-auto px-3 sm:px-5 py-2.5 sm:py-4 pb-24 space-y-3 sm:space-y-4 overflow-x-hidden">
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
            title={
              ({ vi: 'Quét ảnh / QR', ja: '画像・QRスキャン', ko: '이미지 / QR 스캔', zh: '扫码 / 识图', fr: 'Scan Visuel / QR', es: 'Escáner Visual / QR', de: 'Bild- / QR-Scan', ar: 'مسح الصور / QR', th: 'สแกนภาพ / QR' }[selectedLang] || 'Visual / QR Scan')
            }
            aria-label={
              ({ vi: 'Quét ảnh / QR', ja: '画像・QRスキャン', ko: '이미지 / QR 스캔', zh: '扫码 / 识图', fr: 'Scan Visuel / QR', es: 'Escáner Visual / QR', de: 'Bild- / QR-Scan', ar: 'مسح الصور / QR', th: 'สแกนภาพ / QR' }[selectedLang] || 'Visual / QR Scan')
            }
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

      {/* 2. Dianping-Style 5×2 Colorful Category Icon Grid (10 primary + 6 expandable = all 16 verticals) */}
      <section className="bg-white dark:bg-zinc-900/90 rounded-3xl p-3 sm:p-4 border border-stone-200/70 dark:border-zinc-800 shadow-2xs space-y-2.5">
        <div className="grid grid-cols-5 gap-x-1 sm:gap-x-2.5 gap-y-2.5">
          {visibleCategories.map((cat, idx) => {
            const active = selectedCategory === cat.slug;
            const COLOR_PALETTE = [
              'from-orange-400 to-rose-500 text-white shadow-orange-500/20',
              'from-sky-400 to-blue-600 text-white shadow-sky-500/20',
              'from-emerald-400 to-teal-600 text-white shadow-emerald-500/20',
              'from-pink-400 to-fuchsia-600 text-white shadow-pink-500/20',
              'from-amber-400 to-orange-500 text-white shadow-amber-500/20',
              'from-violet-400 to-purple-600 text-white shadow-violet-500/20',
              'from-rose-400 to-red-600 text-white shadow-rose-500/20',
              'from-cyan-400 to-teal-600 text-white shadow-cyan-500/20',
              'from-indigo-400 to-blue-600 text-white shadow-indigo-500/20',
              'from-lime-500 to-emerald-600 text-white shadow-lime-500/20',
            ];
            const colorCls = COLOR_PALETTE[idx % COLOR_PALETTE.length];
            return (
              <button
                type="button"
                key={cat.id}
                onClick={() => setSelectedCategory(active ? 'all' : cat.slug)}
                className="flex flex-col items-center gap-1.5 group cursor-pointer min-w-0"
              >
                <div
                  className={`w-11 h-11 sm:w-13 sm:h-13 rounded-2xl flex items-center justify-center transition-all duration-200 group-hover:-translate-y-0.5 shadow-sm ${
                    active
                      ? 'bg-stone-950 text-amber-300 ring-2 ring-rose-500 dark:bg-amber-400 dark:text-stone-950'
                      : `bg-gradient-to-br ${colorCls}`
                  }`}
                >
                  <IconGlyph name={cat.icon} className="w-5 h-5 sm:w-6 sm:h-6" active={active} />
                </div>
                <span
                  className={`text-[10px] sm:text-xs leading-[1.2] text-center break-words w-full px-0.5 sm:line-clamp-2 ${
                    active ? 'font-bold text-rose-600 dark:text-rose-400' : 'font-medium text-stone-700 dark:text-stone-200'
                  }`}
                >
                  {catName(cat.slug, cat.name)}
                </span>
              </button>
            );
          })}
        </div>

        {categories.length > 10 && (
          <div className="flex justify-center pt-0.5">
            <button
              type="button"
              onClick={() => setShowAllVerticals((v) => !v)}
              data-no-translate="true"
              className="text-xs font-semibold text-teal-700 hover:text-rose-600 dark:text-teal-400 cursor-pointer py-1 px-2"
            >
              {showAllVerticals
                ? ({ vi: 'Thu gọn danh mục ▲', ja: 'カテゴリを閉じる ▲', ko: '카테고리 접기 ▲', zh: '收起分类 ▲', fr: 'Réduire ▲', es: 'Ver menos ▲', de: 'Weniger ▲', ar: 'عرض أقل ▲', th: 'ย่อหมวดหมู่ ▲' }[selectedLang] || 'Show fewer verticals ▲')
                : ({
                    vi: `Xem thêm ${categories.length - 10} ngành nghề ▼`,
                    ja: `全${categories.length}業種を表示 ▼`,
                    ko: `전체 ${categories.length}개 업종 보기 ▼`,
                    zh: `查看全部 ${categories.length} 个行业 ▼`,
                    fr: `Voir les ${categories.length} secteurs ▼`,
                    es: `Ver los ${categories.length} sectores ▼`,
                    de: `Alle ${categories.length} Branchen ▼`,
                    ar: `عرض جميع القطاعات (${categories.length}) ▼`,
                    th: `ดูทั้งหมด ${categories.length} หมวดหมู่ ▼`,
                  }[selectedLang] || `View all ${categories.length} verticals ▼`)}
            </button>
          </div>
        )}
      </section>

      {/* 3. 2 Side-by-Side Ranking Cards (TOP ĂN UỐNG & ĐIỂM NỔI BẬT — 2 columns even on 320/390px mobile!) */}
      {!hasActiveFilters && mustEatVenue && topSpotVenue && (
        <section data-no-translate="true" className="grid grid-cols-2 gap-2 sm:gap-3">
          <Link
            to="/guides?guide=Must-Eat"
            className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2.5 p-2 sm:p-3 rounded-2xl bg-gradient-to-br from-rose-50/90 to-white dark:from-zinc-900 dark:to-zinc-900 border border-rose-200/80 dark:border-zinc-800 hover:border-rose-400 transition group min-w-0"
          >
            <div className="inline-flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-wide text-rose-600 dark:text-rose-400 leading-tight sm:hidden">
              <Flame className="w-3 h-3 shrink-0" /> <span>{t('mustEatBanner').replace(/\s*·\s*2026/, '')}</span>
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
              <img src={mustEatVenue.cover_image} alt={mustEatVenue.name} className="w-10 h-10 sm:w-14 sm:h-14 rounded-xl object-cover shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                  <Flame className="w-3.5 h-3.5" /> {t('mustEatBanner')}
                </div>
                <div className="font-display font-bold text-xs sm:text-sm text-stone-900 dark:text-white line-clamp-2 sm:truncate group-hover:text-rose-600 leading-snug">
                  {mustEatVenue.name}
                </div>
                <div className="hidden sm:flex items-center gap-1 text-[11px] text-stone-500 dark:text-stone-400 mt-0.5 tabular-nums whitespace-nowrap">
                  <span className="font-bold text-amber-500">★ {Number(mustEatVenue.rating).toFixed(1)}</span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-0.5">
                    <Navigation className="w-2.5 h-2.5 text-teal-600 shrink-0" /> {haversineKm(refLat, refLng, mustEatVenue.lat, mustEatVenue.lng).toFixed(1)} km
                  </span>
                </div>
              </div>
            </div>
            <div className="flex sm:hidden items-center gap-1 text-[11px] text-stone-500 dark:text-stone-400 tabular-nums whitespace-nowrap">
              <span className="font-bold text-amber-500">★ {Number(mustEatVenue.rating).toFixed(1)}</span>
              <span>·</span>
              <span className="inline-flex items-center gap-0.5">
                <Navigation className="w-2.5 h-2.5 text-teal-600 shrink-0" /> {haversineKm(refLat, refLng, mustEatVenue.lat, mustEatVenue.lng).toFixed(1)} km
              </span>
            </div>
          </Link>

          <Link
            to="/guides?guide=Must-Visit"
            className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2.5 p-2 sm:p-3 rounded-2xl bg-gradient-to-br from-teal-50/90 to-white dark:from-zinc-900 dark:to-zinc-900 border border-teal-200/80 dark:border-zinc-800 hover:border-teal-500 transition group min-w-0"
          >
            <div className="inline-flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-wide text-teal-700 dark:text-teal-400 leading-tight sm:hidden">
              <Award className="w-3 h-3 shrink-0" /> <span>{t('topSpotsBanner').replace(/\s*·\s*2026/, '')}</span>
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
              <img src={topSpotVenue.cover_image} alt={topSpotVenue.name} className="w-10 h-10 sm:w-14 sm:h-14 rounded-xl object-cover shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                  <Award className="w-3.5 h-3.5" /> {t('topSpotsBanner')}
                </div>
                <div className="font-display font-bold text-xs sm:text-sm text-stone-900 dark:text-white line-clamp-2 sm:truncate group-hover:text-teal-700 leading-snug">
                  {topSpotVenue.name}
                </div>
                <div className="hidden sm:flex items-center gap-1 text-[11px] text-stone-500 dark:text-stone-400 mt-0.5 tabular-nums whitespace-nowrap">
                  <span className="font-bold text-amber-500">★ {Number(topSpotVenue.rating).toFixed(1)}</span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-0.5">
                    <Navigation className="w-2.5 h-2.5 text-teal-600 shrink-0" /> {haversineKm(refLat, refLng, topSpotVenue.lat, topSpotVenue.lng).toFixed(1)} km
                  </span>
                </div>
              </div>
            </div>
            <div className="flex sm:hidden items-center gap-1 text-[11px] text-stone-500 dark:text-stone-400 tabular-nums whitespace-nowrap">
              <span className="font-bold text-amber-500">★ {Number(topSpotVenue.rating).toFixed(1)}</span>
              <span>·</span>
              <span className="inline-flex items-center gap-0.5">
                <Navigation className="w-2.5 h-2.5 text-teal-600 shrink-0" /> {haversineKm(refLat, refLng, topSpotVenue.lat, topSpotVenue.lng).toFixed(1)} km
              </span>
            </div>
          </Link>
        </section>
      )}

      {/* 4. 2-Column Discovery Feed + Multi-Currency + Filter Bar (Immediately visible on first screen below TOP cards) */}
      <section className="space-y-3">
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
                aria-label={
                  ({
                    vi: 'Sắp xếp địa điểm',
                    ja: '並び替え',
                    ko: '정렬 기준',
                    zh: '排序方式',
                    fr: 'Trier les lieux',
                    es: 'Ordenar lugares',
                    de: 'Orte sortieren',
                    ar: 'ترتيب الأماكن',
                    th: 'เรียงลำดับสถานที่',
                  }[selectedLang] || 'Sort venues')
                }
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
              aria-label={
                ({
                  vi: 'Lọc theo mức giá',
                  ja: '価格帯で絞り込む',
                  ko: '가격대 필터',
                  zh: '按价格筛选',
                  fr: 'Filtrer par prix',
                  es: 'Filtrar por precio',
                  de: 'Nach Preis filtern',
                  ar: 'تصفية حسب السعر',
                  th: 'กรองตามราคา',
                }[selectedLang] || 'Filter by price')
              }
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

      {/* 5. Sponsored Highlights (Compact, Clearly Labeled — placed below organic discovery feed) */}
      {sponsored.length > 0 && !hasActiveFilters && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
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
    </div>
  );
};
