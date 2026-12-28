import React, { useState, useEffect } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import {
  Compass,
  MapPin,
  Award,
  MessageSquare,
  User as UserIcon,
  Globe,
  Coins,
  Sun,
  Moon,
  Smartphone,
  Monitor,
  SunMedium,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CURRENCY_RATES } from '../i18n/translations';
import { OrbisLogo } from './OrbisLogo';

const CITY_WEATHER: Record<string, string> = {
  city_hcmc: '30°C ☀',
  city_tokyo: '18°C ⛅',
  city_seoul: '14°C 🌤',
  city_singapore: '31°C ☀',
  city_dubai: '33°C ☀',
  city_nyc: '16°C ⛅',
  city_london: '13°C ☁',
  city_paris: '15°C ⛅',
  all: '26°C ☀',
};

export const AppShell: React.FC<{
  children: React.ReactNode;
  phonePreview?: boolean;
  setPhonePreview?: (v: boolean) => void;
}> = ({ children, phonePreview: controlledPreview, setPhonePreview: setControlledPreview }) => {
  const {
    user,
    cities,
    languages,
    selectedCityId,
    setSelectedCityId,
    selectedLang,
    setSelectedLang,
    selectedCurrency,
    setSelectedCurrency,
    theme,
    toggleTheme,
    setAuthModalOpen,
    t,
  } = useApp();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const isEmbedded = searchParams.get('appframe') === '1';
  const [localPreview, setLocalPreview] = useState(false);
  const phonePreview = controlledPreview ?? localPreview;
  const setPhonePreview = setControlledPreview ?? setLocalPreview;

  const isVi = selectedLang === 'vi';
  const isActive = (path: string) =>
    path === '/' ? location.pathname === '/' : location.pathname.startsWith(path);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  const weatherText = CITY_WEATHER[selectedCityId] || '26°C ☀';

  // Custom ORBIS 5-Tab Bottom Navigation localized across all 10 languages
  const bottomTabs = [
    { to: '/map', label: t('navMap'), icon: MapPin },
    { to: '/guides', label: t('navGuides'), icon: Award },
    { to: '/', label: t('navExplore'), icon: Compass, isCenter: true },
    { to: '/community', label: t('navCommunity'), icon: MessageSquare },
    { to: '/profile', label: t('navProfile'), icon: UserIcon },
  ];

  const appSurface = (
    <div className="flex-1 min-w-0 flex flex-col min-h-screen bg-[#FAF9F7] dark:bg-[#0A0A0C] overflow-x-hidden">
      {/* Ultra-Clean ORBIS Header (Wraps cleanly at 320px, 1-row on 375px+ with zero overlap) */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#0E0E11]/95 backdrop-blur-xl border-b border-stone-200/70 dark:border-zinc-800/80 px-2.5 sm:px-5 min-h-14 py-1.5 flex items-center">
        <div className="max-w-[1140px] w-full mx-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 min-w-0">
          {/* Left: ORBIS Mark + City Selector */}
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <Link to="/" className="shrink-0 flex items-center" title="ORBIS">
              <OrbisLogo size={26} />
            </Link>

            <div data-no-translate="true" className="relative flex items-center bg-teal-50/80 dark:bg-zinc-900 border border-teal-200/80 dark:border-zinc-800 rounded-full px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-bold max-w-[140px] sm:max-w-[200px] min-w-0">
              <MapPin className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0 me-1" />
              <span className="text-stone-900 dark:text-white truncate">
                {selectedCityId === 'all'
                  ? (isVi ? 'Toàn cầu' : t('allCities'))
                  : selectedCityId === 'city_hcmc'
                    ? (isVi ? 'TP.HCM' : 'HCMC')
                    : (cities.find((c) => c.id === selectedCityId)?.name || t('allCities'))}
              </span>
              <select
                aria-label={t('allCities')}
                value={selectedCityId}
                onChange={(e) => setSelectedCityId(e.target.value)}
                className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
              >
                <option value="all" className="dark:bg-zinc-900">
                  {t('allCities')}
                </option>
                {cities.map((c) => (
                  <option key={c.id} value={c.id} className="dark:bg-zinc-900">
                    {c.id === 'city_hcmc' && isVi ? 'TP.HCM' : c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Desktop Inline Top Navigation (Zero floating dock covering content at 1280×720) */}
          <nav data-no-translate="true" className="hidden lg:flex items-center gap-1">
            {bottomTabs.map((tab) => {
              const Icon = tab.icon;
              const active = isActive(tab.to);
              return (
                <Link
                  key={`top-${tab.to}`}
                  to={tab.to}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[13px] font-semibold transition ${
                    active
                      ? 'bg-teal-700 text-white shadow-2xs dark:bg-teal-600'
                      : 'text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-zinc-800/80'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Right: Compact Currency + Weather + Language (Visible on 390px Mobile too!) + Theme + App Frame / Profile */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 ms-auto">
            <div data-no-translate="true" className="relative flex items-center bg-stone-100 dark:bg-zinc-900 border border-stone-200/80 dark:border-zinc-800 rounded-full px-2 py-1 text-[11px] font-bold text-stone-800 dark:text-stone-100 shrink-0">
              <Coins className="w-3 h-3 text-teal-700 dark:text-teal-400 me-1 shrink-0" />
              <span>{selectedCurrency}</span>
              <select
                aria-label={({ vi: 'Tiền tệ', ko: '통화', ja: '通貨', zh: '货币', fr: 'Devise', es: 'Moneda', de: 'Währung', ar: 'العملة', th: 'สกุลเงิน' }[selectedLang] || 'Currency')}
                value={selectedCurrency}
                onChange={(e) => {
                  localStorage.setItem('orbis_currency_manual', '1');
                  setSelectedCurrency(e.target.value);
                }}
                className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
              >
                {Object.keys(CURRENCY_RATES).map((code) => (
                  <option key={code} value={code} className="dark:bg-zinc-900">
                    {code}
                  </option>
                ))}
              </select>
            </div>

            <span data-no-translate="true" className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-full bg-rose-50 dark:bg-zinc-900 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
              <SunMedium className="w-3 h-3" /> {weatherText}
            </span>

            <div data-no-translate="true" className="relative flex items-center bg-stone-100 dark:bg-zinc-900 border border-stone-200/80 dark:border-zinc-800 rounded-full px-2 py-1 text-xs font-semibold text-stone-800 dark:text-stone-100 shrink-0">
              <Globe className="w-3.5 h-3.5 text-stone-500 dark:text-stone-400 me-1 shrink-0" />
              <span className="sm:hidden uppercase tracking-wide">{selectedLang}</span>
              <span className="hidden sm:inline truncate max-w-[92px]">
                {selectedLang === 'ar'
                  ? 'AR · Arabic'
                  : selectedLang === 'th'
                  ? 'TH · Thai'
                  : (languages.find((l) => l.code === selectedLang)?.native_name || selectedLang.toUpperCase())}
              </span>
              <select
                aria-label={({ vi: 'Ngôn ngữ', ko: '언어', ja: '言語', zh: '语言', fr: 'Langue', es: 'Idioma', de: 'Sprache', ar: 'اللغة', th: 'ภาษา' }[selectedLang] || 'Language')}
                value={selectedLang}
                onChange={(e) => setSelectedLang(e.target.value)}
                className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
              >
                {(languages.length > 0
                  ? languages
                  : [
                      { code: 'vi', native_name: 'Tiếng Việt' },
                      { code: 'en', native_name: 'English' },
                      { code: 'zh', native_name: '简体中文' },
                      { code: 'ja', native_name: '日本語' },
                      { code: 'ko', native_name: '한국어' },
                      { code: 'ar', native_name: 'العربية (Arabic)' },
                      { code: 'fr', native_name: 'Français' },
                      { code: 'es', native_name: 'Español' },
                      { code: 'de', native_name: 'Deutsch' },
                      { code: 'th', native_name: 'ภาษาไทย (Thai)' },
                    ]
                ).map((l) => (
                  <option key={l.code} value={l.code} className="dark:bg-zinc-900 text-stone-900 dark:text-white">
                    {l.code === 'ar' ? 'العربية · Arabic' : l.code === 'th' ? 'ภาษาไทย · Thai' : l.native_name}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={({ vi: 'Đổi giao diện Sáng/Tối', ko: '라이트/다크 모드 전환', ja: 'ライト/ダーク切替', zh: '切换明暗模式', fr: 'Changer le thème', es: 'Cambiar tema', de: 'Design wechseln', ar: 'تبديل الوضع الليلي', th: 'สลับโหมดสว่าง/มืด' }[selectedLang] || 'Toggle Light/Dark Mode')}
              className="p-1.5 rounded-full bg-stone-100 dark:bg-zinc-900 border border-stone-200/80 dark:border-zinc-800 text-stone-600 dark:text-stone-300 hover:border-teal-600 transition cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

            {!isEmbedded && (
              <button
                type="button"
                onClick={() => setPhonePreview(!phonePreview)}
                title={t('appFrame')}
                aria-label={t('appFrame')}
                className="hidden lg:inline-flex items-center justify-center p-1.5 rounded-full bg-stone-100 dark:bg-zinc-900 border border-stone-200/80 dark:border-zinc-800 text-stone-600 dark:text-stone-300 hover:border-teal-600 transition cursor-pointer"
              >
                <Smartphone className="w-3.5 h-3.5" />
              </button>
            )}

            {!user ? (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-3 py-1.5 rounded-full bg-teal-700 hover:bg-teal-800 text-white text-[13px] font-semibold cursor-pointer"
              >
                {t('signIn')}
              </button>
            ) : (
              <Link to="/profile" className="shrink-0" title={user.name}>
                <img src={user.avatar} alt={user.name} className="w-7 h-7 rounded-full object-cover ring-2 ring-rose-500/60" />
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Scrollable App Content */}
      <main className="flex-1 pb-24">{children}</main>

      {/* Editorial Footer */}
      <footer data-no-translate="true" className="border-t border-stone-200/80 dark:border-zinc-800/80 bg-white/70 dark:bg-zinc-950/70 px-6 pt-6 pb-28 text-xs text-stone-500 dark:text-stone-400">
        <div className="max-w-[1140px] mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="font-display font-extrabold tracking-widest text-teal-800 dark:text-teal-400">ORBIS</span>
            <span>·</span>
            <span>{isVi ? 'Siêu ứng dụng Dịch vụ Địa phương Toàn cầu' : 'Global Multi-Vertical Local Services'}</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <Link to="/guides" className="hover:text-stone-900 dark:hover:text-white transition">{t('navGuides')}</Link>
            <Link to="/map" className="hover:text-stone-900 dark:hover:text-white transition">{t('navMap')}</Link>
            <Link to="/community" className="hover:text-stone-900 dark:hover:text-white transition">{t('navCommunity')}</Link>
            <Link to="/legal" className="hover:text-stone-900 dark:hover:text-white transition">
              {({ vi: 'Điều khoản & Bảo mật', ko: '이용약관 및 개인정보처리방침', ja: '利用規約・プライバシー', zh: '条款与隐私', fr: 'Conditions & Confidentialité', es: 'Términos y Privacidad', de: 'AGB & Datenschutz', ar: 'الشروط والخصوصية', th: 'ข้อกำหนดและความเป็นส่วนตัว' }[selectedLang] || 'Terms & Privacy')}
            </Link>
            <span className="text-stone-300 dark:text-zinc-700">|</span>
            <Link to="/merchant" className="hover:text-stone-900 dark:hover:text-white transition">
              {({ vi: 'Cổng Doanh nghiệp', ko: '파트너 포털', ja: 'パートナーポータル', zh: '商家后台', fr: 'Portail Partenaire', es: 'Portal de Socios', de: 'Partnerportal', ar: 'بوابة الشركاء', th: 'พอร์ทัลพาร์ทเนอร์' }[selectedLang] || 'Partner Portal')}
            </Link>
            {user && ['admin', 'moderator', 'super_admin', 'ops_director', 'trust_manager', 'support_staff'].includes(user.role) && (
              <Link to="/admin" className="hover:text-stone-900 dark:hover:text-white transition">{isVi ? 'Quản trị Hệ thống' : 'Corporate Console'}</Link>
            )}
          </div>
        </div>
      </footer>

      {/* Mobile 5-Tab Bottom Navigation Bar (Hidden on Desktop lg+ so it never overlaps content) */}
      <nav data-no-translate="true" className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-xl border-t border-stone-200/90 dark:border-zinc-800 pb-safe">
        <div className="grid grid-cols-5 h-15 items-center px-1">
          {bottomTabs.map((tab) => {
            const Icon = tab.icon;
            const active = isActive(tab.to);
            if (tab.isCenter) {
              return (
                <Link
                  key={tab.to}
                  to={tab.to}
                  className="flex flex-col items-center justify-center -mt-2.5"
                  title={tab.label}
                >
                  <div
                    className={`w-10 h-10 rounded-full text-white shadow-md flex items-center justify-center ring-3 ring-[#FAF9F7] dark:ring-[#0A0A0C] hover:scale-105 transition-transform ${
                      active
                        ? 'bg-gradient-to-br from-rose-500 to-teal-700 shadow-rose-500/30'
                        : 'bg-stone-700 dark:bg-zinc-700 shadow-stone-900/20'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className={`text-[11px] leading-[1.3] mt-0.5 ${active ? 'font-semibold text-rose-600 dark:text-rose-400' : 'font-medium text-stone-600 dark:text-zinc-300'}`}>
                    {tab.label}
                  </span>
                </Link>
              );
            }
            return (
              <Link
                key={tab.to}
                to={tab.to}
                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] leading-[1.3] transition-colors ${
                  active ? 'font-semibold text-rose-600 dark:text-rose-400' : 'font-medium text-stone-600 dark:text-zinc-300 hover:text-teal-700 dark:hover:text-teal-300'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="truncate max-w-[62px]">{tab.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );

  if (phonePreview && !isEmbedded) {
    const iframeUrl = `${location.pathname}${location.search ? `${location.search}&` : '?'}appframe=1`;
    return (
      <div className="min-h-screen bg-slate-200 dark:bg-zinc-900 flex flex-col items-center justify-center py-4 px-4 gap-3 text-slate-900 dark:text-white">
        <div className="flex items-center gap-2.5 text-xs text-slate-800 dark:text-zinc-100">
          <span className="font-bold">ORBIS Mobile App (390×844)</span>
          <button
            data-no-translate="true"
            onClick={() => setPhonePreview(false)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-teal-700 text-white font-bold cursor-pointer"
          >
            <Monitor className="w-3.5 h-3.5" /> {t('exitAppFrame')}
          </button>
        </div>
        <div className="w-[406px] h-[860px] rounded-[46px] p-2 bg-slate-950 shadow-2xl border-4 border-slate-800">
          <iframe
            title="ORBIS Mobile App Viewport"
            src={iframeUrl}
            className="w-[390px] h-[844px] rounded-[38px] bg-white dark:bg-zinc-950 border-0"
          />
        </div>
      </div>
    );
  }

  return appSurface;
};
