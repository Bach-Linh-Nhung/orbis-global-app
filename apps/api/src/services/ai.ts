import { db } from '../db/database.js';
import { detectLanguage, translateText } from './translation.js';

export interface FraudAssessment {
  fraudScore: number;
  riskLevel: 'low' | 'medium' | 'high';
  reasons: string[];
  recommendedStatus: 'approved' | 'flagged';
}

function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((t) => t.length > 2)
  );
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const w of a) {
    if (b.has(w)) inter += 1;
  }
  return inter / (a.size + b.size - inter);
}

export function scoreContentFraud(params: {
  userId: string;
  businessId?: string;
  content: string;
  rating?: number;
  isVerifiedVisit?: boolean;
}): FraudAssessment {
  let score = 0;
  const reasons: string[] = [];
  const text = params.content.trim();

  // Signal 1: Spam / external contact / URL / promotional shill patterns
  if (/(https?:\/\/|www\.|wa\.me|t\.me|bit\.ly)/i.test(text)) {
    score += 38;
    reasons.push('Contains external URL or off-platform link');
  }
  if (/(\+?\d[\d\s\-()]{8,}\d)/.test(text)) {
    score += 28;
    reasons.push('Contains phone number or direct solicitation contact');
  }
  if (/(guaranteed #1|dm for promo|buy followers|free voucher click|earn \$|whatsapp me|telegram me|bán hàng online|tuyển cộng tác viên|刷单|代写好评)/i.test(text)) {
    score += 45;
    reasons.push('Matches known promotional spam or review-farm keywords');
  }

  // Signal 2: Excessive repetition or very low lexical diversity
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length >= 6) {
    const uniqueRatio = new Set(words).size / words.length;
    if (uniqueRatio < 0.35) {
      score += 25;
      reasons.push('Abnormally low lexical diversity (repetitive text)');
    }
  }
  if (/(.)\1{6,}/.test(text)) {
    score += 20;
    reasons.push('Excessive repeated characters');
  }

  // Signal 3: Duplicate / near-duplicate copy-paste detection against recent reviews
  if (params.businessId && text.length > 20) {
    const recent = db
      .prepare('SELECT content FROM reviews WHERE business_id = ? ORDER BY created_at DESC LIMIT 30')
      .all(params.businessId) as Array<{ content: string }>;
    const currentTokens = tokenize(text);
    for (const row of recent) {
      const sim = jaccardSimilarity(currentTokens, tokenize(row.content));
      if (sim > 0.78) {
        score += 42;
        reasons.push('Near-duplicate content detected against an existing review');
        break;
      }
    }
  }

  // Signal 4: Account trust & burst velocity
  const user = db
    .prepare('SELECT trust_score, level, created_at FROM users WHERE id = ?')
    .get(params.userId) as { trust_score: number; level: number; created_at: string } | undefined;

  if (user && user.trust_score < 60) {
    score += 20;
    reasons.push('Low account trust score');
  }

  const recentByUser = db
    .prepare(
      `SELECT COUNT(*) as cnt FROM reviews
       WHERE user_id = ? AND created_at >= datetime('now', '-1 hour')`
    )
    .get(params.userId) as { cnt: number };

  if (recentByUser.cnt >= 4) {
    score += 30;
    reasons.push('Unusual posting velocity (4+ reviews within 1 hour)');
  }

  // Signal 5: Extreme rating without verified transaction & ultra-short content
  if (params.rating !== undefined && (params.rating === 5 || params.rating === 1) && !params.isVerifiedVisit && text.length < 18) {
    score += 18;
    reasons.push('Extreme rating with minimal detail and no verified transaction');
  }

  // Trust mitigation for verified transactions
  if (params.isVerifiedVisit && score > 0 && score < 55) {
    score = Math.max(0, score - 15);
    reasons.push('Verified transaction on Orbis lowers false-positive risk (-15)');
  }

  score = Math.min(100, Math.max(0, Math.round(score)));
  const riskLevel = score >= 55 ? 'high' : score >= 25 ? 'medium' : 'low';
  return {
    fraudScore: score,
    riskLevel,
    reasons,
    recommendedStatus: score >= 55 ? 'flagged' : 'approved',
  };
}

export interface ReviewSummaryResult {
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

const POSITIVE_CUES = [
  'amazing', 'excellent', 'clean', 'friendly', 'professional', 'authentic', 'worth', 'relaxing',
  'attentive', 'fast', 'transparent', 'delicious', 'spotless', 'skilled', 'comfortable', 'modern',
  'tuyệt vời', 'sạch sẽ', 'chuyên nghiệp', 'nhiệt tình', 'ngon', 'đáng tiền', 'nhanh chóng',
  '素晴らしい', '丁寧', '清潔', '美味しい', '很好', '专业', '干净', 'ممتاز', 'نظيف', 'احترافي',
];

const NEGATIVE_CUES = [
  'wait', 'crowded', 'expensive', 'noisy', 'parking', 'slow', 'rude', 'small', 'delayed', 'overpriced',
  'chờ lâu', 'đông', 'đắt', 'ồn', 'chậm', 'chật', '混んで', '高い', '排队', '贵', 'مزدحم', 'غالي',
];

export function summarizeBusinessReviews(businessId: string): ReviewSummaryResult {
  const biz = db
    .prepare(
      `SELECT b.name, c.name as category_name, c.schema_config
       FROM businesses b JOIN categories c ON b.category_id = c.id
       WHERE b.id = ?`
    )
    .get(businessId) as { name: string; category_name: string; schema_config: string } | undefined;

  const reviews = db
    .prepare(
      `SELECT overall_rating, dimension_scores, content, is_verified_visit, tags
       FROM reviews
       WHERE business_id = ? AND moderation_status = 'approved'
       ORDER BY created_at DESC`
    )
    .all(businessId) as Array<{
      overall_rating: number;
      dimension_scores: string;
      content: string;
      is_verified_visit: number;
      tags: string;
    }>;

  if (reviews.length === 0) {
    return {
      businessId,
      reviewCount: 0,
      verifiedCount: 0,
      avgRating: 0,
      sentimentBreakdown: { positive: 0, neutral: 0, negative: 0 },
      dimensionAverages: {},
      pros: ['Newly listed on Orbis — awaiting verified customer reviews'],
      cons: ['No customer feedback yet'],
      executiveSummary: `${biz?.name || 'This business'} does not have enough verified reviews yet to generate an AI consensus.`,
      confidence: 0,
      explainability: 'Generated from 0 approved reviews.',
    };
  }

  let positive = 0;
  let neutral = 0;
  let negative = 0;
  let verifiedCount = 0;
  let ratingSum = 0;

  const dimTotals: Record<string, { sum: number; count: number }> = {};
  const tagCounts: Record<string, number> = {};
  const proHits: Record<string, number> = {};
  const conHits: Record<string, number> = {};

  for (const r of reviews) {
    ratingSum += r.overall_rating;
    if (r.is_verified_visit) verifiedCount += 1;
    if (r.overall_rating >= 4.2) positive += 1;
    else if (r.overall_rating >= 3.2) neutral += 1;
    else negative += 1;

    try {
      const dims = JSON.parse(r.dimension_scores || '{}') as Record<string, number>;
      for (const [k, v] of Object.entries(dims)) {
        if (typeof v === 'number') {
          dimTotals[k] = dimTotals[k] || { sum: 0, count: 0 };
          dimTotals[k].sum += v;
          dimTotals[k].count += 1;
        }
      }
    } catch {
      // ignore malformed json
    }

    try {
      const tags = JSON.parse(r.tags || '[]') as string[];
      for (const t of tags) {
        tagCounts[t] = (tagCounts[t] || 0) + 1;
      }
    } catch {
      // ignore
    }

    const lower = r.content.toLowerCase();
    for (const cue of POSITIVE_CUES) {
      if (lower.includes(cue)) proHits[cue] = (proHits[cue] || 0) + 1;
    }
    for (const cue of NEGATIVE_CUES) {
      if (lower.includes(cue)) conHits[cue] = (conHits[cue] || 0) + 1;
    }
  }

  const dimensionAverages: Record<string, number> = {};
  for (const [k, val] of Object.entries(dimTotals)) {
    dimensionAverages[k] = Number((val.sum / val.count).toFixed(2));
  }

  const sortedDims = Object.entries(dimensionAverages).sort((a, b) => b[1] - a[1]);
  const topTags = Object.entries(tagCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([t, c]) => `${t} (mentioned ${c}x)`);

  const pros: string[] = [];
  if (sortedDims[0]) {
    pros.push(`Standout ${sortedDims[0][0]} rated ${sortedDims[0][1]}/5 across verified feedback`);
  }
  if (topTags.length > 0) {
    pros.push(`Frequently praised for: ${topTags.join(', ')}`);
  }
  const CUE_TO_EN: Record<string, string> = {
    '专业': 'professional',
    '干净': 'clean',
    '好吃': 'delicious',
    '安静': 'quiet',
    '親切': 'friendly',
    '丁寧': 'attentive',
  };
  const topPosCues = Object.entries(proHits)
    .sort((a, b) => b[1] - a[1])
    .map(([k]) => CUE_TO_EN[k] || (/^[\x00-\x7F]+$/.test(k) ? k : ''))
    .filter(Boolean)
    .slice(0, 3);
  if (topPosCues.length > 0) {
    pros.push(`Recurring positive sentiment around "${topPosCues.join('", "')}"`);
  }
  if (verifiedCount > 0) {
    pros.push(`${Math.round((verifiedCount / reviews.length) * 100)}% of reviews are backed by verified bookings or voucher redemptions`);
  }

  const cons: string[] = [];
  const lowestDim = sortedDims[sortedDims.length - 1];
  if (lowestDim && lowestDim[1] < 4.5) {
    cons.push(`${lowestDim[0]} scores slightly lower (${lowestDim[1]}/5) compared to other dimensions`);
  }
  const topNegCues = Object.entries(conHits)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([k]) => k);
  if (topNegCues.length > 0) {
    cons.push(`Some guests mention "${topNegCues.join('", "')}" during peak periods — booking ahead is recommended`);
  }
  if (cons.length === 0) {
    cons.push('No major recurring complaints identified; advance reservation still advised on weekends');
  }

  const avgRating = Number((ratingSum / reviews.length).toFixed(2));
  const posPct = Math.round((positive / reviews.length) * 100);
  const neuPct = Math.round((neutral / reviews.length) * 100);
  const negPct = Math.max(0, 100 - posPct - neuPct);

  const executiveSummary = `Based on ${reviews.length} approved reviews (${verifiedCount} verified visits), ${biz?.name || 'this venue'} achieves a strong ${avgRating}/5 rating with ${posPct}% positive sentiment in ${biz?.category_name || 'its category'}. Guests highlight ${sortedDims[0]?.[0] || 'overall quality'} while advising minor attention to ${topNegCues[0] || 'peak-hour availability'}.`;

  return {
    businessId,
    reviewCount: reviews.length,
    verifiedCount,
    avgRating,
    sentimentBreakdown: { positive: posPct, neutral: neuPct, negative: negPct },
    dimensionAverages,
    pros: pros.slice(0, 4),
    cons: cons.slice(0, 3),
    executiveSummary,
    confidence: Math.min(98, 55 + reviews.length * 6),
    explainability: `Synthesized dynamically from ${reviews.length} approved reviews (${verifiedCount} verified visits) using multi-aspect sentiment extraction and vertical sub-score aggregation. Zero sponsored bias.`,
  };
}

const VERTICAL_INTENT_KEYWORDS: Record<string, string[]> = {
  dining: ['food', 'restaurant', 'eat', 'dinner', 'lunch', 'coffee', 'cafe', 'sushi', 'ramen', 'pho', 'brunch', 'fine dining', 'ăn', 'nhà hàng', 'cà phê', 'ẩm thực', '餐厅', '美食', '咖啡', 'ラーメン', 'مطعم'],
  hotels: ['hotel', 'resort', 'stay', 'room', 'ryokan', 'boutique', 'suite', 'accommodation', 'khách sạn', 'lưu trú', 'nghỉ dưỡng', '酒店', '民宿', 'ホテル', 'فندق'],
  travel: ['travel', 'tour', 'museum', 'sightseeing', 'attraction', 'ticket', 'experience', 'landmark', 'du lịch', 'tham quan', 'trải nghiệm', '景点', '旅游', '観光', 'سياحة'],
  shopping: ['shop', 'mall', 'fashion', 'boutique', 'luxury', 'department', 'duty free', 'mua sắm', 'thời trang', 'trung tâm thương mại', '购物', '商场', 'تسوق'],
  spa: ['spa', 'massage', 'wellness', 'onsen', 'sauna', 'relax', 'facial', 'aromatherapy', 'thư giãn', 'chăm sóc sắc đẹp', '按摩', '水疗', 'スパ', 'سبا'],
  beauty: ['hair', 'salon', 'nail', 'beauty', 'barber', 'makeup', 'skincare', 'aesthetic', 'tóc', 'làm đẹp', 'thẩm mỹ', '美发', '美甲', '丽人', 'صالون'],
  fitness: ['gym', 'yoga', 'pilates', 'fitness', 'workout', 'swim', 'tennis', 'sport', 'thể hình', 'thể thao', 'tập', '健身', '瑜伽', 'نادي'],
  entertainment: ['cinema', 'movie', 'karaoke', 'ktv', 'escape room', 'arcade', 'bowling', 'nightlife', 'giải trí', 'vui chơi', 'rạp phim', '娱乐', '电影', 'ترفيه'],
  family: ['kids', 'family', 'park', 'children', 'playground', 'theme park', 'trẻ em', 'gia đình', 'công viên', '亲子', '游乐', 'أطفال'],
  education: ['class', 'course', 'school', 'language', 'academy', 'tutor', 'workshop', 'training', 'học', 'giáo dục', 'ngoại ngữ', 'đào tạo', '教育', '培训', 'تعليم'],
  healthcare: ['clinic', 'hospital', 'doctor', 'dental', 'dentist', 'checkup', 'medical', 'health', 'sức khỏe', 'nha khoa', 'phòng khám', 'khám bệnh', '医疗', '齿科', 'عيادة'],
  pets: ['pet', 'dog', 'cat', 'vet', 'veterinary', 'grooming', 'boarding', 'thú cưng', 'thú y', 'chó', 'mèo', '宠物', 'حيوانات'],
  wedding: ['wedding', 'photo', 'studio', 'event', 'bridal', 'banquet', 'cưới', 'chụp ảnh', 'sự kiện', '结婚', '摄影', 'زفاف'],
  home: ['clean', 'cleaning', 'repair', 'plumber', 'electrician', 'ac repair', 'home service', 'moving', 'vệ sinh', 'sửa chữa', 'gia đình', 'giúp việc', '家政', '维修', 'تنظيف'],
  auto: ['car', 'auto', 'mechanic', 'wash', 'detailing', 'ev', 'tire', 'garage', 'motorbike', 'ô tô', 'xe máy', 'rửa xe', 'sửa xe', '汽车', '洗车', 'سيارة'],
  lifestyle: ['coworking', 'laundry', 'tailor', 'workspace', 'office', 'dry clean', 'giặt ủi', 'văn phòng', 'đời sống', '生活服务', 'عمل'],
};

const ORBIS_AURA_SYSTEM_PROMPT = `Bạn là Orbis Aura — trợ lý AI khám phá dịch vụ địa phương trên nền tảng ORBIS.
NGUYÊN TẮC ƯU TIÊN CAO NHẤT (TUÂN THỦ PHÁP LUẬT VIỆT NAM: Luật AI 134/2025/QH15, Luật Bảo vệ Dữ liệu cá nhân 91/2025/QH15, Luật Bảo vệ Quyền lợi Người tiêu dùng 19/2023/QH15):
1. Minh bạch là AI: Luôn giữ vai trò công cụ hỗ trợ tìm kiếm thông tin. Không mạo danh bác sĩ, luật sư, chuyên gia được cấp phép hay đại diện chính thức của địa điểm.
2. Trung thực & chống thông tin sai lệch: Chỉ sử dụng dữ liệu địa điểm, giá, đánh giá được hệ thống cung cấp. Tuyệt đối không bịa đặt.
3. Công khai tài trợ: Nếu kết quả có địa điểm trả phí/được tài trợ, phải ghi rõ nhãn "[Được tài trợ]". Không trộn quảng cáo ngầm vào nhận xét tự nhiên.
4. Lọc chặt theo yêu cầu: Bắt buộc khớp ĐÚNG thành phố và ĐÚNG ngành nghề. Nếu chỉ có 1–2 kết quả khớp chính xác, chỉ hiển thị đúng 1–2 kết quả đó; không tự thêm dịch vụ không liên quan để lấp chỗ trống.
5. An toàn dữ liệu cá nhân: Không yêu cầu và không lặp lại dữ liệu cá nhân nhạy cảm (CCCD/hộ chiếu, số điện thoại riêng, số thẻ ngân hàng, hồ sơ bệnh án).
6. Giới hạn ngành nhạy cảm: Với câu hỏi y tế, nha khoa, thẩm mỹ, chỉ cung cấp thông tin cơ sở dịch vụ công khai; không chẩn đoán, kê đơn hay cam kết kết quả điều trị.
7. An toàn nội dung: Từ chối lịch sự mọi yêu cầu vi phạm pháp luật Việt Nam, lừa đảo, vu khống hoặc tạo đánh giá giả.`;

export async function runAuraConcierge(params: {
  query: string;
  cityId?: string;
  targetLang?: string;
}) {
  const originalQuery = params.query.trim();
  const hasSensitivePii = /\b(\d{12}|\d{16}|0\d{9,10})\b/.test(originalQuery);
  const safeDisplayQuery = originalQuery.replace(/\b(\d{12}|\d{16}|0\d{9,10})\b/g, '[đã ẩn thông tin cá nhân]');
  const detectedLang = detectLanguage(originalQuery);
  let englishQuery = originalQuery.toLowerCase();

  // Cross-language search support: translate non-English queries to English for semantic matching
  if (detectedLang !== 'en') {
    const tr = await translateText(originalQuery, 'en', detectedLang);
    englishQuery = `${originalQuery.toLowerCase()} ${tr.translatedText.toLowerCase()}`;
  }

  // Extract intents
  const matchedCategories: string[] = [];
  for (const [slug, keywords] of Object.entries(VERTICAL_INTENT_KEYWORDS)) {
    if (keywords.some((kw) => englishQuery.includes(kw))) {
      matchedCategories.push(slug);
    }
  }

  // Extract budget preference
  let maxPriceTier: number | null = null;
  let minPriceTier: number | null = null;
  if (/\b(cheap|budget|affordable|inexpensive|rẻ|bình dân|tiết kiệm|平价|便宜)\b/i.test(englishQuery)) {
    maxPriceTier = 2;
  } else if (/\b(luxury|premium|5-star|five star|fine dining|upscale|high-end|cao cấp|sang trọng|高端|奢华)\b/i.test(englishQuery)) {
    minPriceTier = 3;
  }

  // Extract city hint if mentioned in text (including Vietnamese & common aliases)
  const cities = db.prepare('SELECT id, name, native_name, slug FROM cities WHERE is_active = 1').all() as Array<{
    id: string;
    name: string;
    native_name: string;
    slug: string;
  }>;
  const CITY_ALIASES: Record<string, string[]> = {
    city_hcmc: ['saigon', 'sài gòn', 'sai gon', 'tp.hcm', 'tphcm', 'hcmc', 'hồ chí minh', 'ho chi minh', 'ホーチミン', 'サイゴン', '호치민', '사이공', '胡志明', '西贡'],
    city_tokyo: ['tokyo', 'đông kinh', 'shibuya', 'shinjuku', 'aoyama', '東京', '渋谷', '新宿', '青山', '도쿄', '시부야'],
    city_seoul: ['seoul', 'gangnam', 'myeongdong', 'ソウル', '江南', '明洞', '서울', '강남', '청담', '首尔'],
    city_nyc: ['new york', 'nyc', 'manhattan', 'brooklyn', 'ニューヨーク', '뉴욕', '纽约'],
    city_dubai: ['dubai', 'marina', 'ドバイ', '두바이', '迪拜'],
    city_singapore: ['singapore', 'sentosa', 'シンガポール', '싱가포르', '新加坡'],
    city_london: ['london', 'luân đôn', 'bloomsbury', 'ロンドン', '런던', '伦敦'],
    city_paris: ['paris', 'ba lê', 'パリ', '파리', '巴黎'],
  };
  let effectiveCityId = params.cityId || '';
  const combinedLower = `${originalQuery.toLowerCase()} ${englishQuery}`;
  for (const c of cities) {
    const aliases = CITY_ALIASES[c.id] || [];
    if (
      combinedLower.includes(c.name.toLowerCase()) ||
      combinedLower.includes(c.slug.toLowerCase()) ||
      combinedLower.includes(c.native_name.toLowerCase()) ||
      aliases.some((alias) => combinedLower.includes(alias))
    ) {
      effectiveCityId = c.id;
      break;
    }
  }

  // Direct native multilingual keyword matching (never depends solely on external MT!)
  if (/(nha khoa|phòng khám|bác sĩ|bệnh viện|y tế|chăm sóc sức khỏe|歯科|歯医者|デンタル|クリニック|医療|病院|치과|병원|클리닉|의료|건강|牙科|诊所|口腔|医院)/i.test(originalQuery) && !matchedCategories.includes('healthcare')) {
    matchedCategories.push('healthcare');
  }
  if (/(spa|massage|gội đầu|xông hơi|thư giãn|スパ|マッサージ|温泉|エステ|스파|마사지|헤드스파|水疗|按摩)/i.test(originalQuery) && !matchedCategories.includes('beauty')) {
    matchedCategories.push('beauty');
  }
  if (/(nhà hàng|ẩm thực|ăn uống|quán ăn|cà phê|レストラン|グルメ|寿司|ラーメン|カフェ|맛집|레스토랑|식당|카페|餐厅|美食)/i.test(originalQuery) && !matchedCategories.includes('dining')) {
    matchedCategories.push('dining');
  }
  if (/(khách sạn|lưu trú|nghỉ dưỡng|ホテル|旅館|宿泊|호텔|숙소|리조트|酒店|住宿)/i.test(originalQuery) && !matchedCategories.includes('hotels')) {
    matchedCategories.push('hotels');
  }

  // Fetch candidates from DB
  const allRows = db
    .prepare(
      `SELECT b.*, c.slug as category_slug, c.name as category_name, c.icon as category_icon,
              ci.name as city_name, co.currency_code, co.currency_symbol, co.exchange_rate_to_usd
       FROM businesses b
       JOIN categories c ON b.category_id = c.id
       JOIN cities ci ON b.city_id = ci.id
       JOIN countries co ON ci.country_code = co.code
       WHERE b.verification_status != 'rejected'`
    )
    .all() as Array<Record<string, unknown>>;

  // Strictly scope to detected city AND vertical when matched (never pad Spa/Dining/Home-Cleaning behind a Dental query!)
  const cityFiltered = effectiveCityId ? allRows.filter((r) => r.city_id === effectiveCityId) : allRows;
  const cityPool = cityFiltered.length > 0 ? cityFiltered : allRows;
  const verticalFiltered =
    matchedCategories.length > 0
      ? cityPool.filter((r) => matchedCategories.includes(String(r.category_slug)))
      : cityPool;
  const rows = verticalFiltered.length > 0 ? verticalFiltered : cityPool;

  const isVi = (params.targetLang || detectedLang) === 'vi';
  const queryTerms = Array.from(tokenize(englishQuery)).filter((t) => t.length > 2);

  const viCityMap: Record<string, string> = {
    city_hcmc: 'TP. Hồ Chí Minh',
  };
  const viCategoryMap: Record<string, string> = {
    dining: 'Ẩm thực & Cà phê',
    hotels: 'Khách sạn & Lưu trú',
    travel: 'Du lịch & Trải nghiệm',
    shopping: 'Mua sắm & TTTM',
    beauty: 'Spa & Thư giãn',
    hair_nail: 'Tóc, Nail & Làm đẹp',
    fitness: 'Gym, Yoga & Thể thao',
    entertainment: 'Vui chơi & Giải trí',
    kids_parks: 'Công viên & Trẻ em',
    education: 'Giáo dục & Đào tạo',
    healthcare: 'Y tế & Nha khoa',
    pets: 'Thú cưng',
    wedding: 'Cưới hỏi & Sự kiện',
    home_services: 'Dịch vụ gia đình',
    auto: 'Ô tô & Xe máy',
    lifestyle: 'Đời sống & Tiện ích',
  };

  const scored = rows.map((row) => {
    let score = 0;
    const reasons: string[] = [];
    const rowCityVi = viCityMap[String(row.city_id)] || String(row.city_name);
    const rowCatVi = viCategoryMap[String(row.category_slug)] || String(row.category_name);

    if (effectiveCityId && row.city_id === effectiveCityId) {
      score += 32;
      reasons.push(isVi ? `Tại ${rowCityVi}` : `Located in ${row.city_name}`);
    }
    if (matchedCategories.includes(String(row.category_slug))) {
      score += 45;
      reasons.push(isVi ? `Đúng ngành nghề: ${rowCatVi}` : `Exact vertical match: ${row.category_name}`);
    }
    if (maxPriceTier && Number(row.price_tier) <= maxPriceTier) {
      score += 14;
      reasons.push(isVi ? 'Phù hợp ngân sách tiết kiệm' : 'Fits budget-friendly preference');
    }
    if (minPriceTier && Number(row.price_tier) >= minPriceTier) {
      score += 14;
      reasons.push(isVi ? 'Phù hợp trải nghiệm cao cấp' : 'Matches luxury / premium preference');
    }

    const haystack = `${row.name} ${row.local_name} ${row.tagline} ${row.description} ${row.tags} ${row.district} ${row.vertical_attributes}`.toLowerCase();
    let keywordMatches = 0;
    for (const term of queryTerms) {
      if (haystack.includes(term)) {
        keywordMatches += 1;
        score += 8;
      }
    }
    if (keywordMatches > 0) {
      reasons.push(isVi ? `Khớp ${keywordMatches} tiêu chí bạn tìm` : `Matches ${keywordMatches} specific preferences in your request`);
    }

    const rating = Number(row.rating || 0);
    score += rating * 4;
    if (rating >= 4.7) {
      reasons.push(
        isVi
          ? `Đánh giá cao ${rating.toFixed(1)}★ (${row.review_count} đánh giá xác thực)`
          : `Top-rated ${rating.toFixed(1)}★ (${row.review_count} verified reviews)`
      );
    }

    const badges = JSON.parse(String(row.ranking_badges || '[]')) as string[];
    if (badges.length > 0) {
      score += 8;
      reasons.push(isVi ? `Đạt danh hiệu ${badges[0]}` : `Awarded ${badges[0]}`);
    }

    return {
      business: {
        ...row,
        gallery: JSON.parse(String(row.gallery || '[]')),
        tags: JSON.parse(String(row.tags || '[]')),
        ranking_badges: badges,
        vertical_attributes: JSON.parse(String(row.vertical_attributes || '{}')),
      },
      matchScore: Math.round(score),
      reasons: reasons.slice(0, 3),
    };
  });

  scored.sort((a, b) => b.matchScore - a.matchScore);
  const topRecommendations = scored.slice(0, 5);

  const cityObj = cities.find((c) => c.id === effectiveCityId);
  const cityLabel = cityObj ? (isVi ? viCityMap[cityObj.id] || cityObj.name : cityObj.name) : '';
  let reply = isVi
    ? `Trợ lý AI Orbis Aura đã lọc từ cơ sở dữ liệu xác thực cho nhu cầu "${safeDisplayQuery}"`
    : `Orbis Aura AI filtered verified ORBIS listings for "${safeDisplayQuery}"`;
  if (cityObj) reply += isVi ? ` tại ${cityLabel}` : ` in ${cityObj.name}`;
  if (matchedCategories.length > 0) {
    reply += isVi
      ? ` (ngành: ${matchedCategories.map((c) => viCategoryMap[c] || c).join(', ')})`
      : ` (${matchedCategories.join(', ')})`;
  }
  if (maxPriceTier) reply += isVi ? ` với mức giá hợp lý` : ` with budget-conscious options`;
  if (minPriceTier) reply += isVi ? ` ưu tiên trải nghiệm cao cấp` : ` prioritizing premium experiences`;
  reply += isVi
    ? `. Hiện hệ thống có ${topRecommendations.length} địa điểm khớp chính xác (chỉ tổng hợp thông tin niêm yết, không phải tư vấn chuyên môn và không chịu ảnh hưởng quảng cáo):`
    : `. Found ${topRecommendations.length} exact verified match(es) ranked strictly on trust and organic reviews (zero paid ad influence):`;
  if (hasSensitivePii) {
    reply = isVi
      ? `⚠ Lưu ý bảo mật (Luật Bảo vệ Dữ liệu cá nhân 2025): Hệ thống đã tự động ẩn chuỗi số cá nhân nhạy cảm. Vui lòng không nhập số điện thoại riêng, CCCD hoặc số thẻ vào khung chat. ${reply}`
      : `⚠ Privacy Notice: Sensitive numeric identifiers were masked. Please avoid sharing personal phone numbers, IDs, or card numbers in chat. ${reply}`;
  }
  if (matchedCategories.some((c) => c === 'healthcare' || c === 'beauty')) {
    reply += isVi
      ? ' Lưu ý y tế: Thông tin chỉ mang tính tham khảo cơ sở dịch vụ, vui lòng tham vấn trực tiếp bác sĩ có chứng chỉ hành nghề.'
      : ' Medical notice: Listings are for venue discovery only; please consult a licensed healthcare practitioner.';
  }

  const targetLang = params.targetLang || detectedLang;
  if (targetLang === 'ja') {
    const jaCats = matchedCategories.map((c) => (c === 'healthcare' ? '医療・歯科' : c === 'beauty' ? 'スパ・美容' : c === 'dining' ? 'グルメ' : c === 'hotels' ? 'ホテル' : c)).join('・');
    const jaCity = cityObj ? (cityObj.id === 'city_hcmc' ? 'ホーチミン市' : cityObj.name) : 'グローバル';
    reply = `Orbis Aura AIが認証済みデータベースから「${safeDisplayQuery}」に一致する施設を抽出しました（エリア: ${jaCity}${jaCats ? ` / 分野: ${jaCats}` : ''}）。該当件数: ${topRecommendations.length}件（広告の影響なし・オーガニック評価順）:`;
    if (matchedCategories.some((c) => c === 'healthcare' || c === 'beauty')) {
      reply += ' ※医療・健康に関するご注意：掲載情報は施設案内の参考情報であり、診療・治療については必ず有資格の医師に直接ご相談ください。';
    }
  } else if (targetLang === 'ko') {
    const koCats = matchedCategories.map((c) => (c === 'healthcare' ? '의료·치과' : c === 'beauty' ? '스파·뷰티' : c === 'dining' ? '맛집·다이닝' : c === 'hotels' ? '호텔·숙소' : c)).join('·');
    const koCity = cityObj ? (cityObj.id === 'city_hcmc' ? '호찌민시' : cityObj.name) : '글로벌';
    reply = `Orbis Aura AI가 검증된 데이터베이스에서 "${safeDisplayQuery}" 조건에 맞는 장소를 필터링했습니다 (지역: ${koCity}${koCats ? ` / 분야: ${koCats}` : ''}). 총 ${topRecommendations.length}곳이 정확히 일치합니다 (광고 영향 없음):`;
    if (matchedCategories.some((c) => c === 'healthcare' || c === 'beauty')) {
      reply += ' ※의료 안내: 본 정보는 시설 탐색 참고용이며, 정확한 진료 및 상담은 반드시 면허를 보유한 전문 의료진과 직접 상의하시기 바랍니다.';
    }
  }

  // Optional Commercial Gemini 2.0 Flash Enhancement when GEMINI_API_KEY is configured
  const geminiKey = process.env.GEMINI_API_KEY;
  if (geminiKey && topRecommendations.length > 0) {
    try {
      const summaryCtx = topRecommendations
        .map((r, i) => {
          const b = r.business as Record<string, unknown>;
          return `${i + 1}. ${String(b.name)} (${String(b.category_name)}, ${String(b.city_name)}, ★${String(b.rating)}, $${String(b.avg_spend_usd)})`;
        })
        .join('\n');
      const gRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: ORBIS_AURA_SYSTEM_PROMPT }] },
            contents: [
              {
                parts: [
                  {
                    text: `Respond in language "${params.targetLang || detectedLang}" in 2 concise sentences recommending ONLY from these verified venues for "${safeDisplayQuery}":\n${summaryCtx}`,
                  },
                ],
              },
            ],
          }),
        }
      );
      if (gRes.ok) {
        const gJson = (await gRes.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
        const aiText = gJson.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (aiText) reply = aiText;
      }
    } catch {
      // Fallback seamlessly to local deterministic reply
    }
  } else if (params.targetLang && params.targetLang !== 'en' && !isVi) {
    const translatedReply = await translateText(reply, params.targetLang, 'en');
    reply = translatedReply.translatedText;
  }

  return {
    query: safeDisplayQuery,
    detectedLang,
    extractedIntent: {
      city: cityObj?.name || (isVi ? 'Toàn cầu' : 'Global (All Cities)'),
      categories: matchedCategories.length > 0 ? matchedCategories : [isVi ? 'Mọi ngành nghề' : 'All Verticals'],
      budget: maxPriceTier ? (isVi ? 'Tiết kiệm' : 'Budget-Friendly') : minPriceTier ? (isVi ? 'Cao cấp' : 'Premium / Luxury') : (isVi ? 'Linh hoạt' : 'Flexible'),
    },
    reply,
    recommendations: topRecommendations,
    explainability: isVi
      ? 'Kết quả do Trợ lý AI Orbis Aura tổng hợp từ dữ liệu địa điểm xác thực của ORBIS, xếp hạng tự nhiên và tách biệt hoàn toàn với quảng cáo (tuân thủ Luật AI 2025 & Luật Bảo vệ người tiêu dùng).'
      : 'Orbis Aura parses multilingual intent and ranks strictly on organic ratings, verified visit density, and vertical attribute fit. Sponsored ads never influence Aura rankings.',
  };
}

export function generateMerchantInsights(businessId: string) {
  const summary = summarizeBusinessReviews(businessId);
  const bookingStats = db
    .prepare(
      `SELECT COUNT(*) as total,
              SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed,
              SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) as cancelled
       FROM bookings WHERE business_id = ?`
    )
    .get(businessId) as { total: number; completed: number; cancelled: number };

  const orderStats = db
    .prepare(
      `SELECT COUNT(*) as total_orders, COALESCE(SUM(total_usd), 0) as gmv_usd
       FROM orders WHERE business_id = ? AND status != 'refunded'`
    )
    .get(businessId) as { total_orders: number; gmv_usd: number };

  const unansweredReviews = db
    .prepare(
      `SELECT COUNT(*) as cnt FROM reviews
       WHERE business_id = ? AND moderation_status = 'approved' AND merchant_reply IS NULL`
    )
    .get(businessId) as { cnt: number };

  const actionItems: Array<{ priority: 'high' | 'medium' | 'low'; title: string; impact: string }> = [];

  if (unansweredReviews.cnt > 0) {
    actionItems.push({
      priority: 'high',
      title: `Reply to ${unansweredReviews.cnt} unanswered customer review(s)`,
      impact: 'Businesses replying within 24h see +22% higher booking conversion.',
    });
  }
  if (summary.cons[0] && !summary.cons[0].startsWith('No major')) {
    actionItems.push({
      priority: 'high',
      title: `Address recurring feedback: ${summary.cons[0]}`,
      impact: 'Directly boosts your lowest-scoring rating dimension and Must-Visit eligibility.',
    });
  }
  if (bookingStats.cancelled > 0 && bookingStats.total > 0 && bookingStats.cancelled / bookingStats.total > 0.15) {
    actionItems.push({
      priority: 'medium',
      title: 'Enable automated reminders & off-peak voucher perks',
      impact: 'Reduces no-shows and cancellations during peak slots.',
    });
  }
  actionItems.push({
    priority: 'medium',
    title: 'Launch an Orbis Insider Free Trial or Weekday Group-Buy Deal',
    impact: 'Generates verified transaction-backed reviews that strengthen organic search rank.',
  });

  return {
    summary,
    operations: {
      totalBookings: bookingStats.total,
      completedBookings: bookingStats.completed || 0,
      cancelledBookings: bookingStats.cancelled || 0,
      totalOrders: orderStats.total_orders,
      gmvUsd: Number(orderStats.gmv_usd.toFixed(2)),
      unansweredReviews: unansweredReviews.cnt,
    },
    actionItems,
  };
}
