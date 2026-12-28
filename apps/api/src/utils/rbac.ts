export type CompanyPermission =
  | 'view_dashboard'
  | 'moderate_fraud'
  | 'resolve_disputes'
  | 'verify_merchants'
  | 'manage_users_safety'
  | 'manage_ads'
  | 'view_finance'
  | 'award_rankings'
  | 'manage_verticals_global'
  | 'manage_staff_rbac'
  | 'view_audit_logs';

export interface CompanyTierDefinition {
  level: 1 | 2 | 3 | 4;
  code: 'super_admin' | 'ops_director' | 'trust_manager' | 'support_staff';
  titleEn: string;
  titleVi: string;
  scopeSummary: string;
  permissions: CompanyPermission[];
}

export const COMPANY_TIERS: CompanyTierDefinition[] = [
  {
    level: 1,
    code: 'super_admin',
    titleEn: 'Level 1 · Super Admin (Executive)',
    titleVi: 'Cấp 1 · Giám Đốc Điều Hành (Toàn quyền)',
    scopeSummary: 'Full platform control: 4-tier staff RBAC, dynamic verticals, global cities/languages, finance, ads, moderation & immutable audit logs.',
    permissions: [
      'view_dashboard',
      'moderate_fraud',
      'resolve_disputes',
      'verify_merchants',
      'manage_users_safety',
      'manage_ads',
      'view_finance',
      'award_rankings',
      'manage_verticals_global',
      'manage_staff_rbac',
      'view_audit_logs',
    ],
  },
  {
    level: 2,
    code: 'ops_director',
    titleEn: 'Level 2 · Ops & Finance Director',
    titleVi: 'Cấp 2 · Giám Đốc Vận Hành & Tài Chính',
    scopeSummary: 'Revenue & settlements, Sponsored Ads control, ranking awards, merchant verification, disputes & trust governance. No system schema or L1 staff changes.',
    permissions: [
      'view_dashboard',
      'moderate_fraud',
      'resolve_disputes',
      'verify_merchants',
      'manage_users_safety',
      'manage_ads',
      'view_finance',
      'award_rankings',
    ],
  },
  {
    level: 3,
    code: 'trust_manager',
    titleEn: 'Level 3 · Trust & Safety Manager',
    titleVi: 'Cấp 3 · Quản Lý Kiểm Duyệt & An Toàn',
    scopeSummary: 'AI Anti-Fraud queue, merchant KYC verification, creator verification, user suspension & customer disputes. No finance, ads or global config.',
    permissions: [
      'view_dashboard',
      'moderate_fraud',
      'resolve_disputes',
      'verify_merchants',
      'manage_users_safety',
    ],
  },
  {
    level: 4,
    code: 'support_staff',
    titleEn: 'Level 4 · Support & Moderation Staff',
    titleVi: 'Cấp 4 · Nhân Viên Vận Hành & Hỗ Trợ',
    scopeSummary: 'Frontline operations: review AI Fraud Queue & handle open customer disputes only. Read-only metrics, zero access to finance, ads, bans or config.',
    permissions: ['view_dashboard', 'moderate_fraud', 'resolve_disputes'],
  },
];

// Backward-compatible alias mapping (admin -> super_admin, moderator -> trust_manager)
export function normalizeCompanyRole(role: string): CompanyTierDefinition | null {
  if (role === 'admin' || role === 'super_admin') return COMPANY_TIERS[0];
  if (role === 'ops_director') return COMPANY_TIERS[1];
  if (role === 'moderator' || role === 'trust_manager') return COMPANY_TIERS[2];
  if (role === 'support_staff') return COMPANY_TIERS[3];
  return null;
}

export function isCompanyRole(role: string): boolean {
  return normalizeCompanyRole(role) !== null;
}

export function hasCompanyPermission(role: string, permission: CompanyPermission): boolean {
  const tier = normalizeCompanyRole(role);
  if (!tier) return false;
  return tier.permissions.includes(permission);
}
