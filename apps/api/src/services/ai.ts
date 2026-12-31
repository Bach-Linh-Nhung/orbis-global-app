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
  kids_parks: ['kids', 'family', 'park', 'children', 'playground', 'theme park', 'trẻ em', 'gia đình', 'công viên', '亲子', '游乐', 'أطفال'],
  education: ['class', 'course', 'school', 'language', 'academy', 'tutor', 'workshop', 'training', 'học', 'giáo dục', 'ngoại ngữ', 'đào tạo', '教育', '培训', 'تعليم'],
  healthcare: ['clinic', 'hospital', 'doctor', 'dental', 'dentist', 'checkup', 'medical', 'health', 'sức khỏe', 'nha khoa', 'phòng khám', 'khám bệnh', '医疗', '齿科', 'عيادة'],
  pets: ['pet', 'dog', 'cat', 'vet', 'veterinary', 'grooming', 'boarding', 'thú cưng', 'thú y', 'chó', 'mèo', '宠物', 'حيوانات'],
  wedding: ['wedding', 'photo', 'studio', 'event', 'bridal', 'banquet', 'cưới', 'chụp ảnh', 'sự kiện', '结婚', '摄影', 'زفاف'],
  home_services: ['clean', 'cleaning', 'plumber', 'electrician', 'ac repair', 'home service', 'moving', 'vệ sinh', 'sửa nhà', 'điện nước', 'giúp việc', '家政', 'تنظيف'],
  auto: ['car', 'auto', 'mechanic', 'car wash', 'detailing', 'ev', 'electric vehicle', 'tire', 'garage', 'motorbike', 'ô tô', 'xe máy', 'xe điện', 'sửa xe', 'rửa xe', '汽车', '洗车', 'سيارة'],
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

  // Extract intents (use word boundaries for ASCII keywords so 'ev' never matches 'review'/'service'!)
  const escapeRx = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const matchedCategories: string[] = [];
  for (const [slug, keywords] of Object.entries(VERTICAL_INTENT_KEYWORDS)) {
    const matched = keywords.some((kw) => {
      if (/^[a-z0-9\s-]+$/i.test(kw)) {
        return new RegExp(`\\b${escapeRx(kw)}\\b`, 'i').test(englishQuery);
      }
      return englishQuery.includes(kw);
    });
    if (matched) {
      matchedCategories.push(slug);
    }
  }

  const stripVi = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D');
  const strippedQuery = stripVi(originalQuery);
  const strippedLower = strippedQuery.toLowerCase();

  // Extract budget preference (prefix OR postfix, 10 languages, no-diacritics VN, 万/k/triệu, multi-currency)
  let maxPriceTier: number | null = null;
  let minPriceTier: number | null = null;
  let maxBudgetUsd: number | null = null;
  let parsedBudgetLabel: string | null = null;
  const CURRENCY_TO_USD: Record<string, { rate: number; label: string }> = {
    usd: { rate: 1, label: 'USD' },
    $: { rate: 1, label: 'USD' },
    vnd: { rate: 25400, label: 'VND' },
    vnđ: { rate: 25400, label: 'VND' },
    đ: { rate: 25400, label: 'VND' },
    đồng: { rate: 25400, label: 'VND' },
    dong: { rate: 25400, label: 'VND' },
    越南盾: { rate: 25400, label: 'VND' },
    jpy: { rate: 152, label: 'JPY' },
    円: { rate: 152, label: 'JPY' },
    '¥': { rate: 152, label: 'JPY' },
    krw: { rate: 1380, label: 'KRW' },
    원: { rate: 1380, label: 'KRW' },
    '₩': { rate: 1380, label: 'KRW' },
    eur: { rate: 0.92, label: 'EUR' },
    '€': { rate: 0.92, label: 'EUR' },
    gbp: { rate: 0.79, label: 'GBP' },
    '£': { rate: 0.79, label: 'GBP' },
    thb: { rate: 35.5, label: 'THB' },
    '฿': { rate: 35.5, label: 'THB' },
    sgd: { rate: 1.35, label: 'SGD' },
    aed: { rate: 3.67, label: 'AED' },
  };
  const budgetRxPrefix =
    /(?:tối đa|toi da|dưới|duoi|<=|under|max(?:imum)?|below|ngân sách|ngan sach|budget(?:\s+maximum)?|presupuesto(?:\s+máximo)?|höchstens|maximal|予算(?:は|上限)?|以下|上限|예산(?:은|을)?|이하|최대|预算(?:为)?|以内|不超过|حد أقصى|أقل من|ไม่เกิน)\s*([\d.,]+)\s*(万|만|千|k|nghìn|nghin|ngàn|ngan|triệu|trieu|tr|m)?\s*(vnd|vnđ|đồng|dong|đ|越南盾|jpy|円|¥|krw|원|₩|eur|€|gbp|£|thb|฿|sgd|aed|usd|\$)?/i;
  const budgetRxPostfix =
    /([\d.,]+)\s*(万|만|千|k|nghìn|nghin|ngàn|ngan|triệu|trieu|tr|m)?\s*(vnd|vnđ|đồng|dong|đ|越南盾|jpy|円|¥|krw|원|₩|eur|€|gbp|£|thb|฿|sgd|aed|usd|\$)?\s*(?:以内|以下|이하|이내|or less|or under)/i;
  const numBudgetMatch =
    originalQuery.match(budgetRxPrefix) ||
    strippedQuery.match(budgetRxPrefix) ||
    originalQuery.match(budgetRxPostfix) ||
    strippedQuery.match(budgetRxPostfix);
  if (numBudgetMatch) {
    const rawNum = Number(numBudgetMatch[1].replace(/[.,](?=\d{3}\b)/g, '').replace(',', '.'));
    const multUnit = (numBudgetMatch[2] || '').toLowerCase();
    const curUnit = (numBudgetMatch[3] || '').toLowerCase();
    if (!Number.isNaN(rawNum) && rawNum > 0) {
      let amount = rawNum;
      if (multUnit === '万' || multUnit === '만') amount *= 10_000;
      else if (multUnit === 'triệu' || multUnit === 'trieu' || multUnit === 'tr' || multUnit === 'm') amount *= 1_000_000;
      else if (multUnit === 'k' || multUnit === 'nghìn' || multUnit === 'nghin' || multUnit === 'ngàn' || multUnit === 'ngan' || multUnit === '千') amount *= 1_000;

      if (curUnit && CURRENCY_TO_USD[curUnit]) {
        const { rate, label } = CURRENCY_TO_USD[curUnit];
        maxBudgetUsd = amount / rate;
        parsedBudgetLabel = label === 'USD' ? `≤ $${amount.toLocaleString('en-US')}` : `≤ ${Math.round(amount).toLocaleString('vi-VN')} ${label}`;
      } else if (multUnit === 'triệu' || multUnit === 'trieu' || multUnit === 'tr' || multUnit === 'k' || multUnit === 'nghìn' || multUnit === 'nghin' || multUnit === 'ngàn' || multUnit === 'ngan' || amount >= 10_000) {
        maxBudgetUsd = amount / 25400;
        parsedBudgetLabel = `≤ ${Math.round(amount).toLocaleString('vi-VN')} VND`;
      } else {
        maxBudgetUsd = amount;
        parsedBudgetLabel = `≤ $${amount.toLocaleString('en-US')}`;
      }
    }
  }
  if (/\b(cheap|budget|affordable|inexpensive|rẻ|re|gia re|bình dân|binh dan|tiết kiệm|tiet kiem|平价|便宜)\b/i.test(`${englishQuery} ${strippedLower}`)) {
    maxPriceTier = 2;
  } else if (/\b(luxury|premium|5-star|five star|fine dining|upscale|high-end|cao cấp|cao cap|sang trọng|sang trong|高端|奢华)\b/i.test(`${englishQuery} ${strippedLower}`)) {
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
    city_hcmc: ['saigon', 'sài gòn', 'sai gon', 'tp.hcm', 'tphcm', 'hcmc', 'hồ chí minh', 'ho chi minh', 'hô chi minh', 'ho chi minh-ville', 'ホーチミン', 'サイゴン', '호찌민시', '호찌민', '호치민시', '호치민', '사이공', '胡志明', '西贡'],
    city_tokyo: ['tokyo', 'đông kinh', 'shibuya', 'shinjuku', 'aoyama', '東京', '渋谷', '新宿', '青山', '도쿄', '시부야'],
    city_seoul: ['seoul', 'gangnam', 'myeongdong', 'ソウル', '江南', '明洞', '서울', '강남', '청담', '首尔'],
    city_nyc: ['new york', 'nyc', 'manhattan', 'brooklyn', 'ニューヨーク', '뉴욕', '纽约'],
    city_dubai: ['dubai', 'marina', 'ドバイ', '두바이', '迪拜'],
    city_singapore: ['singapore', 'sentosa', 'シンガポール', '싱가포르', '新加坡'],
    city_london: ['london', 'luân đôn', 'bloomsbury', 'ロンドン', '런던', '伦敦'],
    city_paris: ['paris', 'ba lê', 'パリ', '파리', '巴黎'],
  };
  let effectiveCityId = params.cityId || '';
  let queryExplicitCityId = '';
  const combinedLower = `${originalQuery.toLowerCase()} ${englishQuery}`;
  for (const c of cities) {
    const aliases = CITY_ALIASES[c.id] || [];
    if (
      combinedLower.includes(c.name.toLowerCase()) ||
      combinedLower.includes(c.slug.toLowerCase()) ||
      combinedLower.includes(c.native_name.toLowerCase()) ||
      aliases.some((alias) => combinedLower.includes(alias))
    ) {
      queryExplicitCityId = c.id;
      effectiveCityId = c.id;
      break;
    }
  }

  // Detect requested cities not yet in active DB (e.g. Hà Nội, Đà Nẵng, Bangkok, Kyoto) — query city ALWAYS overrides dropdown filter!
  const UNSUPPORTED_CITIES: Array<{ rx: RegExp; labels: Record<string, string> }> = [
    { rx: /(hà nội|ha noi|hanoi|ハノイ|하노이|河内)/i, labels: { vi: 'Hà Nội', en: 'Hanoi', ja: 'ハノイ', ko: '하노이', zh: '河内', fr: 'Hanoï', es: 'Hanói', de: 'Hanoi', ar: 'هانوي', th: 'ฮานอย' } },
    { rx: /(đà nẵng|da nang|danang|ダナン|다낭|岘港)/i, labels: { vi: 'Đà Nẵng', en: 'Da Nang', ja: 'ダナン', ko: '다낭', zh: '岘港', fr: 'Da Nang', es: 'Da Nang', de: 'Da Nang', ar: 'دا نانغ', th: 'ดานัง' } },
    { rx: /(bangkok|băng cốc|バンコク|방콕|曼谷)/i, labels: { vi: 'Bangkok', en: 'Bangkok', ja: 'バンコク', ko: '방콕', zh: '曼谷', fr: 'Bangkok', es: 'Bangkok', de: 'Bangkok', ar: 'بانكوك', th: 'กรุงเทพฯ' } },
    { rx: /(kyoto|京都|교토)/i, labels: { vi: 'Kyoto', en: 'Kyoto', ja: '京都', ko: '교토', zh: '京都', fr: 'Kyoto', es: 'Kioto', de: 'Kyoto', ar: 'كيوتو', th: 'เกียวโต' } },
  ];
  let requestedUnsupportedCity: Record<string, string> | null = null;
  if (!queryExplicitCityId) {
    for (const uc of UNSUPPORTED_CITIES) {
      if (uc.rx.test(combinedLower)) {
        effectiveCityId = '';
        requestedUnsupportedCity = uc.labels;
        break;
      }
    }
  }

  // Extract district / neighborhood constraint (e.g. Quận 1 / District 1 / Thảo Điền / Quận 2)
  const DISTRICT_RULES: Array<{ rx: RegExp; tokens: string[]; viLabel: string; enLabel: string }> = [
    { rx: /(?:quận|q\.?|district)\s*1\b/i, tokens: ['district 1', 'quận 1'], viLabel: 'Quận 1', enLabel: 'District 1' },
    { rx: /(?:quận|q\.?|district)\s*2\b|thảo điền|thao dien/i, tokens: ['district 2', 'quận 2', 'thao dien', 'thảo điền'], viLabel: 'Quận 2 / Thảo Điền', enLabel: 'District 2 / Thao Dien' },
    { rx: /(?:quận|q\.?|district)\s*3\b/i, tokens: ['district 3', 'quận 3'], viLabel: 'Quận 3', enLabel: 'District 3' },
    { rx: /(?:quận|q\.?|district)\s*7\b|phú mỹ hưng/i, tokens: ['district 7', 'quận 7', 'phu my hung'], viLabel: 'Quận 7', enLabel: 'District 7' },
    { rx: /bình thạnh|binh thanh/i, tokens: ['binh thanh', 'bình thạnh'], viLabel: 'Bình Thạnh', enLabel: 'Binh Thanh' },
    { rx: /thủ thiêm|thu thiem|sala/i, tokens: ['thu thiem', 'thủ thiêm', 'sala'], viLabel: 'Thủ Thiêm / Sala', enLabel: 'Thu Thiem / Sala' },
  ];
  const requestedDistrict = DISTRICT_RULES.find((d) => d.rx.test(originalQuery) || d.rx.test(strippedQuery)) || null;
  // If user asks for a HCMC district (e.g. "Quận 1", "Thảo Điền") without naming another city, prefer TP.HCM over dropdown filter
  if (requestedDistrict && !queryExplicitCityId && !requestedUnsupportedCity) {
    effectiveCityId = 'city_hcmc';
  }

  // Extract explicit certification (e.g. ISO 99999, JCI, AAHA) or explicit proper-name/code constraint
  const certMatchToken = originalQuery.match(/\b(ISO\s*[-]?\s*\d+|JCI|AAHA|CIDESCO|TUV\s*SUD)\b/i)?.[1]?.trim() || null;
  const nonBudgetCodeMatch = originalQuery
    .replace(/(?:tối đa|toi da|dưới|duoi|under|below|ngân sách|ngan sach|budget|予算|예산|预算)\s*[\d.,]+\s*(?:万|만|千|k|nghìn|nghin|ngàn|ngan|triệu|trieu|tr|m)?\s*(?:vnd|vnđ|đồng|dong|đ|越南盾|jpy|円|¥|krw|원|₩|eur|€|gbp|£|thb|฿|sgd|aed|usd|\$)?/gi, ' ')
    .match(/\b(\d{4,})\b/);
  const explicitNumericCode = nonBudgetCodeMatch?.[1] && !certMatchToken?.includes(nonBudgetCodeMatch[1]) ? nonBudgetCodeMatch[1] : null;
  const cleanedForProper = originalQuery
    .replace(/(?:tối đa|toi da|dưới|duoi|under|below|ngân sách|ngan sach|budget|予算|예산|预算)\s*[\d.,]+\s*(?:万|만|千|k|nghìn|nghin|ngàn|ngan|triệu|trieu|tr|m)?\s*(?:vnd|vnđ|đồng|dong|đ|越南盾|jpy|円|¥|krw|원|₩|eur|€|gbp|£|thb|฿|sgd|aed|usd|\$)?/gi, ' ')
    .replace(/\b(?:quận|quan|q\.?|district)\s*\d+\b/gi, ' ')
    .replace(/\b(?:rẻ|re|giá rẻ|gia re|tốt|tot|uy tín|uy tin|ngon|đẹp|dep|gần đây|gan day|không tồn tại|khong ton tai|non-existent|cheap|affordable|best|good|top)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const alphaNumToken = cleanedForProper
    .replace(/\b\d+(?:k|m|tr)\b/gi, ' ')
    .match(/\b([A-Za-zÀ-ỹ]{2,}\d+|\d+[A-Za-zÀ-ỹ]{2,})\b/)?.[1] || null;
  const properPhraseMatch = cleanedForProper.match(/(?:địa điểm|dia diem|chỗ|cho|nơi|noi|nhà hàng|nha hang|quán|quan|nha khoa|phòng khám|phong kham|spa|khách sạn|khach san|restaurant|clinic|hotel|place|venue)\s+([A-ZÀ-Ỹ][A-Za-zÀ-ỹ0-9\s]{3,40}?)(?:\s+(?:ở|o|tại|tai|in|at|có|co|with)\b|$)/);
  const requestedProperName =
    (properPhraseMatch?.[1] && !/(sài gòn|sai gon|hồ chí minh|ho chi minh|hà nội|ha noi|tokyo|seoul|singapore|dubai|paris|london|new york|quận|quan|district|tphcm|hcmc)/i.test(properPhraseMatch[1])
      ? properPhraseMatch[1].trim()
      : null) || alphaNumToken;

  // Detect specific education level / age-group constraint (ORB-11)
  const EDU_LEVEL_RULES: Array<{ rx: RegExp; matchRx: RegExp; viLabel: string; enLabel: string }> = [
    {
      rx: /(tiểu học|tieu hoc|cấp 1|cap 1|elementary|primary school|grade\s*[1-5]|小学校|초등학교|小学)/i,
      matchRx: /(elementary|primary\s+school|tiểu học|tieu hoc|ages?\s*[6-9]|grade\s*[1-5])/i,
      viLabel: 'Tiểu học',
      enLabel: 'Elementary / Primary School',
    },
    {
      rx: /(mầm non|mam non|mẫu giáo|mau giao|kindergarten|preschool|幼稚園|유치원|幼儿园)/i,
      matchRx: /(kindergarten|preschool|mầm non|mẫu giáo|toddler|ages?\s*[1-5])/i,
      viLabel: 'Mầm non',
      enLabel: 'Preschool / Kindergarten',
    },
    {
      rx: /(đại học|dai hoc|university|college|bachelor|master|大学|대학교)/i,
      matchRx: /(university|college|bachelor|master|đại học)/i,
      viLabel: 'Đại học',
      enLabel: 'University / College',
    },
  ];
  const requestedEduLevel = EDU_LEVEL_RULES.find((e) => e.rx.test(originalQuery) || e.rx.test(strippedQuery)) || null;
  if (requestedEduLevel && !matchedCategories.includes('education')) {
    matchedCategories.push('education');
  }

  // Direct native multilingual keyword matching (never depends solely on external MT!)
  if (/(nha khoa|phòng khám|phong kham|bác sĩ|bệnh viện|y tế|chăm sóc sức khỏe|dentiste|dentista|zahnarzt|طبيب أسنان|ทันตกรรม|歯科|歯医者|デンタル|クリニック|医療|病院|치과|병원|클리닉|의료|건강|牙科|诊所|口腔|医院)/i.test(`${originalQuery} ${strippedQuery}`) && !matchedCategories.includes('healthcare')) {
    matchedCategories.push('healthcare');
  }
  const wantsPetsInAura = /(\b(?:pet|pets|thu cung|thu y|vet|veterinary|dog|dogs|cat|cats)\b|thú cưng|thú y|chó|mèo|ペット|반려동물|宠物)/i.test(`${originalQuery} ${strippedQuery}`);
  if (/(\b(?:spa|massage)\b|xông hơi|thư giãn|dưỡng sinh|スパ|マッサージ|温泉|エステ|스파|마사지|水疗|按摩)/i.test(originalQuery) && !matchedCategories.includes('spa')) {
    matchedCategories.push('spa');
  }
  if (/(\b(?:nail|nails|hair|barber)\b|làm tóc|làm móng|salon tóc|gội đầu|ヘッドスパ|헤드스파|헤어|네일|美发|美甲)/i.test(originalQuery) && !matchedCategories.includes('beauty')) {
    matchedCategories.push('beauty');
  }
  if (/(nhà hàng|ẩm thực|ăn uống|quán ăn|cà phê|レストラン|グルメ|寿司|ラーメン|カフェ|맛집|레스토랑|식당|카페|餐厅|美食)/i.test(originalQuery) && !matchedCategories.includes('dining')) {
    matchedCategories.push('dining');
  }
  if (/(khách sạn|\bkhach san\b|lưu trú|\bluu tru\b|nghỉ dưỡng|\bnghi duong\b|ホテル|旅館|宿泊|호텔|숙소|리조트|酒店|住宿)/i.test(`${originalQuery} ${strippedQuery}`) && !matchedCategories.includes('hotels')) {
    matchedCategories.push('hotels');
  }
  if (/(\b(?:xe dien|xe may|o to|xe hoi|sua xe|rua xe|electric vehicle|ev|car repair|motorbike|garage)\b|xe điện|xe máy|ô tô|xe hơi|sửa xe|rửa xe)/i.test(`${originalQuery} ${strippedQuery}`) && !matchedCategories.includes('auto')) {
    matchedCategories.push('auto');
  }
  if (wantsPetsInAura) {
    if (!matchedCategories.includes('pets')) matchedCategories.push('pets');
    for (const nonPet of ['spa', 'healthcare', 'beauty']) {
      const idx = matchedCategories.indexOf(nonPet);
      if (idx !== -1) matchedCategories.splice(idx, 1);
    }
  }
  if (matchedCategories.includes('auto')) {
    const idxHome = matchedCategories.indexOf('home_services');
    if (idxHome !== -1) matchedCategories.splice(idxHome, 1);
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

  // Strictly scope to detected city AND vertical when matched; NEVER pad unrelated verticals (e.g. HomeCraft/Spa/Vet for Elementary School or EV Repair!)
  const cityFiltered = effectiveCityId ? allRows.filter((r) => r.city_id === effectiveCityId) : allRows;
  const cityPool = cityFiltered.length > 0 ? cityFiltered : allRows;
  const verticalFiltered =
    matchedCategories.length > 0
      ? cityPool.filter((r) => matchedCategories.includes(String(r.category_slug)))
      : cityPool;
  const crossCitySameVertical =
    matchedCategories.length > 0 && verticalFiltered.length === 0
      ? allRows.filter((r) => matchedCategories.includes(String(r.category_slug)))
      : [];
  const rows = verticalFiltered.length > 0 ? verticalFiltered : crossCitySameVertical;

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
    beauty: 'Tóc, Nail & Làm đẹp',
    spa: 'Spa & Thư giãn',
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

  const targetLang = params.targetLang || detectedLang;
  const jaCityMap: Record<string, string> = { city_hcmc: 'ホーチミン市', city_tokyo: '東京', city_seoul: 'ソウル', city_singapore: 'シンガポール', city_dubai: 'ドバイ', city_nyc: 'ニューヨーク', city_london: 'ロンドン', city_paris: 'パリ' };
  const koCityMap: Record<string, string> = { city_hcmc: '호찌민시', city_tokyo: '도쿄', city_seoul: '서울', city_singapore: '싱가포르', city_dubai: '두바이', city_nyc: '뉴욕', city_london: '런던', city_paris: '파리' };
  const zhCityMap: Record<string, string> = { city_hcmc: '胡志明市', city_tokyo: '东京', city_seoul: '首尔', city_singapore: '新加坡', city_dubai: '迪拜', city_nyc: '纽约', city_london: '伦敦', city_paris: '巴黎' };
  const jaCatMap: Record<string, string> = { healthcare: '医療・歯科', beauty: 'スパ・美容', dining: 'グルメ', hotels: 'ホテル', fitness: 'フィットネス', hair_nail: 'ヘア・ネイル', pets: 'ペット' };
  const koCatMap: Record<string, string> = { healthcare: '의료·치과', beauty: '스파·뷰티', dining: '맛집·다이닝', hotels: '호텔·숙소', fitness: '피트니스', hair_nail: '헤어·네일', pets: '반려동물' };
  const zhCatMap: Record<string, string> = { healthcare: '医疗牙科', beauty: '水疗美容', dining: '美食餐饮', hotels: '酒店住宿', fitness: '健身运动', hair_nail: '美发美甲', pets: '宠物服务' };

  const scored = rows.map((row) => {
    let score = 0;
    const reasons: string[] = [];
    const cid = String(row.city_id);
    const cslug = String(row.category_slug);
    const rowCityVi = viCityMap[cid] || String(row.city_name);
    const rowCatVi = viCategoryMap[cslug] || String(row.category_name);
    const rowCityLoc = targetLang === 'ja' ? jaCityMap[cid] || String(row.city_name) : targetLang === 'ko' ? koCityMap[cid] || String(row.city_name) : targetLang === 'zh' ? zhCityMap[cid] || String(row.city_name) : isVi ? rowCityVi : String(row.city_name);
    const rowCatLoc = targetLang === 'ja' ? jaCatMap[cslug] || String(row.category_name) : targetLang === 'ko' ? koCatMap[cslug] || String(row.category_name) : targetLang === 'zh' ? zhCatMap[cslug] || String(row.category_name) : isVi ? rowCatVi : String(row.category_name);

    if (requestedUnsupportedCity) {
      const reqCityLabel = requestedUnsupportedCity[targetLang] || requestedUnsupportedCity.en;
      score -= 40;
      reasons.unshift(
        isVi
          ? `Khác thành phố (tại ${rowCityVi} — chưa có tại ${reqCityLabel})`
          : `Different city (in ${rowCityLoc} — not in ${reqCityLabel})`
      );
    } else if (effectiveCityId && row.city_id === effectiveCityId) {
      score += 32;
      const locByLang: Record<string, string> = {
        vi: `Tại ${rowCityVi}`,
        ja: `エリア: ${rowCityLoc}`,
        ko: `위치: ${rowCityLoc}`,
        zh: `位于 ${rowCityLoc}`,
        fr: `Situé à ${rowCityLoc}`,
        es: `Ubicado en ${rowCityLoc}`,
        de: `Standort: ${rowCityLoc}`,
        ar: `الموقع: ${rowCityLoc}`,
        th: `ตั้งอยู่ใน ${rowCityLoc}`,
      };
      reasons.push(locByLang[targetLang] || `Located in ${row.city_name}`);
    } else if (effectiveCityId && row.city_id !== effectiveCityId) {
      const reqCityObj = cities.find((c) => c.id === effectiveCityId);
      const reqCityLabel = reqCityObj ? (isVi ? viCityMap[reqCityObj.id] || reqCityObj.name : reqCityObj.name) : effectiveCityId;
      score -= 40;
      reasons.unshift(
        isVi
          ? `Khác thành phố (tại ${rowCityVi} — chưa có tại ${reqCityLabel})`
          : `Different city (in ${rowCityLoc} — not in ${reqCityLabel})`
      );
    }
    const rowDistrictLower = `${String(row.district || '')} ${String(row.address || '')}`.toLowerCase();
    const districtMatch = !requestedDistrict
      ? true
      : requestedDistrict.tokens.some((tok) => rowDistrictLower.includes(tok));
    if (requestedDistrict) {
      if (districtMatch) {
        score += 28;
        reasons.push(isVi ? `Đúng khu vực: ${requestedDistrict.viLabel}` : `District match: ${requestedDistrict.enLabel}`);
      } else {
        score -= 30;
        reasons.unshift(isVi ? `Khác quận (${String(row.district || 'chưa rõ')} — bạn tìm ${requestedDistrict.viLabel})` : `Different district (${String(row.district || 'unknown')} — requested ${requestedDistrict.enLabel})`);
      }
    }
    const verticalMatch = matchedCategories.length === 0 || matchedCategories.includes(cslug);
    if (matchedCategories.length > 0 && verticalMatch) {
      score += 45;
      const catByLang: Record<string, string> = {
        vi: `Đúng ngành nghề: ${rowCatVi}`,
        ja: `分野一致: ${rowCatLoc}`,
        ko: `업종 일치: ${rowCatLoc}`,
        zh: `行业匹配: ${rowCatLoc}`,
        fr: `Secteur exact : ${rowCatLoc}`,
        es: `Sector exacto: ${rowCatLoc}`,
        de: `Passende Branche: ${rowCatLoc}`,
        ar: `تطابق القطاع: ${rowCatLoc}`,
        th: `ตรงหมวดหมู่: ${rowCatLoc}`,
      };
      reasons.push(catByLang[targetLang] || `Exact vertical match: ${row.category_name}`);
    }
    if (maxBudgetUsd !== null) {
      const spendUsd = Number(row.avg_spend_usd || 0);
      if (spendUsd <= maxBudgetUsd) {
        score += 20;
        const inB: Record<string, string> = {
          vi: 'Phù hợp ngân sách',
          ja: '予算内',
          ko: '예산 내',
          zh: '符合预算',
          fr: 'Dans le budget',
          es: 'Dentro del presupuesto',
          de: 'Im Budget',
          ar: 'ضمن الميزانية',
          th: 'อยู่ในงบประมาณ',
        };
        reasons.push(inB[targetLang] || 'Within budget');
      } else {
        score -= 25;
        const vndStr = Math.round(spendUsd * 25400).toLocaleString('vi-VN');
        const overB: Record<string, string> = {
          vi: `Ngoài ngân sách (TB ~${vndStr} ₫)`,
          ja: `予算超過（参考 ~$${spendUsd}）`,
          ko: `예산 초과 (참고 ~$${spendUsd})`,
          zh: `超出预算（参考约 ${vndStr} ₫）`,
          fr: `Hors budget (moy. ~$${spendUsd})`,
          es: `Fuera de presupuesto (prom. ~$${spendUsd})`,
          de: `Über Budget (Ø ~$${spendUsd})`,
          ar: `أعلى من الميزانية (متوسط ~$${spendUsd})`,
          th: `เกินงบประมาณ (เฉลี่ย ~$${spendUsd})`,
        };
        reasons.unshift(overB[targetLang] || `Above budget (avg $${spendUsd})`);
      }
    }
    if (maxPriceTier && Number(row.price_tier) <= maxPriceTier) {
      score += 14;
      reasons.push(
        targetLang === 'ja'
          ? '予算に合う選択肢'
          : targetLang === 'ko'
          ? '합리적인 예산에 적합'
          : isVi
          ? 'Phù hợp ngân sách tiết kiệm'
          : 'Fits budget-friendly preference'
      );
    }
    if (minPriceTier && Number(row.price_tier) >= minPriceTier) {
      score += 14;
      reasons.push(
        targetLang === 'ja'
          ? 'プレミアム体験に最適'
          : targetLang === 'ko'
          ? '프리미엄 경험에 적합'
          : isVi
          ? 'Phù hợp trải nghiệm cao cấp'
          : 'Matches luxury / premium preference'
      );
    }

    const haystack = `${row.name} ${row.local_name} ${row.tagline} ${row.description} ${row.tags} ${row.district} ${row.vertical_attributes}`.toLowerCase();
    const certVerified = !certMatchToken || haystack.includes(certMatchToken.toLowerCase());
    if (!certVerified) {
      score -= 35;
      reasons.unshift(isVi ? `Chưa xác minh chứng nhận: ${certMatchToken}` : `Unverified certification: ${certMatchToken}`);
    }
    const properNameMatched =
      (!explicitNumericCode || haystack.includes(explicitNumericCode)) &&
      (!requestedProperName || haystack.includes(requestedProperName.toLowerCase()));
    if (!properNameMatched) {
      score -= 40;
      const missingLabel = requestedProperName || explicitNumericCode || '';
      reasons.unshift(isVi ? `Không khớp tên riêng yêu cầu (${missingLabel})` : `Does not match requested name (${missingLabel})`);
    }
    const eduLevelMatched = !requestedEduLevel || requestedEduLevel.matchRx.test(haystack);
    if (!eduLevelMatched && requestedEduLevel) {
      score -= 35;
      reasons.unshift(
        isVi
          ? `Không khớp cấp học yêu cầu (${requestedEduLevel.viLabel})`
          : `Does not match requested level (${requestedEduLevel.enLabel})`
      );
    }
    let keywordMatches = 0;
    for (const term of queryTerms) {
      if (haystack.includes(term)) {
        keywordMatches += 1;
        score += 8;
      }
    }
    // When no vertical was matched (e.g. "Kurokawa Aoyama" or typo "nha khia Sai Gon"), require content terms to actually match the venue!
    const strippedCityAndNoise = cleanedForProper
      .toLowerCase()
      .replace(/(?:sài gòn|sai gon|hồ chí minh|ho chi minh|hà nội|ha noi|tokyo|seoul|singapore|dubai|paris|london|new york|tphcm|hcmc)/gi, ' ')
      .replace(/\b(?:tìm|tim|ở|o|tại|tai|địa điểm|dia diem|chỗ|cho|nơi|noi|có|co|nào|nao|find|in|at|near|the|for|and|with)\b/gi, ' ')
      .trim();
    const uncategorizedTerms =
      matchedCategories.length === 0
        ? strippedCityAndNoise.split(/\s+/).filter((w) => w.length >= 2)
        : [];
    const uncategorizedMatched =
      uncategorizedTerms.length === 0 ||
      uncategorizedTerms.every((t) => haystack.includes(t) || stripVi(haystack).toLowerCase().includes(stripVi(t).toLowerCase()));
    if (uncategorizedTerms.length > 0) {
      if (uncategorizedMatched) {
        score += 120;
      } else {
        score -= 40;
        reasons.unshift(
          isVi
            ? `Chưa khớp tên hoặc từ khóa yêu cầu (${strippedCityAndNoise})`
            : `Does not match requested name/keyword (${strippedCityAndNoise})`
        );
      }
    }
    if (keywordMatches > 0) {
      const kwByLang: Record<string, string> = {
        vi: `Khớp ${keywordMatches} tiêu chí bạn tìm`,
        ja: `条件に${keywordMatches}件一致`,
        ko: `검색 조건 ${keywordMatches}개 일치`,
        zh: `匹配 ${keywordMatches} 项偏好`,
        fr: `Correspond à ${keywordMatches} critère(s)`,
        es: `Coincide con ${keywordMatches} criterio(s)`,
        de: `Passt zu ${keywordMatches} Kriterium/Kriterien`,
        ar: `يطابق ${keywordMatches} من تفضيلاتك`,
        th: `ตรงกับ ${keywordMatches} เงื่อนไขที่ค้นหา`,
      };
      reasons.push(kwByLang[targetLang] || `Matches ${keywordMatches} specific preferences`);
    }

    const rating = Number(row.rating || 0);
    score += rating * 4;
    if (rating >= 4.7) {
      const rtByLang: Record<string, string> = {
        vi: `Đánh giá cao ${rating.toFixed(1)}★ (${row.review_count} đánh giá xác thực)`,
        ja: `高評価 ${rating.toFixed(1)}★ (${row.review_count}件の認証レビュー)`,
        ko: `높은 평점 ${rating.toFixed(1)}★ (검증 리뷰 ${row.review_count}건)`,
        zh: `高分推荐 ${rating.toFixed(1)}★ (${row.review_count}条评价)`,
        fr: `Très bien noté ${rating.toFixed(1)}★ (${row.review_count} avis vérifiés)`,
        es: `Muy bien valorado ${rating.toFixed(1)}★ (${row.review_count} reseñas)`,
        de: `Top bewertet ${rating.toFixed(1)}★ (${row.review_count} Bewertungen)`,
        ar: `تقييم عالٍ ${rating.toFixed(1)}★ (${row.review_count} مراجعة موثقة)`,
        th: `คะแนนสูง ${rating.toFixed(1)}★ (${row.review_count} รีวิวยืนยันแล้ว)`,
      };
      reasons.push(rtByLang[targetLang] || `Top-rated ${rating.toFixed(1)}★ (${row.review_count} verified reviews)`);
    }

    const badges = JSON.parse(String(row.ranking_badges || '[]')) as string[];
    if (badges.length > 0) {
      score += 8;
      reasons.push(isVi ? `Đạt danh hiệu ${badges[0]}` : `Awarded ${badges[0]}`);
    }

    const budgetMatch = maxBudgetUsd === null || Number(row.avg_spend_usd || 0) <= maxBudgetUsd;
    const cityMatch = !requestedUnsupportedCity && (!effectiveCityId || row.city_id === effectiveCityId);
    const exactMatch = cityMatch && districtMatch && verticalMatch && budgetMatch && certVerified && properNameMatched && eduLevelMatched && uncategorizedMatched;

    return {
      business: {
        ...row,
        gallery: JSON.parse(String(row.gallery || '[]')),
        tags: JSON.parse(String(row.tags || '[]')),
        ranking_badges: badges,
        vertical_attributes: JSON.parse(String(row.vertical_attributes || '{}')),
      },
      matchScore: Math.round(score),
      exactMatch,
      reasons: reasons.slice(0, 3),
    };
  });

  scored.sort((a, b) => b.matchScore - a.matchScore);
  const topRecommendations = scored.slice(0, 5);

  const exactMatchCount = topRecommendations.filter((r) => r.exactMatch).length;
  const inBudgetCount =
    requestedUnsupportedCity
      ? 0
      : exactMatchCount;
  const overBudgetCount = topRecommendations.length - inBudgetCount;
  const hasMedical = matchedCategories.some((c) => c === 'healthcare' || c === 'spa' || c === 'beauty');
  const cityObj = cities.find((c) => c.id === effectiveCityId);
  const cityLabel = requestedUnsupportedCity
    ? requestedUnsupportedCity[targetLang] || requestedUnsupportedCity.en
    : cityObj
    ? isVi
      ? viCityMap[cityObj.id] || cityObj.name
      : cityObj.name
    : '';

  const buildReplyForLang = (lang: string): string => {
    const cName = cityObj
      ? lang === 'vi'
        ? viCityMap[cityObj.id] || cityObj.name
        : lang === 'ja'
        ? jaCityMap[cityObj.id] || cityObj.name
        : lang === 'ko'
        ? koCityMap[cityObj.id] || cityObj.name
        : lang === 'zh'
        ? zhCityMap[cityObj.id] || cityObj.name
        : lang === 'fr' && cityObj.id === 'city_hcmc'
        ? 'Hô Chi Minh-Ville'
        : cityObj.name
      : lang === 'vi'
      ? 'Toàn cầu'
      : lang === 'ja'
      ? 'グローバル'
      : lang === 'ko'
      ? '글로벌'
      : lang === 'zh'
      ? '全球'
      : lang === 'fr'
      ? 'Monde'
      : 'Global';

    if (lang === 'vi') {
      let msg = `Trợ lý AI Orbis Aura đã lọc từ cơ sở dữ liệu xác thực cho nhu cầu "${safeDisplayQuery}"`;
      if (requestedUnsupportedCity) {
        msg += ` tại ${cityLabel}`;
        if (matchedCategories.length > 0) msg += ` (ngành: ${matchedCategories.map((c) => viCategoryMap[c] || c).join(', ')})`;
        msg += `. Hiện hệ thống chưa có cơ sở phù hợp tại ${cityLabel} (0 kết quả khớp); dưới đây là ${topRecommendations.length} gợi ý tham khảo ở thành phố khác${maxBudgetUsd !== null ? ' và ngoài ngân sách' : ''}:`;
      } else {
        if (cityObj) msg += ` tại ${cityLabel}`;
        if (requestedDistrict) msg += ` (${requestedDistrict.viLabel})`;
        if (matchedCategories.length > 0) msg += ` (ngành: ${matchedCategories.map((c) => viCategoryMap[c] || c).join(', ')})`;
        if (inBudgetCount === 0) {
          msg += `. Không có địa điểm nào khớp toàn bộ điều kiện (quận/ngành/ngân sách); dưới đây là ${overBudgetCount} gợi ý gần đúng để tham khảo:`;
        } else if (overBudgetCount > 0) {
          msg += `. Có ${inBudgetCount} địa điểm khớp chính xác toàn bộ điều kiện (và ${overBudgetCount} gợi ý gần đúng ngoài điều kiện để tham khảo):`;
        } else {
          msg += `. Hiện hệ thống có ${inBudgetCount} địa điểm khớp chính xác (không chịu ảnh hưởng quảng cáo):`;
        }
      }
      if (hasMedical) msg += ' Lưu ý y tế: Thông tin chỉ mang tính tham khảo cơ sở dịch vụ, vui lòng tham vấn trực tiếp bác sĩ có chứng chỉ hành nghề.';
      return msg;
    }
    if (lang === 'ja') {
      const jaCats = matchedCategories.map((c) => jaCatMap[c] || c).join('・');
      let msg = inBudgetCount === 0
        ? `ご指定の予算内に一致する施設が見つかりませんでした（エリア：${cName}）。以下は予算外の参考候補 ${overBudgetCount}件です：`
        : overBudgetCount > 0
        ? `ご希望の「${safeDisplayQuery}」に合う予算内の${jaCats || '施設'}が${inBudgetCount}件見つかりました（予算外の参考候補 ${overBudgetCount}件を含む／エリア：${cName}）：`
        : `ご希望の「${safeDisplayQuery}」に合う${jaCats || '施設'}が${inBudgetCount}件見つかりました（エリア：${cName}）。広告の影響を受けない認証済みデータに基づく結果です。`;
      if (hasMedical) msg += ' ※医療・健康に関するご注意：掲載情報は施設案内の参考情報であり、診療・治療については必ず有資格の医師に直接ご相談ください。';
      return msg;
    }
    if (lang === 'ko') {
      const koCats = matchedCategories.map((c) => koCatMap[c] || c).join('·');
      let msg = inBudgetCount === 0
        ? `요청하신 예산에 정확히 맞는 장소를 찾지 못했습니다 (지역: ${cName}). 아래는 예산 외 참고 추천 ${overBudgetCount}곳입니다:`
        : overBudgetCount > 0
        ? `요청하신 "${safeDisplayQuery}" 조건의 예산 내 ${koCats || '장소'} ${inBudgetCount}곳을 찾았습니다 (예산 초과 참고 ${overBudgetCount}곳 포함, 지역: ${cName}):`
        : `요청하신 "${safeDisplayQuery}" 조건에 맞는 ${koCats || '장소'} ${inBudgetCount}곳을 찾았습니다 (지역: ${cName}). 광고 영향 없는 검증 데이터 기준입니다.`;
      if (hasMedical) msg += ' ※의료 안내: 본 정보는 시설 탐색 참고용이며, 정확한 진료 및 상담은 반드시 면허를 보유한 전문 의료진과 직접 상의하시기 바랍니다.';
      return msg;
    }
    if (lang === 'zh') {
      const zhCats = matchedCategories.map((c) => zhCatMap[c] || c).join('·');
      let msg = inBudgetCount === 0
        ? `未找到符合您预算的商户（地区：${cName}），以下为超出预算的参考推荐（${overBudgetCount}家）：`
        : overBudgetCount > 0
        ? `已筛选出 ${inBudgetCount} 家符合预算的${zhCats || '商户'}（另有 ${overBudgetCount} 家超出预算的参考推荐，地区：${cName}）：`
        : `已为您从认证数据库中筛选出 ${inBudgetCount} 家符合“${safeDisplayQuery}”的${zhCats || '商户'}（地区：${cName}，不含任何付费广告干扰）：`;
      if (hasMedical) msg += ' ※医疗提示：以上信息仅作机构参考，具体诊疗请务必咨询持证专业医生。';
      return msg;
    }
    if (lang === 'fr') {
      let msg = inBudgetCount === 0
        ? `Aucun établissement ne correspond à votre budget maximum (${cName}). Voici ${overBudgetCount} suggestion(s) de référence hors budget :`
        : overBudgetCount > 0
        ? `${inBudgetCount} résultat(s) dans votre budget pour « ${safeDisplayQuery} » à ${cName} (et ${overBudgetCount} option(s) hors budget à titre indicatif) :`
        : `Orbis Aura AI a trouvé ${inBudgetCount} résultat(s) vérifié(s) pour « ${safeDisplayQuery} » à ${cName} (sans influence publicitaire) :`;
      if (hasMedical) msg += ' Avis médical : informations à titre indicatif uniquement ; veuillez consulter un praticien diplômé.';
      return msg;
    }
    if (lang === 'es') {
      let msg = inBudgetCount === 0
        ? `No se encontraron establecimientos dentro de su presupuesto en ${cName}. Aquí tiene ${overBudgetCount} opción(es) de referencia fuera de presupuesto:`
        : overBudgetCount > 0
        ? `Se encontraron ${inBudgetCount} coincidencia(s) dentro del presupuesto en ${cName} (y ${overBudgetCount} opción(es) fuera de presupuesto):`
        : `Orbis Aura AI encontró ${inBudgetCount} resultado(s) verificado(s) para "${safeDisplayQuery}" en ${cName} (sin influencia publicitaria):`;
      if (hasMedical) msg += ' Aviso médico: información solo orientativa; consulte directamente con un profesional sanitario autorizado.';
      return msg;
    }
    if (lang === 'de') {
      let msg = inBudgetCount === 0
        ? `Keine passenden Einträge innerhalb Ihres Budgets in ${cName} gefunden. Hier sind ${overBudgetCount} Referenzvorschläge über dem Budget:`
        : overBudgetCount > 0
        ? `${inBudgetCount} Treffer im Budget in ${cName} gefunden (zuzüglich ${overBudgetCount} Empfehlung(en) über dem Budget):`
        : `Orbis Aura KI hat ${inBudgetCount} verifizierte(n) Treffer für „${safeDisplayQuery}“ in ${cName} gefunden (ohne Werbeeinfluss):`;
      if (hasMedical) msg += ' Medizinischer Hinweis: Nur zur Orientierung; bitte konsultieren Sie einen zugelassenen Arzt.';
      return msg;
    }
    if (lang === 'ar') {
      let msg = inBudgetCount === 0
        ? `لم يتم العثور على أماكن ضمن ميزانيتك المحددة (${cName}). إليك ${overBudgetCount} خيار(ات) مرجعية تتجاوز الميزانية:`
        : overBudgetCount > 0
        ? `تم العثور على ${inBudgetCount} نتيجة مطابقة ضمن الميزانية في ${cName} (بالإضافة إلى ${overBudgetCount} خيار خارج الميزانية):`
        : `وجد مساعد أوربس أورا ${inBudgetCount} نتيجة موثقة لـ "${safeDisplayQuery}" في ${cName} (دون أي تأثير إعلاني):`;
      if (hasMedical) msg += ' تنبيه طبي: هذه المعلومات استرشادية فقط؛ يرجى استشارة طبيب مرخص مباشرة.';
      return msg;
    }
    if (lang === 'th') {
      let msg = inBudgetCount === 0
        ? `ไม่พบสถานที่ที่อยู่ในงบประมาณของคุณใน ${cName} ด้านล่างนี้คือ ${overBudgetCount} ตัวเลือกอ้างอิงที่เกินงบประมาณ:`
        : overBudgetCount > 0
        ? `พบ ${inBudgetCount} สถานที่ที่ตรงตามงบประมาณใน ${cName} (และ ${overBudgetCount} ตัวเลือกอ้างอิงที่เกินงบประมาณ):`
        : `Orbis Aura AI พบ ${inBudgetCount} สถานที่ที่ผ่านการยืนยันสำหรับ "${safeDisplayQuery}" ใน ${cName} (ปราศจากโฆษณาแทรกแซง):`;
      if (hasMedical) msg += ' หมายเหตุทางการแพทย์: ข้อมูลนี้ใช้เพื่อประกอบการค้นหาเท่านั้น โปรดปรึกษาแพทย์ผู้มีใบอนุญาตโดยตรง';
      return msg;
    }
    let msg = `Orbis Aura AI filtered verified ORBIS listings for "${safeDisplayQuery}"`;
    if (cityObj) msg += ` in ${cityObj.name}`;
    if (inBudgetCount === 0) {
      msg += `. No exact match within your requested budget; showing ${overBudgetCount} closest out-of-budget reference option(s):`;
    } else if (overBudgetCount > 0) {
      msg += `. Found ${inBudgetCount} exact match(es) within budget (plus ${overBudgetCount} higher-priced reference option(s) outside budget):`;
    } else {
      msg += `. Found ${inBudgetCount} exact verified match(es) ranked strictly on trust and organic reviews (zero paid ad influence):`;
    }
    if (hasMedical) msg += ' Medical notice: Listings are for venue discovery only; please consult a licensed healthcare practitioner.';
    return msg;
  };

  let reply = buildReplyForLang(targetLang);
  if (hasSensitivePii) {
    reply = isVi
      ? `⚠ Lưu ý bảo mật (Luật Bảo vệ Dữ liệu cá nhân 2025): Hệ thống đã tự động ẩn chuỗi số cá nhân nhạy cảm. Vui lòng không nhập số điện thoại riêng, CCCD hoặc số thẻ vào khung chat. ${reply}`
      : `⚠ Privacy Notice: Sensitive numeric identifiers were masked. Please avoid sharing personal phone numbers, IDs, or card numbers in chat. ${reply}`;
  }

  const EXPLAIN_BY_LANG: Record<string, string> = {
    vi: 'Kết quả do Trợ lý AI Orbis Aura tổng hợp từ dữ liệu địa điểm xác thực của ORBIS, xếp hạng tự nhiên và tách biệt hoàn toàn với quảng cáo (tuân thủ Luật AI 2025 & Luật Bảo vệ người tiêu dùng).',
    en: 'Orbis Aura parses multilingual intent and ranks strictly on organic ratings, verified visit density, and vertical attribute fit. Sponsored ads never influence Aura rankings.',
    ja: 'Orbis Aura は多言語の意図を解析し、認証済みレビュー・信頼指数・業種適合度のみで順位付けしています（広告による順位操作はありません）。',
    ko: 'Orbis Aura는 다국어 의도를 분석해 검증된 방문 리뷰와 신뢰 지수만으로 순위를 산정하며 광고의 영향을 받지 않습니다.',
    zh: 'Orbis Aura 基于多语言意图解析，仅依据真实评价、可信度与行业匹配度排序，绝不受付费广告影响。',
    fr: 'Orbis Aura analyse votre demande et classe les lieux uniquement selon les avis vérifiés et la pertinence métier, sans influence publicitaire.',
    es: 'Orbis Aura analiza su solicitud y ordena los resultados únicamente por reseñas verificadas y confianza orgánica, sin influencia publicitaria.',
    de: 'Orbis Aura wertet Ihre Anfrage mehrsprachig aus und sortiert streng nach verifizierten Bewertungen und Vertrauen – ohne Werbeeinfluss.',
    ar: 'يحلل مساعد أوربس أورا طلبك ويرتب النتائج بناءً على التقييمات الموثقة ومؤشر الثقة فقط، دون أي تأثير إعلاني.',
    th: 'Orbis Aura วิเคราะห์ความต้องการหลายภาษาและจัดอันดับจากรีวิวจริงและดัชนีความน่าเชื่อถือเท่านั้น ปราศจากโฆษณาแทรกแซง',
  };

  return {
    query: safeDisplayQuery,
    detectedLang,
    extractedIntent: {
      city: requestedUnsupportedCity
        ? requestedUnsupportedCity[targetLang] || requestedUnsupportedCity.en
        : cityObj?.name || (isVi ? 'Toàn cầu' : 'Global (All Cities)'),
      district: requestedDistrict ? (isVi ? requestedDistrict.viLabel : requestedDistrict.enLabel) : undefined,
      categories: matchedCategories.length > 0 ? matchedCategories : [isVi ? 'Mọi ngành nghề' : 'All Verticals'],
      budget: parsedBudgetLabel || (maxPriceTier ? (isVi ? 'Tiết kiệm' : 'Budget-Friendly') : minPriceTier ? (isVi ? 'Cao cấp' : 'Premium / Luxury') : (isVi ? 'Linh hoạt' : 'Flexible')),
    },
    reply,
    recommendations: topRecommendations,
    explainability: EXPLAIN_BY_LANG[targetLang] || EXPLAIN_BY_LANG.en,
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
