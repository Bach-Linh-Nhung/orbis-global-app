import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { apiRequest, getToken, setToken } from '../lib/api';
import { CATEGORY_TRANSLATIONS, UI_TRANSLATIONS, formatCurrency, formatDistance } from '../i18n/translations';
import type { Business, Category, City, Country, LanguageItem, User } from '../types';

interface ToastItem {
  id: string;
  message: string;
  tone: 'success' | 'error' | 'info';
}

interface AppContextValue {
  user: User | null;
  countries: Country[];
  cities: City[];
  languages: LanguageItem[];
  categories: Category[];
  selectedCityId: string;
  setSelectedCityId: (id: string) => void;
  selectedLang: string;
  setSelectedLang: (code: string) => void;
  autoTranslate: boolean;
  setAutoTranslate: (v: boolean) => void;
  selectedCurrency: string;
  setSelectedCurrency: (code: string) => void;
  distanceUnit: 'km' | 'mi';
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  isRtl: boolean;
  t: (key: string) => string;
  catName: (slug: string, fallback: string) => string;
  price: (usd: number) => string;
  dist: (km: number | null | undefined) => string;
  loadingBootstrap: boolean;
  demoMode: boolean;
  refreshBootstrap: () => Promise<void>;
  refreshUser: () => Promise<void>;
  loginDemo: (
    role:
      | 'consumer'
      | 'creator'
      | 'merchant'
      | 'admin'
      | 'super_admin'
      | 'ops_director'
      | 'trust_manager'
      | 'support_staff'
  ) => Promise<void>;
  logout: () => void;
  setAuthSession: (token: string, user: User) => void;
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
  authModalOpen: boolean;
  setAuthModalOpen: (v: boolean) => void;
  auraOpen: boolean;
  setAuraOpen: (v: boolean) => void;
  compareList: Business[];
  toggleCompare: (biz: Business) => void;
  clearCompare: () => void;
  compareOpen: boolean;
  setCompareOpen: (v: boolean) => void;
  toasts: ToastItem[];
}

const AppContext = createContext<AppContextValue | null>(null);

function detectInitialLang(): string {
  const saved = localStorage.getItem('orbis_lang');
  if (saved && UI_TRANSLATIONS[saved]) return saved;
  const navLang = (navigator.language || 'vi').toLowerCase().split('-')[0];
  if (['ja', 'ko', 'zh', 'ar', 'fr', 'th'].includes(navLang) && UI_TRANSLATIONS[navLang]) {
    return navLang;
  }
  return 'vi';
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [countries, setCountries] = useState<Country[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [languages, setLanguages] = useState<LanguageItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loadingBootstrap, setLoadingBootstrap] = useState(true);
  const [demoMode, setDemoMode] = useState(true);

  const [selectedCityId, setSelectedCityIdState] = useState<string>(
    () => localStorage.getItem('orbis_city') || 'all'
  );
  const [selectedLang, setSelectedLangState] = useState<string>(detectInitialLang);
  const [autoTranslate, setAutoTranslateState] = useState<boolean>(
    () => localStorage.getItem('orbis_autotranslate') !== '0'
  );
  const [selectedCurrency, setSelectedCurrencyState] = useState<string>(() => {
    const saved = localStorage.getItem('orbis_currency');
    if (saved) return saved;
    const initLang = detectInitialLang();
    const langCurrencyMap: Record<string, string> = { vi: 'VND', ja: 'JPY', ko: 'KRW', zh: 'CNY', fr: 'EUR', ar: 'AED' };
    return langCurrencyMap[initLang] || 'USD';
  });
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('orbis_theme');
    if (saved === 'dark' || saved === 'light') return saved;
    return 'light';
  });
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [auraOpen, setAuraOpen] = useState(false);
  const [compareList, setCompareList] = useState<Business[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const toggleCompare = useCallback(
    (biz: Business) => {
      setCompareList((prev) => {
        if (prev.some((b) => b.id === biz.id)) {
          return prev.filter((b) => b.id !== biz.id);
        }
        if (prev.length >= 3) {
          return [...prev.slice(1), biz];
        }
        return [...prev, biz];
      });
    },
    []
  );

  const clearCompare = useCallback(() => {
    setCompareList([]);
    setCompareOpen(false);
  }, []);

  const notify = useCallback((message: string, tone: 'success' | 'error' | 'info' = 'info') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3600);
  }, []);

  const currentLangMeta = languages.find((l) => l.code === selectedLang);
  const isRtl = currentLangMeta ? Boolean(currentLangMeta.is_rtl) : selectedLang === 'ar';

  useEffect(() => {
    if (!localStorage.getItem('orbis_currency_manual')) {
      const langCurrencyMap: Record<string, string> = { vi: 'VND', ja: 'JPY', ko: 'KRW', zh: 'CNY', fr: 'EUR', ar: 'AED' };
      const targetCurr = langCurrencyMap[selectedLang];
      if (targetCurr && selectedCurrency !== targetCurr && selectedCityId === 'all') {
        setSelectedCurrencyState(targetCurr);
      }
    }
  }, [selectedLang, selectedCurrency, selectedCityId]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('orbis_theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.dir = isRtl ? 'rtl' : 'ltr';
    document.documentElement.lang = selectedLang;
    localStorage.setItem('orbis_lang', selectedLang);
  }, [isRtl, selectedLang]);

  const setSelectedCityId = useCallback(
    (id: string) => {
      setSelectedCityIdState(id);
      localStorage.setItem('orbis_city', id);
      const city = cities.find((c) => c.id === id);
      if (city && !localStorage.getItem('orbis_currency_manual')) {
        setSelectedCurrencyState(city.currency_code);
      }
    },
    [cities]
  );

  const setSelectedLang = useCallback((code: string) => {
    setSelectedLangState(code);
    localStorage.setItem('orbis_lang', code);
    if (!localStorage.getItem('orbis_currency_manual')) {
      const langCurrencyMap: Record<string, string> = { vi: 'VND', ja: 'JPY', ko: 'KRW', zh: 'CNY', fr: 'EUR', ar: 'AED' };
      setSelectedCurrencyState(langCurrencyMap[code] || 'USD');
    }
    // Automatically enable full-page Auto Translate whenever user switches to a non-English language
    if (code !== 'en') {
      setAutoTranslateState(true);
      localStorage.setItem('orbis_autotranslate', '1');
    }
  }, []);

  const setAutoTranslate = useCallback((v: boolean) => {
    setAutoTranslateState(v);
    localStorage.setItem('orbis_autotranslate', v ? '1' : '0');
  }, []);

  const setSelectedCurrency = useCallback((code: string) => {
    setSelectedCurrencyState(code);
    localStorage.setItem('orbis_currency', code);
    localStorage.setItem('orbis_currency_manual', '1');
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const refreshBootstrap = useCallback(async () => {
    try {
      const data = await apiRequest<{
        runtime?: { demoMode: boolean };
        countries: Country[];
        cities: City[];
        languages: LanguageItem[];
        categories: Category[];
      }>('/meta/bootstrap');
      if (typeof data.runtime?.demoMode === 'boolean') {
        setDemoMode(data.runtime.demoMode);
      }
      setCountries(data.countries);
      setCities(data.cities);
      setLanguages(data.languages);
      setCategories(data.categories);
    } catch (err) {
      console.error('Bootstrap error:', err);
    } finally {
      setLoadingBootstrap(false);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    if (!getToken()) {
      setUser(null);
      return;
    }
    try {
      const data = await apiRequest<{ user: User }>('/auth/me');
      setUser(data.user);
    } catch {
      setToken(null);
      setUser(null);
    }
  }, []);

  useEffect(() => {
    refreshBootstrap();
    refreshUser();
  }, [refreshBootstrap, refreshUser]);

  const setAuthSession = useCallback((token: string, nextUser: User) => {
    setToken(token);
    setUser(nextUser);
    setAuthModalOpen(false);
  }, []);

  const loginDemo = useCallback(
    async (
      role:
        | 'consumer'
        | 'creator'
        | 'merchant'
        | 'admin'
        | 'super_admin'
        | 'ops_director'
        | 'trust_manager'
        | 'support_staff'
    ) => {
      const data = await apiRequest<{ token: string; user: User }>('/auth/demo-login', {
        method: 'POST',
        body: JSON.stringify({ role }),
      });
      setAuthSession(data.token, data.user);
      notify(`Signed in as ${data.user.name} (${data.user.role})`, 'success');
    },
    [setAuthSession, notify]
  );

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    notify('Signed out', 'info');
  }, [notify]);

  const t = useCallback(
    (key: string) => UI_TRANSLATIONS[selectedLang]?.[key] || UI_TRANSLATIONS.en[key] || key,
    [selectedLang]
  );

  const catName = useCallback(
    (slug: string, fallback: string) => CATEGORY_TRANSLATIONS[selectedLang]?.[slug] || fallback,
    [selectedLang]
  );

  const selectedCity = cities.find((c) => c.id === selectedCityId);
  const distanceUnit: 'km' | 'mi' = selectedCity?.distance_unit || 'km';

  const price = useCallback((usd: number) => formatCurrency(usd, selectedCurrency), [selectedCurrency]);
  const dist = useCallback((km: number | null | undefined) => formatDistance(km, distanceUnit), [distanceUnit]);

  return (
    <AppContext.Provider
      value={{
        user,
        countries,
        cities,
        languages,
        categories,
        selectedCityId,
        setSelectedCityId,
        selectedLang,
        setSelectedLang,
        autoTranslate,
        setAutoTranslate,
        selectedCurrency,
        setSelectedCurrency,
        distanceUnit,
        theme,
        toggleTheme,
        isRtl,
        t,
        catName,
        price,
        dist,
        loadingBootstrap,
        demoMode,
        refreshBootstrap,
        refreshUser,
        loginDemo,
        logout,
        setAuthSession,
        notify,
        authModalOpen,
        setAuthModalOpen,
        auraOpen,
        setAuraOpen,
        compareList,
        toggleCompare,
        clearCompare,
        compareOpen,
        setCompareOpen,
        toasts,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
