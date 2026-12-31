import crypto from 'node:crypto';
import { db, initializeDatabase, logAudit } from './database.js';
import { hashPassword, generateRedemptionCode } from '../utils/security.js';
import { isDemoModeEnabled } from '../utils/env.js';

function isDemoAccountsAllowed(): boolean {
  return process.env.NODE_ENV !== 'production' || isDemoModeEnabled();
}

export function seedDatabase(force = false): void {
  initializeDatabase();

  const existing = db.prepare('SELECT COUNT(*) as cnt FROM categories').get() as { cnt: number };
  if (existing.cnt > 0 && !force) {
    ensureCompanyTierAccounts();
    const extraRevs: Array<[string, string, string, number, Record<string, number>, string, string, number, string[]]> = [
      ['rev_31', 'biz_canopy_kids_sg', 'usr_consumer', 4.8, { Safety: 4.9, Fun: 4.8, Cleanliness: 4.8 }, 'Clean indoor science play park with soft-fall flooring and super attentive staff. Great family morning in Sentosa.', 'en', 28, ['Family Friendly', 'Safe']],
      ['rev_32', 'biz_bloomsbury_academy', 'usr_consumer', 4.8, { Instruction: 4.9, Materials: 4.8, Value: 4.7 }, 'Small executive cohort with practical business English coaching right near Russell Square.', 'en', 120, ['Executive', 'Small Cohort']],
      ['rev_33', 'biz_hongdae_velvet', 'usr_creator1', 4.8, { Sound: 4.9, Comfort: 4.8, Selection: 4.8 }, 'Private Dolby Atmos screening lounge with craft mocktails and zero crowd noise right in Hongdae.', 'en', 36, ['Private Cinema', 'Dolby Atmos']],
      ['rev_34', 'biz_shoreditch_atelier', 'usr_consumer', 4.8, { Craftsmanship: 4.9, Workspace: 4.8, Coffee: 4.7 }, 'Quiet Shoreditch studio loft with attentive bespoke fitting and specialty pour-over coffee onsite.', 'en', 180, ['Bespoke', 'Quiet Workspace']],
    ];
    const insExtra = db.prepare(
      `INSERT OR IGNORE INTO reviews
       (id, business_id, user_id, overall_rating, dimension_scores, content, detected_lang, spend_usd, tags, is_verified_visit, helpful_count, fraud_score, fraud_reasons, moderation_status, merchant_reply)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 7, 0, '[]', 'approved', NULL)`
    );
    for (const r of extraRevs) {
      insExtra.run(r[0], r[1], r[2], r[3], JSON.stringify(r[4]), r[5], r[6], r[7], JSON.stringify(r[8]));
    }
    db.exec(`UPDATE businesses SET review_count = (SELECT COUNT(*) FROM reviews WHERE business_id = businesses.id AND moderation_status = 'approved')`);
    db.prepare(
      `UPDATE business_services
       SET description = 'Private herbal bath, body polish & aromatherapy massage for two (120 mins total)'
       WHERE name = 'Couples Thermal Sanctuary Ritual' AND description LIKE '%75-min%'`
    ).run();
    return;
  }

  if (force) {
    db.exec(`
      PRAGMA foreign_keys = OFF;
      DELETE FROM audit_logs; DELETE FROM disputes; DELETE FROM ai_feedback;
      DELETE FROM translations_cache; DELETE FROM notifications; DELETE FROM merchant_staff;
      DELETE FROM user_missions; DELETE FROM creator_missions; DELETE FROM ad_campaigns;
      DELETE FROM orders; DELETE FROM queue_tickets; DELETE FROM bookings;
      DELETE FROM post_likes; DELETE FROM post_comments; DELETE FROM community_posts;
      DELETE FROM business_answers; DELETE FROM business_questions;
      DELETE FROM review_helpful; DELETE FROM reviews;
      DELETE FROM vouchers; DELETE FROM business_services; DELETE FROM business_branches;
      DELETE FROM user_favorites; DELETE FROM user_follows;
      DELETE FROM businesses; DELETE FROM users;
      DELETE FROM categories; DELETE FROM cities; DELETE FROM countries; DELETE FROM languages;
      PRAGMA foreign_keys = ON;
    `);
  }

  // 1. Languages (10 Global Languages including RTL Arabic)
  const languages = [
    ['en', 'English', 'English', 0],
    ['vi', 'Vietnamese', 'Tiếng Việt', 0],
    ['zh', 'Chinese (Simplified)', '简体中文', 0],
    ['ja', 'Japanese', '日本語', 0],
    ['ko', 'Korean', '한국어', 0],
    ['ar', 'Arabic', 'العربية', 1],
    ['fr', 'French', 'Français', 0],
    ['es', 'Spanish', 'Español', 0],
    ['de', 'German', 'Deutsch', 0],
    ['th', 'Thai', 'ไทย', 0],
  ];
  const insLang = db.prepare(
    'INSERT OR IGNORE INTO languages (code, name, native_name, is_rtl, is_active) VALUES (?, ?, ?, ?, 1)'
  );
  for (const l of languages) insLang.run(...l);

  // 2. Countries (8 Global Markets)
  const countries = [
    ['JP', 'Japan', '日本', 'JPY', '¥', 152, 'ja', 'km', 'Asia/Tokyo', JSON.stringify(['Apple Pay', 'Suica/IC', 'Visa/Mastercard', 'PayPay']), 'APPI'],
    ['VN', 'Vietnam', 'Việt Nam', 'VND', '₫', 25400, 'vi', 'km', 'Asia/Ho_Chi_Minh', JSON.stringify(['VietQR', 'MoMo', 'ZaloPay', 'Visa/Mastercard']), 'VN-PDPD'],
    ['SG', 'Singapore', 'Singapore', 'SGD', 'S$', 1.34, 'en', 'km', 'Asia/Singapore', JSON.stringify(['PayNow', 'GrabPay', 'Apple Pay', 'Visa/Mastercard']), 'PDPA'],
    ['FR', 'France', 'France', 'EUR', '€', 0.92, 'fr', 'km', 'Europe/Paris', JSON.stringify(['Apple Pay', 'Carte Bancaire', 'SEPA', 'Visa/Mastercard']), 'GDPR'],
    ['US', 'United States', 'United States', 'USD', '$', 1.0, 'en', 'mi', 'America/New_York', JSON.stringify(['Apple Pay', 'Google Pay', 'Stripe Card', 'Amex']), 'CCPA'],
    ['AE', 'United Arab Emirates', 'الإمارات', 'AED', 'د.إ', 3.67, 'ar', 'km', 'Asia/Dubai', JSON.stringify(['Apple Pay', 'Mada/Tabby', 'Visa/Mastercard']), 'UAE-PDPL'],
    ['KR', 'South Korea', '대한민국', 'KRW', '₩', 1380, 'ko', 'km', 'Asia/Seoul', JSON.stringify(['KakaoPay', 'Naver Pay', 'Samsung Pay', 'Visa/Mastercard']), 'PIPA'],
    ['GB', 'United Kingdom', 'United Kingdom', 'GBP', '£', 0.79, 'en', 'mi', 'Europe/London', JSON.stringify(['Apple Pay', 'Faster Payments', 'Visa/Mastercard']), 'UK-GDPR'],
  ];
  const insCountry = db.prepare(
    `INSERT OR IGNORE INTO countries
     (code, name, native_name, currency_code, currency_symbol, exchange_rate_to_usd, default_lang, distance_unit, timezone, payment_methods, compliance_regime)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const c of countries) insCountry.run(...c);

  // 3. Global Cities
  const cities = [
    ['city_tokyo', 'JP', 'Tokyo', '東京', 'tokyo', 35.6762, 139.6503, 'https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?auto=format&fit=crop&w=1200&q=80', 'Precision craft, Michelin counters, serene onsen & futuristic districts'],
    ['city_hcmc', 'VN', 'Ho Chi Minh City', 'TP. Hồ Chí Minh', 'ho-chi-minh-city', 10.7769, 106.7009, 'https://images.unsplash.com/photo-1583417319070-4a69db38a482?auto=format&fit=crop&w=1200&q=80', 'Vibrant specialty coffee, luxury spas, modern clinics & dynamic urban life'],
    ['city_singapore', 'SG', 'Singapore', 'Singapore', 'singapore', 1.3521, 103.8198, 'https://images.unsplash.com/photo-1525625293386-3f8f99389edd?auto=format&fit=crop&w=1200&q=80', 'Garden metropolis of world-class hospitality, retail, dining & healthcare'],
    ['city_paris', 'FR', 'Paris', 'Paris', 'paris', 48.8566, 2.3522, 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=1200&q=80', 'Artisan ateliers, boutique hotels, cultural landmarks & iconic salons'],
    ['city_nyc', 'US', 'New York', 'New York', 'new-york', 40.7128, -74.0060, 'https://images.unsplash.com/photo-1496442226666-8d4d0e62e6e9?auto=format&fit=crop&w=1200&q=80', '24/7 global capital of fitness, dining, entertainment, pets & wellness'],
    ['city_dubai', 'AE', 'Dubai', 'دبي', 'dubai', 25.2048, 55.2708, 'https://images.unsplash.com/photo-1512453979798-5ea266f8880c?auto=format&fit=crop&w=1200&q=80', 'Architectural marvels, desert resorts, mega-malls & luxury auto care'],
    ['city_seoul', 'KR', 'Seoul', '서울', 'seoul', 37.5665, 126.9780, 'https://images.unsplash.com/photo-1538485399081-7191377e8241?auto=format&fit=crop&w=1200&q=80', 'K-beauty flagship clinics, design cafés, pilates studios & pop-up retail'],
    ['city_london', 'GB', 'London', 'London', 'london', 51.5072, -0.1276, 'https://images.unsplash.com/photo-1513635269975-59663e0ac1ad?auto=format&fit=crop&w=1200&q=80', 'Historic heritage, premier education, theatre & neighborhood crafts'],
  ];
  const insCity = db.prepare(
    `INSERT OR IGNORE INTO cities (id, country_code, name, native_name, slug, lat, lng, hero_image, tagline)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const c of cities) insCity.run(...c);

  // 4. 16 Full-Ecosystem Dynamic Industry Verticals (Schema-Driven!)
  const categories = [
    {
      id: 'cat_dining', slug: 'dining', name: 'Dining & Cafés', icon: 'Utensils', color: '#E11D48',
      booking_flow: 'table_reservation', sort_order: 1,
      schema: {
        ratingDimensions: ['Taste', 'Ambiance', 'Service'],
        filters: ['Private Dining', 'Late Night', 'Vegetarian Friendly', 'Specialty Coffee', 'Online Queue'],
        attributeFields: ['Cuisine', 'Signature Dish', 'Dietary Options', 'Dress Code'],
      },
    },
    {
      id: 'cat_hotels', slug: 'hotels', name: 'Hotels & Stays', icon: 'Building2', color: '#0284C7',
      booking_flow: 'room_stay', sort_order: 2,
      schema: {
        ratingDimensions: ['Cleanliness', 'Location', 'Comfort'],
        filters: ['Pool & Spa', 'Free Breakfast', 'Airport Shuttle', 'Pet Friendly', 'Executive Lounge'],
        attributeFields: ['Star Rating', 'Check-in / Check-out', 'Room Types', 'Sustainability'],
      },
    },
    {
      id: 'cat_travel', slug: 'travel', name: 'Travel & Experiences', icon: 'Compass', color: '#0D9488',
      booking_flow: 'ticket_entry', sort_order: 3,
      schema: {
        ratingDimensions: ['Experience', 'Value', 'Accessibility'],
        filters: ['Skip-the-Line', 'Audio Guide', 'Multilingual Staff', 'Family Friendly', 'Indoor'],
        attributeFields: ['Duration', 'Best Time', 'Languages Supported', 'Ticket Policy'],
      },
    },
    {
      id: 'cat_shopping', slug: 'shopping', name: 'Shopping & Malls', icon: 'ShoppingBag', color: '#9333EA',
      booking_flow: 'consultation_lead', sort_order: 4,
      schema: {
        ratingDimensions: ['Selection', 'Layout', 'Value'],
        filters: ['Tax-Free Refund', 'VIP Personal Shopper', 'EV Parking', 'Flagship Boutiques'],
        attributeFields: ['Store Count', 'Tax-Free Counter', 'Parking Capacity', 'Key Brands'],
      },
    },
    {
      id: 'cat_spa', slug: 'spa', name: 'Spa & Wellness', icon: 'Sparkles', color: '#DB2777',
      booking_flow: 'time_slot_appointment', sort_order: 5,
      schema: {
        ratingDimensions: ['Technique', 'Hygiene', 'Ambiance'],
        filters: ['Private Suite', 'Couples Room', 'Organic Oils', 'Thermal Bath', 'Late Open'],
        attributeFields: ['Therapist Certification', 'Hydrotherapy', 'Signature Ritual', 'Locker & Shower'],
      },
    },
    {
      id: 'cat_beauty', slug: 'beauty', name: 'Hair, Nail & Aesthetics', icon: 'Scissors', color: '#F43F5E',
      booking_flow: 'time_slot_appointment', sort_order: 6,
      schema: {
        ratingDimensions: ['Skill', 'Hygiene', 'Consultation'],
        filters: ['Master Stylist', 'English Speaking', 'Non-Toxic Gel', 'Dermatologist-Led'],
        attributeFields: ['Specialties', 'Product Lines', 'Warranty Days', 'Patch Test'],
      },
    },
    {
      id: 'cat_fitness', slug: 'fitness', name: 'Gym, Yoga & Sports', icon: 'Dumbbell', color: '#EA580C',
      booking_flow: 'time_slot_appointment', sort_order: 7,
      schema: {
        ratingDimensions: ['Equipment', 'Coaches', 'Cleanliness'],
        filters: ['Day Pass Available', '24/7 Access', 'Lap Pool', 'Sauna & Cold Plunge', 'Personal Training'],
        attributeFields: ['Facility Size', 'Class Schedule', 'Equipment Brand', 'Trial Pass'],
      },
    },
    {
      id: 'cat_entertainment', slug: 'entertainment', name: 'Entertainment & Nightlife', icon: 'Clapperboard', color: '#7C3AED',
      booking_flow: 'ticket_entry', sort_order: 8,
      schema: {
        ratingDimensions: ['Fun Factor', 'Facilities', 'Value'],
        filters: ['IMAX / Dolby', 'Private Rooms', 'Group Friendly', 'Late Night', 'English Subtitles'],
        attributeFields: ['Venue Type', 'Group Capacity', 'Age Policy', 'Sound System'],
      },
    },
    {
      id: 'cat_family', slug: 'family', name: 'Parks & Kids', icon: 'FerrisWheel', color: '#16A34A',
      booking_flow: 'ticket_entry', sort_order: 9,
      schema: {
        ratingDimensions: ['Safety', 'Fun', 'Facilities'],
        filters: ['Nursing Room', 'Stroller Accessible', 'Indoor Air-Con', 'Age 0–12', 'Educational'],
        attributeFields: ['Recommended Ages', 'Safety Certification', 'Parent Lounge', 'Café Onsite'],
      },
    },
    {
      id: 'cat_education', slug: 'education', name: 'Education & Languages', icon: 'GraduationCap', color: '#2563EB',
      booking_flow: 'consultation_lead', sort_order: 10,
      schema: {
        ratingDimensions: ['Instructors', 'Curriculum', 'Value'],
        filters: ['Free Trial Class', 'Small Cohort', 'Native Teachers', 'Certification', 'Hybrid Online'],
        attributeFields: ['Accreditation', 'Class Size', 'Languages Taught', 'Age Group'],
      },
    },
    {
      id: 'cat_healthcare', slug: 'healthcare', name: 'Healthcare & Clinics', icon: 'Stethoscope', color: '#059669',
      booking_flow: 'time_slot_appointment', sort_order: 11,
      schema: {
        ratingDimensions: ['Expertise', 'Transparency', 'Facility'],
        filters: ['Direct Insurance Billing', 'Multilingual Doctors', 'Same-Day Results', 'Dental', '24/7 Urgent'],
        attributeFields: ['Medical License', 'Specialties', 'Insurance Partners', 'Wait Time Avg'],
      },
    },
    {
      id: 'cat_pets', slug: 'pets', name: 'Pet Care & Vet', icon: 'PawPrint', color: '#D97706',
      booking_flow: 'time_slot_appointment', sort_order: 12,
      schema: {
        ratingDimensions: ['Care Quality', 'Hygiene', 'Safety'],
        filters: ['24/7 Vet Emergency', 'Live Camera Boarding', 'Cat-Only Zone', 'Organic Grooming'],
        attributeFields: ['Vet License', 'Species Accepted', 'Boarding Suites', 'Pickup Shuttle'],
      },
    },
    {
      id: 'cat_wedding', slug: 'wedding', name: 'Wedding & Events', icon: 'Heart', color: '#EC4899',
      booking_flow: 'consultation_lead', sort_order: 13,
      schema: {
        ratingDimensions: ['Creativity', 'Execution', 'Value'],
        filters: ['Full-Service Planner', 'Outdoor Venue', 'Editorial Photography', 'Bridal Atelier'],
        attributeFields: ['Guest Capacity', 'Lead Time', 'Languages', 'All-Inclusive Packages'],
      },
    },
    {
      id: 'cat_home', slug: 'home', name: 'Home & Repair', icon: 'Wrench', color: '#4F46E5',
      booking_flow: 'home_dispatch', sort_order: 14,
      schema: {
        ratingDimensions: ['Workmanship', 'Punctuality', 'Pricing Clarity'],
        filters: ['Background-Checked', '90-Day Warranty', 'Same-Day Dispatch', 'Eco Products', 'Insured'],
        attributeFields: ['Service Radius', 'Warranty', 'Response Time', 'Licensed Technicians'],
      },
    },
    {
      id: 'cat_auto', slug: 'auto', name: 'Auto & EV Care', icon: 'Car', color: '#334155',
      booking_flow: 'time_slot_appointment', sort_order: 15,
      schema: {
        ratingDimensions: ['Work Quality', 'Honesty', 'Speed'],
        filters: ['EV Certified', 'Ceramic Coating', 'OEM Parts', 'Customer Lounge', 'Pick-up & Drop-off'],
        attributeFields: ['Brands Serviced', 'Diagnostic Bays', 'Warranty', 'Loaner Vehicle'],
      },
    },
    {
      id: 'cat_lifestyle', slug: 'lifestyle', name: 'Coworking & Local Life', icon: 'Briefcase', color: '#0891B2',
      booking_flow: 'time_slot_appointment', sort_order: 16,
      schema: {
        ratingDimensions: ['Workspace/Quality', 'Reliability', 'Value'],
        filters: ['Fiber 1Gbps', 'Meeting Rooms', '24/7 Access', 'Express Laundry', 'Bespoke Tailoring'],
        attributeFields: ['Service Category', 'Turnaround Time', 'Amenities', 'Membership Plans'],
      },
    },
  ];

  const insCat = db.prepare(
    `INSERT OR IGNORE INTO categories (id, slug, name, icon, color, booking_flow, sort_order, schema_config)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const cat of categories) {
    insCat.run(cat.id, cat.slug, cat.name, cat.icon, cat.color, cat.booking_flow, cat.sort_order, JSON.stringify(cat.schema));
  }

  // 5. Users (Consumer, Creators, Merchant Owner — privileged demo accounts ONLY outside production or when ENABLE_DEMO_MODE=true)
  const allowDemo = isDemoAccountsAllowed();
  const demoPw = allowDemo ? hashPassword('Orbis123!') : hashPassword(crypto.randomBytes(32).toString('hex'));
  const users = [
    ['usr_consumer', 'maya@orbis.app', demoPw, 'Maya Lin', '@mayalin', 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=200&q=80', 'Global explorer & wellness enthusiast traveling across Asia and Europe.', 'consumer', 5, 2450, 'Gold Insider', 'en', 'USD', 'city_hcmc', 94.0, 0],
    ['usr_creator1', 'kenji@orbis.app', demoPw, 'Kenji Takahashi', '@kenji_city', 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80', 'LV8 Luminary Reviewer · Architecture, hotels, clinics & neighborhood craft across Tokyo and Seoul.', 'creator', 8, 18420, 'Diamond Luminary', 'ja', 'JPY', 'city_tokyo', 99.0, 1],
    ['usr_creator2', 'linh@orbis.app', demoPw, 'Minh Linh Nguyễn', '@minhlinh.local', 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?auto=format&fit=crop&w=200&q=80', 'LV7 Local Curator in Saigon & Singapore · Spas, pilates, pet care & specialty dining.', 'creator', 7, 11200, 'Platinum Creator', 'vi', 'VND', 'city_hcmc', 97.0, 1],
    ['usr_creator3', 'omar@orbis.app', demoPw, 'Omar Al-Mansoor', '@omar_dubai', 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=200&q=80', 'Luxury resorts, EV detailing, and family parks reviewer in Dubai & London.', 'creator', 6, 7650, 'Platinum Creator', 'ar', 'AED', 'city_dubai', 96.0, 1],
    ['usr_merchant', 'merchant@orbis.app', demoPw, 'Claire Moreau (Orbis Partner)', '@claire_partner', 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=200&q=80', 'Multi-brand hospitality, wellness & local services operator on Orbis Business.', 'merchant', 4, 1800, 'Business Partner', 'en', 'USD', 'city_hcmc', 98.0, 0],
  ];
  if (allowDemo) {
    users.push(
      ['usr_admin', 'admin@orbis.app', demoPw, 'Alex Rivera (L1 Super Admin)', '@orbis_ceo', 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=200&q=80', 'Level 1 Executive Super Admin — Global Strategy, Architecture & 4-Tier RBAC Governance.', 'super_admin', 8, 99999, 'L1 Executive', 'en', 'USD', 'city_singapore', 100.0, 1],
      ['usr_ops_dir', 'ops@orbis.app', demoPw, 'Elena Rostova (L2 Ops Director)', '@orbis_ops', 'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=200&q=80', 'Level 2 Ops & Finance Director — Settlements, Ads Governance & Ranking Awards.', 'ops_director', 7, 42000, 'L2 Director', 'en', 'USD', 'city_singapore', 100.0, 0],
      ['usr_trust_mgr', 'trust@orbis.app', demoPw, 'Marcus Chen (L3 Trust Manager)', '@orbis_trust', 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=200&q=80', 'Level 3 Trust & Safety Manager — Anti-Fraud Moderation, Merchant KYC & User Safety.', 'trust_manager', 6, 21000, 'L3 Manager', 'en', 'USD', 'city_hcmc', 100.0, 0],
      ['usr_support', 'support@orbis.app', demoPw, 'Lan Phương (L4 Support Staff)', '@orbis_support', 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=200&q=80', 'Level 4 Frontline Support & Moderation Specialist — Dispute Triage & Spam Queue.', 'support_staff', 4, 5200, 'L4 Staff', 'vi', 'VND', 'city_hcmc', 99.0, 0]
    );
  }
  const insUser = db.prepare(
    `INSERT OR IGNORE INTO users
     (id, email, password_hash, name, handle, avatar, bio, role, level, reputation_points, membership_tier, preferred_lang, preferred_currency, preferred_city_id, trust_score, is_verified_creator)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const u of users) insUser.run(...u);

  // Separate real production admin bootstrap via env vars (never hardcoded)
  const bootAdminEmail = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  const bootAdminPw = process.env.BOOTSTRAP_ADMIN_PASSWORD?.trim();
  if (bootAdminEmail && bootAdminPw && bootAdminPw.length >= 12) {
    insUser.run(
      'usr_prod_admin',
      bootAdminEmail,
      hashPassword(bootAdminPw),
      'ORBIS Super Admin',
      '@orbis_admin',
      'https://api.dicebear.com/9.x/initials/svg?seed=ORBIS',
      'Production Super Admin',
      'super_admin',
      8,
      99999,
      'L1 Executive',
      'en',
      'USD',
      'city_singapore',
      100.0,
      1
    );
  }

  // 6. 24 Rich Multi-Vertical Global Businesses (Covering ALL 16 Verticals across ALL 8 Cities!)
  const businesses = [
    // 1. Spa & Wellness (HCMC)
    {
      id: 'biz_sen_spa', slug: 'sen-botanical-sanctuary-spa-hcmc', owner: 'usr_merchant', cat: 'cat_spa', city: 'city_hcmc',
      name: 'Sen Botanical Sanctuary & Thermal Spa', local_name: 'Sen Spa Thảo Dược Quận 1',
      tagline: 'Award-winning herbal hydrotherapy & Vietnamese meridian massage',
      description: 'An architectural urban sanctuary in District 1 combining organic Vietnamese botanicals, warm basalt therapy, private cedar steam suites, and certified meridian therapists.',
      lang: 'en', address: '42 Dong Khoi, Ben Nghe, District 1, Ho Chi Minh City', district: 'District 1',
      lat: 10.7765, lng: 106.7032, phone: '+84 28 3822 9901', website: 'https://sensanctuary.example.com',
      price_tier: 3, avg_spend: 48,
      cover: 'https://images.unsplash.com/photo-1540555700478-4be289fbecef?auto=format&fit=crop&w=1000&q=80',
      gallery: [
        'https://images.unsplash.com/photo-1540555700478-4be289fbecef?auto=format&fit=crop&w=1000&q=80',
        'https://images.unsplash.com/photo-1544161515-4ab6ce6db874?auto=format&fit=crop&w=1000&q=80',
      ],
      tags: ['Private Suite', 'Organic Oils', 'Thermal Bath', 'Couples Room'],
      attrs: { 'Therapist Certification': 'CIDESCO & Traditional Medicine Certified', 'Hydrotherapy': 'Cedar Steam + Herbal Plunge', 'Signature Ritual': '90-min Saigon Lemongrass & Hot Stone', 'Locker & Shower': 'Private En-suite Rain Showers' },
      badges: ['Orbis Must-Visit 2026', 'Top Wellness HCMC'],
      rating: 4.9, review_count: 3, queue: 0, pay_disc: 8,
      services: [
        ['90-Min Meridian Herbal Massage', 'Full-body therapeutic release with organic lemongrass & warm basalt stones', 48, 90],
        ['Couples Thermal Sanctuary Ritual', 'Private herbal bath, body polish & aromatherapy massage for two (120 mins total)', 118, 120],
        ['Express Foot & Shoulder Relief', 'Ideal after city walking or flights', 24, 45],
      ],
      vouchers: [
        ['Weekday 90-Min Signature Spa Voucher', 'Valid Mon–Fri 10:00–17:00 including herbal tea lounge access', 48, 36],
        ['Couples Sanctuary 2-Hour Package', 'Private suite for 2 guests + organic botanical scrub & massage', 118, 89],
      ],
    },
    // 2. Healthcare & Dental (HCMC)
    {
      id: 'biz_lumina_clinic', slug: 'lumina-international-medical-dental-hcmc', owner: 'usr_merchant', cat: 'cat_healthcare', city: 'city_hcmc',
      name: 'Lumina International Medical & Dental', local_name: 'Phòng Khám Quốc Tế Lumina',
      tagline: 'JCI-standard general health checkups, 3D dentistry & multilingual physicians',
      description: 'Modern international clinic offering executive preventive checkups, painless 3D digital dentistry, dermatology, and direct insurance billing for locals and expats in English, Vietnamese, Japanese, and Korean.',
      lang: 'en', address: '88 Nguyen Co Thach, Sala, Thu Duc City, Ho Chi Minh City', district: 'Thu Thiem / Sala',
      lat: 10.7712, lng: 106.7218, phone: '+84 28 3620 4410', website: 'https://luminaclinic.example.com',
      price_tier: 3, avg_spend: 75,
      cover: 'https://images.unsplash.com/photo-1629909613654-28e377c37b09?auto=format&fit=crop&w=1000&q=80',
      gallery: [
        'https://images.unsplash.com/photo-1629909613654-28e377c37b09?auto=format&fit=crop&w=1000&q=80',
        'https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?auto=format&fit=crop&w=1000&q=80',
      ],
      tags: ['Direct Insurance Billing', 'Multilingual Doctors', 'Same-Day Results', 'Dental'],
      attrs: { 'Medical License': 'MOH-VN-08492 / JCI Accredited', 'Specialties': 'General Medicine, 3D Dentistry, Dermatology, Lab', 'Insurance Partners': 'Allianz, Cigna, Bao Viet, Prudential', 'Wait Time Avg': 'Under 8 minutes with appointment' },
      badges: ['Verified Medical Excellence'],
      rating: 4.8, review_count: 2, queue: 1, pay_disc: 5,
      services: [
        ['Comprehensive Annual Health Checkup', 'Full blood panel, ECG, ultrasound & doctor consultation with same-day digital report', 135, 90],
        ['AirFlow Swiss Dental Cleaning & 3D Scan', 'Pain-free biofilm removal plus digital cavity screening', 52, 45],
      ],
      vouchers: [
        ['Executive Preventive Checkup Package', 'Save 27% on full lab diagnostics + bilingual doctor consultation', 135, 99],
      ],
    },
    // 3. Dining & Specialty Coffee (HCMC)
    {
      id: 'biz_saigon_hearth', slug: 'khoi-hearth-contemporary-vietnamese-hcmc', owner: 'usr_merchant', cat: 'cat_dining', city: 'city_hcmc',
      name: 'Khói Hearth — Modern Vietnamese Dining', local_name: 'Nhà Hàng Khói Contemporary',
      tagline: 'Wood-fired seasonal Vietnamese tasting & heritage craft cocktails',
      description: 'Celebrating Mekong Delta harvests and Central Highlands spices over open lychee-wood fire, paired with small-lot Vietnamese specialty coffee and botanical cocktails.',
      lang: 'en', address: '19 Xuan Thuy, Thao Dien, Ho Chi Minh City', district: 'Thao Dien',
      lat: 10.8035, lng: 106.7335, phone: '+84 28 3519 2288', website: 'https://khoihearth.example.com',
      price_tier: 3, avg_spend: 42,
      cover: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1000&q=80',
      gallery: [
        'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1000&q=80',
        'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=1000&q=80',
      ],
      tags: ['Private Dining', 'Vegetarian Friendly', 'Online Queue', 'Specialty Coffee'],
      attrs: { 'Cuisine': 'Contemporary Vietnamese Wood-Fire', 'Signature Dish': 'Smoked Phu Quoc Cobia & Fermented Chili Glaze', 'Dietary Options': 'Full Plant-Based Tasting Available', 'Dress Code': 'Smart Casual' },
      badges: ['Orbis Must-Eat 2026', 'Pinnacle 1-Diamond'],
      rating: 4.85, review_count: 3, queue: 1, pay_disc: 7,
      services: [
        ['7-Course Seasonal Tasting Menu', 'Chef-curated journey across Northern, Central & Southern Vietnam', 62, 120],
        ['Weekend Sharing Feast for 2', 'Wood-fired duck, heirloom herb rolls & Dalat strawberry pavlova', 54, 90],
      ],
      vouchers: [
        ['$50 Dining Cash Voucher (Pay $39)', 'Stackable up to 2 vouchers per table, all menu items included', 50, 39],
      ],
    },
    // 4. Home Services & Repair (HCMC)
    {
      id: 'biz_homecraft_vn', slug: 'homecraft-pro-cleaning-ac-repair-hcmc', owner: 'usr_merchant', cat: 'cat_home', city: 'city_hcmc',
      name: 'HomeCraft Pro — Deep Cleaning & AC Care', local_name: 'HomeCraft Vệ Sinh & Điện Lạnh',
      tagline: 'Background-checked technicians, eco steam sanitization & 90-day repair warranty',
      description: 'On-demand apartment deep cleaning, inverter air-conditioner servicing, plumbing, and electrical diagnostics across Ho Chi Minh City with transparent upfront pricing and GPS arrival tracking.',
      lang: 'en', address: '215 Dien Bien Phu, Binh Thanh, Ho Chi Minh City', district: 'Binh Thanh',
      lat: 10.7991, lng: 106.7105, phone: '+84 28 7300 8811', website: 'https://homecraft.example.com',
      price_tier: 2, avg_spend: 26,
      cover: 'https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=1000&q=80',
      gallery: [
        'https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=1000&q=80',
      ],
      tags: ['Background-Checked', '90-Day Warranty', 'Same-Day Dispatch', 'Eco Products'],
      attrs: { 'Service Radius': 'All HCMC Districts (25 km)', 'Warranty': '90-Day Parts & Labor Guarantee', 'Response Time': 'Same-day dispatch in 2 hours', 'Licensed Technicians': '100% ID-Verified & Insured' },
      badges: ['Top Rated Home Services'],
      rating: 4.8, review_count: 2, queue: 0, pay_disc: 5,
      services: [
        ['Full 2BR Apartment Eco Deep Clean', '2 trained specialists, hospital-grade steam & non-toxic supplies (3 hours)', 32, 180],
        ['Inverter AC Deep Flush & Gas Check', 'High-pressure coil wash, antibacterial mist & pressure test per unit', 16, 60],
      ],
      vouchers: [
        ['2x AC Deep Cleaning Bundle', 'Includes filter sanitization & 90-day leak warranty', 32, 24],
      ],
    },
    // 5. Hotels & Ryokans (Tokyo)
    {
      id: 'biz_kurokawa_tokyo', slug: 'kurokawa-aoyama-ryokan-onsen-tokyo', owner: 'usr_merchant', cat: 'cat_hotels', city: 'city_tokyo',
      name: 'Kurokawa Aoyama — Urban Ryokan & Onsen', local_name: '黒川青山アーバン旅館',
      tagline: 'Tatami serenity, rooftop mineral onsen & kaiseki hospitality in Minami-Aoyama',
      description: 'A quiet 48-suite architectural ryokan tucked behind Omotesando, featuring hinoki cypress baths, curated art library, and panoramic rooftop hot spring open exclusively to guests.',
      lang: 'en', address: '5-7-21 Minami-Aoyama, Minato-ku, Tokyo', district: 'Minami-Aoyama',
      lat: 35.6632, lng: 139.7124, phone: '+81 3 5555 0182', website: 'https://kurokawa-tokyo.example.com',
      price_tier: 4, avg_spend: 340,
      cover: 'https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=1000&q=80',
      gallery: [
        'https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=1000&q=80',
        'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1000&q=80',
      ],
      tags: ['Pool & Spa', 'Free Breakfast', 'Executive Lounge', 'Airport Shuttle'],
      attrs: { 'Star Rating': '5-Star Luxury Ryokan', 'Check-in / Check-out': '15:00 / 12:00', 'Room Types': 'Hinoki Suite, Garden Tatami, Penthouse', 'Sustainability': 'Zero-Plastic & Geothermal Heating' },
      badges: ['Orbis Must-Stay 2026', 'Pinnacle 3-Diamond'],
      rating: 4.95, review_count: 3, queue: 0, pay_disc: 5,
      services: [
        ['Hinoki Corner Suite (1 Night + Kaiseki Breakfast)', '62m² tatami suite with private cypress soaking tub & rooftop onsen', 340, 1440],
        ['Day-Use Onsen & Afternoon Matcha Pass', '3-hour thermal access + seasonal wagashi pairing', 78, 180],
      ],
      vouchers: [
        ['2-Night Autumn Escape Package', 'Includes complimentary airport limo & $100 spa credit', 720, 580],
      ],
    },
    // 6. Dining (Tokyo)
    {
      id: 'biz_ginza_kuro', slug: 'ginza-kuro-omakase-counter-tokyo', owner: 'usr_merchant', cat: 'cat_dining', city: 'city_tokyo',
      name: 'Ginza Kuro — Edomae Omakase Counter', local_name: '銀座 旬鮨 くろ',
      tagline: '10-seat hinoki counter sourcing daily Toyosu dawn auctions',
      description: 'Master Chef Kenjiro blends 40 years of Edomae aging techniques with warm red-vinegar shari. English & Chinese allergen cards provided seamlessly.',
      lang: 'en', address: '6-8-14 Ginza, Chuo-ku, Tokyo', district: 'Ginza',
      lat: 35.6708, lng: 139.7634, phone: '+81 3 6264 9022', website: 'https://ginzakuro.example.com',
      price_tier: 4, avg_spend: 185,
      cover: 'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?auto=format&fit=crop&w=1000&q=80',
      gallery: [
        'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?auto=format&fit=crop&w=1000&q=80',
      ],
      tags: ['Private Dining', 'Online Queue'],
      attrs: { 'Cuisine': 'Edomae Sushi Omakase', 'Signature Dish': '14-Day Aged Otoro & Hokkaido Bafun Uni', 'Dietary Options': 'Pescatarian / Shellfish-free upon request', 'Dress Code': 'No strong perfume' },
      badges: ['Orbis Must-Eat 2026', 'Pinnacle 2-Diamond'],
      rating: 4.9, review_count: 2, queue: 1, pay_disc: 3,
      services: [
        ['Lunch 14-Piece Edomae Omakase', 'Seasonal nigiri flight, tamago & red miso soup', 110, 75],
        ['Dinner Grand 20-Course Omakase', 'Tsumami appetizers, rare nigiri & artisanal sake pairing option', 195, 120],
      ],
      vouchers: [
        ['Priority Lunch Counter Seat + Welcome Sake', 'Guaranteed counter seat with junmai daiginjo pour', 128, 108],
      ],
    },
    // 7. Travel & Experiences (Tokyo)
    {
      id: 'biz_teamlab_tokyo', slug: 'mirai-light-observatory-tokyo', owner: 'usr_merchant', cat: 'cat_travel', city: 'city_tokyo',
      name: 'Mirai Light — Immersive Art Observatory', local_name: 'ミライ光アート美術館',
      tagline: '4,500m² interactive projection universe & bayfront sky deck',
      description: 'Walk barefoot through responsive water-mirror rooms, botanical crystal forests, and 360-degree kinetic light sculptures designed by Tokyo media artists.',
      lang: 'en', address: '6-1-16 Toyosu, Koto-ku, Tokyo', district: 'Toyosu',
      lat: 35.6491, lng: 139.7898, phone: '+81 3 5547 8810', website: 'https://mirailight.example.com',
      price_tier: 2, avg_spend: 32,
      cover: 'https://images.unsplash.com/photo-1518998053901-5348d3961a04?auto=format&fit=crop&w=1000&q=80',
      gallery: [
        'https://images.unsplash.com/photo-1518998053901-5348d3961a04?auto=format&fit=crop&w=1000&q=80',
      ],
      tags: ['Skip-the-Line', 'Multilingual Staff', 'Family Friendly', 'Indoor'],
      attrs: { 'Duration': '2 – 2.5 Hours', 'Best Time': 'Weekday Mornings or Sunset', 'Languages Supported': 'EN, JA, ZH, KO, VI, FR', 'Ticket Policy': 'Instant QR entry, free reschedule 24h prior' },
      badges: ['Orbis Must-Visit 2026', 'Top Tokyo Attraction'],
      rating: 4.85, review_count: 2, queue: 1, pay_disc: 5,
      services: [
        ['Timed-Entry Digital Art Pass', 'Direct QR gate access to all 12 interactive halls', 32, 120],
        ['VIP Sunset Private Access + Tea Room', 'Skip-the-line + glowing matcha tea ceremony', 58, 150],
      ],
      vouchers: [
        ['Family 4-Pack Skip-the-Line Tickets', 'Save 20% for 2 adults + 2 children', 112, 89],
      ],
    },
    // 8. Hair, Nail & Aesthetics (Seoul)
    {
      id: 'biz_cheongdam_atelier', slug: 'atelier-seoul-kbeauty-hair-skin-clinic', owner: 'usr_merchant', cat: 'cat_beauty', city: 'city_seoul',
      name: 'Atelier Cheongdam — K-Beauty & Scalp Lab', local_name: '아뜰리에 청담 헤어 & 두피',
      tagline: 'Celebrity colorists, 15-step Korean head spa & glass-skin aesthetics',
      description: 'Flagship Gangnam salon combining AI scalp microscopy, custom Korean personal color analysis, precision haircuts, and dermatologist-formulated barrier facials.',
      lang: 'en', address: '82 Apgujeong-ro 79-gil, Gangnam-gu, Seoul', district: 'Cheongdam-dong',
      lat: 37.5245, lng: 127.0472, phone: '+82 2 512 8890', website: 'https://ateliercheongdam.example.com',
      price_tier: 3, avg_spend: 92,
      cover: 'https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=1000&q=80',
      gallery: [
        'https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=1000&q=80',
      ],
      tags: ['Master Stylist', 'English Speaking', 'Dermatologist-Led'],
      attrs: { 'Specialties': '15-Step Scalp Detox, Korean Layer Cut, Personal Color', 'Product Lines': 'Aveda Botanical, Kérastase, Dr.Jart Clinical', 'Warranty Days': '14-day complimentary touch-up', 'Patch Test': 'Included for color services' },
      badges: ['Orbis Must-Visit 2026', 'Seoul K-Beauty Icon'],
      rating: 4.9, review_count: 2, queue: 0, pay_disc: 10,
      services: [
        ['15-Step Korean Waterfall Head Spa', 'Microscopic scalp diagnosis, steam mist, lymphatic massage & blowout', 88, 75],
        ['Personal Color Analysis + Signature Haircut', '12-season drape diagnosis with senior director cut & styling', 115, 90],
      ],
      vouchers: [
        ['Head Spa + Glass-Skin Booster Duo', 'Most popular traveler beauty combo with English interpreter', 145, 109],
      ],
    },
    // 9. Shopping & Malls (Singapore)
    {
      id: 'biz_orchard_prism', slug: 'prism-orchard-luxury-lifestyle-galleria-sg', owner: 'usr_merchant', cat: 'cat_shopping', city: 'city_singapore',
      name: 'Prism Orchard — Design & Flagship Galleria', local_name: 'Prism Orchard Singapore',
      tagline: 'Curated Asian designers, instant tax-free lounge & botanical atrium',
      description: 'Eight levels of independent fashion houses, horology boutiques, Japanese lifestyle flagship stores, and an instant GST tax-refund VIP lounge with hands-free hotel bag delivery.',
      lang: 'en', address: '268 Orchard Road, Singapore 238856', district: 'Orchard Road',
      lat: 1.3026, lng: 103.8384, phone: '+65 6732 4400', website: 'https://prismorchard.example.com',
      price_tier: 3, avg_spend: 140,
      cover: 'https://images.unsplash.com/photo-1519567241046-7f570eee3ce6?auto=format&fit=crop&w=1000&q=80',
      gallery: [
        'https://images.unsplash.com/photo-1519567241046-7f570eee3ce6?auto=format&fit=crop&w=1000&q=80',
      ],
      tags: ['Tax-Free Refund', 'VIP Personal Shopper', 'EV Parking', 'Flagship Boutiques'],
      attrs: { 'Store Count': '185 Curated Boutiques', 'Tax-Free Counter': 'Level 1 Instant Digital Refund', 'Parking Capacity': '900 bays + 40 EV Fast Chargers', 'Key Brands': 'Issey Miyake, Aesop, Gentle Monster, Local Designers' },
      badges: ['Orbis Must-Shop 2026'],
      rating: 4.8, review_count: 2, queue: 0, pay_disc: 5,
      services: [
        ['Complimentary 90-Min Personal Stylist Session', 'Private suite wardrobe curation with champagne', 0, 90],
        ['VIP Tourist Pass + Hands-Free Hotel Delivery', 'Lounge access, 10% partner perks & same-day bag drop', 18, 60],
      ],
      vouchers: [
        ['$100 Mall Shopping E-Voucher (Pay $85)', 'Redeemable across 120+ participating fashion & beauty boutiques', 100, 85],
      ],
    },
    // 10. Parks & Kids (Singapore)
    {
      id: 'biz_canopy_kids_sg', slug: 'canopy-wonder-science-play-park-sg', owner: 'usr_merchant', cat: 'cat_family', city: 'city_singapore',
      name: 'Canopy Wonder — Eco Science & Play Park', local_name: 'Canopy Wonder Kids Park',
      tagline: 'Biophilic indoor-outdoor adventure park, robotics lab & parent specialty café',
      description: 'Designed by Nordic play architects for ages 1–12, featuring treetop net mazes, water-physics playstreams, toddler sensory domes, and spotless nursing suites.',
      lang: 'en', address: '78 Airport Boulevard, Jewel Wing, Singapore', district: 'East Coast / Changi',
      lat: 1.3602, lng: 103.9897, phone: '+65 6956 9898', website: 'https://canopywonder.example.com',
      price_tier: 2, avg_spend: 35,
      cover: 'https://images.unsplash.com/photo-1596464716127-f2a82984de30?auto=format&fit=crop&w=1000&q=80',
      gallery: [
        'https://images.unsplash.com/photo-1596464716127-f2a82984de30?auto=format&fit=crop&w=1000&q=80',
      ],
      tags: ['Nursing Room', 'Stroller Accessible', 'Indoor Air-Con', 'Educational'],
      attrs: { 'Recommended Ages': '1 – 12 Years', 'Safety Certification': 'TUV SUD & Soft-Fall Certified', 'Parent Lounge': 'Specialty Coffee & High-Speed Wi-Fi', 'Café Onsite': 'Organic Kids Kitchen' },
      badges: ['Best Family Venue Singapore'],
      rating: 4.85, review_count: 1, queue: 0, pay_disc: 5,
      services: [
        ['All-Day Child + 1 Adult Pass', 'Full access to treetop nets, robotics zone & sensory dome', 34, 240],
      ],
      vouchers: [
        ['Weekend Family Bundle (2 Kids + 2 Adults)', 'Includes grip socks & 2 artisan coffees for parents', 76, 59],
      ],
    },
    // 11. Gym, Yoga & Sports (New York)
    {
      id: 'biz_forma_nyc', slug: 'forma-athletic-club-recovery-soho-nyc', owner: 'usr_merchant', cat: 'cat_fitness', city: 'city_nyc',
      name: 'Forma Athletic Club & Recovery Lab', local_name: 'Forma SoHo NYC',
      tagline: 'Architectural strength studio, reformer pilates, Finnish sauna & cold plunge',
      description: 'A 28,000 sq ft performance club in SoHo offering Olympic lifting bays, infrared yoga, 18-bed reformer pilates, contrast therapy baths, and flexible traveler day passes.',
      lang: 'en', address: '458 Broome Street, SoHo, New York, NY', district: 'SoHo',
      lat: 40.7216, lng: -74.0005, phone: '+1 212 555 0149', website: 'https://formaclub.example.com',
      price_tier: 3, avg_spend: 45,
      cover: 'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=1000&q=80',
      gallery: [
        'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=1000&q=80',
      ],
      tags: ['Day Pass Available', 'Sauna & Cold Plunge', 'Personal Training', '24/7 Access'],
      attrs: { 'Facility Size': '28,000 sq ft across 3 floors', 'Class Schedule': '40+ daily Pilates, HIIT & Breathwork classes', 'Equipment Brand': 'Eleiko, Technogym Artis & Balanced Body', 'Trial Pass': 'Single Day Pass & 5-Pack Available' },
      badges: ['Orbis Must-Visit 2026', 'Top NYC Fitness'],
      rating: 4.9, review_count: 2, queue: 0, pay_disc: 6,
      services: [
        ['Full-Access Day Pass + Contrast Recovery', 'Gym floor, infrared sauna, 4°C cold plunge & towel service', 45, 180],
        ['1-on-1 Strength & Mobility Assessment', '60-min session with CSCS certified coach + DEXA-style body scan', 125, 60],
      ],
      vouchers: [
        ['3-Class Pilates + Recovery Pack', 'Valid 60 days, book any studio slot online', 135, 95],
      ],
    },
    // 12. Pet Care & Vet (New York)
    {
      id: 'biz_barkhaus_nyc', slug: 'barkhaus-veterinary-pet-hotel-nyc', owner: 'usr_merchant', cat: 'cat_pets', city: 'city_nyc',
      name: 'BarkHaus Veterinary & Boutique Pet Hotel', local_name: 'BarkHaus Tribeca',
      tagline: 'AAHA-accredited vet care, cat-only quiet wing, fear-free grooming & live-cam suites',
      description: 'Modern fear-free veterinary hospital and luxury pet hotel in Tribeca with 24/7 urgent triage, Japanese micro-bubble grooming baths, and HD livestream boarding suites.',
      lang: 'en', address: '112 Hudson Street, Tribeca, New York, NY', district: 'Tribeca',
      lat: 40.7195, lng: -74.0089, phone: '+1 212 555 0198', website: 'https://barkhaus.example.com',
      price_tier: 3, avg_spend: 85,
      cover: 'https://images.unsplash.com/photo-1548199973-03cce0bbc87b?auto=format&fit=crop&w=1000&q=80',
      gallery: [
        'https://images.unsplash.com/photo-1548199973-03cce0bbc87b?auto=format&fit=crop&w=1000&q=80',
      ],
      tags: ['24/7 Vet Emergency', 'Live Camera Boarding', 'Cat-Only Zone', 'Organic Grooming'],
      attrs: { 'Vet License': 'NY-AAHA-99412 Accredited', 'Species Accepted': 'Dogs, Cats & Small Companions', 'Boarding Suites': 'Soundproof glass suites with 24/7 HD cam', 'Pickup Shuttle': 'Climate-controlled Manhattan van' },
      badges: ['Verified Pet Care Leader'],
      rating: 4.9, review_count: 2, queue: 0, pay_disc: 5,
      services: [
        ['Comprehensive Wellness Exam + Vaccines', 'Fear-free vet checkup with digital health passport', 95, 45],
        ['Micro-Bubble Organic Spa & Full Groom', 'Hypoallergenic coat wash, blueberry facial & scissor trim', 85, 90],
      ],
      vouchers: [
        ['First-Visit Grooming + Nail Care Pass', 'Includes report card & organic treat bag', 85, 64],
      ],
    },
    // 13. Auto & EV Care (Dubai)
    {
      id: 'biz_apex_ev_dubai', slug: 'apex-motorsport-ev-detailing-dubai', owner: 'usr_merchant', cat: 'cat_auto', city: 'city_dubai',
      name: 'Apex Motorsport & EV Detailing Lab', local_name: 'أبيكس للعناية بالسيارات الكهربائية',
      tagline: 'Ceramic PPF armor, high-voltage EV diagnostics & climate-controlled lounge',
      description: 'Dubai’s premier certified EV and luxury vehicle care center in Al Quoz offering XPEL stealth PPF, 9H ceramic protection, wheel alignment, and complimentary valet pickup.',
      lang: 'en', address: 'Street 6A, Al Quoz Industrial 3, Dubai, UAE', district: 'Al Quoz',
      lat: 25.1462, lng: 55.2255, phone: '+971 4 338 9920', website: 'https://apexev.example.com',
      price_tier: 3, avg_spend: 165,
      cover: 'https://images.unsplash.com/photo-1607860108855-64acf2078ed9?auto=format&fit=crop&w=1000&q=80',
      gallery: [
        'https://images.unsplash.com/photo-1607860108855-64acf2078ed9?auto=format&fit=crop&w=1000&q=80',
      ],
      tags: ['EV Certified', 'Ceramic Coating', 'OEM Parts', 'Customer Lounge', 'Pick-up & Drop-off'],
      attrs: { 'Brands Serviced': 'Porsche, Tesla, Lucid, Mercedes, BMW, Rivian', 'Diagnostic Bays': '12 Dust-Free Climate Bays', 'Warranty': '5-Year Ceramic & 10-Year PPF Warranty', 'Loaner Vehicle': 'Complimentary EV shuttle' },
      badges: ['Top Auto Lab Dubai'],
      rating: 4.85, review_count: 2, queue: 0, pay_disc: 5,
      services: [
        ['Concours Detailing + Interior Ozone Sanitization', '3-stage paint decontamination, leather conditioning & UV shield', 165, 180],
        ['EV Battery Health & Brake Diagnostics', 'Full thermal imaging, suspension check & firmware audit', 110, 90],
      ],
      vouchers: [
        ['Executive Detailing + Windshield Hydro-Shield', 'Includes free Dubai valet pick-up and return', 190, 145],
      ],
    },
    // 14. Hotels & Resorts (Dubai)
    {
      id: 'biz_al_noor_dubai', slug: 'al-noor-marina-sky-pavilion-dubai', owner: 'usr_merchant', cat: 'cat_hotels', city: 'city_dubai',
      name: 'Al Noor Marina & Sky Pavilion', local_name: 'فندق النور مارينا دبي',
      tagline: 'Infinity sky-pool overlooking Palm Jumeirah, private beach & Arabic hammam',
      description: 'Contemporary Arabian hospitality combining sea-view suites, private white-sand cove, panoramic 54th-floor infinity pool, and Michelin-trained culinary lounges.',
      lang: 'ar', address: 'King Salman Bin Abdulaziz Al Saud St, Dubai Marina, UAE', district: 'Dubai Marina',
      lat: 25.0805, lng: 55.1403, phone: '+971 4 445 7700', website: 'https://alnoor.example.com',
      price_tier: 4, avg_spend: 390,
      cover: 'https://images.unsplash.com/photo-1582719508461-905c673771fd?auto=format&fit=crop&w=1000&q=80',
      gallery: [
        'https://images.unsplash.com/photo-1582719508461-905c673771fd?auto=format&fit=crop&w=1000&q=80',
      ],
      tags: ['Pool & Spa', 'Free Breakfast', 'Airport Shuttle', 'Executive Lounge'],
      attrs: { 'Star Rating': '5-Star Ultra Luxury', 'Check-in / Check-out': '15:00 / 13:00', 'Room Types': 'Marina Suite, Royal Terrace, Beach Villa', 'Sustainability': 'Solar-powered desalination & zero single-use plastic' },
      badges: ['Orbis Must-Stay 2026', 'Pinnacle 3-Diamond'],
      rating: 4.9, review_count: 2, queue: 0, pay_disc: 5,
      services: [
        ['Skyline Sea-View Suite (1 Night + Breakfast)', '75m² suite with private balcony & infinity pool access', 390, 1440],
      ],
      vouchers: [
        ['Sky-Pool Daycation + Hammam Credit', 'Full beach & infinity pool pass + $60 F&B credit', 130, 99],
      ],
    },
    // 15. Wedding & Events (Paris)
    {
      id: 'biz_maison_lumiere_paris', slug: 'maison-lumiere-editorial-wedding-atelier-paris', owner: 'usr_merchant', cat: 'cat_wedding', city: 'city_paris',
      name: 'Maison Lumière — Bridal & Editorial Atelier', local_name: 'Maison Lumière Paris',
      tagline: 'Haute bridal tailoring, Seine editorial photography & château event planning',
      description: 'Full-service Parisian wedding atelier in Le Marais offering bespoke bridal gowns, film & digital editorial shoots, floral scenography, and intimate château receptions.',
      lang: 'fr', address: '28 Rue des Francs-Bourgeois, Le Marais, 75003 Paris', district: 'Le Marais',
      lat: 48.8571, lng: 2.3619, phone: '+33 1 42 78 55 10', website: 'https://maisonlumiere.example.com',
      price_tier: 4, avg_spend: 450,
      cover: 'https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=1000&q=80',
      gallery: [
        'https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=1000&q=80',
      ],
      tags: ['Full-Service Planner', 'Editorial Photography', 'Bridal Atelier', 'Outdoor Venue'],
      attrs: { 'Guest Capacity': '10 – 220 Guests', 'Lead Time': '2 weeks for photo shoots, 3+ months for events', 'Languages': 'FR, EN, ZH, JA, VI, AR', 'All-Inclusive Packages': 'Photography, Hair/Makeup, Floral & Venue' },
      badges: ['Paris Editorial Choice'],
      rating: 4.9, review_count: 2, queue: 0, pay_disc: 5,
      services: [
        ['Golden Hour Paris Editorial Photo Shoot', '3 iconic locations, 80 retouched medium-format photos & styling guide', 450, 180],
        ['Private Bridal Atelier Fitting & Consultation', '90-min couture consultation with champagne', 60, 90],
      ],
      vouchers: [
        ['Couples Paris Portrait Session Voucher', 'Includes hair & makeup touch-up + express 48h gallery delivery', 450, 360],
      ],
    },
    // 16. Education & Languages (London)
    {
      id: 'biz_bloomsbury_academy', slug: 'bloomsbury-global-language-design-academy-london', owner: 'usr_merchant', cat: 'cat_education', city: 'city_london',
      name: 'Bloomsbury Language & Executive Academy', local_name: 'Bloomsbury Academy London',
      tagline: 'British Council accredited language immersion, IELTS & leadership workshops',
      description: 'Boutique Georgian townhouse campus near Russell Square delivering small-cohort English, French, Mandarin, and creative leadership intensives with native faculty.',
      lang: 'en', address: '34 Bedford Square, Bloomsbury, London WC1B 3EG', district: 'Bloomsbury',
      lat: 51.5191, lng: -0.1301, phone: '+44 20 7946 0821', website: 'https://bloomsburyacademy.example.com',
      price_tier: 3, avg_spend: 120,
      cover: 'https://images.unsplash.com/photo-1507842217343-583bb7270b66?auto=format&fit=crop&w=1000&q=80',
      gallery: [
        'https://images.unsplash.com/photo-1507842217343-583bb7270b66?auto=format&fit=crop&w=1000&q=80',
      ],
      tags: ['Free Trial Class', 'Small Cohort', 'Native Teachers', 'Certification', 'Hybrid Online'],
      attrs: { 'Accreditation': 'British Council & EAQUALS Accredited', 'Class Size': 'Max 8 Students per Cohort', 'Languages Taught': 'English, French, Japanese, Mandarin, Spanish', 'Age Group': 'Teens (14+) & Adult Professionals' },
      badges: ['Verified Education Excellence'],
      rating: 4.85, review_count: 1, queue: 0, pay_disc: 5,
      services: [
        ['1-Week Executive Communication Intensive', '15 hours live seminar + 1-on-1 pronunciation coaching', 290, 900],
        ['Diagnostic Placement & Trial Workshop', 'CEFR level assessment + live seminar seat', 0, 60],
      ],
      vouchers: [
        ['4-Session Weekend Language Bootcamp', 'Applicable to Business English, French or Japanese tracks', 160, 119],
      ],
    },
    // 17. Entertainment & Nightlife (Seoul)
    {
      id: 'biz_hongdae_velvet', slug: 'velvet-cinema-escape-lounge-seoul', owner: 'usr_merchant', cat: 'cat_entertainment', city: 'city_seoul',
      name: 'Velvet Cinema & Story Escape Lounge', local_name: '벨벳 시네마 & 방탈출 홍대',
      tagline: 'Boutique Dolby Atmos theatre, theatrical mystery escape rooms & craft vinyl bar',
      description: 'Three-story cultural playground in Hongdae featuring private reclining cinema suites with English subtitles, cinema-grade mystery escape quests, and live acoustic sessions.',
      lang: 'en', address: '142 Yanghwa-ro, Mapo-gu, Seoul', district: 'Hongdae',
      lat: 37.5563, lng: 126.9236, phone: '+82 2 332 7711', website: 'https://velvetseoul.example.com',
      price_tier: 2, avg_spend: 28,
      cover: 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=1000&q=80',
      gallery: [
        'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=1000&q=80',
      ],
      tags: ['IMAX / Dolby', 'Private Rooms', 'Group Friendly', 'Late Night', 'English Subtitles'],
      attrs: { 'Venue Type': 'Private Cinema + Escape Room + Vinyl Lounge', 'Group Capacity': '2 – 12 Guests per Suite', 'Age Policy': 'All ages daytime; 19+ lounge after 22:00', 'Sound System': 'Dolby Atmos 7.1.4' },
      badges: ['Orbis Must-Visit 2026', 'Trending Nightlife Seoul'],
      rating: 4.8, review_count: 1, queue: 1, pay_disc: 8,
      services: [
        ['Theatrical Mystery Escape Quest (Per Player)', '75-min live-actor story room in English or Korean', 28, 75],
        ['Private 4K Dolby Cinema Suite (2 Hours)', 'Reclining lounge for up to 4 guests + craft popcorn', 72, 120],
      ],
      vouchers: [
        ['Group of 4 Escape Room + Drinks Pass', 'Includes 4 quest tickets + 4 signature mocktails/beers', 135, 99],
      ],
    },
    // 18. Coworking & Local Life (London)
    {
      id: 'biz_shoreditch_atelier', slug: 'atelier-works-coworking-tailor-london', owner: 'usr_merchant', cat: 'cat_lifestyle', city: 'city_london',
      name: 'Atelier Works — Architectural Coworking & Studio', local_name: 'Atelier Works Shoreditch',
      tagline: '1Gbps fiber, podcast booths, barista bar & express Savile-grade garment care',
      description: 'Light-filled warehouse workspace in Shoreditch designed for founders, remote travelers, and creative teams, featuring soundproof call pods, boardrooms, and on-site express dry-cleaning.',
      lang: 'en', address: '71 Redchurch Street, Shoreditch, London E2 7DJ', district: 'Shoreditch',
      lat: 51.5245, lng: -0.0752, phone: '+44 20 7946 0551', website: 'https://atelierworks.example.com',
      price_tier: 2, avg_spend: 32,
      cover: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1000&q=80',
      gallery: [
        'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1000&q=80',
      ],
      tags: ['Fiber 1Gbps', 'Meeting Rooms', '24/7 Access', 'Express Laundry'],
      attrs: { 'Service Category': 'Premium Coworking & Concierge', 'Turnaround Time': 'Instant hot-desk / 4h express garment press', 'Amenities': 'Podcast Studio, Dual 4K Monitors, Barista Coffee', 'Membership Plans': 'Day Pass, 10-Day Flex, Monthly Resident' },
      badges: ['Top Remote Workspace'],
      rating: 4.85, review_count: 1, queue: 0, pay_disc: 5,
      services: [
        ['Full-Day Hot Desk + Unlimited Barista Coffee', '1Gbps Wi-Fi, focus pods & printing credits', 32, 480],
        ['4K Podcast & Video Studio (2 Hours)', 'Shure SM7B mics, Sony cinema lighting & sound engineer', 110, 120],
      ],
      vouchers: [
        ['5-Day Global Nomad Pass', 'Use any 5 days within 6 months across London & Paris hubs', 160, 118],
      ],
    },
    // 19. Specialty Cafe & Brunch (Ho Chi Minh City - District 1)
    {
      id: 'biz_saigon_roastery_d1', slug: 'lusine-specialty-roastery-bistro-hcmc', owner: 'usr_merchant', cat: 'cat_dining', city: 'city_hcmc',
      name: "L'Usine Specialty Roastery & Bistro", local_name: "L'Usine Đồng Khởi — Cà phê & Bistro",
      tagline: 'Single-origin Dalat Arabica, French-Saigon brunch & heritage colonial loft',
      description: 'Restored Indochine loft in the heart of District 1 serving small-batch Dalat single-origin espresso, sourdough tartines, and evening natural wines.',
      lang: 'en', address: '19 Lê Thánh Tôn, Bến Nghé, District 1, Ho Chi Minh City', district: 'District 1',
      lat: 10.7798, lng: 106.7042, phone: '+84 28 3822 7188', website: 'https://lusinesaigon.example.com',
      price_tier: 2, avg_spend: 18,
      cover: 'https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=1000&q=80',
      gallery: ['https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=1000&q=80'],
      tags: ['Specialty Coffee', 'All-Day Brunch', 'Wi-Fi', 'Heritage Loft'],
      attrs: { 'Cuisine': 'Specialty Coffee & Saigon-French Bistro', 'Seating': '80 seats · Heritage Balcony & AC Loft', 'Price Range': '$8 – $24', 'Dietary': 'Vegan, Oat Milk, Gluten-Free Bread' },
      badges: ['Orbis Must-Eat 2026'],
      rating: 4.8, review_count: 14, queue: 1, pay_disc: 8,
      services: [
        ['Saigon Heritage Brunch Set for 2', '2 specialty coffees + 2 artisan brunch plates + pastry', 34, 90],
      ],
      vouchers: [
        ['$25 Bistro & Roastery Cash Voucher', 'Valid all day for dine-in food & specialty drinks', 25, 19],
      ],
    },
    // 20. Hair, Nail & Beauty Atelier (Ho Chi Minh City - Thao Dien D2)
    {
      id: 'biz_thao_dien_hair_d2', slug: 'maison-beatrice-hair-nail-atelier-hcmc', owner: 'usr_merchant', cat: 'cat_beauty', city: 'city_hcmc',
      name: 'Maison Béatrice Hair & Nail Atelier', local_name: 'Maison Béatrice — Tạo mẫu Tóc & Nail Thảo Điền',
      tagline: 'French balayage, Japanese gel nail art & organic botanical scalp therapy',
      description: 'Sunlit garden salon in Thảo Điền staffed by Paris- and Tokyo-trained colorists using ammonia-free botanical dyes and hospital-grade sterilization.',
      lang: 'en', address: '28 Xuân Thủy, Thảo Điền, District 2, Ho Chi Minh City', district: 'Thảo Điền',
      lat: 10.8038, lng: 106.7336, phone: '+84 28 3744 6890', website: 'https://maisonbeatrice.example.com',
      price_tier: 3, avg_spend: 55,
      cover: 'https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?auto=format&fit=crop&w=1000&q=80',
      gallery: ['https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?auto=format&fit=crop&w=1000&q=80'],
      tags: ['Balayage', 'Japanese Gel Nail', 'English Speaking', 'Ammonia-Free'],
      attrs: { 'Lead Stylists': 'Senior Colorist & Nail Master', 'Hygiene Standard': 'Autoclave Sterilized Tools', 'Languages': 'Vietnamese, English, French' },
      badges: ['Orbis Must-Visit 2026'],
      rating: 4.9, review_count: 11, queue: 0, pay_disc: 10,
      services: [
        ['Signature Botanical Cut, Blowout & Scalp Spa', '75-min precision cut + organic scalp detox', 48, 75],
        ['Japanese Soft-Gel Manicure + Nail Art', '60-min cuticle care & custom minimal gel', 32, 60],
      ],
      vouchers: [
        ['Balayage + Olaplex Bond Repair Package', 'Full consultation, ammonia-free gloss & treatment', 140, 109],
      ],
    },
    // 21. Reformer Pilates & Fitness (Ho Chi Minh City - Phu My Hung D7)
    {
      id: 'biz_pmh_pilates_d7', slug: 'kora-reformer-pilates-recovery-hcmc', owner: 'usr_merchant', cat: 'cat_fitness', city: 'city_hcmc',
      name: 'Kora Reformer Pilates & Recovery Club', local_name: 'Kora Pilates Phú Mỹ Hưng',
      tagline: 'Merritthew Reformer classes, posture diagnostics & infrared recovery lounge',
      description: 'Boutique movement studio in Phú Mỹ Hưng offering small-group 6-person Reformer Pilates, pre/post-natal mobility, and guided breathwork.',
      lang: 'en', address: '105 Tôn Dật Tiên, Phú Mỹ Hưng, District 7, Ho Chi Minh City', district: 'Phú Mỹ Hưng',
      lat: 10.7285, lng: 106.7161, phone: '+84 28 5412 3399', website: 'https://korapilates.example.com',
      price_tier: 3, avg_spend: 26,
      cover: 'https://images.unsplash.com/photo-1518611012118-696072aa579a?auto=format&fit=crop&w=1000&q=80',
      gallery: ['https://images.unsplash.com/photo-1518611012118-696072aa579a?auto=format&fit=crop&w=1000&q=80'],
      tags: ['Reformer Pilates', 'Small Group', 'Bilingual Coach', 'Free Parking'],
      attrs: { 'Equipment': 'Merrithew V2 Max Reformers', 'Max Class Size': '6 Students', 'Facilities': 'Showers, Grip Socks, Electrolyte Bar' },
      badges: ['Orbis Must-Visit 2026'],
      rating: 4.9, review_count: 9, queue: 0, pay_disc: 6,
      services: [
        ['1-on-1 Posture Scan & Private Reformer Session', '60-min tailored biomechanical assessment', 45, 60],
      ],
      vouchers: [
        ['5-Class Reformer Pilates Flex Pack', 'Valid 60 days across all morning & evening slots', 125, 95],
      ],
    },
    // 22. Veterinary & Pet Grooming (Ho Chi Minh City - Thao Dien D2)
    {
      id: 'biz_paws_saigon_d2', slug: 'saigon-paws-veterinary-grooming-hcmc', owner: 'usr_merchant', cat: 'cat_pets', city: 'city_hcmc',
      name: 'Saigon Paws Veterinary & Grooming Villa', local_name: 'Saigon Paws — Thú Y & Spa Thú Cưng Thảo Điền',
      tagline: 'International vet clinic, pet relocation certificates & stress-free spa',
      description: 'Garden veterinary hospital and grooming villa in Thảo Điền providing bloodwork, dental scaling, microchipping, and fear-free dog/cat grooming.',
      lang: 'en', address: '44 Quốc Hương, Thảo Điền, District 2, Ho Chi Minh City', district: 'Thảo Điền',
      lat: 10.8065, lng: 106.7318, phone: '+84 28 3898 5522', website: 'https://saigonpaws.example.com',
      price_tier: 2, avg_spend: 35,
      cover: 'https://images.unsplash.com/photo-1516734212186-a967f81ad0d7?auto=format&fit=crop&w=1000&q=80',
      gallery: ['https://images.unsplash.com/photo-1516734212186-a967f81ad0d7?auto=format&fit=crop&w=1000&q=80'],
      tags: ['24/7 Vet On-Call', 'Microchip & Travel', 'Fear-Free Grooming', 'Garden Play'],
      attrs: { 'Services': 'General Vet, Vaccines, Export Health Certs, Grooming', 'Emergency': '24/7 On-Call Triage', 'Languages': 'Vietnamese, English' },
      badges: ['Verified Pet Care Leader'],
      rating: 4.8, review_count: 8, queue: 0, pay_disc: 5,
      services: [
        ['Comprehensive Annual Wellness & Vaccine Check', 'Physical exam, blood panel & rabies/5-in-1 booster', 42, 45],
      ],
      vouchers: [
        ['Full Botanical Bath, Trim & Paw Care', 'For dogs or cats up to 15kg with organic shampoo', 32, 24],
      ],
    },
    // 23. EV & Auto Detailing Studio (Ho Chi Minh City - District 7)
    {
      id: 'biz_saigon_ev_care_d7', slug: 'saigon-ev-ceramic-detailing-hcmc', owner: 'usr_merchant', cat: 'cat_auto', city: 'city_hcmc',
      name: 'Saigon EV & Ceramic Detailing Studio', local_name: 'Trung tâm Chăm sóc Xe Điện & Ceramic Sài Gòn',
      tagline: '9H ceramic coating, heat-rejection window film & 120kW fast-charge lounge',
      description: 'Climate-controlled detailing bay in District 7 specializing in VinFast, Tesla, and luxury hybrids with transparent itemized pricing and DC fast charging.',
      lang: 'en', address: '88 Nguyễn Văn Linh, Tân Phong, District 7, Ho Chi Minh City', district: 'District 7',
      lat: 10.7319, lng: 106.7058, phone: '+84 28 5411 9090', website: 'https://saigonevcare.example.com',
      price_tier: 3, avg_spend: 85,
      cover: 'https://images.unsplash.com/photo-1486262715619-67b85e0b08d3?auto=format&fit=crop&w=1000&q=80',
      gallery: ['https://images.unsplash.com/photo-1486262715619-67b85e0b08d3?auto=format&fit=crop&w=1000&q=80'],
      tags: ['EV Certified', '3M Crystalline', 'Warranty 5 Years', 'Waiting Lounge'],
      attrs: { 'Warranty': '5-Year Digital Ceramic Certificate', 'Charging': '2x 120kW DC Fast Chargers On-Site', 'Turnaround': '2h Express / 1-Day Ceramic' },
      badges: ['Orbis Must-Visit 2026'],
      rating: 4.8, review_count: 6, queue: 1, pay_disc: 7,
      services: [
        ['Deep Interior Leather & Ozone Sanitization', 'Steam sanitize, leather conditioning & AC odor removal', 58, 120],
      ],
      vouchers: [
        ['2-Layer 9H Ceramic Coating Package', 'Includes 2-stage paint correction + 5-year warranty', 320, 249],
      ],
    },
    // 24. Artisan Concept Store & Shopping (Ho Chi Minh City - District 1)
    {
      id: 'biz_benthanh_atelier_d1', slug: 'saigon-craft-silk-concept-store-hcmc', owner: 'usr_merchant', cat: 'cat_shopping', city: 'city_hcmc',
      name: 'Sài Gòn Craft & Silk Concept Store', local_name: 'Sài Gòn Craft — Lụa Bảo Lộc & Thủ công Mỹ nghệ',
      tagline: 'Bao Loc heritage silk, contemporary ceramics & curated Vietnamese gifts',
      description: 'Curated design house steps from the Opera House showcasing ethically woven Bảo Lộc silk apparel, Bat Trang studio ceramics, and single-estate Mekong cacao.',
      lang: 'en', address: '65 Đông Du, Bến Nghé, District 1, Ho Chi Minh City', district: 'District 1',
      lat: 10.7764, lng: 106.7049, phone: '+84 28 3824 6123', website: 'https://saigoncraft.example.com',
      price_tier: 3, avg_spend: 65,
      cover: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=1000&q=80',
      gallery: ['https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=1000&q=80'],
      tags: ['Bao Loc Silk', 'Tax-Free', 'Gift Wrapping', 'Local Designers'],
      attrs: { 'Curated Brands': '42 Independent Vietnamese Studios', 'Gift Service': 'Complimentary Lacquer Gift Box & Hotel Delivery' },
      badges: ['Orbis Must-Shop 2026'],
      rating: 4.9, review_count: 10, queue: 0, pay_disc: 10,
      services: [
        ['Private Silk Tailoring & Fitting Consultation', '45-min custom measurements with 48h hotel delivery', 0, 45],
      ],
      vouchers: [
        ['$80 Artisan Gift & Silk Shopping Card', 'Valid across all silk apparel, ceramics & gift boxes', 80, 64],
      ],
    },
  ];

  const insBiz = db.prepare(
    `INSERT OR IGNORE INTO businesses
     (id, slug, owner_id, category_id, city_id, name, local_name, tagline, description, description_lang, address, district, lat, lng, phone, website, opening_hours, price_tier, avg_spend_usd, cover_image, gallery, tags, vertical_attributes, ranking_badges, rating, review_count, trust_index, verification_status, is_open_now, supports_queue, supports_instant_pay, instant_pay_discount_pct)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'verified', 1, ?, 1, ?)`
  );
  const insBranch = db.prepare(
    `INSERT OR IGNORE INTO business_branches (id, business_id, branch_name, address, district, lat, lng, phone, opening_hours, is_primary)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insService = db.prepare(
    `INSERT OR IGNORE INTO business_services (id, business_id, name, description, price_usd, duration_min, is_featured)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  const insVoucher = db.prepare(
    `INSERT OR IGNORE INTO vouchers (id, business_id, title, description, original_price_usd, sale_price_usd, stock, sold_count)
     VALUES (?, ?, ?, ?, ?, ?, 200, ?)`
  );

  for (const b of businesses) {
    insBiz.run(
      b.id, b.slug, b.owner, b.cat, b.city, b.name, b.local_name, b.tagline, b.description, b.lang,
      b.address, b.district, b.lat, b.lng, b.phone, b.website,
      JSON.stringify({ mon_fri: '09:00 - 22:00', sat_sun: '09:00 - 23:00' }),
      b.price_tier, b.avg_spend, b.cover, JSON.stringify(b.gallery), JSON.stringify(b.tags),
      JSON.stringify(b.attrs), JSON.stringify(b.badges), b.rating, b.review_count,
      Number(Math.min(99.2, Math.max(94.8, 95.0 + (b.rating - 4.5) * 7.4)).toFixed(1)),
      b.queue, b.pay_disc
    );
    insBranch.run(`br_${b.id}_1`, b.id, `${b.district} Flagship`, b.address, b.district, b.lat, b.lng, b.phone, '09:00 - 22:00', 1);
    insBranch.run(`br_${b.id}_2`, b.id, `${b.district} Central Annex`, `Annex Tower, ${b.district}`, b.district, b.lat + 0.008, b.lng + 0.007, b.phone, '10:00 - 21:00', 0);

    b.services.forEach((s, idx) => {
      insService.run(`srv_${b.id}_${idx + 1}`, b.id, s[0], s[1], s[2], s[3], idx === 0 ? 1 : 0);
    });
    db.prepare(
      `UPDATE business_services
       SET description = 'Private herbal bath, body polish & aromatherapy massage for two (120 mins total)'
       WHERE name = 'Couples Thermal Sanctuary Ritual' AND description LIKE '%75-min%'`
    ).run();
    b.vouchers.forEach((v, idx) => {
      insVoucher.run(`vch_${b.id}_${idx + 1}`, b.id, v[0], v[1], v[2], v[3], 45 + idx * 32);
    });
  }

  // 7. Authentic Multi-Language Reviews (English, Vietnamese, Japanese, Chinese, Arabic, French, Korean)
  const reviews = [
    ['rev_1', 'biz_sen_spa', 'usr_creator2', 5.0, { Technique: 5, Hygiene: 5, Ambiance: 5 }, 'Không gian cực kỳ yên tĩnh giữa trung tâm Quận 1. Kỹ thuật viên ấn huyệt rất chắc tay, tinh dầu sả hữu cơ thơm dễ chịu và phòng xông hơi gỗ tuyết tùng sạch sẽ tuyệt đối. Đáng tiền từng phút!', 'vi', 48, ['Private Suite', 'Organic Oils'], 1, 24, 2, 'approved', 'Cảm ơn Minh Linh rất nhiều! Rất mong được đón bạn quay lại trải nghiệm liệu trình mới tháng này.'],
    ['rev_2', 'biz_sen_spa', 'usr_creator1', 4.9, { Technique: 5, Hygiene: 5, Ambiance: 4.8 }, 'ホーチミン出張の疲れが一気に吹き飛びました。清潔感が高く、日本語メニューもあって安心。週末は少し混むので事前予約がおすすめです。', 'ja', 52, ['Thermal Bath', 'Clean'], 1, 18, 3, 'approved', null],
    ['rev_3', 'biz_sen_spa', 'usr_consumer', 4.8, { Technique: 4.9, Hygiene: 4.8, Ambiance: 4.7 }, 'Booked the weekday voucher via Orbis and redeemed smoothly via QR. Spotless private rain shower and deeply relaxing hot-stone ritual. Slightly busy around 6pm.', 'en', 36, ['Worth It', 'Relaxing'], 1, 11, 0, 'approved', null],
    ['rev_4', 'biz_lumina_clinic', 'usr_creator2', 4.9, { Expertise: 5, Transparency: 4.9, Facility: 4.9 }, 'Khám tổng quát và lấy cao răng AirFlow không hề đau. Bác sĩ giải thích kết quả xét nghiệm rất chi tiết, bảo lãnh viện phí trực tiếp nhanh gọn chỉ 10 phút.', 'vi', 99, ['Transparent Pricing', 'Multilingual'], 1, 16, 1, 'approved', 'Thank you for trusting Lumina! Your digital health record is always accessible on your portal.'],
    ['rev_5', 'biz_lumina_clinic', 'usr_consumer', 4.7, { Expertise: 4.8, Transparency: 4.7, Facility: 4.8 }, 'Super clean international medical standard. Zero waiting time with my Orbis appointment slot and English-speaking dentist explained every scan clearly.', 'en', 52, ['Fast', 'Professional'], 1, 9, 0, 'approved', null],
    ['rev_6', 'biz_saigon_hearth', 'usr_creator2', 4.9, { Taste: 5, Ambiance: 4.9, Service: 4.8 }, 'Món cá bớp Phú Quốc nướng củi vải xuất sắc, hương vị Việt Nam đương đại tinh tế mà vẫn rất gần gũi. Nên lấy số xếp hàng online trên Orbis trước 30 phút cuối tuần.', 'vi', 45, ['Wood-Fired', 'Date Night'], 1, 31, 0, 'approved', null],
    ['rev_7', 'biz_saigon_hearth', 'usr_creator1', 4.8, { Taste: 4.9, Ambiance: 4.8, Service: 4.7 }, '非常惊艳的现代越南料理！环境优雅，服务专业，炭烤风味非常有层次感，性价比很高。', 'zh', 50, ['Must-Eat', 'Great Service'], 1, 19, 0, 'approved', null],
    ['rev_8', 'biz_saigon_hearth', 'usr_consumer', 4.8, { Taste: 4.8, Ambiance: 4.9, Service: 4.7 }, 'Warm lighting, attentive staff, and creative plant-based tasting option. Paid via Orbis Instant Pay and saved 7% automatically.', 'en', 40, ['Vegetarian Friendly'], 1, 8, 0, 'approved', null],
    ['rev_9', 'biz_homecraft_vn', 'usr_consumer', 4.8, { Workmanship: 4.9, Punctuality: 4.8, 'Pricing Clarity': 4.8 }, 'Booked same-day AC deep clean + apartment sanitization. Two uniformed technicians arrived on time, covered furniture cleanly, and gave a 90-day warranty card.', 'en', 24, ['Punctual', 'Clean'], 1, 14, 0, 'approved', null],
    ['rev_10', 'biz_homecraft_vn', 'usr_creator2', 4.8, { Workmanship: 4.8, Punctuality: 4.7, 'Pricing Clarity': 4.9 }, 'Giá minh bạch ngay từ lúc đặt trên app, không phát sinh chi phí ẩn. Máy lạnh mát sâu và hết mùi ẩm hoàn toàn.', 'vi', 28, ['Honest Pricing'], 1, 7, 0, 'approved', null],
    ['rev_11', 'biz_kurokawa_tokyo', 'usr_creator1', 5.0, { Cleanliness: 5, Location: 5, Comfort: 5 }, '青山とは思えない静寂と檜風呂の香りに癒されました。朝食の懐石も季節感があり完璧。外国人ゲストにも英語対応が自然で素晴らしいです。', 'ja', 340, ['Onsen', 'Serene'], 1, 42, 0, 'approved', 'Thank you Kenji-san! It was an honor hosting you at Kurokawa Aoyama.'],
    ['rev_12', 'biz_kurokawa_tokyo', 'usr_creator3', 4.9, { Cleanliness: 5, Location: 4.9, Comfort: 4.9 }, 'إقامة استثنائية في قلب طوكيو! الأونسن على السطح رائع جداً والغرف نظيفة بتصميم ياباني فاخر وهادئ.', 'ar', 350, ['Luxury', 'Rooftop Onsen'], 1, 21, 0, 'approved', null],
    ['rev_13', 'biz_kurokawa_tokyo', 'usr_consumer', 4.95, { Cleanliness: 5, Location: 4.9, Comfort: 5 }, 'Hands down the finest boutique stay in Tokyo. Worth every dollar—spotless tatami suites and magical midnight hot-spring soak.', 'en', 340, ['Must-Stay'], 1, 15, 0, 'approved', null],
    ['rev_14', 'biz_ginza_kuro', 'usr_creator1', 4.9, { Taste: 5, Ambiance: 4.9, Service: 4.9 }, '14日間熟成の大トロが口の中でとろけます。赤酢のシャリとのバランスが絶妙。', 'ja', 190, ['Omakase', 'Master Chef'], 1, 29, 0, 'approved', null],
    ['rev_15', 'biz_ginza_kuro', 'usr_consumer', 4.9, { Taste: 5, Ambiance: 4.8, Service: 4.9 }, 'Intimate 10-seat hinoki counter with warm hospitality even for international guests. Reserve 2 weeks ahead.', 'en', 180, ['Pinnacle Guide'], 1, 12, 0, 'approved', null],
    ['rev_16', 'biz_teamlab_tokyo', 'usr_creator2', 4.9, { Experience: 5, Value: 4.8, Accessibility: 4.8 }, 'Trải nghiệm nghệ thuật ánh sáng ngoạn mục, mua vé QR trên Orbis vào thẳng không cần xếp hàng dài.', 'vi', 32, ['Skip-the-Line', 'Photogenic'], 1, 22, 0, 'approved', null],
    ['rev_17', 'biz_cheongdam_atelier', 'usr_creator1', 4.9, { Skill: 5, Hygiene: 4.9, Consultation: 4.9 }, '청담 최고의 두피 케어! 15단계 스파 후 머릿결이 완전히 달라졌고 영어 상담도 친절해요.', 'ko', 90, ['Head Spa', 'English Speaking'], 1, 25, 0, 'approved', null],
    ['rev_18', 'biz_orchard_prism', 'usr_consumer', 4.8, { Selection: 4.9, Layout: 4.8, Value: 4.7 }, 'Love the independent Asian designer floor and instant GST refund lounge. Used the $100 Orbis shopping voucher effortlessly.', 'en', 140, ['Tax-Free', 'Curated'], 1, 13, 0, 'approved', null],
    ['rev_19', 'biz_forma_nyc', 'usr_consumer', 4.9, { Equipment: 5, Coaches: 4.9, Cleanliness: 4.9 }, 'Best traveler gym day pass in Manhattan. Eleiko racks, spotless locker rooms, and the cold plunge + Finnish sauna circuit is elite.', 'en', 45, ['Cold Plunge', 'Spotless'], 1, 17, 0, 'approved', null],
    ['rev_20', 'biz_barkhaus_nyc', 'usr_consumer', 4.9, { 'Care Quality': 5, Hygiene: 4.9, Safety: 4.9 }, 'Our Shiba Inu actually gets excited walking in! Watching the live suite camera while away gave us total peace of mind.', 'en', 85, ['Live Cam', 'Fear-Free'], 1, 19, 0, 'approved', null],
    ['rev_21', 'biz_apex_ev_dubai', 'usr_creator3', 4.9, { 'Work Quality': 5, Honesty: 4.8, Speed: 4.8 }, 'أفضل مركز للعناية بالسيارات الكهربائية في دبي. تركيب حماية السيراميك دقيق جداً والخدمة احترافية وشفافة في الأسعار.', 'ar', 165, ['EV Certified', 'Transparent'], 1, 14, 0, 'approved', null],
    ['rev_22', 'biz_al_noor_dubai', 'usr_creator3', 4.9, { Cleanliness: 5, Location: 4.9, Comfort: 4.9 }, 'إطلالة ساحرة على نخلة جميرا ومسبح لا متناهي مذهل. خدمة الضيافة العربية في أعلى مستوى.', 'ar', 390, ['Infinity Pool', 'Luxury'], 1, 20, 0, 'approved', null],
    ['rev_23', 'biz_maison_lumiere_paris', 'usr_consumer', 4.9, { Creativity: 5, Execution: 4.9, Value: 4.8 }, 'Un shooting absolument magique au lever du soleil près de la Seine. Équipe bienveillante, photos dignes d’un magazine.', 'fr', 360, ['Editorial', 'Artisan'], 1, 16, 0, 'approved', null],
    ['rev_24', 'biz_saigon_roastery_d1', 'usr_creator2', 4.9, { Taste: 5, Ambiance: 4.9, Service: 4.8 }, 'Cà phê Arabica Đà Lạt rang mộc rất thơm, không gian gác Pháp cổ ngay Đồng Khởi cực kỳ yên tĩnh để làm việc hoặc brunch cuối tuần.', 'vi', 18, ['Specialty Coffee', 'Heritage Loft'], 1, 12, 0, 'approved', null],
    ['rev_25', 'biz_saigon_roastery_d1', 'usr_consumer', 4.7, { Taste: 4.8, Ambiance: 4.8, Service: 4.6 }, 'Great sourdough tartines and fast Wi-Fi. Redeemed the $25 Orbis bistro voucher smoothly.', 'en', 19, ['Brunch', 'Wi-Fi'], 1, 6, 0, 'approved', null],
    ['rev_26', 'biz_thao_dien_hair_d2', 'usr_creator2', 4.9, { Skill: 5, Hygiene: 4.9, Consultation: 4.9 }, 'Nhuộm balayage thảo mộc không amoniac nên tóc vẫn mềm mượt, thợ tư vấn màu cực kỳ có gu.', 'vi', 55, ['Balayage', 'Organic'], 1, 9, 0, 'approved', null],
    ['rev_27', 'biz_pmh_pilates_d7', 'usr_creator2', 4.9, { Equipment: 5, Coaches: 4.9, Cleanliness: 4.9 }, 'Phòng tập Reformer tối đa 6 học viên nên HLV chỉnh dáng rất kỹ, máy mới và có phòng xông phục hồi.', 'vi', 26, ['Reformer Pilates', 'Small Group'], 1, 8, 0, 'approved', null],
    ['rev_28', 'biz_paws_saigon_d2', 'usr_consumer', 4.8, { 'Care Quality': 4.9, Hygiene: 4.8, Safety: 4.8 }, 'Bác sĩ thú y tận tâm, làm hồ sơ xuất cảnh cho cún nhanh gọn và khu spa rất sạch sẽ.', 'vi', 35, ['Vet Clinic', 'Fear-Free'], 1, 7, 0, 'approved', null],
    ['rev_29', 'biz_saigon_ev_care_d7', 'usr_consumer', 4.8, { 'Work Quality': 4.9, Honesty: 4.8, Speed: 4.8 }, 'Phủ ceramic 2 lớp rất bóng, có trạm sạc nhanh 120kW ngay tại xưởng và báo giá rõ từng hạng mục.', 'vi', 85, ['EV Certified', 'Transparent'], 1, 5, 0, 'approved', null],
    ['rev_30', 'biz_benthanh_atelier_d1', 'usr_creator2', 4.9, { Selection: 5, Layout: 4.9, Value: 4.8 }, 'Lụa Bảo Lộc dệt tinh xảo, hộp quà sơn mài sang trọng — rất hợp mua làm quà tặng đối tác nước ngoài.', 'vi', 65, ['Bao Loc Silk', 'Gift Wrapping'], 1, 11, 0, 'approved', null],
    ['rev_31', 'biz_canopy_kids_sg', 'usr_consumer', 4.8, { Safety: 4.9, Fun: 4.8, Cleanliness: 4.8 }, 'Clean indoor science play park with soft-fall flooring and super attentive staff. Great family morning in Sentosa.', 'en', 28, ['Family Friendly', 'Safe'], 1, 9, 0, 'approved', null],
    ['rev_32', 'biz_bloomsbury_academy', 'usr_consumer', 4.8, { Instruction: 4.9, Materials: 4.8, Value: 4.7 }, 'Small executive cohort with practical business English coaching right near Russell Square.', 'en', 120, ['Executive', 'Small Cohort'], 1, 7, 0, 'approved', null],
    ['rev_33', 'biz_hongdae_velvet', 'usr_creator1', 4.8, { Sound: 4.9, Comfort: 4.8, Selection: 4.8 }, 'Private Dolby Atmos screening lounge with craft mocktails and zero crowd noise right in Hongdae.', 'en', 36, ['Private Cinema', 'Dolby Atmos'], 1, 8, 0, 'approved', null],
    ['rev_34', 'biz_shoreditch_atelier', 'usr_consumer', 4.8, { Craftsmanship: 4.9, Workspace: 4.8, Coffee: 4.7 }, 'Quiet Shoreditch studio loft with attentive bespoke fitting and specialty pour-over coffee onsite.', 'en', 180, ['Bespoke', 'Quiet Workspace'], 1, 6, 0, 'approved', null],
    // Also add 1 flagged suspicious review so Admin Moderation Queue works immediately!
    ['rev_flagged_1', 'biz_saigon_hearth', 'usr_consumer', 5.0, { Taste: 5, Ambiance: 5, Service: 5 }, 'GUARANTEED #1 BEST DEAL DM FOR PROMO http://spam-promo.example.com whatsapp me +84999111222 free voucher click!!!', 'en', 10, [], 0, 0, 86, 'flagged', null],
  ];

  const insRev = db.prepare(
    `INSERT OR IGNORE INTO reviews
     (id, business_id, user_id, overall_rating, dimension_scores, content, detected_lang, spend_usd, tags, is_verified_visit, helpful_count, fraud_score, fraud_reasons, moderation_status, merchant_reply)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const r of reviews as Array<[string, string, string, number, Record<string, number>, string, string, number, string[], number, number, number, string, string | null]>) {
    const reasons = r[11] === 86
      ? JSON.stringify(['Contains external URL or off-platform link', 'Contains phone number or direct solicitation contact', 'Matches known promotional spam or review-farm keywords'])
      : JSON.stringify([]);
    insRev.run(
      r[0], r[1], r[2], r[3], JSON.stringify(r[4]), r[5], r[6], r[7], JSON.stringify(r[8]),
      r[9], r[10], r[11], reasons, r[12], r[13]
    );
  }
  db.exec(`UPDATE businesses SET review_count = (SELECT COUNT(*) FROM reviews WHERE business_id = businesses.id AND moderation_status = 'approved')`);

  // 8. "Ask Everyone" (问大家) Community Q&A
  const questions = [
    ['q_1', 'biz_sen_spa', 'usr_consumer', 'Do they have English-speaking therapists and private showers for couples?', 'en'],
    ['q_2', 'biz_lumina_clinic', 'usr_creator1', 'Can international travelers claim Allianz or Cigna travel insurance directly here?', 'en'],
    ['q_3', 'biz_kurokawa_tokyo', 'usr_creator2', 'Khách có hình xăm nhỏ có sử dụng được suối nước nóng onsen không ạ?', 'vi'],
  ];
  const insQ = db.prepare(
    'INSERT OR IGNORE INTO business_questions (id, business_id, user_id, question, detected_lang) VALUES (?, ?, ?, ?, ?)'
  );
  for (const q of questions) insQ.run(...q);

  const answers = [
    ['ans_1', 'q_1', 'usr_creator2', 'Yes! All receptionists and senior therapists speak English well, and the Couples Sanctuary Suite has its own cedar steam room and private rain showers.', 1],
    ['ans_2', 'q_2', 'usr_consumer', 'Yes, they handle direct billing with Allianz, Cigna, and Bupa—just bring your passport and policy card 10 minutes early.', 1],
    ['ans_3', 'q_3', 'usr_creator1', 'Có bạn nhé! Khách sạn phát miếng dán che hình xăm miễn phí cho onsen chung, hoặc bạn có thể đặt phòng Hinoki Suite có bồn ngâm riêng trong phòng.', 1],
  ];
  const insA = db.prepare(
    'INSERT OR IGNORE INTO business_answers (id, question_id, user_id, answer, is_verified_visitor) VALUES (?, ?, ?, ?, ?)'
  );
  for (const a of answers) insA.run(...a);

  // 9. Community Posts / Moments (笔记 / 种草)
  const posts = [
    [
      'post_1', 'usr_creator2', 'biz_sen_spa', 'city_hcmc',
      'My Ultimate Self-Care Sunday in Saigon: Herbal Spa + Wood-Fire Dinner',
      'Skipped the tourist crowds this weekend and combined a 90-minute meridian ritual at Sen Botanical Sanctuary with evening wood-fired dining at Khói Hearth. Used Orbis vouchers and saved over $35 while getting instant verified bookings!',
      'photo',
      JSON.stringify([
        'https://images.unsplash.com/photo-1540555700478-4be289fbecef?auto=format&fit=crop&w=1000&q=80',
        'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1000&q=80',
      ]),
      JSON.stringify(['#SaigonWellness', '#SelfCareSunday', '#VerifiedLocal']),
      JSON.stringify([
        { time: '14:00', place: 'Sen Botanical Sanctuary', note: '90-min hot stone + cedar steam' },
        { time: '17:30', place: 'Specialty Coffee Walk in District 1', note: 'Golden hour stroll' },
        { time: '19:00', place: 'Khói Hearth', note: '7-course modern Vietnamese dinner' },
      ]),
      142, 68, 19, 3420, 0,
    ],
    [
      'post_2', 'usr_creator1', 'biz_kurokawa_tokyo', 'city_tokyo',
      '48 Hours of Design & Calm in Tokyo: Ryokan Onsen, Light Art & Omakase',
      'Here is my zero-stress Tokyo itinerary for travelers who appreciate craftsmanship: check into Kurokawa Aoyama for rooftop mineral soaking, catch the morning slot at Mirai Light Observatory, and end at Ginza Kuro counter.',
      'photo',
      JSON.stringify([
        'https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=1000&q=80',
        'https://images.unsplash.com/photo-1518998053901-5348d3961a04?auto=format&fit=crop&w=1000&q=80',
      ]),
      JSON.stringify(['#TokyoGuide', '#Architecture', '#PinnacleStay']),
      JSON.stringify([
        { time: 'Day 1 · 15:00', place: 'Kurokawa Aoyama', note: 'Hinoki bath & sunset matcha' },
        { time: 'Day 2 · 10:00', place: 'Mirai Light Observatory', note: 'Skip-the-line QR pass' },
        { time: 'Day 2 · 19:30', place: 'Ginza Kuro', note: 'Edomae counter omakase' },
      ]),
      289, 194, 34, 8150, 0,
    ],
    [
      'post_3', 'usr_creator3', 'biz_apex_ev_dubai', 'city_dubai',
      'Inside Dubai’s Cleanest EV Detailing Lab + Marina Sky-Pool Daycation',
      'Dropped off my EV at Apex Motorsport in Al Quoz for full ceramic coating & battery health diagnostics while spending the afternoon at Al Noor Marina infinity sky-pool. Transparent pricing and zero upselling.',
      'photo',
      JSON.stringify([
        'https://images.unsplash.com/photo-1607860108855-64acf2078ed9?auto=format&fit=crop&w=1000&q=80',
        'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1000&q=80',
      ]),
      JSON.stringify(['#DubaiLife', '#EVCare', '#LuxuryService']),
      JSON.stringify([]),
      96, 41, 12, 2190, 0,
    ],
    [
      'post_4', 'usr_creator1', 'biz_cheongdam_atelier', 'city_seoul',
      'Is the 15-Step Korean Waterfall Head Spa in Cheongdam Worth the Hype?',
      'Tested the microscopic scalp scan and botanical mist treatment at Atelier Cheongdam—plus they had fluent English consultation and zero pressure to buy extra ampoules. Full before/after breakdown inside.',
      'video',
      JSON.stringify([
        'https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=1000&q=80',
      ]),
      JSON.stringify(['#KBeauty', '#SeoulHeadSpa', '#HonestReview']),
      JSON.stringify([]),
      318, 255, 47, 11400, 1,
    ],
  ];
  const insPost = db.prepare(
    `INSERT OR IGNORE INTO community_posts
     (id, user_id, business_id, city_id, title, content, media_type, media_urls, topics, itinerary_steps, likes_count, saves_count, comments_count, views_count, is_sponsored_disclosure)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const p of posts) insPost.run(...p);

  // 10. Creator Missions & Insider Free Trials (霸王餐 equivalent)
  const missions = [
    ['mis_1', 'Insider Free Trial: 90-Min Herbal Spa Ritual', 'Selected LV3+ reviewers receive a complimentary 90-min meridian massage at Sen Botanical Sanctuary in exchange for an honest, unfiltered photo review within 7 days.', 'free_trial', 500, 'Wellness Pioneer', 'biz_sen_spa', 1, 20, 14],
    ['mis_2', 'Cross-Border Explorer: Review 3 Non-Dining Verticals', 'Help travelers discover trusted healthcare, home services, auto care, or pet care in any city.', 'review', 350, 'Multi-Vertical Pro', null, 0, 500, 182],
    ['mis_3', 'Insider Free Trial: K-Beauty 15-Step Head Spa', 'Experience Atelier Cheongdam’s signature scalp detox for free and share a detailed multi-dimension review.', 'free_trial', 600, 'K-Beauty Insider', 'biz_cheongdam_atelier', 1, 15, 11],
    ['mis_4', 'Hỏi cộng đồng: Giải đáp 5 câu hỏi địa phương', 'Chia sẻ kinh nghiệm thực tế trong mục Hỏi cộng đồng để nhận điểm uy tín lên hạng LV8.', 'qa', 200, 'Local Guide', null, 0, 1000, 340],
  ];
  const insMis = db.prepare(
    `INSERT OR IGNORE INTO creator_missions
     (id, title, description, mission_type, reward_points, reward_badge, business_id, is_free_trial, slots_total, slots_claimed)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const m of missions) insMis.run(...m);

  // 11. Active Sponsored Ad Campaigns (Strictly Separated from Organic!)
  const ads = [
    ['ad_1', 'biz_sen_spa', 'District 1 Spa & Wellness Search Boost', 'search_boost', JSON.stringify(['spa', 'massage', 'wellness', 'relax', 'saigon']), 45, 28.4, 0.55, 4820, 198, 29, 'active'],
    ['ad_2', 'biz_cheongdam_atelier', 'Seoul K-Beauty Head Spa Discovery Card', 'feed_spotlight', JSON.stringify(['hair', 'salon', 'beauty', 'head spa', 'seoul']), 60, 41.2, 0.65, 6240, 264, 41, 'active'],
    ['ad_3', 'biz_forma_nyc', 'SoHo Fitness & Cold Plunge Local Ad', 'search_boost', JSON.stringify(['gym', 'pilates', 'sauna', 'fitness', 'nyc']), 50, 19.8, 0.70, 2910, 112, 18, 'active'],
  ];
  const insAd = db.prepare(
    `INSERT OR IGNORE INTO ad_campaigns
     (id, business_id, title, campaign_type, target_keywords, daily_budget_usd, spent_usd, cpc_bid_usd, impressions, clicks, conversions, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const a of ads) insAd.run(...a);

  // 12. Sample Bookings, Orders, Merchant Staff, Notifications & Disputes
  db.prepare(
    `INSERT OR IGNORE INTO bookings
     (id, business_id, branch_id, service_id, user_id, booking_type, booking_date, booking_time, party_size, notes, contact_phone, total_estimate_usd, confirmation_code, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run('bk_demo_1', 'biz_sen_spa', 'br_biz_sen_spa_1', 'srv_biz_sen_spa_1', 'usr_consumer', 'time_slot_appointment', '2026-12-29', '15:00', 2, 'Prefer quiet room & lemongrass oil', '+84 90 123 4567', 96, 'ORB-BK-8821', 'confirmed');

  if (allowDemo) {
    db.prepare(
      `INSERT OR IGNORE INTO orders
       (id, user_id, business_id, voucher_id, order_type, quantity, subtotal_usd, discount_usd, total_usd, currency_code, payment_method, platform_fee_usd, redemption_code, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run('ord_demo_1', 'usr_consumer', 'biz_sen_spa', 'vch_biz_sen_spa_1', 'voucher', 1, 48, 12, 36, 'USD', 'orbis_pay_card', 3.6, generateRedemptionCode(), 'paid');
  }

  db.prepare(
    `INSERT OR IGNORE INTO merchant_staff (id, business_id, user_email, staff_name, staff_role, permissions)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run('stf_1', 'biz_sen_spa', 'ops@sensanctuary.example.com', 'Thảo Nguyễn', 'manager', JSON.stringify(['manage_bookings', 'reply_reviews', 'redeem_vouchers']));

  db.prepare(
    `INSERT OR IGNORE INTO notifications (id, user_id, type, title, message, link)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run('ntf_1', 'usr_consumer', 'booking', 'Booking Confirmed · Sen Botanical Sanctuary', 'Your spa appointment for Dec 29 at 15:00 is confirmed (Code: ORB-BK-8821).', '/profile');

  db.prepare(
    `INSERT OR IGNORE INTO disputes (id, user_id, business_id, order_id, category, description, status)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run('dsp_1', 'usr_consumer', 'biz_homecraft_vn', null, 'schedule_delay', 'Technician arrived 25 minutes late due to heavy rain; requesting 10% loyalty credit.', 'open');

  db.prepare('INSERT OR IGNORE INTO user_favorites (user_id, business_id, collection_name) VALUES (?, ?, ?)').run('usr_consumer', 'biz_sen_spa', 'Saigon Favorites');
  db.prepare('INSERT OR IGNORE INTO user_favorites (user_id, business_id, collection_name) VALUES (?, ?, ?)').run('usr_consumer', 'biz_kurokawa_tokyo', 'Tokyo Trip 2027');
  db.prepare('INSERT OR IGNORE INTO user_follows (follower_id, following_id) VALUES (?, ?)').run('usr_consumer', 'usr_creator1');
  db.prepare('INSERT OR IGNORE INTO user_follows (follower_id, following_id) VALUES (?, ?)').run('usr_consumer', 'usr_creator2');

  logAudit('system', 'system', 'DATABASE_SEEDED', 'system', 'orbis', { businesses: businesses.length, categories: categories.length });
}

export function ensureCompanyTierAccounts(): void {
  const insUser = db.prepare(
    `INSERT OR IGNORE INTO users
     (id, email, password_hash, name, handle, avatar, bio, role, level, reputation_points, membership_tier, preferred_lang, preferred_currency, preferred_city_id, trust_score, is_verified_creator)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  if (!isDemoAccountsAllowed()) {
    // Production safety: NEVER create or restore privileged demo accounts; disable any legacy seeded demo privileged accounts
    const lockHash = hashPassword(crypto.randomBytes(32).toString('hex'));
    db.prepare(
      `UPDATE users
       SET is_suspended = 1, password_hash = ?
       WHERE id IN ('usr_admin', 'usr_ops_dir', 'usr_trust_mgr', 'usr_support')
         AND email IN ('admin@orbis.app', 'ops@orbis.app', 'trust@orbis.app', 'support@orbis.app')`
    ).run(lockHash);
  } else {
    const demoPw = hashPassword('Orbis123!');
    db.prepare("UPDATE users SET role = 'super_admin', name = 'Alex Rivera (L1 Super Admin)' WHERE id = 'usr_admin' AND role = 'admin'").run();
    const tierStaff = [
      ['usr_ops_dir', 'ops@orbis.app', demoPw, 'Elena Rostova (L2 Ops Director)', '@orbis_ops', 'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=200&q=80', 'Level 2 Ops & Finance Director — Settlements, Ads Governance & Ranking Awards.', 'ops_director', 7, 42000, 'L2 Director', 'en', 'USD', 'city_singapore', 100.0, 0],
      ['usr_trust_mgr', 'trust@orbis.app', demoPw, 'Marcus Chen (L3 Trust Manager)', '@orbis_trust', 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=200&q=80', 'Level 3 Trust & Safety Manager — Anti-Fraud Moderation, Merchant KYC & User Safety.', 'trust_manager', 6, 21000, 'L3 Manager', 'en', 'USD', 'city_hcmc', 100.0, 0],
      ['usr_support', 'support@orbis.app', demoPw, 'Lan Phương (L4 Support Staff)', '@orbis_support', 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=200&q=80', 'Level 4 Frontline Support & Moderation Specialist — Dispute Triage & Spam Queue.', 'support_staff', 4, 5200, 'L4 Staff', 'vi', 'VND', 'city_hcmc', 99.0, 0],
    ];
    for (const u of tierStaff) insUser.run(...u);
  }

  // Seed initial SaaS, CPL & Creator Affiliate records if empty
  const subCount = (db.prepare('SELECT COUNT(*) as c FROM subscriptions').get() as { c: number }).c;
  if (subCount === 0) {
    db.prepare("INSERT OR IGNORE INTO subscriptions (id, subscriber_type, subscriber_id, plan_code, monthly_price_usd) VALUES ('sub_biz_1', 'merchant', 'biz_sen_spa', 'business_pro', 49)").run();
    db.prepare("INSERT OR IGNORE INTO subscriptions (id, subscriber_type, subscriber_id, plan_code, monthly_price_usd) VALUES ('sub_biz_2', 'merchant', 'biz_kurokawa_tokyo', 'enterprise', 149)").run();
    db.prepare("UPDATE businesses SET saas_plan = 'business_pro' WHERE id = 'biz_sen_spa'").run();
    db.prepare("UPDATE businesses SET saas_plan = 'enterprise' WHERE id = 'biz_kurokawa_tokyo'").run();
    db.prepare("INSERT OR IGNORE INTO cpl_leads (id, business_id, user_id, vertical_slug, lead_fee_usd, status) VALUES ('cpl_seed_1', 'biz_lumina_clinic', 'usr_consumer', 'healthcare', 18.0, 'qualified')").run();
    db.prepare("INSERT OR IGNORE INTO cpl_leads (id, business_id, user_id, vertical_slug, lead_fee_usd, status) VALUES ('cpl_seed_2', 'biz_maison_lumiere_paris', 'usr_consumer', 'wedding', 35.0, 'qualified')").run();
    db.prepare("INSERT OR IGNORE INTO creator_earnings (id, creator_id, business_id, source_type, gross_order_usd, creator_payout_usd, platform_net_usd) VALUES ('ce_seed_1', 'usr_creator2', 'biz_sen_spa', 'affiliate_voucher', 120.0, 6.0, 3.6)").run();
    db.prepare("INSERT OR IGNORE INTO creator_earnings (id, creator_id, business_id, source_type, gross_order_usd, creator_payout_usd, platform_net_usd) VALUES ('ce_seed_2', 'usr_creator1', 'biz_kurokawa_tokyo', 'affiliate_booking', 340.0, 17.0, 10.2)").run();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  seedDatabase(true);
  console.log('ORBIS global database seeded successfully.');
}
