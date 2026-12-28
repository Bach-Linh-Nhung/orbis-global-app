import React, { useEffect, useRef, useState } from 'react';
import { X, ShieldCheck, Store, Sparkles, User as UserIcon } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import type { User } from '../types';

export const AuthModal: React.FC = () => {
  const { authModalOpen, setAuthModalOpen, setAuthSession, loginDemo, demoMode, notify, selectedLang, t } = useApp();
  const isVi = selectedLang === 'vi';
  const showQaDemo = demoMode && typeof window !== 'undefined' && window.location.search.includes('qa=1');
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<'consumer' | 'creator' | 'merchant'>('consumer');
  const [loading, setLoading] = useState(false);
  const openerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (authModalOpen) {
      openerRef.current = document.activeElement as HTMLElement | null;
      setMode('login');
      const onMerchant = typeof window !== 'undefined' && window.location.pathname.startsWith('/merchant');
      setRole(onMerchant ? 'merchant' : 'consumer');
    } else if (openerRef.current && typeof openerRef.current.focus === 'function') {
      openerRef.current.focus();
      openerRef.current = null;
    }
  }, [authModalOpen]);

  useEffect(() => {
    if (!authModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAuthModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authModalOpen, setAuthModalOpen]);

  if (!authModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/auth/login' : '/auth/register';
      const body = mode === 'login' ? { email, password } : { email, password, name, role };
      const res = await apiRequest<{ token: string; user: User }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setAuthSession(res.token, res.user);
      notify(isVi ? `Chào mừng, ${res.user.name}!` : `Welcome, ${res.user.name}!`, 'success');
    } catch (err) {
      notify(
        err instanceof Error ? err.message : isVi ? 'Đăng nhập thất bại' : 'Authentication failed',
        'error'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div data-no-translate="true" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
      <div className="relative w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6">
        <button
          type="button"
          aria-label={isVi ? 'Đóng' : 'Close'}
          onClick={() => setAuthModalOpen(false)}
          className="absolute top-4 end-4 p-2 rounded-full text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="mb-5">
          <div className="inline-flex items-center gap-2 text-rose-600 dark:text-rose-400 text-xs font-bold uppercase tracking-wider mb-1">
            {t('authGlobalIdentity')}
          </div>
          <h2 key={`auth-title-${mode}`} className="text-2xl font-display font-bold text-slate-900 dark:text-white">
            {mode === 'login' ? t('authSignIn') : t('authCreateAccount')}
          </h2>
        </div>

        {/* Instant 1-Click Role Switcher (only shown with ?qa=1 when demoMode=true) */}
        {showQaDemo && (
        <div className="mb-5 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
          <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
            {isVi ? 'Truy cập nhanh QA (Thử nghiệm vai trò):' : 'Quick Demo Access (Explore Every Persona):'}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => loginDemo('consumer')}
              className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:border-rose-400 transition cursor-pointer"
            >
              <UserIcon className="w-3.5 h-3.5 text-rose-500" /> Consumer (LV5)
            </button>
            <button
              type="button"
              onClick={() => loginDemo('creator')}
              className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:border-amber-400 transition cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-500" /> Creator (LV8)
            </button>
            <button
              type="button"
              onClick={() => loginDemo('merchant')}
              className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:border-sky-400 transition cursor-pointer"
            >
              <Store className="w-3.5 h-3.5 text-sky-500" /> Merchant Portal
            </button>
            <button
              type="button"
              onClick={() => loginDemo('admin')}
              className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:border-emerald-400 transition cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" /> Global Admin
            </button>
          </div>
        </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === 'register' && (
            <>
              <input
                type="text"
                required
                placeholder={t('authFullName')}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as 'consumer' | 'creator' | 'merchant')}
                className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              >
                <option value="consumer">{isVi ? 'Khách hàng / Khám phá' : 'Consumer / Explorer'}</option>
                <option value="creator">{isVi ? 'Nhà sáng tạo nội dung / Reviewer' : 'Content Creator / Local Reviewer'}</option>
                <option value="merchant">{isVi ? 'Đối tác Doanh nghiệp' : 'Business / Merchant Partner'}</option>
              </select>
            </>
          )}
          <input
            type="email"
            required
            placeholder={t('authEmail')}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
          />
          <input
            type="password"
            required
            placeholder={t('authPassword')}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
          />
          <button
            key={`auth-submit-${mode}-${loading ? '1' : '0'}`}
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-sm transition cursor-pointer disabled:opacity-50"
          >
            {loading ? t('authPleaseWait') : mode === 'login' ? t('signIn') : t('authCreateOne')}
          </button>
        </form>

        <div className="mt-4 text-center text-xs text-slate-500">
          {mode === 'login' ? (
            <>
              {t('authNewToOrbis')}{' '}
              <button onClick={() => setMode('register')} className="text-rose-600 font-semibold cursor-pointer">
                {t('authCreateOne')}
              </button>
            </>
          ) : (
            <>
              {t('authAlreadyHave')}{' '}
              <button onClick={() => setMode('login')} className="text-rose-600 font-semibold cursor-pointer">
                {t('signIn')}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
