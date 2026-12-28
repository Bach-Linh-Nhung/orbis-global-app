export interface Country {
  code: string;
  name: string;
  native_name: string;
  currency_code: string;
  currency_symbol: string;
  exchange_rate_to_usd: number;
  default_lang: string;
  distance_unit: 'km' | 'mi';
  timezone: string;
  payment_methods: string[];
  compliance_regime: string;
}

export interface City {
  id: string;
  country_code: string;
  country_name: string;
  name: string;
  native_name: string;
  slug: string;
  lat: number;
  lng: number;
  hero_image: string;
  tagline: string;
  currency_code: string;
  currency_symbol: string;
  exchange_rate_to_usd: number;
  default_lang: string;
  distance_unit: 'km' | 'mi';
  timezone: string;
  payment_methods: string[];
  compliance_regime: string;
}

export interface LanguageItem {
  code: string;
  name: string;
  native_name: string;
  is_rtl: number;
  is_active: number;
}

export interface CategorySchemaConfig {
  ratingDimensions?: string[];
  filters?: string[];
  attributeFields?: string[];
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  icon: string;
  color: string;
  booking_flow: string;
  sort_order: number;
  is_active: number;
  schema_config: CategorySchemaConfig;
}

export interface User {
  id: string;
  email: string;
  name: string;
  handle: string;
  avatar: string;
  bio: string;
  role:
    | 'consumer'
    | 'creator'
    | 'merchant'
    | 'admin'
    | 'moderator'
    | 'super_admin'
    | 'ops_director'
    | 'trust_manager'
    | 'support_staff';
  level: number;
  reputation_points: number;
  membership_tier: string;
  preferred_lang: string;
  preferred_currency: string;
  preferred_city_id?: string;
  trust_score: number;
  is_verified_creator: number;
  is_plus_member?: number;
}

export interface Business {
  id: string;
  slug: string;
  owner_id: string;
  category_id: string;
  category_slug: string;
  category_name: string;
  category_icon: string;
  category_color: string;
  booking_flow: string;
  city_id: string;
  city_name: string;
  city_native_name?: string;
  country_code: string;
  currency_code?: string;
  currency_symbol?: string;
  exchange_rate_to_usd?: number;
  name: string;
  local_name: string;
  tagline: string;
  description: string;
  description_lang: string;
  address: string;
  district: string;
  lat: number;
  lng: number;
  distance_km?: number | null;
  phone: string;
  website: string;
  opening_hours: Record<string, string>;
  price_tier: number;
  avg_spend_usd: number;
  cover_image: string;
  gallery: string[];
  tags: string[];
  vertical_attributes: Record<string, string>;
  ranking_badges: string[];
  rating: number;
  review_count: number;
  trust_index: number;
  verification_status: string;
  is_open_now: number;
  supports_queue: number;
  supports_instant_pay: number;
  instant_pay_discount_pct: number;
  is_sponsored?: boolean;
  campaign_id?: string;
  ad_label?: string;
  schema_config?: CategorySchemaConfig;
  payment_methods?: string[];
  rank?: number;
}

export interface ReviewItem {
  id: string;
  business_id: string;
  user_id: string;
  author_name: string;
  author_handle: string;
  author_avatar: string;
  author_level: number;
  is_verified_creator: number;
  overall_rating: number;
  dimension_scores: Record<string, number>;
  content: string;
  detected_lang: string;
  photos: string[];
  video_url: string;
  spend_usd: number | null;
  tags: string[];
  is_verified_visit: number;
  helpful_count: number;
  fraud_score: number;
  merchant_reply: string | null;
  merchant_reply_at: string | null;
  created_at: string;
}

export interface AiReviewSummary {
  businessId: string;
  reviewCount: number;
  verifiedCount: number;
  avgRating: number;
  sentimentBreakdown: { positive: number; neutral: number; negative: number };
  dimensionAverages: Record<string, number>;
  pros: string[];
  cons: string[];
  executiveSummary: string;
  confidence: number;
  explainability: string;
}
