import crypto from 'node:crypto';
import { db } from '../db/database.js';

export interface TranslationResult {
  originalText: string;
  translatedText: string;
  sourceLang: string;
  targetLang: string;
  provider: string;
  cached: boolean;
}

export function detectLanguage(text: string): string {
  const sample = text.trim();
  if (!sample) return 'en';
  // Arabic script
  if (/[\u0600-\u06FF]/.test(sample)) return 'ar';
  // Korean Hangul
  if (/[\uAC00-\uD7AF\u1100-\u11FF]/.test(sample)) return 'ko';
  // Japanese Hiragana / Katakana
  if (/[\u3040-\u309F\u30A0-\u30FF]/.test(sample)) return 'ja';
  // Thai script
  if (/[\u0E00-\u0E7F]/.test(sample)) return 'th';
  // Chinese Hanzi (without Kana)
  if (/[\u4E00-\u9FFF]/.test(sample)) return 'zh';
  // Vietnamese-exclusive diacritics or Vietnamese function words (avoids false positives on English sentences with "café" / "Khói")
  const hasEnglishCommon = /\b(the|and|for|with|your|from|paid|saved|order|review|merchant|admin|verified|active|pending|status|booking|voucher|discount|instant|queue|points|badges|explore|rankings|global|profile|privacy|terms|disputes|backup)\b/i.test(sample);
  const viExclusive = (sample.match(/[ăđơưĂĐƠƯạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỷỹỵ]/gi) || []).length;
  const viCommonWords = (sample.match(/\b(và|của|rất|không|nhưng|được|người|dịch|vụ|tuyệt|sạch|mình|bạn|quận|khách|phòng|món|tài|khoản|trang|quản|trị)\b/gi) || []).length;
  if ((!hasEnglishCommon && (viExclusive >= 2 || (sample.length < 30 && viExclusive >= 1))) || viCommonWords >= 2) {
    return 'vi';
  }
  const lower = sample.toLowerCase();
  if (/\b(très|avec|pour|dans|bonjour|merci|superbe|excellente|quartier|hôtel|cuisine)\b/.test(lower)) return 'fr';
  if (/\b(muy|excelente|servicio|bueno|gracias|lugar|recomendado|habitación|precio)\b/.test(lower)) return 'es';
  if (/\b(sehr|ausgezeichnet|und|mit|für|wunderbar|empfehlenswert|sauber|freundlich)\b/.test(lower)) return 'de';
  return 'en';
}

function hashText(text: string): string {
  return crypto.createHash('sha256').update(text).digest('hex');
}

async function translateViaGoogleGtx(text: string, sourceLang: string, targetLang: string): Promise<{ text: string; detectedLang: string } | null> {
  try {
    const sl = sourceLang === 'auto' ? 'auto' : sourceLang;
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sl)}&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(text)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 OrbisGlobalTranslator/1.0' },
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as unknown[];
    if (!Array.isArray(data) || !Array.isArray(data[0])) return null;
    const translated = (data[0] as unknown[][])
      .map((segment) => (Array.isArray(segment) && typeof segment[0] === 'string' ? segment[0] : ''))
      .join('');
    const detected = typeof data[2] === 'string' ? data[2] : sourceLang;
    if (!translated) return null;
    return { text: translated, detectedLang: detected };
  } catch {
    return null;
  }
}

async function translateViaMyMemory(text: string, sourceLang: string, targetLang: string): Promise<string | null> {
  try {
    const sl = sourceLang === 'auto' ? detectLanguage(text) : sourceLang;
    if (sl === targetLang) return text;
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text.slice(0, 480))}&langpair=${encodeURIComponent(sl)}|${encodeURIComponent(targetLang)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as { responseData?: { translatedText?: string } };
    const translated = data?.responseData?.translatedText;
    if (!translated || translated.toUpperCase().includes('MYMEMORY WARNING')) return null;
    return translated;
  } catch {
    return null;
  }
}

async function translateViaGemini(text: string, targetLang: string): Promise<string | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `Translate the following local service / user review text accurately and naturally into ISO language "${targetLang}". Return ONLY the translated text without quotes or explanations.\n\n${text}`,
                },
              ],
            },
          ],
        }),
      }
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    return json.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
  } catch {
    return null;
  }
}

export async function translateText(
  text: string,
  targetLang: string,
  sourceLangHint = 'auto'
): Promise<TranslationResult> {
  const cleanText = text.trim();
  const normalizedTarget = targetLang.toLowerCase().split('-')[0];
  const detected = sourceLangHint !== 'auto' ? sourceLangHint : detectLanguage(cleanText);

  if (!cleanText || detected === normalizedTarget) {
    return {
      originalText: cleanText,
      translatedText: cleanText,
      sourceLang: detected,
      targetLang: normalizedTarget,
      provider: 'identity',
      cached: true,
    };
  }

  // Tier 0: Curated editorial Vietnamese dictionary for ORBIS Moments, titles & menus (overrides stale MT cache)
  if (normalizedTarget === 'vi') {
    const CURATED_VI: Record<string, string> = {
      'My Ultimate Self-Care Sunday in Saigon: Herbal Spa + Wood-Fire Dinner':
        'Chủ nhật thư giãn trọn vẹn tại Sài Gòn: Spa thảo mộc + Bữa tối bếp củi',
      '48 Hours of Design & Calm in Tokyo: Ryokan Onsen, Light Art & Omakase':
        '48 giờ tận hưởng Thiết kế & Sự tĩnh lặng tại Tokyo: Ryokan Onsen, Nghệ thuật Ánh sáng & Omakase',
      'Inside Dubai’s Cleanest EV Detailing Lab + Marina Sky-Pool Daycation':
        'Khám phá xưởng chăm sóc xe điện chuẩn mực nhất Dubai + Nghỉ dưỡng hồ bơi tầng thượng Marina',
      'Is the 15-Step Korean Waterfall Head Spa in Cheongdam Worth the Hype?':
        'Gội đầu dưỡng sinh thác nước 15 bước kiểu Hàn tại Cheongdam có thực sự đáng thử?',
      'Skipped the tourist crowds this weekend and combined a 90-minute meridian ritual at Sen Botanical Sanctuary with evening wood-fired dining at Khói Hearth. Used Orbis vouchers and saved over $35 while getting instant verified bookings!':
        'Cuối tuần tránh chốn đông người, mình kết hợp liệu trình dưỡng sinh 90 phút tại Sen Botanical Sanctuary và bữa tối nướng củi tại Khói Hearth. Dùng voucher Orbis giúp tiết kiệm hơn 35 USD và đặt chỗ xác thực ngay lập tức!',
      'Here is my zero-stress Tokyo itinerary for travelers who appreciate craftsmanship: check into Kurokawa Aoyama for rooftop mineral soaking, catch the morning slot at Mirai Light Observatory, and end at Ginza Kuro counter.':
        'Lịch trình Tokyo nhẹ nhàng dành cho tín đồ yêu nghệ thuật thủ công: nhận phòng tại Kurokawa Aoyama để ngâm khoáng trên sân thượng, ghé khung giờ sáng tại Đài quan sát Ánh sáng Mirai và kết thúc bằng bữa omakase tại quầy Ginza Kuro.',
      'Dropped off my EV at Apex Motorsport in Al Quoz for full ceramic coating & battery health diagnostics while spending the afternoon at Al Noor Marina infinity sky-pool. Transparent pricing and zero upselling.':
        'Gửi xe điện tại Apex Motorsport (Al Quoz) để phủ ceramic toàn xe & kiểm tra sức khỏe pin, trong lúc mình thư giãn buổi chiều tại hồ bơi vô cực tầng thượng Al Noor Marina. Giá niêm yết minh bạch, không chèo kéo.',
      'Tested the microscopic scalp scan and botanical mist treatment at Atelier Cheongdam—plus they had fluent English consultation and zero pressure to buy extra ampoules. Full before/after breakdown inside.':
        'Trải nghiệm soi da đầu vi điểm và xông thảo mộc tại Atelier Cheongdam — nhân viên tư vấn tiếng Anh lưu loát, hoàn toàn không ép mua thêm tinh chất. Xem chi tiết đánh giá trước/sau bên trong bài.',
      '1Gbps fiber, podcast booths, barista bar & express Savile-grade garment care':
        'Internet cáp quang 1Gbps, phòng thu podcast, quầy barista & dịch vụ giặt ủi cao cấp chuẩn Savile',
      'Light-filled warehouse workspace in Shoreditch designed for founders, remote travelers, and creative teams, featuring soundproof call pods, boardrooms, and on-site express dry-cleaning.':
        'Không gian làm việc ngập tràn ánh sáng tại Shoreditch dành cho nhà sáng lập, khách công tác từ xa và đội ngũ sáng tạo, trang bị buồng gọi điện cách âm, phòng họp lớn và dịch vụ giặt khô lấy nhanh ngay tại chỗ.',
      'Instant hot-desk / 4h express garment press':
        'Chỗ ngồi linh hoạt tức thì / Giặt ủi nhanh quần áo trong 4 giờ',
      '1Gbps Wi-Fi, focus pods & printing credits':
        'Wi-Fi 1Gbps, buồng làm việc tập trung & hạn mức in ấn',
      '10-seat hinoki counter sourcing daily Toyosu dawn auctions':
        'Quầy gỗ hinoki 10 chỗ ngồi, tuyển chọn hải sản tươi sống từ phiên đấu giá sáng sớm Toyosu mỗi ngày',
      'Architectural strength studio, reformer pilates, Finnish sauna & cold plunge':
        'Phòng tập thể hình kiến trúc hiện đại, Reformer Pilates, xông hơi Phần Lan & bồn ngâm lạnh',
      '4,500m² interactive projection universe & bayfront sky deck':
        'Không gian trình chiếu ánh sáng tương tác 4.500m² & đài ngắm cảnh vịnh Tokyo',
      'Celebrity colorists, 15-step Korean head spa & glass-skin aesthetics':
        'Chuyên gia nhuộm tóc nổi tiếng, gội đầu dưỡng sinh 15 bước kiểu Hàn & chăm sóc da căng bóng',
      'Curated Asian designers, instant tax-free lounge & botanical atrium':
        'Quy tụ nhà thiết kế châu Á tuyển chọn, quầy hoàn thuế tại chỗ & sảnh vườn xanh',
      'AAHA-accredited vet care, cat-only quiet wing, fear-free grooming & live-cam suites':
        'Thú y chuẩn AAHA, khu riêng yên tĩnh cho mèo, spa không căng thẳng & phòng lưu trú có camera 24/7',
      'Ceramic PPF armor, high-voltage EV diagnostics & climate-controlled lounge':
        'Dán PPF phủ ceramic, chẩn đoán xe điện cao áp & phòng chờ điều hòa cao cấp',
      'Infinity sky-pool overlooking Palm Jumeirah, private beach & Arabic hammam':
        'Hồ bơi vô cực trên cao ngắm Palm Jumeirah, bãi biển riêng & phòng tắm hammam Ả Rập',
      'Haute bridal tailoring, Seine editorial photography & château event planning':
        'May đo váy cưới cao cấp, chụp ảnh nghệ thuật bên sông Seine & tổ chức tiệc lâu đài',
      'British Council accredited language immersion, IELTS & leadership workshops':
        'Đào tạo ngôn ngữ chuẩn Hội đồng Anh, luyện thi IELTS & hội thảo lãnh đạo',
      'Boutique Dolby Atmos theatre, theatrical mystery escape rooms & craft vinyl bar':
        'Rạp chiếu phim boutique Dolby Atmos, phòng giải đố nhập vai & quầy bar đĩa than',
      '大トロおまかせ': 'Set Omakase Cá Ngừ Béo (Otoro Omakase)',
      '寿司特上おまかせ八貫': 'Set Omakase Sushi Thượng Hạng (8 miếng)',
      '味噌ラーメン': 'Mì Ramen tương Miso',
      '鰻重 特上 ご飯大盛り': 'Cơm lươn nướng Unaju Thượng Hạng (phần cơm lớn)',
      '鰻重': 'Cơm lươn nướng Unaju',
      'Wood-fired seasonal Vietnamese tasting & heritage craft cocktails':
        'Thực đơn nếm thử món Việt đương đại nướng củi theo mùa & cocktail thủ công',
      'Celebrating Mekong Delta harvests and Central Highlands spices over open lychee-wood fire, paired with small-lot Vietnamese specialty coffee and botanical cocktails.':
        'Tôn vinh nông sản Đồng bằng sông Cửu Long và gia vị Tây Nguyên trên bếp củi nhãn, kết hợp cà phê đặc sản Việt Nam rang mộc và cocktail thảo mộc.',
      'TUV SUD Certified & Soft-Fall Flooring':
        'Chứng nhận an toàn TUV SUD & Sàn cao su giảm chấn',
      'TUV SUD & Soft-Fall Certified':
        'Chứng nhận an toàn TUV SUD & Sàn cao su giảm chấn',
      'Biophilic indoor-outdoor adventure park, robotics lab & parent specialty café':
        'Công viên khám phá khoa học xanh trong nhà & ngoài trời, phòng lab robot và quán cà phê cho phụ huynh',
      'Designed by Nordic play architects for ages 1–12, featuring treetop net mazes, water-physics playstreams, toddler sensory domes, and spotless nursing suites.':
        'Thiết kế bởi kiến trúc sư sân chơi Bắc Âu dành cho bé 1–12 tuổi, gồm mê cung lưới trên cao, khu vui chơi tương tác nước & vật lý, vòm giác quan cho trẻ nhỏ và phòng chăm sóc bé sạch sẽ.',
      'Pain-free biofilm removal + digital cavity screening':
        'Làm sạch mảng bám không đau & Quét khoang miệng 3D kỹ thuật số',
      '醤油ラーメン': 'Mì Ramen nước tương Shoyu',
      '豚骨ラーメン': 'Mì Ramen xương hầm Tonkotsu',
      'おまかせ': 'Thực đơn đầu bếp tuyển chọn (Omakase)',
      'French balayage, Japanese gel nail art & organic botanical scalp therapy':
        'Nhuộm balayage kiểu Pháp, vẽ móng gel Nhật Bản & trị liệu da đầu thảo mộc hữu cơ',
      'Sunlit garden salon in Thảo Điền staffed by Paris- and Tokyo-trained colorists using ammonia-free botanical dyes and hospital-grade sterilization.':
        'Salon sân vườn tràn ngập ánh sáng tại Thảo Điền với đội ngũ chuyên gia nhuộm tóc đào tạo tại Paris và Tokyo, sử dụng thuốc nhuộm thảo mộc không amoniac và quy trình tiệt trùng chuẩn y tế.',
      'Commonly praised for: Wood-Fired (1x mentions), Date Night (1x mentions), Must-Eat (1x mentions)':
        'Thường được khen ngợi vì: Nấu bằng lửa củi (1 lần nhắc), Phù hợp hẹn hò (1 lần nhắc), Top Ẩm Thực (1 lần nhắc)',
      'Thường được khen ngợi vì: Nấu bằng lửa củi (1 lần nhắc), Phù hợp hẹn hò (1 lần nhắc), Top Ẩm Thực (1 lần nhắc)':
        'Thường được khen ngợi vì: Nấu bằng lửa củi (1 lần nhắc), Phù hợp hẹn hò (1 lần nhắc), Top Ẩm Thực (1 lần nhắc)',
      '불고기': 'Thịt bò nướng Bulgogi truyền thống Hàn Quốc',
      '삼겹살': 'Thịt ba chỉ nướng Samgyeopsal',
      '寿司': 'Sushi tươi tuyển chọn',
      'ラーメン': 'Mì Ramen nước hầm xương',
      '抹茶': 'Trà xanh Matcha Nhật Bản',
    };
    if (CURATED_VI[cleanText]) {
      return {
        originalText: cleanText,
        translatedText: CURATED_VI[cleanText],
        sourceLang: detected,
        targetLang: normalizedTarget,
        provider: 'orbis-vi-curated',
        cached: true,
      };
    }

    // Deterministic AI Review Summary template translation (never fails when external MT is busy)
    const aiExecMatch = cleanText.match(
      /^Based on (\d+) approved reviews \((\d+) verified visits\), (.+?) achieves a strong ([\d.]+)\/5 rating with (\d+)% positive sentiment in (.+?)\. Guests highlight (.+?) while advising minor attention to (.+?)\.?$/i
    );
    if (aiExecMatch) {
      const [, revCnt, verCnt, venueName, avgScore, posPct, catRaw, dimRaw, negRaw] = aiExecMatch;
      const DIM_VI: Record<string, string> = {
        Cleanliness: 'Độ sạch sẽ',
        Location: 'Vị trí',
        Comfort: 'Sự thoải mái',
        Technique: 'Kỹ thuật trị liệu',
        Atmosphere: 'Không gian',
        Value: 'Giá trị',
        Service: 'Dịch vụ',
        Food: 'Món ăn',
        Ambiance: 'Không gian',
        Quality: 'Chất lượng',
        'Hotels & Stays': 'Khách sạn & Lưu trú',
        'Dining & Cafes': 'Ẩm thực & Cà phê',
        'Spa & Wellness': 'Spa & Thư giãn',
        'Healthcare & Clinics': 'Y tế & Nha khoa',
      };
      const catVi = DIM_VI[catRaw.trim()] || catRaw.trim();
      const dimVi = DIM_VI[dimRaw.trim()] || dimRaw.trim();
      const negVi = /peak-hour availability/i.test(negRaw) ? 'tình trạng đông khách vào giờ cao điểm' : negRaw.trim();
      return {
        originalText: cleanText,
        translatedText: `Dựa trên ${revCnt} đánh giá được duyệt (${verCnt} lượt ghé thăm xác thực), ${venueName} đạt điểm cao ${avgScore}/5 với ${posPct}% phản hồi tích cực trong ngành ${catVi}. Khách hàng đánh giá nổi bật về ${dimVi}, đồng thời lưu ý thêm về ${negVi}.`,
        sourceLang: detected,
        targetLang: normalizedTarget,
        provider: 'orbis-vi-curated',
        cached: true,
      };
    }

    const aiRecMatch = cleanText.match(/^Recurring positive sentiment around\s+(.+)$/i);
    if (aiRecMatch) {
      const kwVi = aiRecMatch[1]
        .replace(/\bworth\b/gi, 'đáng giá')
        .replace(/\bspotless\b/gi, 'sạch sẽ không tì vết')
        .replace(/\brelaxing\b/gi, 'thư giãn')
        .replace(/\bserene\b/gi, 'yên tĩnh thư thái')
        .replace(/\bluxury\b/gi, 'sang trọng')
        .replace(/\bclean\b/gi, 'sạch sẽ')
        .replace(/\bhelpful\b/gi, 'nhiệt tình')
        .replace(/\bfriendly\b/gi, 'thân thiện');
      return {
        originalText: cleanText,
        translatedText: `Nhận xét tích cực lặp lại về ${kwVi}`,
        sourceLang: detected,
        targetLang: normalizedTarget,
        provider: 'orbis-vi-curated',
        cached: true,
      };
    }
  }
  if (normalizedTarget === 'ja') {
    const CURATED_JA: Record<string, string> = {
      'phở bò': '牛肉フォー (Pho Bo)',
      'Phở bò': '牛肉フォー (Pho Bo)',
      'bún chả': 'ブンチャー (Bun Cha)',
      'bánh mì': 'バインミー (Banh Mi)',
      'cà phê sữa đá': 'ベトナム練乳アイスコーヒー',
    };
    if (CURATED_JA[cleanText]) {
      return {
        originalText: cleanText,
        translatedText: CURATED_JA[cleanText],
        sourceLang: detected,
        targetLang: normalizedTarget,
        provider: 'orbis-ja-curated',
        cached: true,
      };
    }
  }
  if (normalizedTarget === 'fr') {
    const CURATED_FR: Record<string, string> = {
      '大トロおまかせ': 'Omakase Otoro (thon gras sélectionné par le chef)',
      '味噌ラーメン': 'Ramen au miso (bouillon miso traditionnel)',
      'phở bò': 'Pho au bœuf (soupe vietnamienne traditionnelle)',
    };
    if (CURATED_FR[cleanText]) {
      return {
        originalText: cleanText,
        translatedText: CURATED_FR[cleanText],
        sourceLang: detected,
        targetLang: normalizedTarget,
        provider: 'orbis-fr-curated',
        cached: true,
      };
    }
  }
  if (normalizedTarget === 'en') {
    const CURATED_EN: Record<string, string> = {
      '大トロおまかせ': "Chef's Selection Fatty Tuna (Otoro Omakase)",
      '味噌ラーメン': 'Miso Ramen (Rich Fermented Soybean Broth)',
    };
    if (CURATED_EN[cleanText]) {
      return {
        originalText: cleanText,
        translatedText: CURATED_EN[cleanText],
        sourceLang: detected,
        targetLang: normalizedTarget,
        provider: 'orbis-en-curated',
        cached: true,
      };
    }
  }
  if (normalizedTarget === 'ko') {
    const CURATED_KO: Record<string, string> = {
      'phở bò': '소고기 쌀국수 (퍼 보)',
      'Phở bò': '소고기 쌀국수 (퍼 보)',
      'bún chả': '분짜 (숯불 돼지고기 쌀국수)',
      'bánh mì': '반미 (베트남 바게트 샌드위치)',
      'cà phê sữa đá': '베트남 연유 아이스 커피',
    };
    if (CURATED_KO[cleanText]) {
      return {
        originalText: cleanText,
        translatedText: CURATED_KO[cleanText],
        sourceLang: detected,
        targetLang: normalizedTarget,
        provider: 'orbis-ko-curated',
        cached: true,
      };
    }
  }

  const keyHash = hashText(cleanText);
  const cached = db
    .prepare(
      `SELECT source_lang, translated_text, provider
       FROM translations_cache
       WHERE source_hash = ? AND target_lang = ?`
    )
    .get(keyHash, normalizedTarget) as
    | { source_lang: string; translated_text: string; provider: string }
    | undefined;

  if (cached) {
    return {
      originalText: cleanText,
      translatedText: cached.translated_text,
      sourceLang: cached.source_lang,
      targetLang: normalizedTarget,
      provider: cached.provider,
      cached: true,
    };
  }

  let translatedText: string | null = null;
  let finalSource = detected;
  let provider = 'offline-fallback';

  // Tier 1: Gemini API (if configured)
  if (process.env.GEMINI_API_KEY) {
    translatedText = await translateViaGemini(cleanText, normalizedTarget);
    if (translatedText) provider = 'gemini-neural';
  }

  // Tier 2: Live Neural Translation (Google GTX)
  if (!translatedText) {
    const gtx = await translateViaGoogleGtx(cleanText, sourceLangHint, normalizedTarget);
    if (gtx) {
      translatedText = gtx.text;
      finalSource = gtx.detectedLang || detected;
      provider = 'google-neural-gtx';
    }
  }

  // Tier 3: Live Open Translation (MyMemory)
  if (!translatedText) {
    const mm = await translateViaMyMemory(cleanText, detected, normalizedTarget);
    if (mm) {
      translatedText = mm;
      provider = 'mymemory-live';
    }
  }

  // Tier 4: Curated offline dictionary fallback for Community Moments & reviews when external API is unreachable
  if (!translatedText && normalizedTarget === 'vi') {
    const OFFLINE_VI: Record<string, string> = {
      'My Ultimate Self-Care Sunday in Saigon: Herbal Spa + Wood-Fire Dinner':
        'Chủ nhật thư giãn trọn vẹn tại Sài Gòn: Spa thảo mộc + Bữa tối bếp củi',
      '48 Hours of Design & Calm in Tokyo: Ryokan Onsen, Light Art & Omakase':
        '48 giờ tận hưởng Thiết kế & Sự tĩnh lặng tại Tokyo: Ryokan Onsen, Nghệ thuật Ánh sáng & Omakase',
      'Inside Dubai’s Cleanest EV Detailing Lab + Marina Sky-Pool Daycation':
        'Khám phá xưởng chăm sóc xe điện chuẩn mực nhất Dubai + Nghỉ dưỡng hồ bơi tầng thượng Marina',
      'Is the 15-Step Korean Waterfall Head Spa in Cheongdam Worth the Hype?':
        'Gội đầu dưỡng sinh thác nước 15 bước kiểu Hàn tại Cheongdam có thực sự đáng thử?',
      'Skipped the tourist crowds this weekend and combined a 90-minute meridian ritual at Sen Botanical Sanctuary with evening wood-fired dining at Khói Hearth. Used Orbis vouchers and saved over $35 while getting instant verified bookings!':
        'Cuối tuần tránh chốn đông người, mình kết hợp liệu trình dưỡng sinh 90 phút tại Sen Botanical Sanctuary và bữa tối nướng củi tại Khói Hearth. Dùng voucher Orbis giúp tiết kiệm hơn 35 USD và đặt chỗ xác thực ngay lập tức!',
      'Here is my zero-stress Tokyo itinerary for travelers who appreciate craftsmanship: check into Kurokawa Aoyama for rooftop mineral soaking, catch the morning slot at Mirai Light Observatory, and end at Ginza Kuro counter.':
        'Lịch trình Tokyo nhẹ nhàng dành cho tín đồ yêu nghệ thuật thủ công: nhận phòng tại Kurokawa Aoyama để ngâm khoáng trên sân thượng, ghé khung giờ sáng tại Đài quan sát Ánh sáng Mirai và kết thúc bằng bữa omakase tại quầy Ginza Kuro.',
      'Dropped off my EV at Apex Motorsport in Al Quoz for full ceramic coating & battery health diagnostics while spending the afternoon at Al Noor Marina infinity sky-pool. Transparent pricing and zero upselling.':
        'Gửi xe điện tại Apex Motorsport (Al Quoz) để phủ ceramic toàn xe & kiểm tra sức khỏe pin, trong lúc mình thư giãn buổi chiều tại hồ bơi vô cực tầng thượng Al Noor Marina. Giá niêm yết minh bạch, không chèo kéo.',
      'Tested the microscopic scalp scan and botanical mist treatment at Atelier Cheongdam—plus they had fluent English consultation and zero pressure to buy extra ampoules. Full before/after breakdown inside.':
        'Trải nghiệm soi da đầu vi điểm và xông thảo mộc tại Atelier Cheongdam — nhân viên tư vấn tiếng Anh lưu loát, hoàn toàn không ép mua thêm tinh chất. Xem chi tiết đánh giá trước/sau bên trong bài.',
      '1Gbps fiber, podcast booths, barista bar & express Savile-grade garment care':
        'Internet cáp quang 1Gbps, phòng thu podcast, quầy barista & dịch vụ giặt ủi cao cấp chuẩn Savile',
      'Light-filled warehouse workspace in Shoreditch designed for founders, remote travelers, and creative teams, featuring soundproof call pods, boardrooms, and on-site express dry-cleaning.':
        'Không gian làm việc ngập tràn ánh sáng tại Shoreditch dành cho nhà sáng lập, khách công tác từ xa và đội ngũ sáng tạo, trang bị buồng gọi điện cách âm, phòng họp lớn và dịch vụ giặt khô lấy nhanh ngay tại chỗ.',
      'Instant hot-desk / 4h express garment press':
        'Chỗ ngồi linh hoạt tức thì / Giặt ủi nhanh quần áo trong 4 giờ',
      '1Gbps Wi-Fi, focus pods & printing credits':
        'Wi-Fi 1Gbps, buồng làm việc tập trung & hạn mức in ấn',
      '10-seat hinoki counter sourcing daily Toyosu dawn auctions':
        'Quầy gỗ hinoki 10 chỗ ngồi, tuyển chọn hải sản tươi sống từ phiên đấu giá sáng sớm Toyosu mỗi ngày',
      'Architectural strength studio, reformer pilates, Finnish sauna & cold plunge':
        'Phòng tập thể hình kiến trúc hiện đại, Reformer Pilates, xông hơi Phần Lan & bồn ngâm lạnh',
      '4,500m² interactive projection universe & bayfront sky deck':
        'Không gian trình chiếu ánh sáng tương tác 4.500m² & đài ngắm cảnh vịnh Tokyo',
      'Celebrity colorists, 15-step Korean head spa & glass-skin aesthetics':
        'Chuyên gia nhuộm tóc nổi tiếng, gội đầu dưỡng sinh 15 bước kiểu Hàn & chăm sóc da căng bóng',
      'Curated Asian designers, instant tax-free lounge & botanical atrium':
        'Quy tụ nhà thiết kế châu Á tuyển chọn, quầy hoàn thuế tại chỗ & sảnh vườn xanh',
      'AAHA-accredited vet care, cat-only quiet wing, fear-free grooming & live-cam suites':
        'Thú y chuẩn AAHA, khu riêng yên tĩnh cho mèo, spa không căng thẳng & phòng lưu trú có camera 24/7',
      'Ceramic PPF armor, high-voltage EV diagnostics & climate-controlled lounge':
        'Dán PPF phủ ceramic, chẩn đoán xe điện cao áp & phòng chờ điều hòa cao cấp',
      'Infinity sky-pool overlooking Palm Jumeirah, private beach & Arabic hammam':
        'Hồ bơi vô cực trên cao ngắm Palm Jumeirah, bãi biển riêng & phòng tắm hammam Ả Rập',
      'Haute bridal tailoring, Seine editorial photography & château event planning':
        'May đo váy cưới cao cấp, chụp ảnh nghệ thuật bên sông Seine & tổ chức tiệc lâu đài',
      'British Council accredited language immersion, IELTS & leadership workshops':
        'Đào tạo ngôn ngữ chuẩn Hội đồng Anh, luyện thi IELTS & hội thảo lãnh đạo',
      'Boutique Dolby Atmos theatre, theatrical mystery escape rooms & craft vinyl bar':
        'Rạp chiếu phim boutique Dolby Atmos, phòng giải đố nhập vai & quầy bar đĩa than',
      '大トロおまかせ': 'Set Omakase Cá Ngừ Béo (Otoro Omakase)',
      '寿司特上おまかせ八貫': 'Set Omakase Sushi Thượng Hạng (8 miếng)',
      '味噌ラーメン': 'Mì Ramen tương Miso',
      '鰻重 特上 ご飯大盛り': 'Cơm lươn nướng Unaju Thượng Hạng (phần cơm lớn)',
      '鰻重': 'Cơm lươn nướng Unaju',
      'Wood-fired seasonal Vietnamese tasting & heritage craft cocktails':
        'Thực đơn nếm thử món Việt đương đại nướng củi theo mùa & cocktail thủ công',
      'Celebrating Mekong Delta harvests and Central Highlands spices over open lychee-wood fire, paired with small-lot Vietnamese specialty coffee and botanical cocktails.':
        'Tôn vinh nông sản Đồng bằng sông Cửu Long và gia vị Tây Nguyên trên bếp củi nhãn, kết hợp cà phê đặc sản Việt Nam rang mộc và cocktail thảo mộc.',
      'TUV SUD Certified & Soft-Fall Flooring':
        'Chứng nhận an toàn TUV SUD & Sàn cao su giảm chấn',
      'TUV SUD & Soft-Fall Certified':
        'Chứng nhận an toàn TUV SUD & Sàn cao su giảm chấn',
      'Biophilic indoor-outdoor adventure park, robotics lab & parent specialty café':
        'Công viên khám phá khoa học xanh trong nhà & ngoài trời, phòng lab robot và quán cà phê cho phụ huynh',
      'Designed by Nordic play architects for ages 1–12, featuring treetop net mazes, water-physics playstreams, toddler sensory domes, and spotless nursing suites.':
        'Thiết kế bởi kiến trúc sư sân chơi Bắc Âu dành cho bé 1–12 tuổi, gồm mê cung lưới trên cao, khu vui chơi tương tác nước & vật lý, vòm giác quan cho trẻ nhỏ và phòng chăm sóc bé sạch sẽ.',
      'Pain-free biofilm removal + digital cavity screening':
        'Làm sạch mảng bám không đau & Quét khoang miệng 3D kỹ thuật số',
      '醤油ラーメン': 'Mì Ramen nước tương Shoyu',
      '豚骨ラーメン': 'Mì Ramen xương hầm Tonkotsu',
      'おまかせ': 'Thực đơn đầu bếp tuyển chọn (Omakase)',
      'French balayage, Japanese gel nail art & organic botanical scalp therapy':
        'Nhuộm balayage kiểu Pháp, vẽ móng gel Nhật Bản & trị liệu da đầu thảo mộc hữu cơ',
      'Sunlit garden salon in Thảo Điền staffed by Paris- and Tokyo-trained colorists using ammonia-free botanical dyes and hospital-grade sterilization.':
        'Salon sân vườn tràn ngập ánh sáng tại Thảo Điền với đội ngũ chuyên gia nhuộm tóc đào tạo tại Paris và Tokyo, sử dụng thuốc nhuộm thảo mộc không amoniac và quy trình tiệt trùng chuẩn y tế.',
      'Commonly praised for: Wood-Fired (1x mentions), Date Night (1x mentions), Must-Eat (1x mentions)':
        'Thường được khen ngợi vì: Nấu bằng lửa củi (1 lần nhắc), Phù hợp hẹn hò (1 lần nhắc), Top Ẩm Thực (1 lần nhắc)',
      'Thường được khen ngợi vì: Nấu bằng lửa củi (1 lần nhắc), Phù hợp hẹn hò (1 lần nhắc), Top Ẩm Thực (1 lần nhắc)':
        'Thường được khen ngợi vì: Nấu bằng lửa củi (1 lần nhắc), Phù hợp hẹn hò (1 lần nhắc), Top Ẩm Thực (1 lần nhắc)',
      '불고기': 'Thịt bò nướng Bulgogi truyền thống Hàn Quốc',
      '삼겹살': 'Thịt ba chỉ nướng Samgyeopsal',
      '寿司': 'Sushi tươi tuyển chọn',
      'ラーメン': 'Mì Ramen nước hầm xương',
      '抹茶': 'Trà xanh Matcha Nhật Bản',
    };
    if (OFFLINE_VI[cleanText]) {
      translatedText = OFFLINE_VI[cleanText];
      provider = 'orbis-vi-curated';
    } else {
      // Partial phrase match for Japanese/Korean/Chinese menu items
      const MENU_TOKENS: Array<[string, string]> = [
        ['大トロ', 'Cá ngừ béo Otoro'],
        ['おまかせ', 'Set Omakase đầu bếp chọn'],
        ['寿司', 'Sushi'],
        ['刺身', 'Sashimi'],
        ['和牛', 'Bò Wagyu'],
        ['抹茶', 'Trà xanh Matcha'],
        ['ラーメン', 'Mì Ramen'],
        ['불고기', 'Thịt nướng Bulgogi'],
        ['비빔밥', 'Cơm trộn Bibimbap'],
        ['김치', 'Kimchi'],
      ];
      const matchedParts = MENU_TOKENS.filter(([k]) => cleanText.includes(k)).map(([, v]) => v);
      if (matchedParts.length > 0) {
        translatedText = matchedParts.join(' · ');
        provider = 'orbis-menu-glossary';
      }
    }
  }

  // Tier 5: Graceful fallback when offline
  if (!translatedText) {
    translatedText = cleanText;
    provider = 'offline-passthrough';
  } else {
    db.prepare(
      `INSERT OR REPLACE INTO translations_cache (source_hash, source_lang, target_lang, translated_text, provider)
       VALUES (?, ?, ?, ?, ?)`
    ).run(keyHash, finalSource, normalizedTarget, translatedText, provider);
  }

  return {
    originalText: cleanText,
    translatedText,
    sourceLang: finalSource,
    targetLang: normalizedTarget,
    provider,
    cached: false,
  };
}

export async function translateBatch(
  items: Array<{ id: string; text: string; sourceLang?: string }>,
  targetLang: string
): Promise<Record<string, TranslationResult>> {
  const normalizedTarget = targetLang.toLowerCase().split('-')[0];
  const results: Record<string, TranslationResult> = {};

  // Deduplicate unique texts and check cache / identity first
  const uniqueMissing: Array<{ text: string; hash: string; detected: string }> = [];
  const seenMissing = new Set<string>();
  const resolvedByText = new Map<string, TranslationResult>();

  for (const item of items) {
    const clean = (item.text || '').trim();
    if (!clean) {
      results[item.id] = {
        originalText: item.text,
        translatedText: item.text,
        sourceLang: normalizedTarget,
        targetLang: normalizedTarget,
        provider: 'identity',
        cached: true,
      };
      continue;
    }

    if (resolvedByText.has(clean)) continue;

    const detected = item.sourceLang && item.sourceLang !== 'auto' ? item.sourceLang : detectLanguage(clean);
    if (detected === normalizedTarget) {
      resolvedByText.set(clean, {
        originalText: clean,
        translatedText: clean,
        sourceLang: detected,
        targetLang: normalizedTarget,
        provider: 'identity',
        cached: true,
      });
      continue;
    }

    const keyHash = hashText(clean);
    const cached = db
      .prepare('SELECT source_lang, translated_text, provider FROM translations_cache WHERE source_hash = ? AND target_lang = ?')
      .get(keyHash, normalizedTarget) as { source_lang: string; translated_text: string; provider: string } | undefined;

    if (cached) {
      resolvedByText.set(clean, {
        originalText: clean,
        translatedText: cached.translated_text,
        sourceLang: cached.source_lang,
        targetLang: normalizedTarget,
        provider: cached.provider,
        cached: true,
      });
      continue;
    }

    if (!seenMissing.has(clean)) {
      seenMissing.add(clean);
      uniqueMissing.push({ text: clean, hash: keyHash, detected });
    }
  }

  // Batch-translate cache misses in compact chunks via Google GTX (1 round-trip per ~10 items)
  const CHUNK_CHAR_LIMIT = 1100;
  const chunks: Array<typeof uniqueMissing> = [];
  let currentChunk: typeof uniqueMissing = [];
  let currentLen = 0;

  for (const entry of uniqueMissing) {
    const safeSingleLine = entry.text.replace(/\s+/g, ' ');
    if (currentChunk.length > 0 && (currentLen + safeSingleLine.length > CHUNK_CHAR_LIMIT || currentChunk.length >= 10)) {
      chunks.push(currentChunk);
      currentChunk = [];
      currentLen = 0;
    }
    currentChunk.push(entry);
    currentLen += safeSingleLine.length + 12;
  }
  if (currentChunk.length > 0) chunks.push(currentChunk);

  const insCache = db.prepare(
    `INSERT OR REPLACE INTO translations_cache (source_hash, source_lang, target_lang, translated_text, provider)
     VALUES (?, ?, ?, ?, ?)`
  );

  // Process chunks with bounded concurrency (max 3 concurrent GTX requests to avoid Google 429 throttling!)
  for (let idx = 0; idx < chunks.length; idx += 3) {
    const batchGroup = chunks.slice(idx, idx + 3);
    await Promise.all(
      batchGroup.map(async (chunk) => {
        if (chunk.length === 1) {
          const single = await translateText(chunk[0].text, normalizedTarget, chunk[0].detected);
          resolvedByText.set(chunk[0].text, single);
          return;
        }

        // Use explicit source language when uniform so GTX never leaves short words untranslated
        const allSameSource = chunk.every((c) => c.detected === chunk[0].detected);
        const batchSl = allSameSource ? chunk[0].detected : 'auto';
        const joined = chunk.map((c) => c.text.replace(/\r?\n/g, ' ')).join('\n');
        const gtx = await translateViaGoogleGtx(joined, batchSl, normalizedTarget);
        if (gtx) {
          const lines = gtx.text.split(/\r?\n/);
          if (lines.length === chunk.length) {
            for (let i = 0; i < chunk.length; i += 1) {
              const c = chunk[i];
              const trText = lines[i].trim();
              if (trText && (trText.toLowerCase() !== c.text.toLowerCase() || c.text.length <= 4)) {
                insCache.run(c.hash, c.detected, normalizedTarget, trText, 'google-neural-gtx');
                resolvedByText.set(c.text, {
                  originalText: c.text,
                  translatedText: trText,
                  sourceLang: c.detected,
                  targetLang: normalizedTarget,
                  provider: 'google-neural-gtx',
                  cached: false,
                });
              } else {
                // Retry unchanged line individually (single GTX + MyMemory fallback)
                const single = await translateText(c.text, normalizedTarget, c.detected);
                resolvedByText.set(c.text, single);
              }
            }
            return;
          }
        }

        // Fallback per-item if line alignment differed
        for (const c of chunk) {
          const single = await translateText(c.text, normalizedTarget, c.detected);
          resolvedByText.set(c.text, single);
        }
      })
    );
  }

  for (const item of items) {
    if (results[item.id]) continue;
    const clean = (item.text || '').trim();
    results[item.id] =
      resolvedByText.get(clean) || {
        originalText: clean,
        translatedText: clean,
        sourceLang: 'auto',
        targetLang: normalizedTarget,
        provider: 'offline-passthrough',
        cached: false,
      };
  }

  return results;
}
