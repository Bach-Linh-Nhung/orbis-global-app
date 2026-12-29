import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { X, Scale, Star, ShieldCheck, Zap, Ticket, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';

const COMPARE_UI: Record<
  string,
  {
    dockLabel: string;
    comparePk: string;
    clearCompare: string;
    title: string;
    clearAll: string;
    close: string;
    remove: string;
    rating: string;
    avgSpend: string;
    trust: string;
    deal: string;
    off: string;
    standard: string;
    openVenue: string;
  }
> = {
  vi: {
    dockLabel: 'So sánh',
    comparePk: 'So sánh PK',
    clearCompare: 'Xóa danh sách so sánh',
    title: 'So sánh địa điểm (PK)',
    clearAll: 'Xóa tất cả',
    close: 'Đóng so sánh',
    remove: 'Bỏ chọn',
    rating: 'Đánh giá',
    avgSpend: 'Chi tiêu TB',
    trust: 'Độ tin cậy',
    deal: 'Ưu đãi thanh toán',
    off: 'Giảm',
    standard: 'Giá niêm yết',
    openVenue: 'Xem chi tiết →',
  },
  en: {
    dockLabel: 'Compare',
    comparePk: 'Compare PK',
    clearCompare: 'Clear compare list',
    title: 'Side-by-Side Venue Comparison (PK)',
    clearAll: 'Clear All',
    close: 'Close comparison',
    remove: 'Remove',
    rating: 'Rating',
    avgSpend: 'Avg Spend',
    trust: 'Trust Index',
    deal: 'Instant Pay Deal',
    off: 'off',
    standard: 'Standard',
    openVenue: 'Open Venue →',
  },
  ja: {
    dockLabel: '比較',
    comparePk: 'PK比較',
    clearCompare: '比較リストをクリア',
    title: '施設比較（PK）',
    clearAll: 'すべて削除',
    close: '比較を閉じる',
    remove: '削除',
    rating: '評価',
    avgSpend: '平均予算',
    trust: '信頼度',
    deal: '即時決済特典',
    off: '割引',
    standard: '通常料金',
    openVenue: '詳細を見る →',
  },
  ko: {
    dockLabel: '비교',
    comparePk: 'PK 비교',
    clearCompare: '비교 목록 지우기',
    title: '장소 비교 (PK)',
    clearAll: '모두 지우기',
    close: '비교 닫기',
    remove: '제거',
    rating: '평점',
    avgSpend: '평균 지출',
    trust: '신뢰 지수',
    deal: '즉시 결제 혜택',
    off: '할인',
    standard: '기본가',
    openVenue: '상세 보기 →',
  },
  zh: {
    dockLabel: '对比',
    comparePk: 'PK对比',
    clearCompare: '清空对比列表',
    title: '商户对比 (PK)',
    clearAll: '全部清除',
    close: '关闭对比',
    remove: '移除',
    rating: '评分',
    avgSpend: '人均消费',
    trust: '可信度',
    deal: '买单优惠',
    off: '折',
    standard: '标准价',
    openVenue: '查看详情 →',
  },
  fr: {
    dockLabel: 'Comparer',
    comparePk: 'Comparer PK',
    clearCompare: 'Vider la comparaison',
    title: 'Comparaison côte à côte (PK)',
    clearAll: 'Tout effacer',
    close: 'Fermer la comparaison',
    remove: 'Retirer',
    rating: 'Note',
    avgSpend: 'Dépense moy.',
    trust: 'Indice confiance',
    deal: 'Offre paiement',
    off: 'de réduction',
    standard: 'Tarif standard',
    openVenue: 'Voir le lieu →',
  },
  es: {
    dockLabel: 'Comparar',
    comparePk: 'Comparar PK',
    clearCompare: 'Limpiar lista',
    title: 'Comparación lado a lado (PK)',
    clearAll: 'Borrar todo',
    close: 'Cerrar comparación',
    remove: 'Quitar',
    rating: 'Valoración',
    avgSpend: 'Gasto prom.',
    trust: 'Índice confianza',
    deal: 'Oferta de pago',
    off: 'dto.',
    standard: 'Tarifa estándar',
    openVenue: 'Ver lugar →',
  },
  de: {
    dockLabel: 'Vergleichen',
    comparePk: 'PK-Vergleich',
    clearCompare: 'Vergleich leeren',
    title: 'Direktvergleich (PK)',
    clearAll: 'Alle löschen',
    close: 'Vergleich schließen',
    remove: 'Entfernen',
    rating: 'Bewertung',
    avgSpend: 'Ø Ausgaben',
    trust: 'Vertrauensindex',
    deal: 'Sofortzahlungs-Deal',
    off: 'Rabatt',
    standard: 'Standard',
    openVenue: 'Details öffnen →',
  },
  ar: {
    dockLabel: 'مقارنة',
    comparePk: 'مقارنة PK',
    clearCompare: 'مسح قائمة المقارنة',
    title: 'مقارنة الأماكن جنباً إلى جنب (PK)',
    clearAll: 'مسح الكل',
    close: 'إغلاق المقارنة',
    remove: 'إزالة',
    rating: 'التقييم',
    avgSpend: 'متوسط الإنفاق',
    trust: 'مؤشر الثقة',
    deal: 'عرض الدفع الفوري',
    off: 'خصم',
    standard: 'قياسي',
    openVenue: 'فتح المكان →',
  },
  th: {
    dockLabel: 'เปรียบเทียบ',
    comparePk: 'เปรียบเทียบ PK',
    clearCompare: 'ล้างรายการเปรียบเทียบ',
    title: 'เปรียบเทียบสถานที่ (PK)',
    clearAll: 'ล้างทั้งหมด',
    close: 'ปิดการเปรียบเทียบ',
    remove: 'ลบออก',
    rating: 'คะแนน',
    avgSpend: 'ค่าใช้จ่ายเฉลี่ย',
    trust: 'ดัชนีความน่าเชื่อถือ',
    deal: 'ดีลชำระเงินด่วน',
    off: 'ส่วนลด',
    standard: 'ราคามาตรฐาน',
    openVenue: 'ดูรายละเอียด →',
  },
};

const ATTR_LABELS_BY_LANG: Record<string, Record<string, string>> = {
  vi: {
    'Price Range': 'Khoảng giá',
    'Room Types': 'Loại phòng',
    Cuisine: 'Ẩm thực',
    'Signature Dish': 'Món đặc trưng',
    'Dietary Options': 'Tùy chọn ăn kiêng',
    'Dress Code': 'Trang phục',
    'Therapist Certification': 'Chứng chỉ trị liệu viên',
    Hydrotherapy: 'Thủy trị liệu',
    'Signature Ritual': 'Liệu trình đặc trưng',
    Seating: 'Chỗ ngồi',
    Dietary: 'Ăn chay / Đặc biệt',
    'Lead Stylists': 'Chuyên gia tạo mẫu',
    'Hygiene Standard': 'Chuẩn vệ sinh',
    Languages: 'Ngôn ngữ',
    Equipment: 'Thiết bị',
    'Max Class Size': 'Sĩ số tối đa',
    Facilities: 'Tiện ích',
    Services: 'Dịch vụ',
    Emergency: 'Cấp cứu',
    Warranty: 'Bảo hành',
    Charging: 'Trạm sạc',
    Turnaround: 'Thời gian xử lý',
    'Star Rating': 'Hạng sao',
    'Check-in / Check-out': 'Nhận / Trả phòng',
    Sustainability: 'Bền vững',
    'Locker & Shower': 'Tủ đồ & Phòng tắm',
  },
  ja: {
    'Price Range': '価格帯',
    Cuisine: '料理ジャンル',
    'Signature Dish': '名物料理',
    'Dietary Options': '食事対応',
    'Dress Code': 'ドレスコード',
    Seating: '座席',
    Dietary: '食事対応',
    Languages: '対応言語',
    'Check-in / Check-out': 'チェックイン / アウト',
    'Star Rating': '星評価',
    'Room Types': '客室タイプ',
    Sustainability: 'サステナビリティ',
    'Therapist Certification': 'セラピスト資格',
    Hydrotherapy: 'ハイドロセラピー',
    'Signature Ritual': 'シグネチャー施術',
    'Locker & Shower': 'ロッカー＆シャワー',
  },
  ko: {
    'Price Range': '가격대',
    Cuisine: '요리',
    'Signature Dish': '대표 메뉴',
    'Dietary Options': '식단 옵션',
    'Dress Code': '드레스 코드',
    Seating: '좌석',
    Dietary: '식단',
    Languages: '지원 언어',
  },
  zh: {
    'Price Range': '价格区间',
    Cuisine: '菜系',
    'Signature Dish': '招牌菜',
    'Dietary Options': '饮食偏好',
    'Dress Code': '着装要求',
    Seating: '座位',
    Dietary: '饮食',
    Languages: '服务语言',
  },
  fr: {
    'Price Range': 'Gamme de prix',
    Cuisine: 'Cuisine',
    'Signature Dish': 'Plat signature',
    'Dietary Options': 'Options alimentaires',
    'Dress Code': 'Tenue',
    Seating: 'Places',
    Dietary: 'Régimes',
    Languages: 'Langues',
  },
  es: {
    'Price Range': 'Rango de precios',
    Cuisine: 'Cocina',
    'Signature Dish': 'Plato estrella',
    'Dietary Options': 'Opciones dietéticas',
    'Dress Code': 'Código de vestimenta',
    Seating: 'Aforo',
    Dietary: 'Dieta',
    Languages: 'Idiomas',
  },
  de: {
    'Price Range': 'Preisspanne',
    Cuisine: 'Küche',
    'Signature Dish': 'Signaturgericht',
    'Dietary Options': 'Ernährungsoptionen',
    'Dress Code': 'Dresscode',
    Seating: 'Sitzplätze',
    Dietary: 'Ernährung',
    Languages: 'Sprachen',
  },
  ar: {
    'Price Range': 'نطاق السعر',
    Cuisine: 'المطبخ',
    'Signature Dish': 'الطبق المميز',
    'Dietary Options': 'خيارات الحمية',
    'Dress Code': 'قواعد اللباس',
    Seating: 'المقاعد',
    Dietary: 'الحمية',
    Languages: 'اللغات',
  },
  th: {
    'Price Range': 'ช่วงราคา',
    Cuisine: 'อาหาร',
    'Signature Dish': 'เมนูแนะนำ',
    'Dietary Options': 'ตัวเลือกอาหาร',
    'Dress Code': 'การแต่งกาย',
    Seating: 'ที่นั่ง',
    Dietary: 'อาหารเฉพาะ',
    Languages: 'ภาษา',
  },
};

export const CompareModal: React.FC = () => {
  const { compareList, toggleCompare, clearCompare, compareOpen, setCompareOpen, price, catName, selectedLang } = useApp();
  const location = useLocation();
  const showFloatingDock = location.pathname === '/';

  if (compareList.length === 0) return null;
  const isVi = selectedLang === 'vi';
  const ui = COMPARE_UI[selectedLang] || COMPARE_UI.en;
  const attrLabels = ATTR_LABELS_BY_LANG[selectedLang] || ATTR_LABELS_BY_LANG.vi;

  const ATTR_VALUES_BY_LANG: Record<string, Record<string, string>> = {
    vi: {
      'CIDESCO & Traditional Medicine Certified': 'Chứng nhận CIDESCO & Y học cổ truyền',
      'Cedar Steam + Herbal Plunge': 'Xông hơi gỗ tuyết tùng + Ngâm thảo mộc',
      'Full Plant-Based Tasting Available': 'Có thực đơn thuần chay đầy đủ',
      'Wood-Fired Modern Vietnamese': 'Ẩm thực Việt hiện đại bếp củi',
      'Contemporary Vietnamese Wood-Fire': 'Ẩm thực Việt đương đại bếp củi',
      '5-Star Luxury Ryokan': 'Ryokan cao cấp 5 sao',
      'Smart Casual': 'Lịch sự thoải mái (Smart Casual)',
      'Heirloom Pho Broth & Wood-Roasted Duck': 'Nước dùng Phở gia truyền & Vịt nướng củi',
      'Smoked Phu Quoc Cobia & Fermented Chili Glaze': 'Cá bớp Phú Quốc hun khói & Sốt ớt lên men',
      'Pescatarian / Shellfish-free upon request': 'Có thực đơn ăn cá / không giáp xác theo yêu cầu',
      '80 seats · Heritage Balcony & AC Loft': '80 chỗ ngồi · Ban công di sản & Gác lửng điều hòa',
      'Specialty Coffee & Saigon-French Bistro': 'Cà phê đặc sản & Bistro Pháp-Sài Gòn',
      '90-min Saigon Lemongrass & Hot Stone': '90 phút Sả chanh Sài Gòn & Đá nóng',
      'Private En-suite Rain Showers': 'Phòng tắm mưa riêng khép kín',
    },
    ja: {
      'CIDESCO & Traditional Medicine Certified': 'CIDESCO・伝統医学認定',
      'Cedar Steam + Herbal Plunge': 'ヒノキ蒸し＋薬草風呂',
      'Full Plant-Based Tasting Available': '完全プラントベースコース対応',
      'Wood-Fired Modern Vietnamese': '薪火モダンベトナム料理',
      'Contemporary Vietnamese Wood-Fire': '薪火コンテンポラリーベトナム料理',
      '5-Star Luxury Ryokan': '5つ星高級旅館',
      'Smart Casual': 'スマートカジュアル',
      'Heirloom Pho Broth & Wood-Roasted Duck': '秘伝フォー出汁＆薪焼きダック',
      'Smoked Phu Quoc Cobia & Fermented Chili Glaze': 'フーコック産スギの燻製・発酵チリ照り焼き',
      'Pescatarian / Shellfish-free upon request': 'ペスカタリアン・甲殻類抜き対応可',
      '80 seats · Heritage Balcony & AC Loft': '80席 · ヘリテージバルコニー＆冷房ロフト',
      'Specialty Coffee & Saigon-French Bistro': 'スペシャルティコーヒー＆サイゴン・フレンチビストロ',
      '90-min Saigon Lemongrass & Hot Stone': '90分サイゴン・レモングラス＆ホットストーン',
      'Private En-suite Rain Showers': '専用レインシャワー完備',
    },
    ko: {
      'CIDESCO & Traditional Medicine Certified': 'CIDESCO 및 전통의학 인증',
      'Cedar Steam + Herbal Plunge': '삼나무 스팀 + 허브 탕',
      'Full Plant-Based Tasting Available': '전체 비건 테이스팅 코스 가능',
      'Wood-Fired Modern Vietnamese': '장작불 모던 베트남 요리',
      'Contemporary Vietnamese Wood-Fire': '장작불 컨템포러리 베트남 요리',
      '5-Star Luxury Ryokan': '5성급 럭셔리 료칸',
      'Smart Casual': '스마트 캐주얼',
      'Heirloom Pho Broth & Wood-Roasted Duck': '전통 쌀국수 육수 & 장작 구이 오리',
      'Smoked Phu Quoc Cobia & Fermented Chili Glaze': '훈제 푸꾸옥 코비아 & 발효 칠리 글레이즈',
      'Pescatarian / Shellfish-free upon request': '페스카테리안 / 갑각류 제외 요청 가능',
      '80 seats · Heritage Balcony & AC Loft': '80석 · 헤리티지 발코니 & 에어컨 로프트',
      'Specialty Coffee & Saigon-French Bistro': '스페셜티 커피 & 사이공-프렌치 비스트로',
    },
    zh: {
      'CIDESCO & Traditional Medicine Certified': 'CIDESCO 与传统医学认证',
      'Cedar Steam + Herbal Plunge': '雪松蒸汽 + 草本泡浴',
      'Full Plant-Based Tasting Available': '提供全素食赏味套餐',
      'Wood-Fired Modern Vietnamese': '柴火现代越南料理',
      'Contemporary Vietnamese Wood-Fire': '柴火当代越南料理',
      '5-Star Luxury Ryokan': '五星级奢华日式旅馆',
      'Smart Casual': '商务休闲（Smart Casual）',
      'Heirloom Pho Broth & Wood-Roasted Duck': '古法河粉高汤与柴火烤鸭',
      'Smoked Phu Quoc Cobia & Fermented Chili Glaze': '烟熏富国岛军曹鱼配发酵辣酱',
      'Pescatarian / Shellfish-free upon request': '可按需提供鱼素 / 无甲壳类餐食',
      '80 seats · Heritage Balcony & AC Loft': '80个座位 · 复古阳台与空调阁楼',
      'Specialty Coffee & Saigon-French Bistro': '精品咖啡与西贡法式小酒馆',
    },
    fr: {
      'CIDESCO & Traditional Medicine Certified': 'Certifié CIDESCO & Médecine Traditionnelle',
      'Cedar Steam + Herbal Plunge': 'Vapeur de cèdre + Bain aux herbes',
      'Full Plant-Based Tasting Available': 'Menu dégustation 100 % végétal disponible',
      'Wood-Fired Modern Vietnamese': 'Cuisine vietnamienne moderne au feu de bois',
      'Contemporary Vietnamese Wood-Fire': 'Cuisine vietnamienne contemporaine au feu de bois',
      '5-Star Luxury Ryokan': 'Ryokan de luxe 5 étoiles',
      'Smart Casual': 'Chic décontracté (Smart Casual)',
      'Heirloom Pho Broth & Wood-Roasted Duck': 'Bouillon de Phở ancestral & Canard rôti au feu de bois',
      'Smoked Phu Quoc Cobia & Fermented Chili Glaze': 'Cobia fumé de Phu Quoc & Glaçage au piment fermenté',
      'Pescatarian / Shellfish-free upon request': 'Option pescatarienne / sans crustacés sur demande',
      '80 seats · Heritage Balcony & AC Loft': '80 couverts · Balcon patrimonial & Mezzanine climatisée',
      'Specialty Coffee & Saigon-French Bistro': 'Café de spécialité & Bistro franco-saïgonnais',
    },
    es: {
      'CIDESCO & Traditional Medicine Certified': 'Certificado CIDESCO y Medicina Tradicional',
      'Cedar Steam + Herbal Plunge': 'Vapor de cedro + Baño de hierbas',
      'Full Plant-Based Tasting Available': 'Menú degustación 100 % vegetal disponible',
      'Wood-Fired Modern Vietnamese': 'Cocina vietnamita moderna a la leña',
      'Contemporary Vietnamese Wood-Fire': 'Cocina vietnamita contemporánea a la leña',
      '5-Star Luxury Ryokan': 'Ryokan de lujo de 5 estrellas',
      'Smart Casual': 'Elegante informal (Smart Casual)',
      'Heirloom Pho Broth & Wood-Roasted Duck': 'Caldo de Phở tradicional y Pato asado a la leña',
      'Smoked Phu Quoc Cobia & Fermented Chili Glaze': 'Cobia ahumada de Phu Quoc con glaseado de chile fermentado',
      'Pescatarian / Shellfish-free upon request': 'Opciones pescatarianas / sin mariscos bajo petición',
      '80 seats · Heritage Balcony & AC Loft': '80 plazas · Balcón histórico y Loft climatizado',
      'Specialty Coffee & Saigon-French Bistro': 'Café de especialidad y Bistró franco-saigonés',
    },
    de: {
      'CIDESCO & Traditional Medicine Certified': 'CIDESCO- & Traditionelle-Medizin-zertifiziert',
      'Cedar Steam + Herbal Plunge': 'Zederndampf + Kräuterbad',
      'Full Plant-Based Tasting Available': 'Vollständiges pflanzliches Degustationsmenü verfügbar',
      'Wood-Fired Modern Vietnamese': 'Moderne vietnamesische Küche vom Holzfeuer',
      'Contemporary Vietnamese Wood-Fire': 'Zeitgenössische vietnamesische Holzfeuer-Küche',
      '5-Star Luxury Ryokan': '5-Sterne-Luxus-Ryokan',
      'Smart Casual': 'Smart Casual',
      'Heirloom Pho Broth & Wood-Roasted Duck': 'Traditionelle Pho-Brühe & Holzofen-Ente',
      'Smoked Phu Quoc Cobia & Fermented Chili Glaze': 'Geräucherter Phu-Quoc-Cobia mit fermentierter Chili-Glasur',
      'Pescatarian / Shellfish-free upon request': 'Pescetarisch / ohne Schalentiere auf Anfrage',
      '80 seats · Heritage Balcony & AC Loft': '80 Plätze · Historischer Balkon & klimatisiertes Loft',
      'Specialty Coffee & Saigon-French Bistro': 'Spezialitätenkaffee & Saigon-französisches Bistro',
    },
    ar: {
      'CIDESCO & Traditional Medicine Certified': 'معتمد من CIDESCO والطب التقليدي',
      'Cedar Steam + Herbal Plunge': 'بخار خشب الأرز + حمام الأعشاب',
      'Full Plant-Based Tasting Available': 'تتوفر قائمة تذوق نباتية بالكامل',
      'Wood-Fired Modern Vietnamese': 'مطبخ فيتنامي عصري على الحطب',
      'Contemporary Vietnamese Wood-Fire': 'مطبخ فيتنامي معاصر على نار الحطب',
      '5-Star Luxury Ryokan': 'ريوكان فاخر 5 نجوم',
      'Smart Casual': 'أنيق غير رسمي (Smart Casual)',
      'Heirloom Pho Broth & Wood-Roasted Duck': 'مرق فو تقليدي وبط مشوي على الحطب',
      'Smoked Phu Quoc Cobia & Fermented Chili Glaze': 'سمك كوبيا فو كوك المدخن مع صلصة الفلفل المخمر',
      'Pescatarian / Shellfish-free upon request': 'خيارات نباتية بالأسماك / خالية من المحار عند الطلب',
      '80 seats · Heritage Balcony & AC Loft': '80 مقعداً · شرفة تراثية وطابق علوي مكيف',
      'Specialty Coffee & Saigon-French Bistro': 'قهوة مختصة وبيسترو فرنسي سايغوني',
    },
    th: {
      'CIDESCO & Traditional Medicine Certified': 'รับรองโดย CIDESCO และแพทย์แผนโบราณ',
      'Cedar Steam + Herbal Plunge': 'อบไอน้ำไม้ซีดาร์ + แช่สมุนไพร',
      'Full Plant-Based Tasting Available': 'มีคอร์สชิมอาหารแพลนต์เบสเต็มรูปแบบ',
      'Wood-Fired Modern Vietnamese': 'อาหารเวียดนามสมัยใหม่ย่างเตาฟืน',
      'Contemporary Vietnamese Wood-Fire': 'อาหารเวียดนามร่วมสมัยเตาฟืน',
      '5-Star Luxury Ryokan': 'เรียวกังหรูระดับ 5 ดาว',
      'Smart Casual': 'สมาร์ทแคชวล (Smart Casual)',
      'Heirloom Pho Broth & Wood-Roasted Duck': 'น้ำซุปเฝอสูตรดั้งเดิม & เป็ดย่างเตาฟืน',
      'Smoked Phu Quoc Cobia & Fermented Chili Glaze': 'ปลาช่อนทะเลฟูก๊วกรมควันเคลือบซอสพริกหมัก',
      'Pescatarian / Shellfish-free upon request': 'มีเมนูมังสวิรัติทานปลา / ไร้สัตว์มีเปลือกตามคำขอ',
      '80 seats · Heritage Balcony & AC Loft': '80 ที่นั่ง · ระเบียงสไตล์เฮอริเทจ & ลอฟท์ปรับอากาศ',
      'Specialty Coffee & Saigon-French Bistro': 'กาแฟสเปเชียลตี้ & บิสโทรฝรั่งเศส-ไซง่อน',
    },
  };

  const formatAttrValue = (val: string) => {
    let out = val.replace(/\$(\d+(?:\.\d+)?)/g, (_m, num) => price(Number(num)));
    const langMap = ATTR_VALUES_BY_LANG[selectedLang];
    if (langMap && langMap[out]) {
      out = langMap[out];
    }
    return out;
  };

  return (
    <>
      {!compareOpen && showFloatingDock && (
        <div
          data-no-translate="true"
          className="fixed bottom-24 lg:bottom-28 start-1/2 -translate-x-1/2 z-40 flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-950 shadow-2xl border border-white/15"
        >
          <Scale className="w-4 h-4 text-amber-400 dark:text-rose-600 shrink-0" />
          <span className="text-xs font-bold whitespace-nowrap">
            {`${ui.dockLabel} (${compareList.length}/3)`}
          </span>
          <div className="hidden sm:flex items-center gap-1 max-w-[260px] overflow-hidden">
            {compareList.map((b) => (
              <span key={b.id} className="text-[10px] px-2 py-0.5 rounded-full bg-white/15 dark:bg-slate-200 truncate max-w-[90px]">
                {b.name}
              </span>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setCompareOpen(true)}
            className="px-3 py-1 rounded-full bg-rose-600 text-white text-xs font-extrabold cursor-pointer hover:bg-rose-500 whitespace-nowrap"
          >
            {ui.comparePk}
          </button>
          <button
            type="button"
            onClick={clearCompare}
            aria-label={ui.clearCompare}
            className="p-1 rounded-full hover:bg-white/15 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {compareOpen && (
        <div data-no-translate="true" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm">
          <div className="relative w-full max-w-4xl max-h-[88vh] overflow-y-auto rounded-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-2xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Scale className="w-5 h-5 text-rose-500" />
                <h2 className="font-display font-extrabold text-lg">{ui.title}</h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={clearCompare}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-500 hover:text-rose-600 cursor-pointer"
                >
                  {ui.clearAll}
                </button>
                <button
                  type="button"
                  onClick={() => setCompareOpen(false)}
                  aria-label={ui.close}
                  className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {compareList.map((biz) => {
                const distLabel = isVi
                  ? biz.district.replace('District ', 'Quận ').replace('Thao Dien', 'Thảo Điền')
                  : biz.district;
                const cityLabel = biz.city_id === 'city_hcmc' && isVi ? 'TP. Hồ Chí Minh' : biz.city_name;
                return (
                  <div
                    key={biz.id}
                    className="rounded-2xl border border-slate-200 dark:border-zinc-800 overflow-hidden flex flex-col bg-slate-50/50 dark:bg-zinc-950/60"
                  >
                    <div className="relative h-40 shrink-0 bg-stone-200 dark:bg-zinc-800">
                      <img
                        src={biz.cover_image}
                        alt={biz.name}
                        loading="eager"
                        onError={(e) => {
                          e.currentTarget.src = 'https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=1000&q=80';
                        }}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => toggleCompare(biz)}
                        aria-label={`${ui.remove} ${biz.name}`}
                        className="absolute top-2 end-2 p-1.5 rounded-full bg-slate-950/70 text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="p-4 flex-1 flex flex-col space-y-2.5 text-xs">
                      <div>
                        <div className="text-[10px] font-bold uppercase text-rose-600">
                          {catName(biz.category_slug, biz.category_name)}
                        </div>
                        <div className="font-display font-bold text-sm mt-0.5">{biz.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {distLabel}, {cityLabel}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 dark:border-zinc-800">
                        <div className="p-2 rounded-xl bg-white dark:bg-zinc-900">
                          <div className="text-[10px] text-slate-400">{ui.rating}</div>
                          <div className="font-bold text-amber-500 inline-flex items-center gap-1 tabular-nums">
                            <Star className="w-3.5 h-3.5 fill-amber-400" /> {Number(biz.rating).toFixed(1)} ({biz.review_count})
                          </div>
                        </div>
                        <div className="p-2 rounded-xl bg-white dark:bg-zinc-900">
                          <div className="text-[10px] text-slate-400">{ui.avgSpend}</div>
                          <div className="font-bold tabular-nums">
                            {price(biz.avg_spend_usd)}{' '}
                            <span className="text-[10px] font-normal text-slate-400">
                              {biz.category_slug === 'hotels'
                                ? (selectedLang === 'vi' ? '/ đêm' : selectedLang === 'ja' ? '/泊' : '/ night')
                                : biz.category_slug === 'kids_parks' || biz.category_slug === 'entertainment'
                                  ? (selectedLang === 'vi' ? '/ vé' : selectedLang === 'ja' ? '/枚' : '/ ticket')
                                  : (selectedLang === 'vi' ? '/ người' : selectedLang === 'ja' ? '/名' : '/ guest')}
                            </span>
                          </div>
                        </div>
                        <div className="p-2 rounded-xl bg-white dark:bg-zinc-900">
                          <div className="text-[10px] text-slate-400">{ui.trust}</div>
                          <div className="font-bold text-emerald-600 inline-flex items-center gap-1 tabular-nums">
                            <ShieldCheck className="w-3.5 h-3.5" /> {biz.trust_index}%
                          </div>
                        </div>
                        <div className="p-2 rounded-xl bg-white dark:bg-zinc-900">
                          <div className="text-[10px] text-slate-400">{ui.deal}</div>
                          <div className="font-bold text-rose-600 inline-flex items-center gap-1">
                            {biz.instant_pay_discount_pct > 0 ? (
                              <>
                                <Zap className="w-3 h-3" />{' '}
                                {isVi ? `Giảm ${biz.instant_pay_discount_pct}%` : `${biz.instant_pay_discount_pct}% ${ui.off}`}
                              </>
                            ) : (
                              <span>{ui.standard}</span>
                            )}
                            {biz.supports_queue ? <Ticket className="w-3 h-3 text-sky-500 ms-1" /> : null}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1 pt-2 border-t border-slate-200 dark:border-zinc-800">
                        {Object.entries(biz.vertical_attributes || {})
                          .slice(0, 3)
                          .map(([k, v]) => (
                            <div key={k} className="text-[11px]">
                              <span className="text-slate-400">{selectedLang === 'en' ? k : attrLabels[k] || k}: </span>
                              <span className="font-semibold">{formatAttrValue(String(v))}</span>
                            </div>
                          ))}
                      </div>

                      <Link
                        to={`/place/${biz.slug}`}
                        onClick={() => setCompareOpen(false)}
                        className="mt-auto block text-center py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 font-bold text-xs"
                      >
                        {ui.openVenue}
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
