import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  ShieldCheck,
  Layers,
  AlertTriangle,
  Users,
  Globe,
  FileText,
  Scale,
  Plus,
  CheckCircle2,
  XCircle,
  Megaphone,
  Receipt,
  Sparkles,
  Lock,
  UserPlus,
  HardDrive,
  LayoutDashboard,
  Search,
  RefreshCw,
  Building2,
  Activity,
  Check,
  Minus,
  ChevronRight,
  Bot,
  Download,
  Send,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest, getToken } from '../lib/api';
import { AdminAiCopilot } from '../components/AdminAiCopilot';

interface CompanyTier {
  level: 1 | 2 | 3 | 4;
  code: 'super_admin' | 'ops_director' | 'trust_manager' | 'support_staff';
  titleEn: string;
  titleVi: string;
  scopeSummary: string;
  permissions: string[];
}

interface AdminDashboardPayload {
  rbac: {
    currentTier: CompanyTier;
    tiersMatrix: CompanyTier[];
  };
  metrics: {
    totalUsers: number;
    totalBusinesses: number;
    totalVerticals: number;
    totalCities: number;
    totalLanguages: number;
    totalReviews: number;
    flaggedReviews: number;
    totalGmvUsd: number | null;
    platformRevenueUsd: number | null;
    adRevenueUsd: number | null;
    saasRevenueUsd: number | null;
    cplRevenueUsd: number | null;
    creatorAffiliatePayoutUsd: number | null;
    openDisputes: number;
  };
  users: Array<{
    id: string;
    email: string;
    name: string;
    role: string;
    level: number;
    trust_score: number;
    is_verified_creator: number;
    is_suspended: number;
  }>;
  businesses: Array<{
    id: string;
    name: string;
    category_name: string;
    city_name: string;
    rating: number;
    verification_status: string;
    ranking_badges: string[];
  }>;
  flaggedReviews: Array<{
    id: string;
    business_name: string;
    author_name: string;
    content: string;
    fraud_score: number;
    fraud_reasons: string[];
    moderation_status: string;
  }>;
  categories: Array<{
    id: string;
    slug: string;
    name: string;
    booking_flow: string;
    color: string;
    is_active: number;
    schema_config: { ratingDimensions?: string[]; filters?: string[] };
  }>;
  cities: Array<{ id: string; name: string; country_name: string; currency_code: string }>;
  languages: Array<{ code: string; name: string; native_name: string; is_rtl: number }>;
  ads: Array<{
    id: string;
    title: string;
    business_name: string;
    spent_usd: number;
    impressions: number;
    clicks: number;
    status: string;
  }>;
  disputes: Array<{
    id: string;
    customer_name: string;
    business_name: string;
    category: string;
    description: string;
    status: string;
  }>;
  transactions: Array<{
    id: string;
    order_type: string;
    total_usd: number;
    platform_fee_usd: number;
    net_merchant_usd: number;
    redemption_code: string;
    status: string;
    customer_name: string;
    business_name: string;
    created_at: string;
  }>;
  aiFeedback: Array<{ id: string; feature: string; target_id: string; reason: string; details: string; created_at: string }>;
  auditLogs: Array<{ id: string; actor_role: string; action: string; entity_type: string; entity_id: string; created_at: string }>;
}

interface SystemHealthPayload {
  telemetry: {
    startedAt: string;
    uptimeSec: number;
    totalApiRequests: number;
    error5xxCount: number;
    avgLatencyMs: number;
    memoryRssMb: number;
    heapUsedMb: number;
  };
  dbSizeKb: number;
  readiness: {
    nodeEnv: string;
    demoModeEnabled: boolean;
    checks: Array<{ id: string; label: string; ready: boolean; action: string }>;
  };
  backups: Array<{ filename: string; sizeKb: number; createdAt: string }>;
}

type AdminSection =
  | 'overview'
  | 'ai_copilot'
  | 'transactions'
  | 'global'
  | 'verticals'
  | 'businesses'
  | 'moderation'
  | 'disputes'
  | 'rbac'
  | 'system';

interface AccountingSummaryPayload {
  totalOrders: number;
  refundedCount: number;
  refundedUsd: number;
  gmvUsd: number;
  o2oFeeUsd: number;
  merchantNetPayableUsd: number;
  adRevUsd: number;
  saasRevUsd: number;
  cplRevUsd: number;
  creatorPayoutUsd: number;
  grossPlatformRevUsd: number;
  netPlatformRevUsd: number;
  merchantSettlements: Array<{
    business_name: string;
    city_name: string;
    orders_count: number;
    gmv_usd: number;
    fee_usd: number;
    net_payout_usd: number;
  }>;
}

const COMPANY_ROLE_SET = new Set(['admin', 'moderator', 'super_admin', 'ops_director', 'trust_manager', 'support_staff']);

const TIER_PILL: Record<number, string> = {
  1: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30',
  2: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border-indigo-500/30',
  3: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  4: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
};

const PERMISSION_ROWS: Array<{ key: string; label: string }> = [
  { key: 'moderate_fraud', label: 'AI Fraud Queue Moderation' },
  { key: 'resolve_disputes', label: 'Customer Dispute Resolution' },
  { key: 'verify_merchants', label: 'Merchant Verification & KYC' },
  { key: 'manage_users_safety', label: 'User Safety & Creator Verification' },
  { key: 'view_finance', label: 'Financial Ledger & 5-Stream Revenue' },
  { key: 'manage_ads', label: 'Sponsored Ads Oversight' },
  { key: 'award_rankings', label: 'Must-Visit Ranking Awards' },
  { key: 'manage_verticals_global', label: 'Dynamic Verticals, Cities & Languages' },
  { key: 'manage_staff_rbac', label: '4-Tier Company Staff & Role Governance' },
  { key: 'view_audit_logs', label: 'Immutable Audit Logs & DB Backups' },
];

export const AdminDashboardPage: React.FC = () => {
  const { user, countries, price, notify, loginDemo, demoMode, refreshBootstrap } = useApp();
  const [data, setData] = useState<AdminDashboardPayload | null>(null);
  const [integrations, setIntegrations] = useState<{
    stripe: { mode: string; live: boolean };
    geminiAi: { mode: string; live: boolean };
    translation: { mode: string; live: boolean };
  } | null>(null);
  const [sysHealth, setSysHealth] = useState<SystemHealthPayload | null>(null);
  const [accounting, setAccounting] = useState<AccountingSummaryPayload | null>(null);
  const [tab, setTab] = useState<AdminSection>('overview');
  const [systemSubTab, setSystemSubTab] = useState<'health' | 'audit'>('health');
  const [quickAiInput, setQuickAiInput] = useState('');
  const [pendingAiQuestion, setPendingAiQuestion] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [backingUp, setBackingUp] = useState(false);

  // Search & filter state
  const [userQuery, setUserQuery] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | 'company' | 'merchant' | 'consumer'>('all');
  const [bizQuery, setBizQuery] = useState('');
  const [disputeFilter, setDisputeFilter] = useState<'all' | 'open' | 'resolved'>('all');
  const [auditQuery, setAuditQuery] = useState('');
  const [showAddStaff, setShowAddStaff] = useState(false);

  // Forms
  const [catForm, setCatForm] = useState({
    name: '',
    slug: '',
    color: '#6366F1',
    bookingFlow: 'time_slot_appointment',
    ratingDimensions: 'Quality, Punctuality, Transparency',
    filters: 'Verified Pro, Instant Booking, Warranty Included',
  });
  const [cityForm, setCityForm] = useState({ name: '', nativeName: '', countryCode: 'JP', lat: '34.6937', lng: '135.5023' });
  const [langForm, setLangForm] = useState({ code: '', name: '', nativeName: '', isRtl: false });
  const [staffForm, setStaffForm] = useState({
    name: '',
    email: '',
    role: 'support_staff' as 'super_admin' | 'ops_director' | 'trust_manager' | 'support_staff',
  });

  const isCompanyUser = Boolean(user && COMPANY_ROLE_SET.has(user.role));

  const loadDashboard = useCallback(async () => {
    if (!isCompanyUser || !user?.id) return;
    setLoading(true);
    try {
      const isL1 = ['admin', 'super_admin'].includes(user.role);
      const isL1OrL2 = ['admin', 'super_admin', 'ops_director'].includes(user.role);
      const [res, intStatus, healthRes, accRes] = await Promise.all([
        apiRequest<AdminDashboardPayload>('/admin/dashboard'),
        apiRequest<{
          stripe: { mode: string; live: boolean };
          geminiAi: { mode: string; live: boolean };
          translation: { mode: string; live: boolean };
        }>('/commerce/integrations/status').catch(() => null),
        isL1 ? apiRequest<SystemHealthPayload>('/admin/system/health').catch(() => null) : Promise.resolve(null),
        isL1OrL2 ? apiRequest<AccountingSummaryPayload>('/admin/accounting/summary').catch(() => null) : Promise.resolve(null),
      ]);
      setData(res);
      if (intStatus) setIntegrations(intStatus);
      setSysHealth(healthRes);
      setAccounting(accRes);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load Admin Console', 'error');
    } finally {
      setLoading(false);
    }
  }, [isCompanyUser, user?.id, user?.role, notify]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const filteredUsers = useMemo(() => {
    if (!data) return [];
    const q = userQuery.trim().toLowerCase();
    return data.users.filter((u) => {
      if (userRoleFilter === 'company' && !COMPANY_ROLE_SET.has(u.role)) return false;
      if (userRoleFilter === 'merchant' && u.role !== 'merchant') return false;
      if (userRoleFilter === 'consumer' && !['consumer', 'creator'].includes(u.role)) return false;
      if (q && !u.name.toLowerCase().includes(q) && !u.email.toLowerCase().includes(q) && !u.role.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [data, userQuery, userRoleFilter]);

  const filteredBusinesses = useMemo(() => {
    if (!data) return [];
    const q = bizQuery.trim().toLowerCase();
    if (!q) return data.businesses;
    return data.businesses.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.city_name.toLowerCase().includes(q) ||
        b.category_name.toLowerCase().includes(q)
    );
  }, [data, bizQuery]);

  const filteredDisputes = useMemo(() => {
    if (!data) return [];
    if (disputeFilter === 'all') return data.disputes;
    return data.disputes.filter((d) => d.status === disputeFilter);
  }, [data, disputeFilter]);

  const filteredLogs = useMemo(() => {
    if (!data) return [];
    const q = auditQuery.trim().toLowerCase();
    if (!q) return data.auditLogs;
    return data.auditLogs.filter(
      (l) =>
        l.action.toLowerCase().includes(q) ||
        l.actor_role.toLowerCase().includes(q) ||
        l.entity_type.toLowerCase().includes(q) ||
        l.entity_id.toLowerCase().includes(q)
    );
  }, [data, auditQuery]);

  // Gate screen for non-company users
  if (!isCompanyUser) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 flex items-center justify-center mx-auto shadow-sm">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-display font-extrabold text-slate-900 dark:text-white">
            ORBIS Corporate Console
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 max-w-lg mx-auto">
            Internal governance portal with strict 4-Tier Role-Based Access Control. Sign in with a company staff account to continue.
          </p>
        </div>
        {demoMode && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              { role: 'super_admin' as const, lvl: 'Level 1', name: 'Super Admin (CEO / CTO)', desc: 'Full governance: RBAC, Dynamic Verticals, Finance, Ads, Backups & Audit Logs' },
              { role: 'ops_director' as const, lvl: 'Level 2', name: 'Operations & Finance Director', desc: 'Revenue & 8% Settlement, Ads Oversight, Must-Visit Awards & Verification' },
              { role: 'trust_manager' as const, lvl: 'Level 3', name: 'Trust & Safety Manager', desc: 'AI Anti-Fraud Moderation, Merchant KYC, User Safety & Disputes' },
              { role: 'support_staff' as const, lvl: 'Level 4', name: 'Frontline Support Staff', desc: 'AI Fraud Queue review & Customer Dispute resolution' },
            ].map((item) => (
              <button
                type="button"
                key={item.role}
                onClick={() => loginDemo(item.role)}
                className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 hover:border-slate-900 dark:hover:border-white transition text-start cursor-pointer group"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">{item.lvl}</span>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition" />
                </div>
                <div className="font-display font-bold text-sm mt-1 text-slate-900 dark:text-white">{item.name}</div>
                <div className="text-xs text-slate-500 mt-1 leading-relaxed">{item.desc}</div>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  const perms = new Set(data?.rbac.currentTier.permissions || []);
  const can = (p: string) => perms.has(p);
  const currentTier = data?.rbac.currentTier;

  const navGroups: Array<{
    group: string;
    items: Array<{
      id: AdminSection;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      allowed: boolean;
      minLevel: number;
      badge?: number;
      alert?: boolean;
    }>;
  }> = [
    {
      group: 'Command Center',
      items: [
        { id: 'overview', label: 'Overview', icon: LayoutDashboard, allowed: true, minLevel: 4 },
        { id: 'ai_copilot', label: 'AI Copilot & Accountant', icon: Bot, allowed: true, minLevel: 4 },
      ],
    },
    {
      group: 'Accounting & Growth',
      items: [
        {
          id: 'transactions',
          label: 'Accounting & Settlement',
          icon: Receipt,
          allowed: can('view_finance'),
          minLevel: 2,
          badge: data?.transactions?.length,
        },
        {
          id: 'global',
          label: 'Global Markets & Ads',
          icon: Globe,
          allowed: can('manage_ads') || can('manage_verticals_global'),
          minLevel: 2,
        },
        {
          id: 'verticals',
          label: 'Dynamic Verticals',
          icon: Layers,
          allowed: can('manage_verticals_global'),
          minLevel: 1,
          badge: data?.metrics.totalVerticals,
        },
      ],
    },
    {
      group: 'Operations & Trust',
      items: [
        {
          id: 'businesses',
          label: 'Merchants & Awards',
          icon: Building2,
          allowed: can('verify_merchants'),
          minLevel: 3,
          badge: data?.metrics.totalBusinesses,
        },
        {
          id: 'moderation',
          label: 'AI Fraud Queue',
          icon: AlertTriangle,
          allowed: can('moderate_fraud'),
          minLevel: 4,
          badge: data?.metrics.flaggedReviews || 0,
          alert: (data?.metrics.flaggedReviews || 0) > 0,
        },
        {
          id: 'disputes',
          label: 'Disputes',
          icon: Scale,
          allowed: can('resolve_disputes'),
          minLevel: 4,
          badge: data?.metrics.openDisputes || 0,
          alert: (data?.metrics.openDisputes || 0) > 0,
        },
      ],
    },
    {
      group: 'People & System',
      items: [
        { id: 'rbac', label: '4-Tier RBAC & Users', icon: Users, allowed: true, minLevel: 4 },
        { id: 'system', label: 'System, Audit & Backup', icon: HardDrive, allowed: can('view_audit_logs'), minLevel: 1 },
      ],
    },
  ];

  const allNavItems = navGroups.flatMap((g) => g.items);
  const activeNav = allNavItems.find((i) => i.id === tab) || allNavItems[0];

  const totalPlatformRev =
    data && data.metrics.platformRevenueUsd !== null && data.metrics.adRevenueUsd !== null
      ? data.metrics.platformRevenueUsd +
        data.metrics.adRevenueUsd +
        (data.metrics.saasRevenueUsd || 0) +
        (data.metrics.cplRevenueUsd || 0)
      : null;

  const revenueStreams = data && can('view_finance')
    ? [
        { label: 'O2O Fee (8%)', value: data.metrics.platformRevenueUsd || 0, color: 'bg-emerald-500', text: 'text-emerald-600 dark:text-emerald-400' },
        { label: 'Ads (CPC)', value: data.metrics.adRevenueUsd || 0, color: 'bg-amber-500', text: 'text-amber-600 dark:text-amber-400' },
        { label: 'SaaS + VIP', value: data.metrics.saasRevenueUsd || 0, color: 'bg-indigo-500', text: 'text-indigo-600 dark:text-indigo-400' },
        { label: 'CPL Leads', value: data.metrics.cplRevenueUsd || 0, color: 'bg-sky-500', text: 'text-sky-600 dark:text-sky-400' },
      ]
    : [];
  const totalStreamsSum = revenueStreams.reduce((acc, s) => acc + s.value, 0) || 1;

  const selectTab = (item: (typeof allNavItems)[number]) => {
    if (!item.allowed) {
      notify(`Restricted: Requires Company Level 1${item.minLevel > 1 ? `–${item.minLevel}` : ''} permission.`, 'error');
      return;
    }
    setTab(item.id);
  };

  const handleExportAccountingCsv = async () => {
    try {
      const token = getToken();
      const res = await fetch('/api/admin/accounting/export.csv', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Could not export accounting CSV');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `orbis-accounting-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      notify('Accounting CSV ledger exported!', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Export failed', 'error');
    }
  };

  return (
    <div className="min-h-[calc(100vh-56px)] bg-[#FAF8F5] dark:bg-[#0A0A0C]">
      <div className="max-w-[1440px] mx-auto px-3 sm:px-5 py-4 pb-24 lg:pb-10">
        {/* Clean Enterprise Top Bar */}
        <div className="mb-4 px-4 py-3 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">ORBIS Console</span>
                <span className="text-slate-300 dark:text-zinc-700">/</span>
                <h1 key={activeNav.id} className="text-sm sm:text-base font-display font-extrabold text-slate-900 dark:text-white truncate">
                  {activeNav.label}
                </h1>
                {currentTier && (
                  <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold shrink-0 ${TIER_PILL[currentTier.level]}`}>
                    {currentTier.titleEn}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 truncate mt-0.5 max-w-xl">
                Signed in as <strong className="text-slate-700 dark:text-slate-200">{user?.name}</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {demoMode && (
              <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700">
                {[
                  { role: 'super_admin' as const, label: 'L1', lvl: 1, title: 'Level 1 · Super Admin' },
                  { role: 'ops_director' as const, label: 'L2', lvl: 2, title: 'Level 2 · Ops & Finance' },
                  { role: 'trust_manager' as const, label: 'L3', lvl: 3, title: 'Level 3 · Trust Manager' },
                  { role: 'support_staff' as const, label: 'L4', lvl: 4, title: 'Level 4 · Support Staff' },
                ].map((tierBtn) => (
                  <button
                    type="button"
                    key={tierBtn.role}
                    title={tierBtn.title}
                    onClick={async () => {
                      await loginDemo(tierBtn.role);
                      setTab('overview');
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      currentTier?.level === tierBtn.lvl
                        ? 'bg-white dark:bg-zinc-950 text-slate-900 dark:text-white shadow-2xs'
                        : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {tierBtn.label}
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={loadDashboard}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-zinc-700 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Mobile Horizontal Tab Strip */}
        <div className="lg:hidden flex gap-1.5 overflow-x-auto no-scrollbar pb-3 mb-2">
          {allNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                type="button"
                key={item.id}
                onClick={() => selectTab(item)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 cursor-pointer transition ${
                  !item.allowed
                    ? 'bg-slate-100 dark:bg-zinc-900 text-slate-400 opacity-60'
                    : tab === item.id
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950'
                    : 'bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {item.allowed ? <Icon className="w-3.5 h-3.5" /> : <Lock className="w-3 h-3" />}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Structured 2-Column Enterprise Console Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-[244px_minmax(0,1fr)] gap-4 items-start">
          {/* Left Executive Navigation Sidebar */}
          <aside className="hidden lg:block sticky top-16 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800 p-3 space-y-4">
            {navGroups.map((grp) => (
              <div key={grp.group} className="space-y-1">
                <div className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {grp.group}
                </div>
                {grp.items.map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  return (
                    <button
                      type="button"
                      key={item.id}
                      onClick={() => selectTab(item)}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                        !item.allowed
                          ? 'text-slate-400 dark:text-zinc-600 hover:bg-slate-50 dark:hover:bg-zinc-800/40'
                          : active
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 shadow-2xs'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {item.allowed ? <Icon className="w-4 h-4 shrink-0" /> : <Lock className="w-3.5 h-3.5 shrink-0" />}
                        <span className="truncate">{item.label}</span>
                      </span>
                      {!item.allowed ? (
                        <span className="text-[10px] font-mono opacity-70">L1{item.minLevel > 1 ? `–${item.minLevel}` : ''}</span>
                      ) : item.badge !== undefined && item.badge > 0 ? (
                        <span
                          className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums ${
                            item.alert
                              ? 'bg-rose-500 text-white'
                              : active
                              ? 'bg-white/20 text-white dark:bg-slate-900/15 dark:text-slate-900'
                              : 'bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {item.badge}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ))}
          </aside>

          {/* Main Workspace Canvas */}
          <main className="min-w-0 space-y-4">
            {/* ==================== TAB: AI EXECUTIVE & ACCOUNTING COPILOT ==================== */}
            {tab === 'ai_copilot' && data && (
              <AdminAiCopilot
                canFinance={can('view_finance')}
                initialQuestion={pendingAiQuestion}
                onConsumedInitial={() => setPendingAiQuestion(undefined)}
                onNavigateTab={(target) => {
                  const found = allNavItems.find((i) => i.id === target);
                  if (found) selectTab(found);
                }}
              />
            )}

            {/* ==================== TAB: OVERVIEW ==================== */}
            {tab === 'overview' && data && (
              <div className="space-y-4">
                {/* Executive AI Quick-Ask Command Bar */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const q = quickAiInput.trim() || 'Báo cáo nhanh tình hình công việc & kế toán hôm nay?';
                    setPendingAiQuestion(q);
                    setQuickAiInput('');
                    setTab('ai_copilot');
                  }}
                  className="p-3 rounded-2xl bg-stone-950 text-white flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shadow-sm"
                >
                  <div className="flex items-center gap-2 px-2 shrink-0">
                    <Bot className="w-4 h-4 text-amber-400" />
                    <span className="text-xs font-bold text-amber-300">AI Copilot &amp; Accountant</span>
                  </div>
                  <input
                    type="text"
                    value={quickAiInput}
                    onChange={(e) => setQuickAiInput(e.target.value)}
                    placeholder="Ask anything: revenue, 8%/92% accounting payables, fraud queue, bookings, staff..."
                    className="flex-1 px-3.5 py-2 rounded-xl bg-white/10 text-white placeholder:text-stone-400 text-xs focus:outline-none focus:ring-2 focus:ring-amber-400/60"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 text-xs font-extrabold cursor-pointer shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" /> Ask AI
                  </button>
                </form>

                {/* 4 Tight Executive KPI Cards */}
                <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
                  {[
                    {
                      label: 'Platform GMV',
                      value: data.metrics.totalGmvUsd !== null ? price(data.metrics.totalGmvUsd) : 'Restricted (L1–L2)',
                      sub: `${data.transactions?.length || 0} settled orders`,
                      locked: data.metrics.totalGmvUsd === null,
                    },
                    {
                      label: 'Total Platform Revenue',
                      value: totalPlatformRev !== null ? price(totalPlatformRev) : 'Restricted (L1–L2)',
                      sub: 'O2O + CPC Ads + SaaS + CPL',
                      locked: totalPlatformRev === null,
                    },
                    {
                      label: 'Verified Ecosystem',
                      value: `${data.metrics.totalBusinesses} Places`,
                      sub: `${data.metrics.totalVerticals} verticals · ${data.metrics.totalCities} cities · ${data.metrics.totalLanguages} languages`,
                      locked: false,
                    },
                    {
                      label: 'Trust & Safety Queue',
                      value: `${data.metrics.flaggedReviews + data.metrics.openDisputes} Pending`,
                      sub: `${data.metrics.flaggedReviews} fraud reviews · ${data.metrics.openDisputes} open disputes`,
                      alert: data.metrics.flaggedReviews + data.metrics.openDisputes > 0,
                      locked: false,
                    },
                  ].map((kpi) => (
                    <div
                      key={kpi.label}
                      className={`p-4 rounded-2xl border bg-white dark:bg-zinc-900 ${
                        kpi.alert
                          ? 'border-rose-300 dark:border-rose-900'
                          : 'border-slate-200/90 dark:border-zinc-800'
                      }`}
                    >
                      <div className="text-[11px] font-semibold text-slate-500">{kpi.label}</div>
                      <div
                        className={`text-xl font-display font-extrabold mt-1 tabular-nums ${
                          kpi.locked
                            ? 'text-slate-400 text-sm font-semibold'
                            : kpi.alert
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {kpi.value}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1 truncate">{kpi.sub}</div>
                    </div>
                  ))}
                </div>

                {/* Split Row: Revenue Mix (Left) + Actionable Queues (Right) */}
                <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
                  <div className="xl:col-span-2 p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h2 className="font-display font-bold text-sm text-slate-900 dark:text-white">
                          Revenue Architecture (5 Active Streams)
                        </h2>
                        <p className="text-[11px] text-slate-500">Live monetization split across O2O commerce, ads, SaaS & leads</p>
                      </div>
                      {can('view_finance') && (
                        <button
                          type="button"
                          onClick={() => setTab('transactions')}
                          className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                        >
                          Open Ledger →
                        </button>
                      )}
                    </div>

                    {can('view_finance') ? (
                      <>
                        {/* Stacked Proportional Bar */}
                        <div className="h-3 rounded-full overflow-hidden flex bg-slate-100 dark:bg-zinc-800 gap-0.5">
                          {revenueStreams.map((s) => (
                            <div
                              key={s.label}
                              className={`${s.color} transition-all`}
                              style={{ width: `${Math.max(4, Math.round((s.value / totalStreamsSum) * 100))}%` }}
                              title={`${s.label}: ${price(s.value)}`}
                            />
                          ))}
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                          {revenueStreams.map((s) => (
                            <div key={s.label} className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-800/50 border border-slate-100 dark:border-zinc-800">
                              <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                                <span className={`w-2 h-2 rounded-full ${s.color}`} />
                                <span className="truncate">{s.label}</span>
                              </div>
                              <div className={`text-base font-display font-extrabold mt-1 tabular-nums ${s.text}`}>
                                {price(s.value)}
                              </div>
                            </div>
                          ))}
                        </div>
                      </>
                    ) : (
                      <div className="p-6 rounded-xl bg-slate-50 dark:bg-zinc-800/40 border border-dashed border-slate-200 dark:border-zinc-700 text-xs text-slate-500 flex items-center gap-2">
                        <Lock className="w-4 h-4 shrink-0" />
                        Financial metrics are restricted to Level 1 (Super Admin) and Level 2 (Operations & Finance Director).
                      </div>
                    )}
                  </div>

                  {/* Quick Operations Triage Panel */}
                  <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800 space-y-3">
                    <h2 className="font-display font-bold text-sm text-slate-900 dark:text-white">Action Center</h2>
                    <div className="divide-y divide-slate-100 dark:divide-zinc-800">
                      {[
                        {
                          title: 'AI Flagged Reviews',
                          meta: `${data.metrics.flaggedReviews} awaiting decision`,
                          target: 'moderation' as AdminSection,
                          allowed: can('moderate_fraud'),
                          badge: data.metrics.flaggedReviews,
                        },
                        {
                          title: 'Open Customer Disputes',
                          meta: `${data.metrics.openDisputes} open cases`,
                          target: 'disputes' as AdminSection,
                          allowed: can('resolve_disputes'),
                          badge: data.metrics.openDisputes,
                        },
                        {
                          title: 'Merchant Verification',
                          meta: `${data.metrics.totalBusinesses} active listings`,
                          target: 'businesses' as AdminSection,
                          allowed: can('verify_merchants'),
                          badge: data.metrics.totalBusinesses,
                        },
                        {
                          title: 'Go-Live & DB Backups',
                          meta: sysHealth ? `${sysHealth.backups.length} snapshots saved` : 'Level 1 access',
                          target: 'system' as AdminSection,
                          allowed: can('view_audit_logs'),
                          badge: sysHealth?.backups.length || 0,
                        },
                      ].map((row) => (
                        <button
                          type="button"
                          key={row.title}
                          onClick={() => {
                            if (!row.allowed) {
                              notify('Restricted for your company tier.', 'error');
                              return;
                            }
                            setTab(row.target);
                          }}
                          className="w-full py-2.5 flex items-center justify-between gap-2 text-start hover:bg-slate-50 dark:hover:bg-zinc-800/50 rounded-lg px-2 -mx-2 transition cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-800 dark:text-slate-100">{row.title}</div>
                            <div className="text-[11px] text-slate-500">{row.meta}</div>
                          </div>
                          {row.allowed ? (
                            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                          ) : (
                            <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Compact 4-Tier RBAC Matrix Table */}
                <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800 overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-slate-100 dark:border-zinc-800 flex items-center justify-between">
                    <div>
                      <h2 className="font-display font-bold text-sm">4-Tier Corporate Permission Matrix</h2>
                      <p className="text-[11px] text-slate-500">Enforced strictly on both API middleware and Console UI</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTab('rbac')}
                      className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      Manage Staff →
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-start">
                      <thead>
                        <tr className="bg-slate-50/80 dark:bg-zinc-800/40 border-b border-slate-200/80 dark:border-zinc-800 text-slate-500">
                          <th className="py-2.5 px-5 font-semibold text-start">Capability</th>
                          {data.rbac.tiersMatrix.map((t) => {
                            const shortTitle =
                              t.level === 1
                                ? 'L1 · Super Admin'
                                : t.level === 2
                                ? 'L2 · Ops & Finance'
                                : t.level === 3
                                ? 'L3 · Trust'
                                : 'L4 · Support';
                            return (
                              <th key={t.code} className="py-2.5 px-3 font-bold text-center whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] ${
                                    currentTier?.level === t.level ? TIER_PILL[t.level] : 'border-transparent text-slate-600 dark:text-slate-300'
                                  }`}
                                >
                                  {shortTitle}
                                </span>
                              </th>
                            );
                          })}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/80">
                        {PERMISSION_ROWS.map((pRow) => (
                          <tr key={pRow.key} className="hover:bg-slate-50/60 dark:hover:bg-zinc-800/30">
                            <td className="py-2 px-5 font-medium text-slate-700 dark:text-slate-200">{pRow.label}</td>
                            {data.rbac.tiersMatrix.map((tier) => {
                              const has = tier.permissions.includes(pRow.key);
                              return (
                                <td key={tier.code} className="py-2 px-3 text-center">
                                  {has ? (
                                    <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mx-auto" />
                                  ) : (
                                    <Minus className="w-3.5 h-3.5 text-slate-300 dark:text-zinc-700 mx-auto" />
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* ==================== TAB: 4-TIER RBAC & USERS ==================== */}
            {tab === 'rbac' && data && (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
                    <div className="relative flex-1 max-w-xs">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        placeholder="Search name, email or role..."
                        value={userQuery}
                        onChange={(e) => setUserQuery(e.target.value)}
                        className="w-full ps-8 pe-3 py-1.5 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs"
                      />
                    </div>
                    <div className="inline-flex p-0.5 rounded-xl bg-slate-100 dark:bg-zinc-800 text-[11px] font-semibold">
                      {(
                        [
                          { id: 'all', label: 'All' },
                          { id: 'company', label: 'Company L1–L4' },
                          { id: 'merchant', label: 'Merchants' },
                          { id: 'consumer', label: 'Users' },
                        ] as const
                      ).map((f) => (
                        <button
                          type="button"
                          key={f.id}
                          onClick={() => setUserRoleFilter(f.id)}
                          className={`px-2.5 py-1 rounded-lg cursor-pointer transition ${
                            userRoleFilter === f.id
                              ? 'bg-white dark:bg-zinc-950 text-slate-900 dark:text-white shadow-2xs'
                              : 'text-slate-500'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {can('manage_staff_rbac') && (
                    <button
                      type="button"
                      onClick={() => setShowAddStaff((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-bold cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" /> {showAddStaff ? 'Close Form' : 'Onboard Staff (L1–L4)'}
                    </button>
                  )}
                </div>

                {showAddStaff && can('manage_staff_rbac') && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      try {
                        await apiRequest('/admin/staff', {
                          method: 'POST',
                          body: JSON.stringify(staffForm),
                        });
                        notify(`Created company staff ${staffForm.name} (${staffForm.role})!`, 'success');
                        setStaffForm({ name: '', email: '', role: 'support_staff' });
                        setShowAddStaff(false);
                        loadDashboard();
                      } catch (err) {
                        notify(err instanceof Error ? err.message : 'Could not create staff', 'error');
                      }
                    }}
                    className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-indigo-300 dark:border-indigo-900 space-y-3"
                  >
                    <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                      Onboard Internal Company Employee (Level 1 Only)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                      <input
                        required
                        placeholder="Full name"
                        value={staffForm.name}
                        onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })}
                        className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs"
                      />
                      <input
                        required
                        type="email"
                        placeholder="Corporate email (@orbis.app)"
                        value={staffForm.email}
                        onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
                        className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs"
                      />
                      <select
                        value={staffForm.role}
                        onChange={(e) =>
                          setStaffForm({
                            ...staffForm,
                            role: e.target.value as 'super_admin' | 'ops_director' | 'trust_manager' | 'support_staff',
                          })
                        }
                        className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs font-semibold"
                      >
                        <option value="super_admin">L1 · Super Admin</option>
                        <option value="ops_director">L2 · Ops & Finance Director</option>
                        <option value="trust_manager">L3 · Trust & Safety Manager</option>
                        <option value="support_staff">L4 · Support Staff</option>
                      </select>
                      <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer">
                        Create Staff Account
                      </button>
                    </div>
                  </form>
                )}

                {can('manage_users_safety') || can('manage_staff_rbac') ? (
                  <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800 overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-start">
                        <thead>
                          <tr className="bg-slate-50/80 dark:bg-zinc-800/40 border-b border-slate-200/80 dark:border-zinc-800 text-slate-500">
                            <th className="py-2.5 px-4 font-semibold text-start">User</th>
                            <th className="py-2.5 px-3 font-semibold text-start">Role Assignment</th>
                            <th className="py-2.5 px-3 font-semibold text-start">Trust / Status</th>
                            <th className="py-2.5 px-4 font-semibold text-end">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/80">
                          {filteredUsers.map((u) => (
                            <tr key={u.id} className="hover:bg-slate-50/60 dark:hover:bg-zinc-800/30">
                              <td className="py-2.5 px-4">
                                <div className="font-bold text-slate-900 dark:text-white">{u.name}</div>
                                <div className="text-[11px] text-slate-500">{u.email}</div>
                              </td>
                              <td className="py-2.5 px-3">
                                <select
                                  aria-label={`Role for ${u.name}`}
                                  disabled={!can('manage_staff_rbac')}
                                  value={u.role}
                                  onChange={async (e) => {
                                    try {
                                      await apiRequest(`/admin/users/${u.id}`, {
                                        method: 'PATCH',
                                        body: JSON.stringify({ role: e.target.value }),
                                      });
                                      notify(`Updated ${u.name} role to ${e.target.value.toUpperCase()}`, 'success');
                                      loadDashboard();
                                    } catch (err) {
                                      notify(err instanceof Error ? err.message : 'Permission denied', 'error');
                                    }
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-[11px] font-bold uppercase cursor-pointer disabled:opacity-50"
                                >
                                  <option value="super_admin">L1 · Super Admin</option>
                                  <option value="ops_director">L2 · Ops Director</option>
                                  <option value="trust_manager">L3 · Trust Manager</option>
                                  <option value="support_staff">L4 · Support Staff</option>
                                  <option value="merchant">Merchant</option>
                                  <option value="creator">Creator</option>
                                  <option value="consumer">Consumer</option>
                                </select>
                              </td>
                              <td className="py-2.5 px-3 tabular-nums">
                                <span className="font-semibold text-slate-700 dark:text-slate-200">LV{u.level} · {u.trust_score}%</span>
                                <div className="mt-0.5">
                                  {u.is_suspended ? (
                                    <span className="px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950 text-rose-600 text-[10px] font-bold">SUSPENDED</span>
                                  ) : (
                                    <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">ACTIVE</span>
                                  )}
                                </div>
                              </td>
                              <td className="py-2.5 px-4 text-end">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        await apiRequest(`/admin/users/${u.id}`, {
                                          method: 'PATCH',
                                          body: JSON.stringify({ isVerifiedCreator: !u.is_verified_creator }),
                                        });
                                        notify('Creator verification updated', 'success');
                                        loadDashboard();
                                      } catch (err) {
                                        notify(err instanceof Error ? err.message : 'Action denied', 'error');
                                      }
                                    }}
                                    className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-zinc-700 font-semibold text-[11px] hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
                                  >
                                    {u.is_verified_creator ? 'Revoke Creator' : 'Verify Creator'}
                                  </button>
                                  {!['super_admin', 'admin'].includes(u.role) && (
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        try {
                                          await apiRequest(`/admin/users/${u.id}`, {
                                            method: 'PATCH',
                                            body: JSON.stringify({ isSuspended: !u.is_suspended }),
                                          });
                                          notify('User status updated', 'info');
                                          loadDashboard();
                                        } catch (err) {
                                          notify(err instanceof Error ? err.message : 'Action denied', 'error');
                                        }
                                      }}
                                      className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] cursor-pointer"
                                    >
                                      {u.is_suspended ? 'Reinstate' : 'Suspend'}
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  <div className="p-6 rounded-2xl bg-white dark:bg-zinc-900 border border-dashed border-slate-300 dark:border-zinc-700 text-xs text-slate-500">
                    🔒 Level 4 (Support Staff) accounts can inspect the Permission Matrix in Overview and triage AI Fraud Queue &amp; Disputes, but cannot access user directory or staff role controls.
                  </div>
                )}
              </div>
            )}

            {/* ==================== TAB: AI FRAUD QUEUE ==================== */}
            {tab === 'moderation' && data && (
              <div className="space-y-3">
                {data.flaggedReviews.length === 0 ? (
                  <div className="p-10 text-center rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-xs text-slate-500">
                    All clear — no reviews currently flagged by AI Anti-Fraud.
                  </div>
                ) : (
                  data.flaggedReviews.map((rev) => (
                    <div
                      key={rev.id}
                      className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800 grid grid-cols-1 md:grid-cols-[1fr_200px] gap-4 items-center"
                    >
                      <div className="space-y-2 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-bold text-slate-900 dark:text-white">{rev.business_name}</span>
                          <span className="text-slate-400">·</span>
                          <span className="text-slate-500">By {rev.author_name}</span>
                          <span className="px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 text-[10px] font-bold uppercase">
                            {rev.moderation_status}
                          </span>
                        </div>
                        <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-zinc-800/60 p-3 rounded-xl border border-slate-100 dark:border-zinc-800">
                          {rev.content}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {rev.fraud_reasons.map((r, i) => (
                            <span
                              key={i}
                              className="text-[11px] px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300 font-medium"
                            >
                              ⚠ {r}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-2.5 md:border-s md:border-slate-100 md:dark:border-zinc-800 md:ps-4">
                        <div>
                          <div className="flex justify-between text-[11px] font-bold mb-1">
                            <span className="text-slate-500">Fraud Risk</span>
                            <span className="text-rose-600 tabular-nums">{rev.fraud_score}/100</span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden">
                            <div className="h-full bg-rose-500" style={{ width: `${Math.min(100, rev.fraud_score)}%` }} />
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await apiRequest(`/admin/reviews/${rev.id}/moderate`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ status: 'approved' }),
                                });
                                notify('Review approved and published.', 'success');
                                loadDashboard();
                              } catch (err) {
                                notify(err instanceof Error ? err.message : 'Moderation failed', 'error');
                              }
                            }}
                            className="inline-flex items-center justify-center gap-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await apiRequest(`/admin/reviews/${rev.id}/moderate`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ status: 'rejected' }),
                                });
                                notify('Fraudulent review rejected & removed.', 'info');
                                loadDashboard();
                              } catch (err) {
                                notify(err instanceof Error ? err.message : 'Moderation failed', 'error');
                              }
                            }}
                            className="inline-flex items-center justify-center gap-1 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Reject
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* ==================== TAB: DISPUTES ==================== */}
            {tab === 'disputes' && data && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="inline-flex p-1 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-xs font-semibold">
                    {(['all', 'open', 'resolved'] as const).map((st) => (
                      <button
                        type="button"
                        key={st}
                        onClick={() => setDisputeFilter(st)}
                        className={`px-3 py-1 rounded-lg capitalize cursor-pointer ${
                          disputeFilter === st ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950' : 'text-slate-500'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                  <span className="text-xs text-slate-500">{filteredDisputes.length} case(s)</span>
                </div>

                <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-start">
                      <thead>
                        <tr className="bg-slate-50/80 dark:bg-zinc-800/40 border-b border-slate-200/80 dark:border-zinc-800 text-slate-500">
                          <th className="py-2.5 px-4 text-start font-semibold">Business & Category</th>
                          <th className="py-2.5 px-3 text-start font-semibold">Customer & Details</th>
                          <th className="py-2.5 px-3 text-start font-semibold">Status</th>
                          <th className="py-2.5 px-4 text-end font-semibold">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/80">
                        {filteredDisputes.map((d) => (
                          <tr key={d.id} className="hover:bg-slate-50/60 dark:hover:bg-zinc-800/30">
                            <td className="py-3 px-4">
                              <div className="font-bold text-slate-900 dark:text-white">{d.business_name}</div>
                              <div className="text-[11px] text-slate-500">{d.category}</div>
                            </td>
                            <td className="py-3 px-3 max-w-md">
                              <div className="font-semibold text-slate-700 dark:text-slate-200">{d.customer_name}</div>
                              <div className="text-slate-500 mt-0.5">{d.description}</div>
                            </td>
                            <td className="py-3 px-3">
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                                  d.status === 'open'
                                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                    : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                                }`}
                              >
                                {d.status}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-end">
                              {d.status === 'open' ? (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await apiRequest(`/admin/disputes/${d.id}`, {
                                        method: 'PATCH',
                                        body: JSON.stringify({
                                          status: 'resolved',
                                          resolutionNote: 'Issued 10% Orbis credit and notified merchant.',
                                        }),
                                      });
                                      notify('Dispute resolved!', 'success');
                                      loadDashboard();
                                    } catch (err) {
                                      notify(err instanceof Error ? err.message : 'Could not resolve dispute', 'error');
                                    }
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                                >
                                  Resolve Case
                                </button>
                              ) : (
                                <span className="text-[11px] text-slate-400">Closed</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* ==================== TAB: MERCHANTS & AWARDS ==================== */}
            {tab === 'businesses' && data && can('verify_merchants') && (
              <div className="space-y-3">
                <div className="p-3.5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800 flex items-center justify-between gap-3">
                  <div className="relative flex-1 max-w-sm">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Filter merchants by name, city or vertical..."
                      value={bizQuery}
                      onChange={(e) => setBizQuery(e.target.value)}
                      className="w-full ps-8 pe-3 py-1.5 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs"
                    />
                  </div>
                  <span className="text-xs text-slate-500 tabular-nums">{filteredBusinesses.length} merchants</span>
                </div>

                <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-start">
                      <thead>
                        <tr className="bg-slate-50/80 dark:bg-zinc-800/40 border-b border-slate-200/80 dark:border-zinc-800 text-slate-500">
                          <th className="py-2.5 px-4 text-start font-semibold">Merchant</th>
                          <th className="py-2.5 px-3 text-start font-semibold">Vertical / City</th>
                          <th className="py-2.5 px-3 text-start font-semibold">Rating & Status</th>
                          <th className="py-2.5 px-4 text-end font-semibold">Governance</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/80">
                        {filteredBusinesses.map((b) => (
                          <tr key={b.id} className="hover:bg-slate-50/60 dark:hover:bg-zinc-800/30">
                            <td className="py-2.5 px-4">
                              <div className="font-bold text-slate-900 dark:text-white">{b.name}</div>
                              {b.ranking_badges?.length > 0 && (
                                <div className="flex flex-wrap gap-1 mt-1">
                                  {b.ranking_badges.map((badge) => (
                                    <span key={badge} className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 text-[10px] font-bold">
                                      ★ {badge}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                              <div>{b.category_name}</div>
                              <div className="text-[11px] text-slate-400">{b.city_name}</div>
                            </td>
                            <td className="py-2.5 px-3 tabular-nums">
                              <div className="font-bold">★ {Number(b.rating).toFixed(2)}</div>
                              <span
                                className={`inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                  b.verification_status === 'verified'
                                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                                    : 'bg-amber-100 text-amber-700'
                                }`}
                              >
                                {b.verification_status}
                              </span>
                            </td>
                            <td className="py-2.5 px-4 text-end">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await apiRequest(`/admin/businesses/${b.id}`, {
                                        method: 'PATCH',
                                        body: JSON.stringify({ verificationStatus: 'verified' }),
                                      });
                                      notify('Business verified!', 'success');
                                      loadDashboard();
                                    } catch (err) {
                                      notify(err instanceof Error ? err.message : 'Verification failed', 'error');
                                    }
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                                >
                                  Verify
                                </button>
                                {can('award_rankings') ? (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        const nextBadges = Array.from(new Set([...(b.ranking_badges || []), 'Orbis Must-Visit 2026']));
                                        await apiRequest(`/admin/businesses/${b.id}`, {
                                          method: 'PATCH',
                                          body: JSON.stringify({ rankingBadges: nextBadges }),
                                        });
                                        notify('Awarded Orbis Must-Visit 2026 badge!', 'success');
                                        loadDashboard();
                                      } catch (err) {
                                        notify(err instanceof Error ? err.message : 'Award failed', 'error');
                                      }
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-500 text-slate-950 text-[11px] font-bold cursor-pointer"
                                  >
                                    + Must-Visit
                                  </button>
                                ) : (
                                  <span className="text-[10px] text-slate-400 px-2">L1–L2</span>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* ==================== TAB: FINANCE & SETTLEMENT ==================== */}
            {tab === 'transactions' && data && can('view_finance') && (
              <div className="space-y-4">
                {integrations && (
                  <div className="px-4 py-3 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                      <Activity className="w-4 h-4 text-emerald-500" /> Production External Gateways
                    </span>
                    <div className="flex flex-wrap gap-2">
                      <span className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${integrations.stripe.live ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-50 dark:bg-zinc-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-zinc-700'}`}>
                        Stripe: {integrations.stripe.mode}
                      </span>
                      <span className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${integrations.geminiAi.live ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-50 dark:bg-zinc-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-zinc-700'}`}>
                        Gemini 2.0 AI: {integrations.geminiAi.mode}
                      </span>
                      <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-900">
                        Translation: {integrations.translation.mode}
                      </span>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {[
                    { label: 'O2O Commission (8%)', value: price(data.metrics.platformRevenueUsd || 0), tone: 'text-emerald-600' },
                    { label: 'Sponsored Ads (CPC)', value: price(data.metrics.adRevenueUsd || 0), tone: 'text-amber-600' },
                    { label: 'SaaS + Orbis Plus MRR', value: price(data.metrics.saasRevenueUsd || 0), tone: 'text-indigo-600' },
                    { label: 'High-Ticket CPL Leads', value: price(data.metrics.cplRevenueUsd || 0), tone: 'text-sky-600' },
                    { label: 'Creator Affiliate Payout', value: price(data.metrics.creatorAffiliatePayoutUsd || 0), tone: 'text-rose-600' },
                  ].map((s) => (
                    <div key={s.label} className="p-3.5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800">
                      <div className="text-[11px] text-slate-500 font-medium truncate">{s.label}</div>
                      <div className={`text-lg font-display font-extrabold mt-1 tabular-nums ${s.tone}`}>{s.value}</div>
                    </div>
                  ))}
                </div>

                <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800 overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-slate-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display font-bold text-sm">Global Transactions &amp; 8% Merchant Settlement Ledger</h3>
                      {accounting && (
                        <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                          Net Merchant Payable (92%): <strong>{price(accounting.merchantNetPayableUsd)}</strong> · Net ORBIS Revenue (after Creator 5%): <strong className="text-emerald-600">{price(accounting.netPlatformRevUsd)}</strong> · Refunded: {accounting.refundedCount} ({price(accounting.refundedUsd)})
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPendingAiQuestion('Tổng hợp kế toán, 5 dòng doanh thu & đối soát phải trả đối tác?');
                          setTab('ai_copilot');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-300 text-xs font-bold cursor-pointer"
                      >
                        <Bot className="w-3.5 h-3.5" /> Ask AI Accountant
                      </button>
                      <button
                        type="button"
                        onClick={handleExportAccountingCsv}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-900 dark:bg-white text-white dark:text-stone-950 text-xs font-bold cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" /> Export Excel CSV
                      </button>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-start tabular-nums">
                      <thead>
                        <tr className="bg-slate-50/80 dark:bg-zinc-800/40 border-b border-slate-200/80 dark:border-zinc-800 text-slate-500">
                          <th className="py-2.5 px-4 text-start font-semibold">Code / Type</th>
                          <th className="py-2.5 px-3 text-start font-semibold">Customer → Merchant</th>
                          <th className="py-2.5 px-3 text-end font-semibold">GMV</th>
                          <th className="py-2.5 px-3 text-end font-semibold">Orbis Fee (8%)</th>
                          <th className="py-2.5 px-3 text-end font-semibold">Merchant Net</th>
                          <th className="py-2.5 px-4 text-end font-semibold">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/80">
                        {(data.transactions || []).map((tx) => (
                          <tr key={tx.id} className="hover:bg-slate-50/60 dark:hover:bg-zinc-800/30">
                            <td className="py-2.5 px-4 font-mono font-bold">
                              {tx.redemption_code} <span className="text-[10px] text-slate-400 font-sans">({tx.order_type})</span>
                            </td>
                            <td className="py-2.5 px-3">
                              {tx.customer_name} → <strong>{tx.business_name}</strong>
                            </td>
                            <td className="py-2.5 px-3 text-end font-bold">{price(tx.total_usd)}</td>
                            <td className="py-2.5 px-3 text-end text-emerald-600 font-bold">{price(tx.platform_fee_usd)}</td>
                            <td className="py-2.5 px-3 text-end">{price(tx.net_merchant_usd)}</td>
                            <td className="py-2.5 px-4 text-end">
                              <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-[10px] font-bold uppercase">
                                {tx.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {data.aiFeedback && data.aiFeedback.length > 0 && (
                  <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800 space-y-2">
                    <h3 className="font-display font-bold text-xs uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-indigo-500" /> AI Accuracy Reports ({data.aiFeedback.length})
                    </h3>
                    {data.aiFeedback.map((fb) => (
                      <div key={fb.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-zinc-800/60 text-xs flex justify-between gap-2">
                        <span>
                          <strong>{fb.feature}</strong> ({fb.target_id}) — {fb.reason}: {fb.details}
                        </span>
                        <span className="text-slate-400 font-mono text-[11px] shrink-0">{fb.created_at}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ==================== TAB: GLOBAL MARKETS & ADS ==================== */}
            {tab === 'global' && data && (
              <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
                <div className="xl:col-span-2 space-y-4">
                  {/* Sponsored Ads Table */}
                  {can('manage_ads') && (
                    <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800 overflow-hidden">
                      <div className="px-5 py-3.5 border-b border-slate-100 dark:border-zinc-800 flex items-center justify-between">
                        <h3 className="font-display font-bold text-sm flex items-center gap-2">
                          <Megaphone className="w-4 h-4 text-amber-500" /> Sponsored Ads Oversight ({data.ads.length})
                        </h3>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs text-start tabular-nums">
                          <thead>
                            <tr className="bg-slate-50/80 dark:bg-zinc-800/40 border-b border-slate-200/80 dark:border-zinc-800 text-slate-500">
                              <th className="py-2.5 px-4 text-start font-semibold">Campaign / Merchant</th>
                              <th className="py-2.5 px-3 text-end font-semibold">Impr / Clicks</th>
                              <th className="py-2.5 px-3 text-end font-semibold">Spent</th>
                              <th className="py-2.5 px-4 text-end font-semibold">Control</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/80">
                            {data.ads.map((ad) => (
                              <tr key={ad.id}>
                                <td className="py-2.5 px-4">
                                  <div className="font-bold">{ad.business_name}</div>
                                  <div className="text-[11px] text-slate-500">{ad.title}</div>
                                </td>
                                <td className="py-2.5 px-3 text-end">
                                  {ad.impressions.toLocaleString()} / {ad.clicks.toLocaleString()}
                                </td>
                                <td className="py-2.5 px-3 text-end font-bold">{price(ad.spent_usd)}</td>
                                <td className="py-2.5 px-4 text-end">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        await apiRequest(`/admin/ads/${ad.id}`, {
                                          method: 'PATCH',
                                          body: JSON.stringify({ status: ad.status === 'active' ? 'paused' : 'active' }),
                                        });
                                        notify(`Ad campaign ${ad.status === 'active' ? 'paused' : 'resumed'}!`, 'info');
                                        loadDashboard();
                                      } catch (err) {
                                        notify(err instanceof Error ? err.message : 'Could not update ad status', 'error');
                                      }
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-[10px] font-bold cursor-pointer"
                                  >
                                    {ad.status === 'active' ? 'Pause' : 'Resume'}
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Active Cities & Languages Summary */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800 space-y-2">
                      <h4 className="font-display font-bold text-xs uppercase tracking-wider text-slate-500">
                        Active Cities ({data.cities.length})
                      </h4>
                      <div className="flex flex-wrap gap-1.5">
                        {data.cities.map((c) => (
                          <span key={c.id} className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-zinc-800 border border-slate-200/70 dark:border-zinc-700 text-[11px] font-semibold">
                            {c.name} <span className="text-slate-400">({c.currency_code})</span>
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800 space-y-2">
                      <h4 className="font-display font-bold text-xs uppercase tracking-wider text-slate-500">
                        Active Languages ({data.languages.length})
                      </h4>
                      <div className="flex flex-wrap gap-1.5">
                        {data.languages.map((l) => (
                          <span key={l.code} className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-zinc-800 border border-slate-200/70 dark:border-zinc-700 text-[11px] font-semibold">
                            {l.native_name} {l.is_rtl ? '· RTL' : ''}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right Column: Launch City / Enable Language (L1 Only) */}
                <div className="space-y-4">
                  {can('manage_verticals_global') ? (
                    <>
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          try {
                            await apiRequest('/admin/cities', { method: 'POST', body: JSON.stringify(cityForm) });
                            notify(`Launched new global city: ${cityForm.name}!`, 'success');
                            setCityForm({ ...cityForm, name: '', nativeName: '' });
                            loadDashboard();
                            refreshBootstrap();
                          } catch (err) {
                            notify(err instanceof Error ? err.message : 'Could not add city', 'error');
                          }
                        }}
                        className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800 space-y-2.5"
                      >
                        <h3 className="font-display font-bold text-xs uppercase tracking-wider text-slate-500">Launch New City (L1)</h3>
                        <input required placeholder="City Name (e.g., Osaka)" value={cityForm.name} onChange={(e) => setCityForm({ ...cityForm, name: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs" />
                        <input placeholder="Native Name (e.g., 大阪)" value={cityForm.nativeName} onChange={(e) => setCityForm({ ...cityForm, nativeName: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs" />
                        <select value={cityForm.countryCode} onChange={(e) => setCityForm({ ...cityForm, countryCode: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs font-semibold">
                          {countries.map((c) => (
                            <option key={c.code} value={c.code}>
                              {c.name} ({c.code} · {c.currency_code})
                            </option>
                          ))}
                        </select>
                        <button type="submit" className="w-full py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-bold cursor-pointer">
                          Add City Live
                        </button>
                      </form>

                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          try {
                            await apiRequest('/admin/languages', { method: 'POST', body: JSON.stringify(langForm) });
                            notify(`Added language ${langForm.name}!`, 'success');
                            setLangForm({ code: '', name: '', nativeName: '', isRtl: false });
                            loadDashboard();
                            refreshBootstrap();
                          } catch (err) {
                            notify(err instanceof Error ? err.message : 'Could not add language', 'error');
                          }
                        }}
                        className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800 space-y-2.5"
                      >
                        <h3 className="font-display font-bold text-xs uppercase tracking-wider text-slate-500">Add Global Language (L1)</h3>
                        <input required placeholder="ISO Code (e.g., pt, he, id)" value={langForm.code} onChange={(e) => setLangForm({ ...langForm, code: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs" />
                        <input required placeholder="English Name (e.g., Portuguese)" value={langForm.name} onChange={(e) => setLangForm({ ...langForm, name: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs" />
                        <input placeholder="Native Label (e.g., Português)" value={langForm.nativeName} onChange={(e) => setLangForm({ ...langForm, nativeName: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs" />
                        <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                          <input type="checkbox" checked={langForm.isRtl} onChange={(e) => setLangForm({ ...langForm, isRtl: e.target.checked })} />
                          Right-to-Left (RTL) Script
                        </label>
                        <button type="submit" className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer">
                          Enable Language
                        </button>
                      </form>
                    </>
                  ) : (
                    <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-dashed border-slate-300 dark:border-zinc-700 text-xs text-slate-500">
                      🔒 Launching new cities &amp; languages requires Level 1 (Super Admin).
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ==================== TAB: DYNAMIC VERTICALS ==================== */}
            {tab === 'verticals' && data && can('manage_verticals_global') && (
              <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 items-start">
                <div className="xl:col-span-2 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800 overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-slate-100 dark:border-zinc-800">
                    <h3 className="font-display font-bold text-sm">Dynamic Industry Verticals ({data.categories.length})</h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-start">
                      <thead>
                        <tr className="bg-slate-50/80 dark:bg-zinc-800/40 border-b border-slate-200/80 dark:border-zinc-800 text-slate-500">
                          <th className="py-2.5 px-4 text-start font-semibold">Vertical</th>
                          <th className="py-2.5 px-3 text-start font-semibold">Booking Flow</th>
                          <th className="py-2.5 px-3 text-start font-semibold">Rating Criteria</th>
                          <th className="py-2.5 px-4 text-end font-semibold">State</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/80">
                        {data.categories.map((cat) => (
                          <tr key={cat.id} className="hover:bg-slate-50/60 dark:hover:bg-zinc-800/30">
                            <td className="py-2.5 px-4 font-bold flex items-center gap-2">
                              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                              {cat.name}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500">{cat.booking_flow}</td>
                            <td className="py-2.5 px-3 text-[11px] text-slate-500">
                              {(cat.schema_config?.ratingDimensions || []).join(' · ')}
                            </td>
                            <td className="py-2.5 px-4 text-end">
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await apiRequest(`/admin/categories/${cat.id}`, {
                                      method: 'PATCH',
                                      body: JSON.stringify({ isActive: !cat.is_active }),
                                    });
                                    notify(`${cat.name} ${cat.is_active ? 'disabled' : 'enabled'}!`, 'info');
                                    loadDashboard();
                                    refreshBootstrap();
                                  } catch (err) {
                                    notify(err instanceof Error ? err.message : 'Could not update vertical', 'error');
                                  }
                                }}
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                                  cat.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'
                                }`}
                              >
                                {cat.is_active ? 'ACTIVE' : 'PAUSED'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await apiRequest('/admin/categories', {
                        method: 'POST',
                        body: JSON.stringify({
                          name: catForm.name,
                          slug: catForm.slug || catForm.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
                          color: catForm.color,
                          bookingFlow: catForm.bookingFlow,
                          ratingDimensions: catForm.ratingDimensions.split(',').map((s) => s.trim()).filter(Boolean),
                          filters: catForm.filters.split(',').map((s) => s.trim()).filter(Boolean),
                        }),
                      });
                      notify(`New industry vertical "${catForm.name}" is now LIVE!`, 'success');
                      setCatForm({ ...catForm, name: '', slug: '' });
                      loadDashboard();
                      refreshBootstrap();
                    } catch (err) {
                      notify(err instanceof Error ? err.message : 'Could not deploy vertical', 'error');
                    }
                  }}
                  className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800 space-y-2.5"
                >
                  <h3 className="font-display font-bold text-sm flex items-center gap-1.5">
                    <Plus className="w-4 h-4 text-indigo-500" /> Deploy New Vertical (Zero Rebuild)
                  </h3>
                  <input required placeholder="Vertical Name (e.g., Legal & Notary)" value={catForm.name} onChange={(e) => setCatForm({ ...catForm, name: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs" />
                  <input placeholder="URL Slug (e.g., legal-notary)" value={catForm.slug} onChange={(e) => setCatForm({ ...catForm, slug: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs" />
                  <select value={catForm.bookingFlow} onChange={(e) => setCatForm({ ...catForm, bookingFlow: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs">
                    <option value="time_slot_appointment">Time-Slot Appointment</option>
                    <option value="table_reservation">Table Reservation</option>
                    <option value="room_stay">Room / Stay Booking</option>
                    <option value="ticket_entry">Timed Ticket Entry</option>
                    <option value="home_dispatch">Home Technician Dispatch</option>
                    <option value="consultation_lead">Private Consultation</option>
                  </select>
                  <input placeholder="3 Rating Criteria (comma-separated)" value={catForm.ratingDimensions} onChange={(e) => setCatForm({ ...catForm, ratingDimensions: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs" />
                  <input placeholder="Custom Filters (comma-separated)" value={catForm.filters} onChange={(e) => setCatForm({ ...catForm, filters: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs" />
                  <button type="submit" className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer">
                    Deploy Vertical Live
                  </button>
                </form>
              </div>
            )}

            {/* ==================== TAB: SYSTEM, AUDIT & BACKUP ==================== */}
            {tab === 'system' && data && can('view_audit_logs') && (
              <div className="space-y-4">
                <div className="inline-flex p-1 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setSystemSubTab('health')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg cursor-pointer transition ${
                      systemSubTab === 'health'
                        ? 'bg-stone-900 dark:bg-white text-white dark:text-stone-950'
                        : 'text-stone-500'
                    }`}
                  >
                    <HardDrive className="w-3.5 h-3.5" /> Health, Go-Live &amp; Backup
                  </button>
                  <button
                    type="button"
                    onClick={() => setSystemSubTab('audit')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg cursor-pointer transition ${
                      systemSubTab === 'audit'
                        ? 'bg-stone-900 dark:bg-white text-white dark:text-stone-950'
                        : 'text-stone-500'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5" /> Immutable Audit Logs ({data.auditLogs.length})
                  </button>
                </div>

                {systemSubTab === 'audit' && (
                  <div className="space-y-3">
                    <div className="p-3.5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800 flex items-center justify-between gap-3">
                      <div className="relative flex-1 max-w-sm">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          placeholder="Filter logs by action, actor role or entity..."
                          value={auditQuery}
                          onChange={(e) => setAuditQuery(e.target.value)}
                          className="w-full ps-8 pe-3 py-1.5 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs"
                        />
                      </div>
                      <span className="text-xs text-slate-500 tabular-nums">{filteredLogs.length} events</span>
                    </div>

                    <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800 overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs text-start">
                          <thead>
                            <tr className="bg-slate-50/80 dark:bg-zinc-800/40 border-b border-slate-200/80 dark:border-zinc-800 text-slate-500">
                              <th className="py-2.5 px-4 text-start font-semibold">Timestamp</th>
                              <th className="py-2.5 px-3 text-start font-semibold">Actor Role</th>
                              <th className="py-2.5 px-3 text-start font-semibold">Action</th>
                              <th className="py-2.5 px-4 text-start font-semibold">Entity</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/80">
                            {filteredLogs.map((log) => (
                              <tr key={log.id} className="hover:bg-slate-50/60 dark:hover:bg-zinc-800/30">
                                <td className="py-2 px-4 font-mono text-[11px] text-slate-500">{log.created_at}</td>
                                <td className="py-2 px-3 font-bold uppercase text-[11px]">{log.actor_role}</td>
                                <td className="py-2 px-3 font-mono text-[11px] text-indigo-600 dark:text-indigo-400">{log.action}</td>
                                <td className="py-2 px-4 text-slate-600 dark:text-slate-300">
                                  {log.entity_type} <span className="font-mono text-[11px] text-slate-400">({log.entity_id})</span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {systemSubTab === 'health' && sysHealth && (
                  <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {[
                    { label: 'Server Uptime', value: `${sysHealth.telemetry.uptimeSec}s` },
                    { label: 'API Requests', value: String(sysHealth.telemetry.totalApiRequests) },
                    { label: 'Avg Latency', value: `${sysHealth.telemetry.avgLatencyMs} ms` },
                    { label: 'Memory / DB', value: `${sysHealth.telemetry.memoryRssMb}MB / ${sysHealth.dbSizeKb}KB` },
                    { label: '5xx Errors', value: String(sysHealth.telemetry.error5xxCount) },
                  ].map((stat) => (
                    <div key={stat.label} className="p-3.5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800">
                      <div className="text-[11px] text-slate-500 font-medium">{stat.label}</div>
                      <div className="text-lg font-display font-extrabold mt-1 tabular-nums">{stat.value}</div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                  <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display font-bold text-sm">Go-Live Production Readiness</h3>
                      <span className="text-xs font-bold text-slate-500 tabular-nums">
                        {sysHealth.readiness.checks.filter((c) => c.ready).length}/{sysHealth.readiness.checks.length} Ready
                      </span>
                    </div>
                    <div className="divide-y divide-slate-100 dark:divide-zinc-800">
                      {sysHealth.readiness.checks.map((chk) => (
                        <div key={chk.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                          <div>
                            <div className="font-bold text-slate-900 dark:text-white">{chk.label}</div>
                            <div className="text-[11px] text-slate-500 mt-0.5">{chk.action}</div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${
                              chk.ready
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                            }`}
                          >
                            {chk.ready ? 'READY' : 'ACTION NEEDED'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display font-bold text-sm flex items-center gap-2">
                        <HardDrive className="w-4 h-4 text-indigo-500" /> Hot Database Snapshots ({sysHealth.backups.length})
                      </h3>
                      <button
                        type="button"
                        disabled={backingUp}
                        onClick={async () => {
                          setBackingUp(true);
                          try {
                            const res = await apiRequest<{ backup: { filename: string; sizeKb: number }; backups: typeof sysHealth.backups }>(
                              '/admin/system/backup',
                              { method: 'POST' }
                            );
                            setSysHealth((prev) => (prev ? { ...prev, backups: res.backups } : prev));
                            notify(`Snapshot created: ${res.backup.filename} (${res.backup.sizeKb} KB)`, 'success');
                          } catch (err) {
                            notify(err instanceof Error ? err.message : 'Backup failed', 'error');
                          } finally {
                            setBackingUp(false);
                          }
                        }}
                        className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-bold cursor-pointer"
                      >
                        {backingUp ? 'Creating...' : '+ Create DB Snapshot'}
                      </button>
                    </div>
                    {sysHealth.backups.length === 0 ? (
                      <p className="text-xs text-slate-500 py-6 text-center">No snapshots yet.</p>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-zinc-800 max-h-64 overflow-y-auto">
                        {sysHealth.backups.map((b) => (
                          <div key={b.filename} className="py-2 flex items-center justify-between text-xs tabular-nums">
                            <span className="font-mono text-[11px] font-semibold truncate">{b.filename}</span>
                            <span className="text-slate-500 shrink-0 ms-2">{b.sizeKb} KB</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                  </div>
                )}
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
};
