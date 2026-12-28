import React, { useEffect, useState, useCallback } from 'react';
import {
  Store,
  QrCode,
  Calendar,
  Tag,
  MessageSquare,
  Megaphone,
  Users,
  Sparkles,
  Plus,
  DollarSign,
  TrendingUp,
  CheckCircle2,
  Send,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';

const MERCHANT_ROLES = new Set(['merchant', 'admin', 'super_admin', 'ops_director', 'trust_manager', 'support_staff']);

interface MerchantOverview {
  businesses: Array<{ id: string; name: string; category_name: string; city_name: string; rating: number; review_count: number; verification_status: string }>;
  stats: { totalOrders: number; gmvUsd: number; platformFeesUsd: number; netPayoutUsd: number; bookings: number; activeAds: number };
}

interface WorkspacePayload {
  business: { id: string; name: string; address: string; rating: number; review_count: number; saas_plan?: string };
  branches: Array<{ id: string; branch_name: string; address: string; opening_hours: string }>;
  services: Array<{ id: string; name: string; price_usd: number; duration_min: number }>;
  vouchers: Array<{ id: string; title: string; original_price_usd: number; sale_price_usd: number; sold_count: number; stock: number }>;
  bookings: Array<{ id: string; customer_name: string; service_name?: string; booking_date: string; booking_time: string; party_size: number; confirmation_code: string; status: string }>;
  orders: Array<{ id: string; customer_name: string; voucher_title?: string; total_usd: number; redemption_code: string; status: string }>;
  reviews: Array<{ id: string; author_name: string; author_level: number; overall_rating: number; content: string; merchant_reply: string | null }>;
  ads: Array<{ id: string; title: string; campaign_type: string; daily_budget_usd: number; spent_usd: number; impressions: number; clicks: number; status: string }>;
  staff: Array<{ id: string; staff_name: string; user_email: string; staff_role: string; permissions: string[] }>;
  cplLeads?: Array<{ id: string; customer_name: string; vertical_slug: string; lead_fee_usd: number; status: string; created_at: string }>;
  directMessages?: Array<{ id: string; customer_id: string; customer_name: string; sender_name: string; sender_role: string; body: string; created_at: string }>;
  aiInsights: {
    actionItems: Array<{ priority: string; title: string; impact: string }>;
    operations: { totalBookings: number; gmvUsd: number; unansweredReviews: number };
  };
}

export const MerchantPortalPage: React.FC = () => {
  const { user, categories, cities, price, notify, loginDemo, setAuthModalOpen } = useApp();
  const [overview, setOverview] = useState<MerchantOverview | null>(null);
  const [selectedBizId, setSelectedBizId] = useState<string>('');
  const [workspace, setWorkspace] = useState<WorkspacePayload | null>(null);
  const [section, setSection] = useState<'ops' | 'catalog' | 'reviews' | 'chat' | 'ads' | 'staff' | 'onboard'>('ops');

  // Forms
  const [redeemCode, setRedeemCode] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [chatReplyDrafts, setChatReplyDrafts] = useState<Record<string, string>>({});
  const [srvForm, setSrvForm] = useState({ name: '', priceUsd: '45', durationMin: '60', description: '' });
  const [vchForm, setVchForm] = useState({ title: '', originalPriceUsd: '80', salePriceUsd: '59', description: '' });
  const [branchForm, setBranchForm] = useState({ branchName: '', address: '', district: '', phone: '', openingHours: '09:00 - 22:00' });
  const [adForm, setAdForm] = useState({ title: '', dailyBudgetUsd: '40', cpcBidUsd: '0.55', keywords: '' });
  const [staffForm, setStaffForm] = useState({ staffName: '', userEmail: '', staffRole: 'l3_branch_manager' });
  const [newBiz, setNewBiz] = useState({ name: '', categoryId: '', cityId: '', address: '', tagline: '' });

  const hasAccess = Boolean(user && MERCHANT_ROLES.has(user.role));

  const loadOverview = useCallback(async () => {
    if (!hasAccess) return;
    try {
      const data = await apiRequest<MerchantOverview>('/merchant/overview');
      setOverview(data);
      if (data.businesses.length > 0 && !data.businesses.some((b) => b.id === selectedBizId)) {
        setSelectedBizId(data.businesses[0].id);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not load merchant overview', 'error');
    }
  }, [hasAccess, selectedBizId, notify]);

  const loadWorkspace = useCallback(async () => {
    if (!selectedBizId || !hasAccess) return;
    try {
      const data = await apiRequest<WorkspacePayload>(`/merchant/businesses/${selectedBizId}/workspace`);
      setWorkspace(data);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not load business workspace', 'error');
    }
  }, [selectedBizId, hasAccess, notify]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  if (!hasAccess) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <Store className="w-12 h-12 text-rose-500 mx-auto" />
        <h1 className="text-2xl font-display font-bold">Orbis Business — Cổng Đối tác Doanh nghiệp</h1>
        <p className="text-sm text-slate-500 dark:text-stone-400">
          Quản lý đa chi nhánh, bảng giá dịch vụ, lịch hẹn, đối soát QR voucher, phản hồi đánh giá và phân tích khách hàng theo thời gian thực.
        </p>
        {window.location.search.includes('qa=1') ? (
          <button
            type="button"
            onClick={() => loginDemo('merchant')}
            className="px-6 py-3 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 font-bold text-sm cursor-pointer"
          >
            Launch Merchant Partner Demo
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="px-6 py-3 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-sm cursor-pointer"
          >
            Đăng nhập Cổng Doanh nghiệp
          </button>
        )}
      </div>
    );
  }

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!redeemCode.trim()) {
      notify('Enter a customer voucher code first.', 'error');
      return;
    }
    try {
      const res = await apiRequest<{ amountUsd: number }>('/merchant/redeem', {
        method: 'POST',
        body: JSON.stringify({ redemptionCode: redeemCode.trim() }),
      });
      notify(`Voucher verified & redeemed (${price(res.amountUsd)})!`, 'success');
      setRedeemCode('');
      await Promise.all([loadWorkspace(), loadOverview()]);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Redemption failed', 'error');
    }
  };

  const formatPlan = (code?: string) =>
    code === 'enterprise' ? 'Enterprise' : code === 'business_pro' ? 'Pro' : 'Starter';

  const merchantNavGroups: Array<{
    group: string;
    items: Array<{
      id: typeof section;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      badge?: number;
    }>;
  }> = [
    {
      group: 'Operations',
      items: [
        { id: 'ops', label: 'Bookings, QR & SaaS', icon: QrCode, badge: workspace?.bookings.length },
        { id: 'catalog', label: 'Services & Vouchers', icon: Tag, badge: workspace?.services.length },
      ],
    },
    {
      group: 'Customer Engagement',
      items: [
        { id: 'chat', label: 'Customer Chat', icon: MessageSquare, badge: workspace?.directMessages?.length || 0 },
        { id: 'reviews', label: 'Reviews & Replies', icon: CheckCircle2, badge: workspace?.reviews.length },
      ],
    },
    {
      group: 'Growth & Team',
      items: [
        { id: 'ads', label: 'Orbis Promote Ads', icon: Megaphone, badge: workspace?.ads.length },
        { id: 'staff', label: 'Staff & 4-Tier RBAC', icon: Users, badge: workspace?.staff.length },
        { id: 'onboard', label: '+ New Business', icon: Plus },
      ],
    },
  ];
  const allMerchantNav = merchantNavGroups.flatMap((g) => g.items);
  const activeMerchantNav = allMerchantNav.find((i) => i.id === section) || allMerchantNav[0];

  return (
    <div className="min-h-[calc(100vh-56px)] bg-[#FAF8F5] dark:bg-[#0A0A0C]">
      <div className="max-w-[1440px] mx-auto px-3 sm:px-5 py-4 pb-24 lg:pb-10 space-y-4">
        {/* Clean Single-Row Partner Console Top Bar */}
        <div className="px-4 py-3 rounded-2xl bg-white dark:bg-zinc-900 border border-stone-200/90 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-stone-950 dark:bg-white text-amber-400 dark:text-stone-950 flex items-center justify-center shrink-0">
              <Store className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400">ORBIS PARTNER</span>
                <span className="text-stone-300 dark:text-zinc-700">/</span>
                <h1 key={activeMerchantNav.id} className="text-sm sm:text-base font-display font-extrabold text-stone-900 dark:text-white truncate">
                  {activeMerchantNav.label}
                </h1>
                {workspace && (
                  <span
                    data-no-translate="true"
                    key={`hdr-plan-${workspace.business.saas_plan || 'starter'}`}
                    className="px-2 py-0.5 rounded-md bg-amber-100/90 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 text-[10px] font-extrabold uppercase shrink-0"
                  >
                    {formatPlan(workspace.business.saas_plan)}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-stone-500 truncate mt-0.5">
                {overview?.businesses.length || 0} location(s) · Live QR, Chat, AI Coaching &amp; Settlement
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              aria-label="Select managed business"
              value={selectedBizId}
              onChange={(e) => setSelectedBizId(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-xs font-bold max-w-[230px] truncate"
            >
              {overview?.businesses.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.city_name})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setSection('onboard')}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-stone-900 hover:bg-stone-800 dark:bg-white dark:text-stone-950 text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Register Business
            </button>
          </div>
        </div>

        {/* Mobile Horizontal Tabs */}
        <div className="lg:hidden flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {allMerchantNav.map((tItem) => {
            const Icon = tItem.icon;
            return (
              <button
                type="button"
                key={tItem.id}
                onClick={() => setSection(tItem.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 cursor-pointer transition ${
                  section === tItem.id
                    ? 'bg-stone-900 dark:bg-white text-white dark:text-stone-950'
                    : 'bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-stone-600 dark:text-stone-300'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tItem.label}</span>
              </button>
            );
          })}
        </div>

        {/* Structured 2-Column Partner Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-[236px_minmax(0,1fr)] gap-4 items-start">
          <aside className="hidden lg:block sticky top-16 rounded-2xl bg-white dark:bg-zinc-900 border border-stone-200/90 dark:border-zinc-800 p-3 space-y-4">
            {merchantNavGroups.map((grp) => (
              <div key={grp.group} className="space-y-1">
                <div className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-stone-400">
                  {grp.group}
                </div>
                {grp.items.map((item) => {
                  const Icon = item.icon;
                  const active = section === item.id;
                  return (
                    <button
                      type="button"
                      key={item.id}
                      onClick={() => setSection(item.id)}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                        active
                          ? 'bg-stone-900 dark:bg-white text-white dark:text-stone-950 shadow-2xs'
                          : 'text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.badge !== undefined && item.badge > 0 && (
                        <span
                          className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums ${
                            active
                              ? 'bg-white/20 text-white dark:bg-stone-900/15 dark:text-stone-900'
                              : 'bg-stone-100 dark:bg-zinc-800 text-stone-600 dark:text-stone-300'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </aside>

          <main className="min-w-0 space-y-4">
            {/* Compact 4-Card KPI Strip */}
            {overview && (
              <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
                {[
                  { label: 'Gross Volume (GMV)', value: price(overview.stats.gmvUsd), icon: DollarSign, color: 'text-emerald-600' },
                  { label: 'Net Settlement Payout', value: price(overview.stats.netPayoutUsd), icon: TrendingUp, color: 'text-sky-600' },
                  { label: 'Active Bookings', value: String(overview.stats.bookings), icon: Calendar, color: 'text-indigo-600' },
                  { label: 'Active Ad Campaigns', value: String(overview.stats.activeAds), icon: Megaphone, color: 'text-amber-600' },
                ].map((kpi) => {
                  const Icon = kpi.icon;
                  return (
                    <div key={kpi.label} className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-stone-200/90 dark:border-zinc-800">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-stone-500">
                        <span>{kpi.label}</span>
                        <Icon className={`w-4 h-4 ${kpi.color}`} />
                      </div>
                      <div className="text-xl font-display font-extrabold mt-1 tabular-nums">{kpi.value}</div>
                    </div>
                  );
                })}
              </div>
            )}

      {/* SECTION: Operations, SaaS Plan & AI Insights */}
      {section === 'ops' && workspace && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-5">
            {/* QR Redemption Scanner */}
            <form
              onSubmit={handleRedeem}
              className="p-5 rounded-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 flex flex-col sm:flex-row gap-3 items-center"
            >
              <div className="flex items-center gap-2 shrink-0 font-bold text-sm">
                <QrCode className="w-5 h-5 text-rose-500" /> Redeem Voucher Code:
              </div>
              <input
                type="text"
                required
                placeholder="Enter customer code (e.g., ORB-XXXX-XXXX)"
                value={redeemCode}
                onChange={(e) => setRedeemCode(e.target.value)}
                className="flex-1 w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs font-mono"
              />
              <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer">
                Verify & Redeem
              </button>
            </form>

            {/* Incoming Bookings Table */}
            <div className="p-5 rounded-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 space-y-3">
              <h3 className="font-display font-bold text-base">Bookings & Appointments ({workspace.bookings.length})</h3>
              <div className="space-y-2.5">
                {workspace.bookings.length === 0 ? (
                  <p className="text-xs text-slate-500">No bookings for this location yet.</p>
                ) : (
                  workspace.bookings.map((bk) => (
                    <div key={bk.id} className="p-3.5 rounded-2xl bg-slate-50 dark:bg-zinc-800/60 flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs">
                        <div className="font-bold text-slate-900 dark:text-white">
                          {bk.customer_name} · {bk.service_name || 'Standard Booking'}
                        </div>
                        <div className="text-slate-500">
                          {bk.booking_date} {bk.booking_time} · Party {bk.party_size} · Code {bk.confirmation_code}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {['confirmed', 'checked_in', 'completed', 'cancelled'].map((st) => (
                          <button
                            type="button"
                            key={st}
                            onClick={async () => {
                              try {
                                await apiRequest(`/merchant/bookings/${bk.id}/status`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ status: st }),
                                });
                                notify(`Booking marked ${st}`, 'success');
                                loadWorkspace();
                              } catch (err) {
                                notify(err instanceof Error ? err.message : 'Status update failed', 'error');
                              }
                            }}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase cursor-pointer ${
                              bk.status === st
                                ? 'bg-rose-600 text-white'
                                : 'bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 text-slate-500'
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* SaaS Plan, CPL Leads & AI Advisor */}
          <div className="space-y-4">
            <div className="p-5 rounded-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-sm">Orbis Business SaaS Plan</h3>
                <span
                  data-no-translate="true"
                  key={`plan-badge-${workspace.business.saas_plan || 'starter'}`}
                  className="px-2 py-0.5 rounded-md bg-amber-100/90 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 text-[10px] font-extrabold uppercase"
                >
                  {formatPlan(workspace.business.saas_plan)}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { code: 'starter', label: 'Starter', fee: '$0' },
                  { code: 'business_pro', label: 'Pro', fee: '$49/mo' },
                  { code: 'enterprise', label: 'Enterprise', fee: '$149/mo' },
                ].map((plan) => (
                  <button
                    type="button"
                    key={plan.code}
                    onClick={async () => {
                      try {
                        await apiRequest(`/merchant/businesses/${selectedBizId}/plan`, {
                          method: 'POST',
                          body: JSON.stringify({ planCode: plan.code }),
                        });
                        setWorkspace((prev) =>
                          prev ? { ...prev, business: { ...prev.business, saas_plan: plan.code } } : prev
                        );
                        notify(`Switched SaaS plan to ${plan.label} (${plan.fee})!`, 'success');
                        loadWorkspace();
                      } catch (err) {
                        notify(err instanceof Error ? err.message : 'Plan switch failed', 'error');
                      }
                    }}
                    className={`p-2 rounded-xl border text-center cursor-pointer transition ${
                      (workspace.business.saas_plan || 'starter') === plan.code
                        ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 font-extrabold'
                        : 'border-slate-200 dark:border-zinc-800 hover:border-indigo-400'
                    }`}
                  >
                    <div className="text-[11px]">{plan.label}</div>
                    <div className="text-[10px] text-slate-500">{plan.fee}</div>
                  </button>
                ))}
              </div>
              {workspace.cplLeads && workspace.cplLeads.length > 0 && (
                <div className="pt-2 border-t border-slate-100 dark:border-zinc-800 space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-500">Qualified CPL Leads ({workspace.cplLeads.length})</div>
                  {workspace.cplLeads.slice(0, 3).map((lead) => (
                    <div key={lead.id} className="text-[11px] flex justify-between bg-slate-50 dark:bg-zinc-800/60 px-2.5 py-1.5 rounded-lg">
                      <span>{lead.customer_name} ({lead.vertical_slug})</span>
                      <span className="font-bold text-emerald-600">{price(lead.lead_fee_usd)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-5 rounded-3xl bg-gradient-to-br from-indigo-50 to-white dark:from-indigo-950/40 dark:to-zinc-900 border border-indigo-200 dark:border-indigo-900 space-y-3">
              <h3 className="font-display font-bold text-base flex items-center gap-2 text-indigo-700 dark:text-indigo-300">
                <Sparkles className="w-5 h-5" /> AI Service Quality Advisor
              </h3>
              <div className="space-y-2.5">
                {workspace.aiInsights.actionItems.map((item, i) => (
                  <div key={i} className="p-3.5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800">
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${
                        item.priority === 'high' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700'
                      }`}
                    >
                      {item.priority} priority
                    </span>
                    <div className="font-bold text-xs mt-1.5">{item.title}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{item.impact}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION: Services, Vouchers & Branches CRUD */}
      {section === 'catalog' && workspace && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="p-5 rounded-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 space-y-4">
            <h3 className="font-display font-bold text-base">Services & Pricing ({workspace.services.length})</h3>
            <div className="space-y-2">
              {workspace.services.map((s) => (
                <div key={s.id} className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-800/60 flex justify-between text-xs">
                  <span className="font-semibold">{s.name} ({s.duration_min} min)</span>
                  <span className="font-bold">{price(s.price_usd)}</span>
                </div>
              ))}
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await apiRequest(`/merchant/businesses/${selectedBizId}/services`, {
                    method: 'POST',
                    body: JSON.stringify({
                      name: srvForm.name,
                      priceUsd: Number(srvForm.priceUsd),
                      durationMin: Number(srvForm.durationMin),
                      description: srvForm.description,
                    }),
                  });
                  setSrvForm({ name: '', priceUsd: '45', durationMin: '60', description: '' });
                  notify('Service added live!', 'success');
                  loadWorkspace();
                } catch (err) {
                  notify(err instanceof Error ? err.message : 'Failed to add service', 'error');
                }
              }}
              className="space-y-2 pt-3 border-t border-slate-200 dark:border-zinc-800"
            >
              <div className="text-xs font-bold">Add New Service / Menu Item</div>
              <input required placeholder="Service name" value={srvForm.name} onChange={(e) => setSrvForm({ ...srvForm, name: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs" />
              <div className="grid grid-cols-2 gap-2">
                <input type="number" required placeholder="Price (USD)" value={srvForm.priceUsd} onChange={(e) => setSrvForm({ ...srvForm, priceUsd: e.target.value })} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs" />
                <input type="number" required placeholder="Duration (min)" value={srvForm.durationMin} onChange={(e) => setSrvForm({ ...srvForm, durationMin: e.target.value })} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs" />
              </div>
              <button type="submit" className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer">
                Add Service
              </button>
            </form>
          </div>

          <div className="p-5 rounded-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 space-y-4">
            <h3 className="font-display font-bold text-base flex items-center gap-2">
              <Tag className="w-4 h-4 text-rose-500" /> Group-Buy Vouchers ({workspace.vouchers.length})
            </h3>
            <div className="space-y-2">
              {workspace.vouchers.map((v) => (
                <div key={v.id} className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-800/60 flex justify-between text-xs">
                  <div>
                    <div className="font-bold">{v.title}</div>
                    <div className="text-[11px] text-slate-500">{v.sold_count} sold · {v.stock} left</div>
                  </div>
                  <div className="text-end">
                    <div className="font-bold text-rose-600">{price(v.sale_price_usd)}</div>
                    <div className="line-through text-slate-400 text-[11px]">{price(v.original_price_usd)}</div>
                  </div>
                </div>
              ))}
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await apiRequest(`/merchant/businesses/${selectedBizId}/vouchers`, {
                    method: 'POST',
                    body: JSON.stringify({
                      title: vchForm.title,
                      originalPriceUsd: Number(vchForm.originalPriceUsd),
                      salePriceUsd: Number(vchForm.salePriceUsd),
                      description: vchForm.description,
                    }),
                  });
                  setVchForm({ title: '', originalPriceUsd: '80', salePriceUsd: '59', description: '' });
                  notify('Voucher deal published!', 'success');
                  loadWorkspace();
                } catch (err) {
                  notify(err instanceof Error ? err.message : 'Failed to publish voucher', 'error');
                }
              }}
              className="space-y-2 pt-3 border-t border-slate-200 dark:border-zinc-800"
            >
              <div className="text-xs font-bold">Launch New Voucher Deal</div>
              <input required placeholder="Deal title" value={vchForm.title} onChange={(e) => setVchForm({ ...vchForm, title: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs" />
              <div className="grid grid-cols-2 gap-2">
                <input type="number" required placeholder="Original USD" value={vchForm.originalPriceUsd} onChange={(e) => setVchForm({ ...vchForm, originalPriceUsd: e.target.value })} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs" />
                <input type="number" required placeholder="Sale USD" value={vchForm.salePriceUsd} onChange={(e) => setVchForm({ ...vchForm, salePriceUsd: e.target.value })} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs" />
              </div>
              <button type="submit" className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer">
                Publish Voucher
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 p-5 rounded-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 space-y-4">
            <h3 className="font-display font-bold text-base">Locations & Branches ({workspace.branches.length})</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {workspace.branches.map((br) => (
                <div key={br.id} className="p-3 rounded-2xl bg-slate-50 dark:bg-zinc-800/60 text-xs">
                  <div className="font-bold text-slate-900 dark:text-white">{br.branch_name}</div>
                  <div className="text-slate-500 mt-0.5">{br.address} · {br.opening_hours}</div>
                </div>
              ))}
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await apiRequest(`/merchant/businesses/${selectedBizId}/branches`, {
                    method: 'POST',
                    body: JSON.stringify(branchForm),
                  });
                  setBranchForm({ branchName: '', address: '', district: '', phone: '', openingHours: '09:00 - 22:00' });
                  notify('New branch added — live on Consumer POI page!', 'success');
                  loadWorkspace();
                } catch (err) {
                  notify(err instanceof Error ? err.message : 'Failed to add branch', 'error');
                }
              }}
              className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-3 border-t border-slate-200 dark:border-zinc-800"
            >
              <input required placeholder="Branch Name (e.g. Thảo Điền Studio)" value={branchForm.branchName} onChange={(e) => setBranchForm({ ...branchForm, branchName: e.target.value })} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs" />
              <input required placeholder="Street Address" value={branchForm.address} onChange={(e) => setBranchForm({ ...branchForm, address: e.target.value })} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs" />
              <input placeholder="Hours (e.g. 09:00 - 22:00)" value={branchForm.openingHours} onChange={(e) => setBranchForm({ ...branchForm, openingHours: e.target.value })} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs" />
              <button type="submit" className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-bold cursor-pointer">
                + Add Branch
              </button>
            </form>
          </div>
        </div>
      )}

      {/* SECTION: Reviews & Replies */}
      {section === 'reviews' && workspace && (
        <div className="space-y-3">
          {workspace.reviews.map((rev) => (
            <div key={rev.id} className="p-5 rounded-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 space-y-3">
              <div className="flex justify-between text-xs">
                <span className="font-bold">{rev.author_name} (LV{rev.author_level})</span>
                <span className="font-bold text-amber-500">★ {rev.overall_rating}</span>
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-200">{rev.content}</p>
              {rev.merchant_reply ? (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" /> Replied: {rev.merchant_reply}
                </div>
              ) : (
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Write an official merchant reply..."
                    value={replyDrafts[rev.id] || ''}
                    onChange={(e) => setReplyDrafts((p) => ({ ...p, [rev.id]: e.target.value }))}
                    className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!replyDrafts[rev.id]?.trim()) {
                        notify('Type a reply message first.', 'error');
                        return;
                      }
                      try {
                        await apiRequest(`/merchant/reviews/${rev.id}/reply`, {
                          method: 'POST',
                          body: JSON.stringify({ reply: replyDrafts[rev.id] }),
                        });
                        notify('Reply published & customer notified!', 'success');
                        loadWorkspace();
                      } catch (err) {
                        notify(err instanceof Error ? err.message : 'Reply failed', 'error');
                      }
                    }}
                    className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-bold cursor-pointer"
                  >
                    Reply
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* SECTION: Live Customer Chat Inbox */}
      {section === 'chat' && workspace && (
        <div className="p-5 rounded-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 space-y-4">
          <h3 className="font-display font-bold text-base flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-indigo-500" /> Direct Customer Chat Inbox ({workspace.directMessages?.length || 0})
          </h3>
          {(!workspace.directMessages || workspace.directMessages.length === 0) ? (
            <p className="text-xs text-slate-500">No direct customer messages yet. Customers can message you from your venue page’s “Chat” button.</p>
          ) : (
            <div className="space-y-3">
              {workspace.directMessages.map((m) => (
                <div key={m.id} className="p-4 rounded-2xl bg-slate-50 dark:bg-zinc-800/60 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="font-bold">
                      {m.sender_role === 'merchant' ? `You replied to ${m.customer_name}` : `${m.customer_name} (Customer)`}
                    </span>
                    <span className="text-[10px] text-slate-400">{m.created_at}</span>
                  </div>
                  <p className="text-sm text-slate-800 dark:text-slate-100">{m.body}</p>
                  {m.sender_role === 'customer' && (
                    <div className="flex gap-2 pt-1">
                      <input
                        type="text"
                        placeholder={`Reply to ${m.customer_name}...`}
                        value={chatReplyDrafts[m.customer_id] || ''}
                        onChange={(e) => setChatReplyDrafts((p) => ({ ...p, [m.customer_id]: e.target.value }))}
                        className="flex-1 px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 text-xs"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const text = chatReplyDrafts[m.customer_id]?.trim();
                          if (!text) {
                            notify('Type a reply first.', 'error');
                            return;
                          }
                          try {
                            await apiRequest(`/merchant/businesses/${selectedBizId}/messages/reply`, {
                              method: 'POST',
                              body: JSON.stringify({ customerId: m.customer_id, body: text }),
                            });
                            setChatReplyDrafts((p) => ({ ...p, [m.customer_id]: '' }));
                            notify('Reply sent to customer!', 'success');
                            loadWorkspace();
                          } catch (err) {
                            notify(err instanceof Error ? err.message : 'Failed to send reply', 'error');
                          }
                        }}
                        className="px-3.5 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Send className="w-3 h-3" /> Send
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SECTION: Sponsored Ads */}
      {section === 'ads' && workspace && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="p-5 rounded-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 space-y-3">
            <h3 className="font-display font-bold text-base flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-amber-500" /> Active Campaigns ({workspace.ads.length})
            </h3>
            {workspace.ads.map((ad) => (
              <div key={ad.id} className="p-4 rounded-2xl bg-slate-50 dark:bg-zinc-800/60 space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="font-bold">{ad.title}</span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-bold uppercase text-[10px]">{ad.status}</span>
                </div>
                <div className="text-slate-500">
                  Budget: {price(ad.daily_budget_usd)}/day · Spent: {price(ad.spent_usd)} · {ad.impressions} impr · {ad.clicks} clicks
                </div>
              </div>
            ))}
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiRequest(`/merchant/businesses/${selectedBizId}/ads`, {
                  method: 'POST',
                  body: JSON.stringify({
                    title: adForm.title,
                    dailyBudgetUsd: Number(adForm.dailyBudgetUsd),
                    cpcBidUsd: Number(adForm.cpcBidUsd),
                    targetKeywords: adForm.keywords.split(',').map((k) => k.trim()).filter(Boolean),
                  }),
                });
                setAdForm({ title: '', dailyBudgetUsd: '40', cpcBidUsd: '0.55', keywords: '' });
                notify('Sponsored ad campaign launched!', 'success');
                await Promise.all([loadWorkspace(), loadOverview()]);
              } catch (err) {
                notify(err instanceof Error ? err.message : 'Failed to launch campaign', 'error');
              }
            }}
            className="p-5 rounded-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 space-y-3"
          >
            <h3 className="font-display font-bold text-base">Launch Orbis Promote Campaign</h3>
            <input required placeholder="Campaign name" value={adForm.title} onChange={(e) => setAdForm({ ...adForm, title: e.target.value })} className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs" />
            <div className="grid grid-cols-2 gap-2">
              <input type="number" placeholder="Daily Budget USD" value={adForm.dailyBudgetUsd} onChange={(e) => setAdForm({ ...adForm, dailyBudgetUsd: e.target.value })} className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs" />
              <input type="number" step="0.05" placeholder="CPC Bid USD" value={adForm.cpcBidUsd} onChange={(e) => setAdForm({ ...adForm, cpcBidUsd: e.target.value })} className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs" />
            </div>
            <input placeholder="Target keywords (comma-separated)" value={adForm.keywords} onChange={(e) => setAdForm({ ...adForm, keywords: e.target.value })} className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs" />
            <button type="submit" className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs cursor-pointer">
              Launch Sponsored Campaign
            </button>
          </form>
        </div>
      )}

      {/* SECTION: Staff 4-Tier RBAC */}
      {section === 'staff' && workspace && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="p-5 rounded-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 space-y-2.5">
            <h3 className="font-display font-bold text-base flex items-center gap-2">
              <Users className="w-4 h-4 text-sky-500" /> Team Members ({workspace.staff.length})
            </h3>
            {workspace.staff.map((st) => (
              <div key={st.id} className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-800/60 flex justify-between text-xs">
                <div>
                  <div className="font-bold">{st.staff_name}</div>
                  <div className="text-slate-500">{st.user_email}</div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-sky-100 text-sky-700 font-bold uppercase text-[10px] self-center">{st.staff_role}</span>
              </div>
            ))}
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiRequest(`/merchant/businesses/${selectedBizId}/staff`, {
                  method: 'POST',
                  body: JSON.stringify(staffForm),
                });
                setStaffForm({ staffName: '', userEmail: '', staffRole: 'l3_branch_manager' });
                notify('Staff member added!', 'success');
                loadWorkspace();
              } catch (err) {
                notify(err instanceof Error ? err.message : 'Failed to add staff', 'error');
              }
            }}
            className="p-5 rounded-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 space-y-3"
          >
            <h3 className="font-display font-bold text-base">Invite Staff Member (4 Cấp Doanh Nghiệp)</h3>
            <input required placeholder="Full Name" value={staffForm.staffName} onChange={(e) => setStaffForm({ ...staffForm, staffName: e.target.value })} className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs" />
            <input required type="email" placeholder="Work Email" value={staffForm.userEmail} onChange={(e) => setStaffForm({ ...staffForm, userEmail: e.target.value })} className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs" />
            <select value={staffForm.staffRole} onChange={(e) => setStaffForm({ ...staffForm, staffRole: e.target.value })} className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs">
              <option value="l1_owner">Cấp 1 · Owner / Giám đốc (Toàn quyền chi nhánh & đối soát)</option>
              <option value="l2_regional_manager">Cấp 2 · Regional Manager / Quản lý vùng (Quảng cáo, Giá, Báo cáo)</option>
              <option value="l3_branch_manager">Cấp 3 · Branch Manager / Quản lý cơ sở (Đặt lịch, Review, QR)</option>
              <option value="l4_frontline_staff">Cấp 4 · Frontline Staff / Nhân viên quầy (Quét mã QR & Check-in)</option>
            </select>
            <button type="submit" className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-bold cursor-pointer">
              Add Staff
            </button>
          </form>
        </div>
      )}

      {/* SECTION: Register New Business */}
      {section === 'onboard' && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await apiRequest('/merchant/businesses', {
                method: 'POST',
                body: JSON.stringify({
                  name: newBiz.name,
                  categoryId: newBiz.categoryId || categories[0]?.id,
                  cityId: newBiz.cityId || cities[0]?.id,
                  address: newBiz.address,
                  tagline: newBiz.tagline,
                }),
              });
              setNewBiz({ name: '', categoryId: '', cityId: '', address: '', tagline: '' });
              notify('Business registered and submitted for verification!', 'success');
              setSection('ops');
              loadOverview();
            } catch (err) {
              notify(err instanceof Error ? err.message : 'Registration failed', 'error');
            }
          }}
          className="max-w-xl p-6 rounded-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 space-y-3"
        >
          <h3 className="font-display font-bold text-lg">Register a New Business on Orbis</h3>
          <input required placeholder="Business Name" value={newBiz.name} onChange={(e) => setNewBiz({ ...newBiz, name: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <select value={newBiz.categoryId} onChange={(e) => setNewBiz({ ...newBiz, categoryId: e.target.value })} className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs">
              <option value="">Select Industry Vertical</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <select value={newBiz.cityId} onChange={(e) => setNewBiz({ ...newBiz, cityId: e.target.value })} className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs">
              <option value="">Select Global City</option>
              {cities.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <input required placeholder="Full Street Address" value={newBiz.address} onChange={(e) => setNewBiz({ ...newBiz, address: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-sm" />
          <input placeholder="Tagline / Unique Value" value={newBiz.tagline} onChange={(e) => setNewBiz({ ...newBiz, tagline: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-sm" />
          <button type="submit" className="px-5 py-2.5 rounded-xl bg-stone-900 dark:bg-white text-white dark:text-stone-950 text-sm font-bold cursor-pointer">
            Submit Business Application
          </button>
        </form>
      )}
          </main>
        </div>
      </div>
    </div>
  );
};
