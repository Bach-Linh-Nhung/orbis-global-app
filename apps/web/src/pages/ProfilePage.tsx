import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { CURRENCY_RATES } from '../i18n/translations';
import {
  Calendar,
  Ticket,
  Heart,
  Bell,
  ShieldCheck,
  Award,
  RotateCcw,
  CheckCircle2,
  Sparkles,
  Store,
  LogOut,
  Copy,
  Stamp,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import { QrCodeBadge } from '../components/QrCodeBadge';
import { OrbisLogo } from '../components/OrbisLogo';

interface ProfileData {
  favorites: Array<{ business_id: string; name: string; slug: string; cover_image: string; rating: number; district: string; city_name: string; category_name: string; collection_name: string }>;
  following: Array<{ id: string; name: string; handle: string; avatar: string; level: number }>;
  notifications: Array<{ id: string; type: string; title: string; message: string; is_read: number; created_at: string }>;
}

interface BookingRow {
  id: string;
  business_name: string;
  service_name?: string;
  branch_name?: string;
  booking_type: string;
  booking_date: string;
  booking_time: string;
  party_size: number;
  confirmation_code: string;
  total_estimate_usd: number;
  status: string;
}

interface OrderRow {
  id: string;
  business_id: string;
  business_name: string;
  voucher_title?: string;
  order_type: string;
  total_usd: number;
  discount_usd: number;
  redemption_code: string;
  status: string;
  created_at: string;
}

interface QueueRow {
  id: string;
  business_name: string;
  ticket_number: string;
  ahead_count: number;
  est_wait_min: number;
  status: string;
}

export const ProfilePage: React.FC = () => {
  const {
    user,
    price,
    notify,
    setAuthModalOpen,
    loginDemo,
    demoMode,
    logout,
    refreshUser,
    t,
    languages,
    selectedLang,
    setSelectedLang,
    selectedCurrency,
    setSelectedCurrency,
  } = useApp();
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [queues, setQueues] = useState<QueueRow[]>([]);
  const [passport, setPassport] = useState<{
    checkins: Array<{ id: string; business_name: string; business_slug: string; city_name: string; category_name: string; created_at: string }>;
    cityBadges: Array<{ city_id: string; city_name: string; country_code: string; venues_visited: number }>;
  }>({ checkins: [], cityBadges: [] });
  const [tab, setTab] = useState<'orders' | 'bookings' | 'passport' | 'favorites' | 'notifications'>('orders');

  const loadAll = useCallback(async () => {
    if (!user) return;
    try {
      const [meRes, bkRes, ordRes, qRes, passRes] = await Promise.all([
        apiRequest<ProfileData>('/auth/me'),
        apiRequest<{ bookings: BookingRow[] }>('/commerce/bookings/my'),
        apiRequest<{ orders: OrderRow[] }>('/commerce/orders/my'),
        apiRequest<{ tickets: QueueRow[] }>('/commerce/queue/my'),
        apiRequest<typeof passport>('/commerce/checkins/my'),
      ]);
      setProfile(meRes);
      setBookings(bkRes.bookings);
      setOrders(ordRes.orders);
      setQueues(qRes.tickets);
      setPassport(passRes);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load profile', 'error');
    }
  }, [user, notify]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-12 pb-28 text-center space-y-5">
        <OrbisLogo size={64} className="mx-auto shadow-lg rounded-2xl" />
        <h1 data-no-translate="true" className="text-xl font-display font-bold">{t('profileTitle')}</h1>
        <p data-no-translate="true" className="text-xs sm:text-[13px] text-slate-500 dark:text-stone-400 leading-relaxed">
          {t('profileSubtitle')}
        </p>
        {demoMode && window.location.search.includes('qa=1') && (
          <details className="pt-2 text-start">
            <summary className="text-[11px] text-slate-400 cursor-pointer text-center hover:text-slate-600">
              Demo Quick-Access (QA)
            </summary>
            <div className="grid grid-cols-2 gap-2 pt-3">
              <button onClick={() => loginDemo('consumer')} className="px-4 py-2.5 rounded-2xl bg-rose-600 text-white text-xs font-bold cursor-pointer">
                Consumer (LV5)
              </button>
              <button onClick={() => loginDemo('creator')} className="px-4 py-2.5 rounded-2xl bg-amber-500 text-slate-950 text-xs font-bold cursor-pointer">
                Creator (LV8)
              </button>
              <button onClick={() => loginDemo('merchant')} className="px-4 py-2.5 rounded-2xl bg-indigo-600 text-white text-xs font-bold cursor-pointer">
                Merchant App
              </button>
              <button onClick={() => loginDemo('admin')} className="px-4 py-2.5 rounded-2xl bg-emerald-600 text-white text-xs font-bold cursor-pointer">
                Admin Console
              </button>
            </div>
          </details>
        )}
        <button
          data-no-translate="true"
          onClick={() => setAuthModalOpen(true)}
          className="w-full py-3 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold shadow-sm cursor-pointer transition"
        >
          {t('signIn')} / {t('authCreateOne')}
        </button>

        {/* Language & Currency Preferences (accessible directly on 390×844 mobile) */}
        <div data-no-translate="true" className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-stone-200/80 dark:border-zinc-800 text-start space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-stone-500 dark:text-stone-400 mb-1">
                {t('languageLabel')}
              </label>
              <select
                aria-label="Profile Language"
                value={selectedLang}
                onChange={(e) => setSelectedLang(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-xs font-semibold text-stone-900 dark:text-white"
              >
                {(languages.length > 0
                  ? languages
                  : [
                      { code: 'vi', native_name: 'Tiếng Việt' },
                      { code: 'en', native_name: 'English' },
                      { code: 'zh', native_name: '中文' },
                      { code: 'ja', native_name: '日本語' },
                      { code: 'ko', native_name: '한국어' },
                      { code: 'ar', native_name: 'AR · Arabic' },
                    ]
                ).map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.code === 'ar' ? 'AR · Arabic' : l.code === 'th' ? 'TH · Thai' : l.native_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-stone-500 dark:text-stone-400 mb-1">
                {t('currencyLabel')}
              </label>
              <select
                aria-label="Profile Currency"
                value={selectedCurrency}
                onChange={(e) => {
                  localStorage.setItem('orbis_currency_manual', '1');
                  setSelectedCurrency(e.target.value);
                }}
                className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-xs font-semibold text-stone-900 dark:text-white"
              >
                {Object.keys(CURRENCY_RATES).map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const handleRefund = async (orderId: string) => {
    try {
      const res = await apiRequest<{ refundedUsd: number }>(`/commerce/orders/${orderId}/refund`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Anytime unused voucher refund' }),
      });
      notify(`Refunded ${price(res.refundedUsd)}!`, 'success');
      loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Refund failed', 'error');
    }
  };

  const handleCancelBooking = async (bookingId: string) => {
    try {
      await apiRequest(`/commerce/bookings/${bookingId}/cancel`, { method: 'PATCH' });
      notify('Booking cancelled.', 'info');
      loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Cancel failed', 'error');
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-5 py-4 space-y-5">
      {/* Native App Identity Header Card */}
      <div className="p-5 rounded-3xl bg-gradient-to-br from-slate-900 via-zinc-900 to-rose-950 text-white shadow-xl space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <img src={user.avatar} alt={user.name} className="w-14 h-14 rounded-2xl object-cover ring-2 ring-rose-400 shrink-0" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h1 className="text-lg font-display font-extrabold truncate">{user.name}</h1>
                <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold">
                  LV{user.level} · {user.membership_tier}
                </span>
              </div>
              <div className="text-[11px] text-slate-300 truncate">{user.email} · {user.role.toUpperCase()}</div>
              <div className="flex items-center gap-3 mt-1 text-[11px]">
                <span className="text-amber-300 font-bold inline-flex items-center gap-1">
                  <Award className="w-3.5 h-3.5" /> {user.reputation_points.toLocaleString()} <span>pts</span>
                </span>
                <span className="text-emerald-300 inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" /> <span>Trust</span> {user.trust_score}%
                </span>
              </div>
            </div>
          </div>
          <button
            onClick={logout}
            title="Sign out"
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>

        {/* Direct Mobile Workspace Switcher (Merchant App / Admin Console) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-white/10">
          <Link to="/merchant" className="flex items-center justify-center gap-1.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold">
            <Store className="w-3.5 h-3.5 text-sky-300" /> Merchant App
          </Link>
          <Link to="/admin" className="flex items-center justify-center gap-1.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" /> Admin App
          </Link>
          <button onClick={() => loginDemo('merchant')} className="py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer">
            Switch: Merchant
          </button>
          <button onClick={() => loginDemo('admin')} className="py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer">
            Switch: Admin
          </button>
        </div>
      </div>

      {/* Live Queue Banner */}
      {queues.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900 flex flex-wrap items-center gap-1.5 text-xs font-bold text-sky-900 dark:text-sky-200">
          <Sparkles className="w-4 h-4 text-sky-500 shrink-0" />
          <span>Queue</span>
          <span className="font-mono">#{queues[0].ticket_number}</span>
          <span>·</span>
          <span data-no-translate="true">{queues[0].business_name}</span>
          <span>·</span>
          <span>{queues[0].ahead_count}</span>
          <span>ahead</span>
          <span>(~{queues[0].est_wait_min}</span>
          <span>min)</span>
        </div>
      )}

      {/* Orbis Plus VIP Membership Banner */}
      <div className="p-4 rounded-3xl bg-gradient-to-r from-amber-50 via-rose-50 to-indigo-50 dark:from-amber-950/30 dark:via-rose-950/20 dark:to-indigo-950/30 border border-amber-300/70 dark:border-amber-800/60 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4" />
            <span>Orbis Plus VIP Membership</span>
            <span>({price(7.99)}/mo)</span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
            Extra +5% automatic savings on every Voucher &amp; Instant Pay + Priority VIP Remote Queue (-50% wait).
          </p>
        </div>
        {user.is_plus_member ? (
          <span className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold">
            ✓ <span>Active Orbis Plus VIP</span>
          </span>
        ) : (
          <button
            type="button"
            onClick={async () => {
              try {
                await apiRequest('/commerce/plus/subscribe', { method: 'POST' });
                notify('Welcome to Orbis Plus VIP! +5% extra discount & Priority Queue unlocked.', 'success');
                refreshUser();
                loadAll();
              } catch (err) {
                notify(err instanceof Error ? err.message : 'Upgrade failed', 'error');
              }
            }}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-rose-600 to-amber-500 text-white text-xs font-extrabold shadow-sm cursor-pointer"
          >
            Upgrade to Orbis Plus
          </button>
        )}
      </div>

      {/* Segmented App Tabs */}
      <div className="grid grid-cols-5 gap-1 p-1 rounded-2xl bg-slate-200/70 dark:bg-zinc-900">
        {[
          { id: 'orders', label: 'Vouchers', count: orders.length, icon: Ticket },
          { id: 'bookings', label: 'Bookings', count: bookings.length, icon: Calendar },
          { id: 'passport', label: 'Passport', count: passport.checkins.length, icon: Stamp },
          { id: 'favorites', label: 'Favorites', count: profile?.favorites.length || 0, icon: Heart },
          { id: 'notifications', label: 'Notifications', count: profile?.notifications.length || 0, icon: Bell },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              type="button"
              key={item.id}
              onClick={() => setTab(item.id as typeof tab)}
              className={`flex items-center justify-center gap-1 py-2 rounded-xl text-[11px] font-bold transition cursor-pointer ${
                tab === item.id
                  ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{item.label}</span>
              <span className="text-[10px] opacity-70 tabular-nums">({item.count})</span>
            </button>
          );
        })}
      </div>

      {/* Orders & Scannable QR Vouchers */}
      {tab === 'orders' && (
        <div className="space-y-3">
          {orders.length === 0 ? (
            <div className="p-10 text-center rounded-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-xs text-slate-500">
              No vouchers or Instant Pay orders yet.
            </div>
          ) : (
            orders.map((ord) => (
              <div
                key={ord.id}
                className="p-4 rounded-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 flex items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span data-no-translate="true" className="font-bold text-sm truncate">{ord.business_name}</span>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${
                        ord.status === 'paid'
                          ? 'bg-emerald-100 text-emerald-700'
                          : ord.status === 'refunded'
                          ? 'bg-slate-200 text-slate-600'
                          : 'bg-sky-100 text-sky-700'
                      }`}
                    >
                      {ord.status}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 flex flex-wrap items-center gap-1">
                    <span>{ord.voucher_title || 'Orbis Instant Pay'}</span>
                    <span>·</span>
                    <span>Paid</span>
                    <strong className="text-slate-700 dark:text-slate-200">{price(ord.total_usd)}</strong>
                    <span>(<span>Saved</span> {price(ord.discount_usd)})</span>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      onClick={() => {
                        navigator.clipboard?.writeText(ord.redemption_code);
                        notify(`Copied code ${ord.redemption_code}`, 'info');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-zinc-800 text-[11px] font-bold cursor-pointer"
                    >
                      <Copy className="w-3 h-3" /> Copy Code
                    </button>
                    {ord.status === 'paid' && (
                      <button
                        onClick={() => handleRefund(ord.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-300 text-rose-600 text-[11px] font-bold cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" /> Anytime Refund
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        const desc = window.prompt(`Report an issue with ${ord.business_name} (sent directly to Admin Disputes):`);
                        if (!desc || !desc.trim()) return;
                        try {
                          await apiRequest('/commerce/disputes', {
                            method: 'POST',
                            body: JSON.stringify({
                              businessId: ord.business_id,
                              orderId: ord.id,
                              category: 'service_quality',
                              description: desc.trim(),
                            }),
                          });
                          notify('Dispute submitted to Orbis Trust & Safety Admin!', 'info');
                        } catch (err) {
                          notify(err instanceof Error ? err.message : 'Dispute submission failed', 'error');
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-zinc-700 text-slate-600 dark:text-slate-300 text-[11px] font-semibold cursor-pointer"
                    >
                      Report Issue
                    </button>
                  </div>
                </div>
                <QrCodeBadge code={ord.redemption_code} size={68} />
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'bookings' && (
        <div className="space-y-3">
          {bookings.map((bk) => (
            <div
              key={bk.id}
              className="p-4 rounded-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span data-no-translate="true" className="font-bold text-sm">{bk.business_name}</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-bold uppercase">
                    {bk.status}
                  </span>
                </div>
                <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-1">
                  <span>{bk.service_name || bk.booking_type}</span>
                  <span>·</span>
                  <span>{bk.booking_date} {bk.booking_time}</span>
                  <span>·</span>
                  <span>Guests</span>
                  <span>{bk.party_size}</span>
                </div>
                <div className="text-xs font-mono font-bold text-rose-600 mt-0.5">{bk.confirmation_code}</div>
              </div>
              {bk.status === 'confirmed' && (
                <button
                  onClick={() => handleCancelBooking(bk.id)}
                  className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-zinc-700 text-xs font-bold hover:text-rose-600 cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'passport' && (
        <div className="space-y-4">
          <div className="p-5 rounded-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 space-y-3">
            <h3 className="font-display font-bold text-sm flex items-center gap-2">
              <Stamp className="w-4 h-4 text-emerald-500" /> City Explorer Passport & Badges ({passport.cityBadges.length})
            </h3>
            {passport.cityBadges.length === 0 ? (
              <p className="text-xs text-slate-500">Open any venue page and click “Check-In” to collect City Stamps & +25 points!</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {passport.cityBadges.map((b) => (
                  <div key={b.city_id} className="px-3.5 py-2 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                    🏅 {b.city_name} ({b.country_code}) · {b.venues_visited} place(s)
                  </div>
                ))}
              </div>
            )}
          </div>
          {passport.checkins.map((ck) => (
            <Link key={ck.id} to={`/place/${ck.business_slug}`} className="block p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-xs hover:border-emerald-400">
              <div className="font-bold text-sm">{ck.business_name}</div>
              <div className="text-slate-500">{ck.category_name} · {ck.city_name} · Checked in {new Date(ck.created_at).toLocaleDateString()}</div>
            </Link>
          ))}
        </div>
      )}

      {tab === 'favorites' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {profile?.favorites.map((fav) => (
              <Link
                key={fav.business_id}
                to={`/place/${fav.slug}`}
                className="flex gap-3 p-3 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 hover:border-rose-400 transition"
              >
                <img src={fav.cover_image} alt={fav.name} className="w-16 h-16 rounded-xl object-cover shrink-0" />
                <div className="min-w-0">
                  <div className="text-[10px] font-bold text-rose-600 uppercase">{fav.collection_name}</div>
                  <div className="font-bold text-xs truncate">{fav.name}</div>
                  <div className="text-[11px] text-slate-500 truncate">{fav.category_name} · {fav.city_name}</div>
                  <div className="text-xs font-bold text-amber-500 mt-0.5">★ {fav.rating}</div>
                </div>
              </Link>
            ))}
          </div>

          {profile?.following && profile.following.length > 0 && (
            <div className="p-4 rounded-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Following Creators ({profile.following.length})
              </div>
              <div className="flex flex-wrap gap-2">
                {profile.following.map((f) => (
                  <div key={f.id} className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-100 dark:bg-zinc-800 text-xs font-semibold">
                    <img src={f.avatar} alt={f.name} className="w-5 h-5 rounded-full object-cover" />
                    <span>{f.name}</span>
                    <span className="text-[10px] text-rose-600 font-bold">LV{f.level}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'notifications' && (
        <div className="space-y-2.5">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={async () => {
                try {
                  await apiRequest('/auth/notifications/read-all', { method: 'POST' });
                  notify('All notifications marked read.', 'info');
                  loadAll();
                } catch (err) {
                  notify(err instanceof Error ? err.message : 'Action failed', 'error');
                }
              }}
              className="text-xs font-bold text-rose-600 cursor-pointer"
            >
              Mark all read
            </button>
          </div>
          {profile?.notifications.map((n) => (
            <div
              key={n.id}
              className={`p-3.5 rounded-2xl border flex items-start gap-2.5 ${
                n.is_read
                  ? 'bg-white dark:bg-zinc-900 border-slate-200 dark:border-zinc-800'
                  : 'bg-rose-50/60 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-xs">{n.title}</div>
                <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{n.message}</div>
              </div>
            </div>
          ))}
        </div>
      )}
      {/* Legal, Privacy & GDPR Compliance Footer Card */}
      <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 border-t border-slate-200 dark:border-zinc-800">
        <span>ORBIS Global Super-App v1.0 · GDPR / PDPA &amp; App Store Compliant</span>
        <Link to="/legal" className="font-bold text-indigo-600 dark:text-indigo-400 hover:underline">
          Terms, Privacy, Data Export &amp; Account Controls →
        </Link>
      </div>
    </div>
  );
};
