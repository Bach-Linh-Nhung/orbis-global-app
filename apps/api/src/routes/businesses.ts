import { Router } from 'express';
import { db, logAudit } from '../db/database.js';
import { generateId, haversineDistanceKm } from '../utils/security.js';
import { optionalAuth, requireAuth, type AuthRequest } from '../middleware/auth.js';
import { detectLanguage, translateText } from '../services/translation.js';
import { scoreContentFraud, summarizeBusinessReviews } from '../services/ai.js';

export const businessesRouter = Router();

// Omni-search across all verticals, cities, coordinates, dynamic vertical filters + transparent Sponsored separation
businessesRouter.get('/', optionalAuth, async (req: AuthRequest, res) => {
  const {
    q = '',
    cityId,
    categorySlug,
    priceTier,
    minRating,
    tag,
    sort = 'recommended',
    lat,
    lng,
    openNow,
  } = req.query as Record<string, string | undefined>;

  const conditions = ["b.verification_status != 'rejected'"];
  const params: Array<string | number> = [];

  if (cityId && cityId !== 'all') {
    conditions.push('b.city_id = ?');
    params.push(cityId);
  }
  if (categorySlug && categorySlug !== 'all') {
    conditions.push('c.slug = ?');
    params.push(categorySlug);
  }
  if (priceTier && priceTier !== 'all') {
    conditions.push('b.price_tier = ?');
    params.push(Number(priceTier));
  }
  if (minRating) {
    conditions.push('b.rating >= ?');
    params.push(Number(minRating));
  }
  if (openNow === 'true') {
    conditions.push('b.is_open_now = 1');
  }
  if (tag) {
    conditions.push('b.tags LIKE ?');
    params.push(`%${tag}%`);
  }

  // Cross-language search support: normalize Vietnamese diacritics, map multilingual synonyms & vertical intents
  const stripDiacritics = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase();

  let searchTerms: string[] = [];
  const inferredCategorySlugs = new Set<string>();
  const cleanQ = (q || '').trim();
  if (cleanQ) {
    searchTerms.push(cleanQ.toLowerCase());
    const stripped = stripDiacritics(cleanQ);
    if (stripped !== cleanQ.toLowerCase()) {
      searchTerms.push(stripped);
    }

    const SYNONYM_MAP: Array<{ rx: RegExp; terms: string[]; categories?: string[] }> = [
      { rx: /\b(nha khoa|phong kham|y te|bac si|benh vien|rang ham mat|dental|dentist|clinic|歯科|歯医者|치과|牙科)\b/i, terms: ['dental', 'clinic', 'medical', 'healthcare'], categories: ['healthcare'] },
      { rx: /\b(khach san|nha nghi|luu tru|nghi duong|hotel|hotels|ryokan|onsen|resort|ホテル|旅館|호텔|酒店)\b/i, terms: ['hotel', 'hotels', 'ryokan', 'resort', 'stay'], categories: ['hotels'] },
      { rx: /\b(spa|massage|xong hoi|thu gian|duong sinh|wellness|スパ|스파|水疗)\b/i, terms: ['spa', 'wellness', 'massage', 'thermal'], categories: ['spa'] },
      { rx: /\b(toc|nail|lam dep|salon|hair|beauty|barber)\b/i, terms: ['hair', 'nail', 'beauty', 'salon'], categories: ['beauty'] },
      { rx: /\b(nha hang|am thuc|an uong|quan an|ca phe|dining|restaurant|cafe|coffee)\b/i, terms: ['dining', 'restaurant', 'bistro', 'coffee'], categories: ['dining'] },
      { rx: /\b(gym|yoga|pilates|the hinh|fitness)\b/i, terms: ['gym', 'yoga', 'pilates', 'fitness'], categories: ['fitness'] },
      { rx: /\b(thu cung|thu y|pet|vet|dog|cat)\b/i, terms: ['pet', 'veterinary', 'grooming'], categories: ['pets'] },
    ];
    for (const rule of SYNONYM_MAP) {
      if (rule.rx.test(stripped) || rule.rx.test(cleanQ)) {
        for (const t of rule.terms) searchTerms.push(t);
        for (const c of rule.categories || []) inferredCategorySlugs.add(c);
      }
    }

    const lang = detectLanguage(cleanQ);
    if (lang !== 'en') {
      const tr = await translateText(cleanQ, 'en', lang);
      if (tr.translatedText && tr.translatedText.toLowerCase() !== cleanQ.toLowerCase()) {
        searchTerms.push(tr.translatedText.toLowerCase());
      }
    }
    searchTerms = Array.from(new Set(searchTerms));
  }

  const rows = db
    .prepare(
      `SELECT b.*, c.slug as category_slug, c.name as category_name, c.icon as category_icon,
              c.color as category_color, c.booking_flow,
              ci.name as city_name, ci.native_name as city_native_name, ci.country_code,
              co.currency_code, co.currency_symbol, co.exchange_rate_to_usd, co.distance_unit
       FROM businesses b
       JOIN categories c ON b.category_id = c.id
       JOIN cities ci ON b.city_id = ci.id
       JOIN countries co ON ci.country_code = co.code
       WHERE ${conditions.join(' AND ')}`
    )
    .all(...params) as Array<Record<string, unknown>>;

  const userLat = lat ? Number(lat) : null;
  const userLng = lng ? Number(lng) : null;

  let items: Array<Record<string, unknown> & { distance_km: number | null }> = rows.map((row) => {
    const distKm =
      userLat !== null && userLng !== null
        ? Number(haversineDistanceKm(userLat, userLng, Number(row.lat), Number(row.lng)).toFixed(2))
        : null;
    return {
      ...row,
      distance_km: distKm,
      gallery: JSON.parse(String(row.gallery || '[]')),
      tags: JSON.parse(String(row.tags || '[]')),
      ranking_badges: JSON.parse(String(row.ranking_badges || '[]')),
      vertical_attributes: JSON.parse(String(row.vertical_attributes || '{}')),
      opening_hours: JSON.parse(String(row.opening_hours || '{}')),
      is_sponsored: false,
    };
  });

  if (searchTerms.length > 0) {
    const escapeRx = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const matchesWord = (haystack: string, word: string) => {
      if (/^[a-z0-9_-]+$/i.test(word)) {
        return new RegExp(`\\b${escapeRx(word)}\\b`, 'i').test(haystack);
      }
      return haystack.includes(word);
    };
    const wantsPets = /(pet|thú cưng|thu cung|dog|cat|paws|vet|grooming|ペット|반려동물|애견)/i.test(cleanQ);
    const wantsHumanSpaOnly = cleanQ && /\bspa\b/i.test(cleanQ) && !wantsPets;
    const wantsHotelsOnly = inferredCategorySlugs.has('hotels') && !wantsPets;
    const wantsHumanHealthcareOnly = inferredCategorySlugs.has('healthcare') && !wantsPets;
    items = items.filter((item) => {
      const slug = String(item.category_slug);
      if (wantsHumanSpaOnly && slug === 'pets') return false;
      if (wantsHotelsOnly && (slug === 'pets' || slug === 'shopping')) return false;
      if (wantsHumanHealthcareOnly && slug === 'pets') return false;
      if (inferredCategorySlugs.has(slug)) return true;
      const rawBlob = `${item.name} ${item.local_name} ${item.tagline} ${item.description} ${item.category_name} ${item.district} ${item.city_name} ${JSON.stringify(item.tags)} ${JSON.stringify(item.vertical_attributes)}`.toLowerCase();
      const strippedBlob = stripDiacritics(rawBlob);
      return searchTerms.some((term) => {
        const words = term.split(/\s+/).filter((w) => w.length > 1);
        return words.length > 0 && words.every((word) => matchesWord(rawBlob, word) || matchesWord(strippedBlob, stripDiacritics(word)));
      });
    });
    if (inferredCategorySlugs.size > 0) {
      items.sort((a, b) => {
        const aIn = inferredCategorySlugs.has(String(a.category_slug)) ? 1 : 0;
        const bIn = inferredCategorySlugs.has(String(b.category_slug)) ? 1 : 0;
        if (bIn !== aIn) return bIn - aIn;
        return Number(b.rating || 0) - Number(a.rating || 0);
      });
    }
  }

  // Sort organic results strictly on user criteria
  items.sort((a, b) => {
    if (sort === 'rating') return Number(b.rating) - Number(a.rating);
    if (sort === 'reviews') return Number(b.review_count) - Number(a.review_count);
    if (sort === 'price_asc') return Number(a.avg_spend_usd) - Number(b.avg_spend_usd);
    if (sort === 'price_desc') return Number(b.avg_spend_usd) - Number(a.avg_spend_usd);
    if (sort === 'distance' && a.distance_km !== null && b.distance_km !== null) {
      return a.distance_km - b.distance_km;
    }
    return Number(b.rating) * 10 + Number(b.review_count) * 0.5 - (Number(a.rating) * 10 + Number(a.review_count) * 0.5);
  });

  // Fetch clearly separated active Sponsored Ads matching city/category (NEVER mixed invisibly into organic score)
  const sponsoredIds = db
    .prepare(
      `SELECT ac.id as campaign_id, ac.business_id, ac.title as ad_title
       FROM ad_campaigns ac
       JOIN businesses b ON ac.business_id = b.id
       JOIN categories c ON b.category_id = c.id
       WHERE ac.status = 'active'
       ${cityId && cityId !== 'all' ? 'AND b.city_id = ?' : ''}
       ${categorySlug && categorySlug !== 'all' ? 'AND c.slug = ?' : ''}
       ORDER BY ac.cpc_bid_usd DESC LIMIT 2`
    )
    .all(
      ...(cityId && cityId !== 'all' ? [cityId] : []),
      ...(categorySlug && categorySlug !== 'all' ? [categorySlug] : [])
    ) as Array<{ campaign_id: string; business_id: string; ad_title: string }>;

  const sponsored = sponsoredIds
    .map((ad) => {
      const match = items.find((i) => i.id === ad.business_id);
      if (!match) return null;
      db.prepare('UPDATE ad_campaigns SET impressions = impressions + 1 WHERE id = ?').run(ad.campaign_id);
      return { ...match, is_sponsored: true, campaign_id: ad.campaign_id, ad_label: 'Sponsored' };
    })
    .filter(Boolean);

  res.json({
    total: items.length,
    searchTermsUsed: searchTerms,
    sponsored,
    items,
  });
});

// Full POI Detail (Branches, Services, Vouchers, Approved Reviews, Q&A, AI Summary, User favorite status)
businessesRouter.get('/:idOrSlug', optionalAuth, (req: AuthRequest, res) => {
  const idOrSlug = String(req.params.idOrSlug);
  const biz = db
    .prepare(
      `SELECT b.*, c.slug as category_slug, c.name as category_name, c.icon as category_icon,
              c.color as category_color, c.booking_flow, c.schema_config,
              ci.name as city_name, ci.native_name as city_native_name, ci.country_code,
              co.currency_code, co.currency_symbol, co.exchange_rate_to_usd, co.distance_unit, co.payment_methods
       FROM businesses b
       JOIN categories c ON b.category_id = c.id
       JOIN cities ci ON b.city_id = ci.id
       JOIN countries co ON ci.country_code = co.code
       WHERE b.id = ? OR b.slug = ?`
    )
    .get(idOrSlug, idOrSlug) as Record<string, unknown> | undefined;

  if (!biz) {
    res.status(404).json({ error: 'Business not found' });
    return;
  }

  const bizId = String(biz.id);
  const branches = db.prepare('SELECT * FROM business_branches WHERE business_id = ? ORDER BY is_primary DESC').all(bizId);
  const services = db
    .prepare('SELECT * FROM business_services WHERE business_id = ? AND is_active = 1 ORDER BY is_featured DESC, price_usd ASC')
    .all(bizId);
  const vouchers = db
    .prepare('SELECT * FROM vouchers WHERE business_id = ? AND is_active = 1 ORDER BY sale_price_usd ASC')
    .all(bizId);
  const reviews = db
    .prepare(
      `SELECT r.*, u.name as author_name, u.handle as author_handle, u.avatar as author_avatar,
              u.level as author_level, u.is_verified_creator
       FROM reviews r
       JOIN users u ON r.user_id = u.id
       WHERE r.business_id = ? AND r.moderation_status = 'approved'
       ORDER BY r.is_verified_visit DESC, r.helpful_count DESC, r.created_at DESC`
    )
    .all(bizId) as Array<Record<string, unknown>>;

  const questions = db
    .prepare(
      `SELECT q.*, u.name as author_name, u.avatar as author_avatar
       FROM business_questions q
       JOIN users u ON q.user_id = u.id
       WHERE q.business_id = ?
       ORDER BY q.created_at DESC`
    )
    .all(bizId) as Array<Record<string, unknown>>;

  const qWithAnswers = questions.map((q) => {
    const answers = db
      .prepare(
        `SELECT a.*, u.name as author_name, u.avatar as author_avatar, u.level as author_level
         FROM business_answers a JOIN users u ON a.user_id = u.id
         WHERE a.question_id = ? ORDER BY a.is_verified_visitor DESC, a.created_at ASC`
      )
      .all(String(q.id));
    return { ...q, answers };
  });

  const isSaved = req.user
    ? Boolean(db.prepare('SELECT 1 FROM user_favorites WHERE user_id = ? AND business_id = ?').get(req.user.sub, bizId))
    : false;

  const aiSummary = summarizeBusinessReviews(bizId);

  res.json({
    business: {
      ...biz,
      gallery: JSON.parse(String(biz.gallery || '[]')),
      tags: JSON.parse(String(biz.tags || '[]')),
      ranking_badges: JSON.parse(String(biz.ranking_badges || '[]')),
      vertical_attributes: JSON.parse(String(biz.vertical_attributes || '{}')),
      opening_hours: JSON.parse(String(biz.opening_hours || '{}')),
      schema_config: JSON.parse(String(biz.schema_config || '{}')),
      payment_methods: JSON.parse(String(biz.payment_methods || '[]')),
    },
    branches,
    services,
    vouchers,
    reviews: reviews.map((r) => ({
      ...r,
      dimension_scores: JSON.parse(String(r.dimension_scores || '{}')),
      photos: JSON.parse(String(r.photos || '[]')),
      tags: JSON.parse(String(r.tags || '[]')),
      fraud_reasons: JSON.parse(String(r.fraud_reasons || '[]')),
    })),
    questions: qWithAnswers,
    aiSummary,
    isSaved,
  });
});

// Submit a multi-dimensional review with real-time AI anti-fraud scoring & verified-visit detection
businessesRouter.post('/:id/reviews', requireAuth, (req: AuthRequest, res) => {
  const businessId = String(req.params.id);
  const { overallRating, dimensionScores, content, photos, videoUrl, spendUsd, tags } = req.body as {
    overallRating?: number;
    dimensionScores?: Record<string, number>;
    content?: string;
    photos?: string[];
    videoUrl?: string;
    spendUsd?: number;
    tags?: string[];
  };

  if (!overallRating || overallRating < 1 || overallRating > 5 || !content || content.trim().length < 5) {
    res.status(400).json({ error: 'Rating (1–5) and review content (at least 5 characters) are required' });
    return;
  }

  const biz = db.prepare('SELECT id, name FROM businesses WHERE id = ?').get(businessId);
  if (!biz) {
    res.status(404).json({ error: 'Business not found' });
    return;
  }

  // Check if user actually transacted (booking or order) at this business
  const hasTxn =
    Boolean(db.prepare('SELECT 1 FROM orders WHERE user_id = ? AND business_id = ?').get(req.user!.sub, businessId)) ||
    Boolean(db.prepare('SELECT 1 FROM bookings WHERE user_id = ? AND business_id = ?').get(req.user!.sub, businessId));

  const fraud = scoreContentFraud({
    userId: req.user!.sub,
    businessId,
    content,
    rating: overallRating,
    isVerifiedVisit: hasTxn,
  });

  const revId = generateId('rev');
  const detectedLang = detectLanguage(content);

  db.prepare(
    `INSERT INTO reviews
     (id, business_id, user_id, overall_rating, dimension_scores, content, detected_lang, photos, video_url, spend_usd, tags, is_verified_visit, fraud_score, fraud_reasons, moderation_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    revId,
    businessId,
    req.user!.sub,
    overallRating,
    JSON.stringify(dimensionScores || {}),
    content.trim(),
    detectedLang,
    JSON.stringify(photos || []),
    videoUrl || '',
    spendUsd ?? null,
    JSON.stringify(tags || []),
    hasTxn ? 1 : 0,
    fraud.fraudScore,
    JSON.stringify(fraud.reasons),
    fraud.recommendedStatus
  );

  // Recalculate business rating if approved
  if (fraud.recommendedStatus === 'approved') {
    const stats = db
      .prepare("SELECT AVG(overall_rating) as avg_r, COUNT(*) as cnt FROM reviews WHERE business_id = ? AND moderation_status = 'approved'")
      .get(businessId) as { avg_r: number; cnt: number };
    db.prepare('UPDATE businesses SET rating = ?, review_count = ? WHERE id = ?').run(
      Number((stats.avg_r || overallRating).toFixed(2)),
      stats.cnt,
      businessId
    );
    // Reward reviewer reputation points
    db.prepare('UPDATE users SET reputation_points = reputation_points + 40 WHERE id = ?').run(req.user!.sub);
  }

  logAudit(req.user!.sub, req.user!.role, 'REVIEW_SUBMITTED', 'review', revId, {
    businessId,
    fraudScore: fraud.fraudScore,
    status: fraud.recommendedStatus,
  });

  res.status(201).json({
    id: revId,
    moderationStatus: fraud.recommendedStatus,
    fraudAssessment: fraud,
    isVerifiedVisit: hasTxn,
  });
});

// Mark review helpful
businessesRouter.post('/reviews/:reviewId/helpful', requireAuth, (req: AuthRequest, res) => {
  const reviewId = String(req.params.reviewId);
  const exists = db.prepare('SELECT 1 FROM review_helpful WHERE review_id = ? AND user_id = ?').get(reviewId, req.user!.sub);
  if (exists) {
    db.prepare('DELETE FROM review_helpful WHERE review_id = ? AND user_id = ?').run(reviewId, req.user!.sub);
    db.prepare('UPDATE reviews SET helpful_count = MAX(0, helpful_count - 1) WHERE id = ?').run(reviewId);
    res.json({ helpful: false });
  } else {
    db.prepare('INSERT INTO review_helpful (review_id, user_id) VALUES (?, ?)').run(reviewId, req.user!.sub);
    db.prepare('UPDATE reviews SET helpful_count = helpful_count + 1 WHERE id = ?').run(reviewId);
    res.json({ helpful: true });
  }
});

// "Ask Everyone" (问大家) Q&A endpoints
businessesRouter.post('/:id/questions', requireAuth, (req: AuthRequest, res) => {
  const businessId = String(req.params.id);
  const { question } = req.body as { question?: string };
  if (!question || question.trim().length < 5) {
    res.status(400).json({ error: 'Question must be at least 5 characters' });
    return;
  }
  const qId = generateId('q');
  db.prepare('INSERT INTO business_questions (id, business_id, user_id, question, detected_lang) VALUES (?, ?, ?, ?, ?)').run(
    qId,
    businessId,
    req.user!.sub,
    question.trim(),
    detectLanguage(question)
  );
  res.status(201).json({ id: qId, question: question.trim() });
});

businessesRouter.post('/questions/:questionId/answers', requireAuth, (req: AuthRequest, res) => {
  const questionId = String(req.params.questionId);
  const { answer } = req.body as { answer?: string };
  if (!answer || answer.trim().length < 3) {
    res.status(400).json({ error: 'Answer cannot be empty' });
    return;
  }
  const qRow = db.prepare('SELECT business_id FROM business_questions WHERE id = ?').get(questionId) as { business_id: string } | undefined;
  if (!qRow) {
    res.status(404).json({ error: 'Question not found' });
    return;
  }
  const visited = Boolean(
    db.prepare('SELECT 1 FROM reviews WHERE user_id = ? AND business_id = ?').get(req.user!.sub, qRow.business_id) ||
      db.prepare('SELECT 1 FROM bookings WHERE user_id = ? AND business_id = ?').get(req.user!.sub, qRow.business_id)
  );
  const aId = generateId('ans');
  db.prepare('INSERT INTO business_answers (id, question_id, user_id, answer, is_verified_visitor) VALUES (?, ?, ?, ?, ?)').run(
    aId,
    questionId,
    req.user!.sub,
    answer.trim(),
    visited ? 1 : 0
  );
  db.prepare('UPDATE users SET reputation_points = reputation_points + 25 WHERE id = ?').run(req.user!.sub);
  res.status(201).json({ id: aId, isVerifiedVisitor: visited });
});

// Report AI inaccuracy / feedback control
businessesRouter.post('/ai-feedback', optionalAuth, (req: AuthRequest, res) => {
  const { feature, targetId, reason, details } = req.body as {
    feature?: string;
    targetId?: string;
    reason?: string;
    details?: string;
  };
  const id = generateId('aifb');
  db.prepare('INSERT INTO ai_feedback (id, user_id, feature, target_id, reason, details) VALUES (?, ?, ?, ?, ?, ?)').run(
    id,
    req.user?.sub || null,
    feature || 'review_summary',
    targetId || 'unknown',
    reason || 'inaccurate',
    details || ''
  );
  res.status(201).json({ id, message: 'Thank you. Your AI accuracy report has been logged for review.' });
});

// Track Sponsored Ad click transparently
businessesRouter.post('/ads/:campaignId/click', (req, res) => {
  const campaignId = String(req.params.campaignId);
  db.prepare('UPDATE ad_campaigns SET clicks = clicks + 1, spent_usd = ROUND(spent_usd + cpc_bid_usd, 2) WHERE id = ?').run(campaignId);
  res.json({ ok: true });
});
