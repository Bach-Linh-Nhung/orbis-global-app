import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, Link, useSearchParams } from 'react-router-dom';
import {
  Star,
  MapPin,
  Phone,
  Globe,
  ShieldCheck,
  Heart,
  Sparkles,
  ThumbsUp,
  Ticket,
  Calendar,
  Zap,
  MessageSquare,
  CheckCircle2,
  AlertTriangle,
  Flag,
  Building,
  ArrowLeft,
  Send,
  Stamp,
  Share2,
  Navigation,
  Scale,
  Award,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import { TranslatableText } from '../components/TranslatableText';
import { formatLocalAmount, getRoundedLocalAmount } from '../i18n/translations';
import type { AiReviewSummary, Business, ReviewItem } from '../types';

interface PlaceDetailPayload {
  business: Business;
  branches: Array<{ id: string; branch_name: string; address: string; district: string; phone: string; opening_hours: string }>;
  services: Array<{ id: string; name: string; description: string; price_usd: number; duration_min: number }>;
  vouchers: Array<{ id: string; title: string; description: string; original_price_usd: number; sale_price_usd: number; stock: number; sold_count: number; terms: string }>;
  reviews: ReviewItem[];
  questions: Array<{
    id: string;
    question: string;
    detected_lang: string;
    author_name: string;
    created_at: string;
    answers: Array<{ id: string; answer: string; author_name: string; author_level: number; is_verified_visitor: number }>;
  }>;
  aiSummary: AiReviewSummary;
  isSaved: boolean;
}

const BOOKING_FLOW_LABELS: Record<string, { title: string; sizeLabel: string; cta: string }> = {
  table_reservation: { title: 'Reserve a Table', sizeLabel: 'Guests', cta: 'Confirm Table Reservation' },
  room_stay: { title: 'Book Stay / Suite', sizeLabel: 'Nights', cta: 'Confirm Stay Reservation' },
  ticket_entry: { title: 'Book Timed Entry Tickets', sizeLabel: 'Tickets', cta: 'Reserve Tickets' },
  home_dispatch: { title: 'Dispatch Technician to Home', sizeLabel: 'Units / Rooms', cta: 'Schedule Home Dispatch' },
  consultation_lead: { title: 'Book Private Consultation', sizeLabel: 'Attendees', cta: 'Confirm Consultation' },
  time_slot_appointment: { title: 'Book Appointment', sizeLabel: 'Guests', cta: 'Confirm Appointment' },
};

const BOOKING_FLOW_BY_LANG: Record<string, Record<string, { title: string; sizeLabel: string; cta: string }>> = {
  vi: {
    table_reservation: { title: 'Đặt bàn', sizeLabel: 'Số khách', cta: 'Xác nhận đặt bàn' },
    room_stay: { title: 'Đặt phòng / Suite', sizeLabel: 'Số đêm', cta: 'Xác nhận đặt phòng' },
    ticket_entry: { title: 'Đặt vé theo khung giờ', sizeLabel: 'Số vé', cta: 'Đặt vé tham quan' },
    home_dispatch: { title: 'Đặt thợ đến tận nhà', sizeLabel: 'Số hạng mục', cta: 'Đặt lịch thợ tại nhà' },
    consultation_lead: { title: 'Đặt lịch tư vấn riêng', sizeLabel: 'Số người', cta: 'Xác nhận lịch tư vấn' },
    time_slot_appointment: { title: 'Đặt lịch hẹn', sizeLabel: 'Số khách', cta: 'Xác nhận đặt lịch hẹn' },
  },
  ja: {
    table_reservation: { title: '席を予約', sizeLabel: '人数', cta: 'テーブル予約を確定' },
    room_stay: { title: '宿泊・スイート予約', sizeLabel: '泊数', cta: '宿泊予約を確定' },
    ticket_entry: { title: '日時指定チケット予約', sizeLabel: '枚数', cta: 'チケットを予約' },
    home_dispatch: { title: '訪問サービス予約', sizeLabel: '台数 / 部屋', cta: '訪問予約を確定' },
    consultation_lead: { title: '個別相談を予約', sizeLabel: '人数', cta: '相談予約を確定' },
    time_slot_appointment: { title: '予約する', sizeLabel: '人数', cta: '予約を確定' },
  },
  ko: {
    table_reservation: { title: '테이블 예약', sizeLabel: '인원', cta: '테이블 예약 확정' },
    room_stay: { title: '숙박 / 스위트 예약', sizeLabel: '숙박일', cta: '숙박 예약 확정' },
    ticket_entry: { title: '시간 지정 티켓 예약', sizeLabel: '매수', cta: '티켓 예약' },
    home_dispatch: { title: '방문 기사 예약', sizeLabel: '수량 / 방', cta: '방문 예약 확정' },
    consultation_lead: { title: '맞춤 상담 예약', sizeLabel: '인원', cta: '상담 예약 확정' },
    time_slot_appointment: { title: '방문 예약', sizeLabel: '인원', cta: '예약 확정' },
  },
  zh: {
    table_reservation: { title: '预订餐位', sizeLabel: '人数', cta: '确认订座' },
    room_stay: { title: '预订客房 / 套房', sizeLabel: '晚数', cta: '确认预订住宿' },
    ticket_entry: { title: '预订分时门票', sizeLabel: '张数', cta: '预订门票' },
    home_dispatch: { title: '预约上门服务', sizeLabel: '数量 / 房间', cta: '确认上门预约' },
    consultation_lead: { title: '预约专属咨询', sizeLabel: '人数', cta: '确认咨询预约' },
    time_slot_appointment: { title: '预约服务时段', sizeLabel: '人数', cta: '确认预约' },
  },
  fr: {
    table_reservation: { title: 'Réserver une table', sizeLabel: 'Convives', cta: 'Confirmer la réservation' },
    room_stay: { title: 'Réserver un séjour / Suite', sizeLabel: 'Nuits', cta: 'Confirmer le séjour' },
    ticket_entry: { title: 'Billets horodatés', sizeLabel: 'Billets', cta: 'Réserver les billets' },
    home_dispatch: { title: 'Intervention à domicile', sizeLabel: 'Unités', cta: 'Planifier l’intervention' },
    consultation_lead: { title: 'Consultation privée', sizeLabel: 'Participants', cta: 'Confirmer la consultation' },
    time_slot_appointment: { title: 'Prendre rendez-vous', sizeLabel: 'Personnes', cta: 'Confirmer le rendez-vous' },
  },
  es: {
    table_reservation: { title: 'Reservar mesa', sizeLabel: 'Comensales', cta: 'Confirmar reserva' },
    room_stay: { title: 'Reservar estancia / Suite', sizeLabel: 'Noches', cta: 'Confirmar estancia' },
    ticket_entry: { title: 'Entradas por horario', sizeLabel: 'Entradas', cta: 'Reservar entradas' },
    home_dispatch: { title: 'Técnico a domicilio', sizeLabel: 'Unidades', cta: 'Programar visita' },
    consultation_lead: { title: 'Consulta privada', sizeLabel: 'Asistentes', cta: 'Confirmar consulta' },
    time_slot_appointment: { title: 'Reservar cita', sizeLabel: 'Personas', cta: 'Confirmar cita' },
  },
  de: {
    table_reservation: { title: 'Tisch reservieren', sizeLabel: 'Gäste', cta: 'Tischreservierung bestätigen' },
    room_stay: { title: 'Aufenthalt / Suite buchen', sizeLabel: 'Nächte', cta: 'Buchung bestätigen' },
    ticket_entry: { title: 'Zeitfenster-Tickets', sizeLabel: 'Tickets', cta: 'Tickets reservieren' },
    home_dispatch: { title: 'Techniker nach Hause', sizeLabel: 'Einheiten', cta: 'Einsatz planen' },
    consultation_lead: { title: 'Private Beratung', sizeLabel: 'Teilnehmer', cta: 'Beratung bestätigen' },
    time_slot_appointment: { title: 'Termin buchen', sizeLabel: 'Gäste', cta: 'Termin bestätigen' },
  },
  ar: {
    table_reservation: { title: 'حجز طاولة', sizeLabel: 'الضيوف', cta: 'تأكيد حجز الطاولة' },
    room_stay: { title: 'حجز إقامة / جناح', sizeLabel: 'الليالي', cta: 'تأكيد حجز الإقامة' },
    ticket_entry: { title: 'حجز تذاكر محددة الوقت', sizeLabel: 'التذاكر', cta: 'حجز التذاكر' },
    home_dispatch: { title: 'طلب فني للمنزل', sizeLabel: 'الوحدات', cta: 'تأكيد الزيارة المنزلية' },
    consultation_lead: { title: 'حجز استشارة خاصة', sizeLabel: 'الحضور', cta: 'تأكيد الاستشارة' },
    time_slot_appointment: { title: 'حجز موعد', sizeLabel: 'الضيوف', cta: 'تأكيد الموعد' },
  },
  th: {
    table_reservation: { title: 'จองโต๊ะ', sizeLabel: 'จำนวนแขก', cta: 'ยืนยันการจองโต๊ะ' },
    room_stay: { title: 'จองที่พัก / ห้องสวีท', sizeLabel: 'จำนวนคืน', cta: 'ยืนยันการจองที่พัก' },
    ticket_entry: { title: 'จองบัตรเข้าชมตามรอบ', sizeLabel: 'จำนวนบัตร', cta: 'จองบัตรเข้าชม' },
    home_dispatch: { title: 'เรียกช่างบริการถึงบ้าน', sizeLabel: 'จำนวนจุด', cta: 'ยืนยันนัดหมาย' },
    consultation_lead: { title: 'นัดปรึกษาส่วนตัว', sizeLabel: 'ผู้เข้าร่วม', cta: 'ยืนยันการนัดปรึกษา' },
    time_slot_appointment: { title: 'จองคิวนัดหมาย', sizeLabel: 'จำนวนแขก', cta: 'ยืนยันนัดหมาย' },
  },
};

const BOOKING_UI_BY_LANG: Record<string, {
  date: string; time: string; notes: string; estTotal: string; fixedPkg: string;
  perNight: string; pay: string; billAmount: string; indicativeFx: string;
  liveWait: string; takeTicket: string; pastDateErr: string; invalidBillErr: string;
  branchLabel: string; confirmedPrefix: string; pkgLabel: string; avgSuffix: string; svcLabel: string;
  nightSingle: string; nightPlural: string; ticketSingle: string; ticketPlural: string; guestSingle: string; guestPlural: string;
}> = {
  vi: { date: 'Ngày', time: 'Giờ', notes: 'Ghi chú', estTotal: 'Tổng dự kiến:', fixedPkg: 'Giá trọn gói / lượt', perNight: 'Giá theo đêm / gói', pay: 'Thanh toán', billAmount: 'Số tiền hóa đơn', indicativeFx: 'mang tính tham khảo · Cổng thanh toán sẽ trừ bằng USD', liveWait: 'Chờ hiện tại ~12 phút', takeTicket: 'Lấy số xếp hàng', pastDateErr: 'Không thể chọn ngày trong quá khứ.', invalidBillErr: 'Vui lòng nhập số tiền hợp lệ lớn hơn 0.', branchLabel: 'Chi nhánh:', confirmedPrefix: 'Đã xác nhận! Mã:', pkgLabel: 'Giá gói:', avgSuffix: '/ người (TB)', svcLabel: 'Dịch vụ / Gói', nightSingle: 'đêm', nightPlural: 'đêm', ticketSingle: 'vé', ticketPlural: 'vé', guestSingle: 'khách', guestPlural: 'khách' },
  en: { date: 'Date', time: 'Time', notes: 'Notes', estTotal: 'Est. total:', fixedPkg: 'Fixed package / visit', perNight: 'Rate per night / package', pay: 'Pay', billAmount: 'Bill amount', indicativeFx: 'is indicative · Checkout settles in USD', liveWait: 'Live Wait ~12 min', takeTicket: 'Take Ticket', pastDateErr: 'Past dates are not allowed.', invalidBillErr: 'Please enter a valid bill amount greater than 0.', branchLabel: 'Branch:', confirmedPrefix: 'Confirmed! Code:', pkgLabel: 'Package:', avgSuffix: 'avg', svcLabel: 'Service / Package', nightSingle: 'night', nightPlural: 'nights', ticketSingle: 'ticket', ticketPlural: 'tickets', guestSingle: 'guest', guestPlural: 'guests' },
  ja: { date: '日付', time: '時間', notes: '備考', estTotal: '合計目安:', fixedPkg: '定額プラン / 回', perNight: '1泊 / プラン料金', pay: '支払う', billAmount: '請求金額', indicativeFx: 'は参考表示です · 決済はUSDで行われます', liveWait: '現在の待ち時間 約12分', takeTicket: '整理券を発券', pastDateErr: '過去の日付は選択できません。', invalidBillErr: '0より大きい有効な金額を入力してください。', branchLabel: '支店:', confirmedPrefix: '予約確定！予約番号:', pkgLabel: 'プラン料金:', avgSuffix: '平均', svcLabel: 'サービス / プラン', nightSingle: '泊', nightPlural: '泊', ticketSingle: '枚', ticketPlural: '枚', guestSingle: '名', guestPlural: '名' },
  ko: { date: '날짜', time: '시간', notes: '메모', estTotal: '예상 합계:', fixedPkg: '정액 패키지 / 회', perNight: '1박 / 패키지 요금', pay: '결제하기', billAmount: '결제 금액', indicativeFx: '표시는 참고용입니다 · 결제는 USD로 진행됩니다', liveWait: '현재 대기 약 12분', takeTicket: '대기표 발급', pastDateErr: '과거 날짜는 선택할 수 없습니다.', invalidBillErr: '0보다 큰 유효한 금액을 입력하세요.', branchLabel: '지점:', confirmedPrefix: '예약 확정! 코드:', pkgLabel: '패키지:', avgSuffix: '평균', svcLabel: '서비스 / 패키지', nightSingle: '박', nightPlural: '박', ticketSingle: '매', ticketPlural: '매', guestSingle: '명', guestPlural: '명' },
  zh: { date: '日期', time: '时间', notes: '备注', estTotal: '预计总计:', fixedPkg: '固定套餐 / 次', perNight: '每晚 / 套餐价格', pay: '立即支付', billAmount: '账单金额', indicativeFx: '仅供参考 · 实际结算以 USD 为准', liveWait: '当前预计等待 ~12 分钟', takeTicket: '在线取号', pastDateErr: '不能选择过去的日期。', invalidBillErr: '请输入大于 0 的有效金额。', branchLabel: '分店:', confirmedPrefix: '已确认！预订码:', pkgLabel: '套餐价:', avgSuffix: '均价', svcLabel: '服务 / 套餐', nightSingle: '晚', nightPlural: '晚', ticketSingle: '张', ticketPlural: '张', guestSingle: '位', guestPlural: '位' },
  fr: { date: 'Date', time: 'Heure', notes: 'Notes', estTotal: 'Total est. :', fixedPkg: 'Forfait / visite', perNight: 'Tarif / nuit ou forfait', pay: 'Payer', billAmount: 'Montant de l’addition', indicativeFx: 'indicatif · Le paiement est réglé en USD', liveWait: 'Attente estimée ~12 min', takeTicket: 'Prendre un ticket', pastDateErr: 'Les dates passées ne sont pas autorisées.', invalidBillErr: 'Veuillez saisir un montant valide supérieur à 0.', branchLabel: 'Succursale :', confirmedPrefix: 'Confirmé ! Code :', pkgLabel: 'Forfait :', avgSuffix: 'moy.', svcLabel: 'Service / Forfait', nightSingle: 'nuit', nightPlural: 'nuits', ticketSingle: 'billet', ticketPlural: 'billets', guestSingle: 'personne', guestPlural: 'personnes' },
  es: { date: 'Fecha', time: 'Hora', notes: 'Notas', estTotal: 'Total est.:', fixedPkg: 'Paquete fijo / visita', perNight: 'Tarifa por noche / paquete', pay: 'Pagar', billAmount: 'Importe de la cuenta', indicativeFx: 'es orientativo · El cobro se realiza en USD', liveWait: 'Espera actual ~12 min', takeTicket: 'Tomar turno', pastDateErr: 'No se permiten fechas pasadas.', invalidBillErr: 'Ingrese un importe válido mayor que 0.', branchLabel: 'Sucursal:', confirmedPrefix: '¡Confirmado! Código:', pkgLabel: 'Paquete:', avgSuffix: 'prom.', svcLabel: 'Servicio / Paquete', nightSingle: 'noche', nightPlural: 'noches', ticketSingle: 'entrada', ticketPlural: 'entradas', guestSingle: 'huésped', guestPlural: 'huéspedes' },
  de: { date: 'Datum', time: 'Uhrzeit', notes: 'Hinweise', estTotal: 'Geschätzte Summe:', fixedPkg: 'Festpreis-Paket / Besuch', perNight: 'Preis pro Nacht / Paket', pay: 'Bezahlen', billAmount: 'Rechnungsbetrag', indicativeFx: 'ist unverbindlich · Abrechnung erfolgt in USD', liveWait: 'Aktuelle Wartezeit ~12 Min.', takeTicket: 'Ticket ziehen', pastDateErr: 'Vergangene Daten sind nicht zulässig.', invalidBillErr: 'Bitte geben Sie einen gültigen Betrag größer als 0 ein.', branchLabel: 'Filiale:', confirmedPrefix: 'Bestätigt! Code:', pkgLabel: 'Paket:', avgSuffix: 'Ø', svcLabel: 'Leistung / Paket', nightSingle: 'Nacht', nightPlural: 'Nächte', ticketSingle: 'Ticket', ticketPlural: 'Tickets', guestSingle: 'Gast', guestPlural: 'Gäste' },
  ar: { date: 'التاريخ', time: 'الوقت', notes: 'ملاحظات', estTotal: 'الإجمالي التقديري:', fixedPkg: 'باقة ثابتة / زيارة', perNight: 'السعر لكل ليلة / باقة', pay: 'ادفع', billAmount: 'مبلغ الفاتورة', indicativeFx: 'استرشادي · تتم التسوية بالدولار USD', liveWait: 'الانتظار الحالي ~12 دقيقة', takeTicket: 'احصل على تذكرة', pastDateErr: 'لا يُسمح باختيار تواريخ ماضية.', invalidBillErr: 'يرجى إدخال مبلغ صحيح أكبر من 0.', branchLabel: 'الفرع:', confirmedPrefix: 'تم التأكيد! الرمز:', pkgLabel: 'الباقة:', avgSuffix: 'متوسط', svcLabel: 'الخدمة / الباقة', nightSingle: 'ليلة', nightPlural: 'ليالٍ', ticketSingle: 'تذكرة', ticketPlural: 'تذاكر', guestSingle: 'ضيف', guestPlural: 'ضيوف' },
  th: { date: 'วันที่', time: 'เวลา', notes: 'หมายเหตุ', estTotal: 'ยอดรวมโดยประมาณ:', fixedPkg: 'แพ็กเกจเหมาจ่าย / ครั้ง', perNight: 'ราคาต่อคืน / แพ็กเกจ', pay: 'ชำระเงิน', billAmount: 'ยอดบิล', indicativeFx: 'เป็นราคาอ้างอิง · ระบบชำระเงินเป็น USD', liveWait: 'รอคิวประมาณ ~12 นาที', takeTicket: 'รับบัตรคิว', pastDateErr: 'ไม่สามารถเลือกวันที่ผ่านมาแล้วได้', invalidBillErr: 'กรุณากรอกจำนวนเงินที่มากกว่า 0', branchLabel: 'สาขา:', confirmedPrefix: 'ยืนยันแล้ว! รหัส:', pkgLabel: 'แพ็กเกจ:', avgSuffix: 'เฉลี่ย', svcLabel: 'บริการ / แพ็กเกจ', nightSingle: 'คืน', nightPlural: 'คืน', ticketSingle: 'ใบ', ticketPlural: 'ใบ', guestSingle: 'ท่าน', guestPlural: 'ท่าน' },
};

export const PlaceDetailPage: React.FC = () => {
  const { slug } = useParams();
  const [searchParams] = useSearchParams();
  const refCreatorId = searchParams.get('ref') || undefined;
  const { user, selectedLang, selectedCurrency, price, t, catName, notify, setAuthModalOpen, refreshUser, compareList, toggleCompare } = useApp();
  const [data, setData] = useState<PlaceDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'reviews' | 'qa'>('overview');

  // Booking & Transaction states (use venue city's timezone when loaded)
  const VENUE_TZ: Record<string, string> = {
    city_hcmc: 'Asia/Ho_Chi_Minh',
    city_tokyo: 'Asia/Tokyo',
    city_seoul: 'Asia/Seoul',
    city_singapore: 'Asia/Singapore',
    city_dubai: 'Asia/Dubai',
    city_nyc: 'America/New_York',
    city_london: 'Europe/London',
    city_paris: 'Europe/Paris',
  };
  const venueTz = (data?.business?.city_id && VENUE_TZ[data.business.city_id]) || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: venueTz });
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [bookingDate, setBookingDate] = useState(() => new Date(Date.now() + 86400_000).toISOString().slice(0, 10));
  const [bookingTime, setBookingTime] = useState('14:00');
  const [partySize, setPartySize] = useState(2);
  const [bookingNotes, setBookingNotes] = useState('');
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [instantBill, setInstantBill] = useState('');
  const [queueResult, setQueueResult] = useState<{ ticketNumber: string; aheadCount: number; estWaitMin: number } | null>(null);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportReason, setReportReason] = useState('inaccurate_summary');
  const [reportDetails, setReportDetails] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [shareFallbackUrl, setShareFallbackUrl] = useState<string | null>(null);
  const bookingIdemRef = useRef<{ sig: string; key: string }>({ sig: '', key: '' });
  const orderIdemRef = useRef<{ sig: string; key: string }>({ sig: '', key: '' });

  // Review composer states
  const [reviewRating, setReviewRating] = useState(5);
  const [dimScores, setDimScores] = useState<Record<string, number>>({});
  const [reviewContent, setReviewContent] = useState('');
  const [reviewSpend, setReviewSpend] = useState('');
  const [reviewPhotos, setReviewPhotos] = useState<string[]>([]);
  const [submittingReview, setSubmittingReview] = useState(false);

  // Q&A states
  const [newQuestion, setNewQuestion] = useState('');
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});

  // Direct Customer <-> Merchant Chat & Check-In states
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState<Array<{ id: string; sender_name: string; sender_role: string; body: string; created_at: string }>>([]);
  const [chatDraft, setChatDraft] = useState('');
  const [checkedInBadge, setCheckedInBadge] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    setLoadError(null);
    try {
      const payload = await apiRequest<PlaceDetailPayload>(`/businesses/${slug}`);
      setData(payload);
      if (payload.branches[0]) setSelectedBranchId(payload.branches[0].id);
      if (payload.services[0]) setSelectedServiceId(payload.services[0].id);
      if (payload.business.category_slug !== 'dining') setPartySize(1);
      const dims = payload.business.schema_config?.ratingDimensions || ['Quality', 'Service', 'Value'];
      const initDims: Record<string, number> = {};
      dims.forEach((d) => (initDims[d] = 5));
      setDimScores(initDims);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load business';
      if (!/404|not found/i.test(msg)) {
        setLoadError(msg);
      }
      notify(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, [slug, notify]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const requireLogin = () => {
    if (!user) {
      setAuthModalOpen(true);
      notify(selectedLang === 'vi' ? 'Vui lòng đăng nhập để tiếp tục.' : 'Please sign in to continue.', 'info');
      return false;
    }
    return true;
  };

  const handleToggleSave = async () => {
    if (!requireLogin() || !data) return;
    try {
      const res = await apiRequest<{ saved: boolean }>(`/auth/favorites/${data.business.id}`, { method: 'POST' });
      setData({ ...data, isSaved: res.saved });
      notify(res.saved ? 'Saved to your favorites!' : 'Removed from favorites', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update favorites', 'error');
    }
  };

  const handleCheckIn = async () => {
    if (!requireLogin() || !data) return;
    try {
      const res = await apiRequest<{ badgeEarned: string; pointsAwarded: number }>('/commerce/checkins', {
        method: 'POST',
        body: JSON.stringify({ businessId: data.business.id }),
      });
      setCheckedInBadge(res.badgeEarned);
      notify(`Checked in! Earned "${res.badgeEarned}" (+${res.pointsAwarded} pts)`, 'success');
      refreshUser();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Check-in failed', 'error');
    }
  };

  const openDirectChat = async () => {
    if (!requireLogin() || !data) return;
    setChatOpen(true);
    try {
      const res = await apiRequest<{ messages: typeof chatMessages }>(`/commerce/messages/${data.business.id}`);
      setChatMessages(res.messages);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not load chat', 'error');
    }
  };

  const sendDirectChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireLogin() || !data) return;
    if (!chatDraft.trim()) {
      notify('Please type a message first.', 'error');
      return;
    }
    try {
      await apiRequest(`/commerce/messages/${data.business.id}`, {
        method: 'POST',
        body: JSON.stringify({ body: chatDraft.trim() }),
      });
      setChatDraft('');
      const res = await apiRequest<{ messages: typeof chatMessages }>(`/commerce/messages/${data.business.id}`);
      setChatMessages(res.messages);
      notify('Message sent directly to merchant!', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not send message', 'error');
    }
  };

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setBookingError(null);
    if (!bookingDate || bookingDate < todayStr) {
      setBookingError(selectedLang === 'vi' ? 'Vui lòng chọn ngày từ hôm nay trở đi.' : 'Please select today or a future date.');
      return;
    }
    if (!bookingTime.trim()) {
      setBookingError(selectedLang === 'vi' ? 'Vui lòng chọn giờ đặt chỗ.' : 'Please select a valid time.');
      return;
    }
    if (!Number.isFinite(partySize) || partySize < 1 || partySize > 20) {
      setBookingError(selectedLang === 'vi' ? 'Số lượng phải từ 1 đến 20.' : 'Party size must be between 1 and 20.');
      return;
    }
    if (!requireLogin() || !data) return;
    try {
      const sig = `bk_${data.business.id}_${selectedServiceId}_${bookingDate}_${bookingTime}_${partySize}_${bookingNotes}`;
      if (bookingIdemRef.current.sig !== sig) {
        bookingIdemRef.current = { sig, key: `bk_${crypto.randomUUID?.() || Math.random().toString(36).slice(2)}` };
      }
      const res = await apiRequest<{ confirmationCode: string }>('/commerce/bookings', {
        method: 'POST',
        headers: { 'Idempotency-Key': bookingIdemRef.current.key },
        body: JSON.stringify({
          businessId: data.business.id,
          branchId: selectedBranchId || undefined,
          serviceId: selectedServiceId || undefined,
          bookingDate,
          bookingTime,
          partySize,
          notes: bookingNotes,
        }),
      });
      notify(`Confirmed! Code: ${res.confirmationCode} — View in Profile`, 'success');
      bookingIdemRef.current = { sig: '', key: '' };
      setBookingNotes('');
      refreshUser();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Booking failed', 'error');
    }
  };

  const handleBuyVoucher = async (voucherId: string) => {
    if (!requireLogin() || !data) return;
    try {
      const sig = `ord_v_${voucherId}_${data.business.id}`;
      if (orderIdemRef.current.sig !== sig) {
        orderIdemRef.current = { sig, key: `ord_${crypto.randomUUID?.() || Math.random().toString(36).slice(2)}` };
      }
      const res = await apiRequest<{ redemptionCode: string; totalUsd: number; creatorPayoutUsd?: number }>('/commerce/orders', {
        method: 'POST',
        headers: { 'Idempotency-Key': orderIdemRef.current.key },
        body: JSON.stringify({
          businessId: data.business.id,
          voucherId,
          orderType: 'voucher',
          quantity: 1,
          referredByCreatorId: refCreatorId,
        }),
      });
      notify(
        `Voucher Purchased! QR Code: ${res.redemptionCode}${res.creatorPayoutUsd ? ` · Creator earned ${price(res.creatorPayoutUsd)}` : ''}`,
        'success'
      );
      loadDetail();
      orderIdemRef.current = { sig: '', key: '' };
      refreshUser();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Purchase failed', 'error');
    }
  };

  const handleInstantPay = async () => {
    if (!requireLogin() || !data) return;
    const amount = Number(instantBill);
    if (!amount || amount <= 0) {
      notify('Please enter a valid bill amount greater than 0.', 'error');
      return;
    }
    try {
      const sig = `ord_ip_${data.business.id}_${amount}`;
      if (orderIdemRef.current.sig !== sig) {
        orderIdemRef.current = { sig, key: `ord_${crypto.randomUUID?.() || Math.random().toString(36).slice(2)}` };
      }
      const res = await apiRequest<{ totalUsd: number; discountUsd: number; redemptionCode: string; creatorPayoutUsd?: number }>('/commerce/orders', {
        method: 'POST',
        headers: { 'Idempotency-Key': orderIdemRef.current.key },
        body: JSON.stringify({
          businessId: data.business.id,
          orderType: 'instant_pay',
          billAmountUsd: amount,
          referredByCreatorId: refCreatorId,
        }),
      });
      notify(`Instant Pay Complete! Paid ${price(res.totalUsd)} (Saved ${price(res.discountUsd)}) · Receipt ${res.redemptionCode}`, 'success');
      orderIdemRef.current = { sig: '', key: '' };
      setInstantBill('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Instant Pay failed', 'error');
    }
  };

  const handleJoinQueue = async () => {
    if (!requireLogin() || !data) return;
    try {
      const res = await apiRequest<{ ticketNumber: string; aheadCount: number; estWaitMin: number }>('/commerce/queue', {
        method: 'POST',
        body: JSON.stringify({ businessId: data.business.id, partySize }),
      });
      setQueueResult(res);
      notify(`Remote Queue Ticket #${res.ticketNumber} issued (~${res.estWaitMin} min wait)`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Queue unavailable', 'error');
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireLogin() || !data) return;
    setSubmittingReview(true);
    try {
      const res = await apiRequest<{
        moderationStatus: string;
        fraudAssessment: { fraudScore: number; reasons: string[] };
        isVerifiedVisit: boolean;
      }>(`/businesses/${data.business.id}/reviews`, {
        method: 'POST',
        body: JSON.stringify({
          overallRating: reviewRating,
          dimensionScores: dimScores,
          content: reviewContent,
          photos: reviewPhotos,
          spendUsd: reviewSpend ? Number(reviewSpend) : undefined,
        }),
      });
      if (res.moderationStatus === 'flagged') {
        notify(
          `Review routed to AI Anti-Fraud Moderation (Risk ${res.fraudAssessment.fraudScore}/100: ${res.fraudAssessment.reasons[0] || 'Suspicious pattern'}).`,
          'info'
        );
      } else {
        notify(
          `Review published! ${res.isVerifiedVisit ? '✓ Verified Visit badge attached!' : ''} (+40 reputation points)`,
          'success'
        );
      }
      setReviewContent('');
      setReviewSpend('');
      setReviewPhotos([]);
      loadDetail();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not publish review', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleAskQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireLogin() || !data) return;
    if (!newQuestion.trim()) {
      notify('Please type a question first.', 'error');
      return;
    }
    try {
      await apiRequest(`/businesses/${data.business.id}/questions`, {
        method: 'POST',
        body: JSON.stringify({ question: newQuestion }),
      });
      setNewQuestion('');
      notify('Question posted to Ask Everyone!', 'success');
      loadDetail();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not post question', 'error');
    }
  };

  const handleAnswerQuestion = async (questionId: string) => {
    if (!requireLogin()) return;
    const answer = answerDrafts[questionId];
    if (!answer?.trim()) {
      notify('Please enter your answer first.', 'error');
      return;
    }
    try {
      await apiRequest(`/businesses/questions/${questionId}/answers`, {
        method: 'POST',
        body: JSON.stringify({ answer }),
      });
      setAnswerDrafts((p) => ({ ...p, [questionId]: '' }));
      notify('Answer published (+25 reputation points)!', 'success');
      loadDetail();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not post answer', 'error');
    }
  };

  const handleReportAi = () => {
    if (!data) return;
    setReportReason('inaccurate_summary');
    setReportDetails('');
    setReportModalOpen(true);
  };

  const submitReportAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    setReportSubmitting(true);
    try {
      await apiRequest('/businesses/ai-feedback', {
        method: 'POST',
        body: JSON.stringify({
          feature: 'review_summary',
          targetId: data.business.id,
          reason: reportReason,
          details: reportDetails.trim() || 'Flagged by user on POI page',
        }),
      });
      setReportModalOpen(false);
      notify(selectedLang === 'vi' ? 'Đã ghi nhận phản hồi về AI. Cảm ơn bạn!' : 'AI accuracy feedback recorded. Thank you!', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : selectedLang === 'vi' ? 'Không thể gửi phản hồi' : 'Could not submit feedback', 'error');
    } finally {
      setReportSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 space-y-4">
        <div className="h-16 rounded-2xl bg-stone-200/70 dark:bg-zinc-800 animate-pulse" />
        <div className="h-80 rounded-3xl bg-stone-200/70 dark:bg-zinc-800 animate-pulse" />
      </div>
    );
  }

  if (loadError && !data) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
        <h2 className="text-xl font-bold">Không thể tải thông tin địa điểm</h2>
        <p className="text-sm text-stone-500 dark:text-stone-400">{loadError}</p>
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={loadDetail}
            className="px-5 py-2.5 rounded-full bg-rose-600 text-white text-xs font-bold cursor-pointer hover:bg-rose-700"
          >
            Thử lại
          </button>
          <Link to="/" className="px-5 py-2.5 rounded-full border border-stone-200 dark:border-zinc-700 text-xs font-semibold">
            ← Quay lại Khám phá
          </Link>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-3">
        <h2 className="text-xl font-bold">Business not found</h2>
        <Link to="/" className="inline-block text-rose-600 font-semibold">
          ← Return to Explore
        </Link>
      </div>
    );
  }

  const { business, branches, services, vouchers, reviews, questions, aiSummary, isSaved } = data;
  const selectedSvcObj = services.find((s) => s.id === selectedServiceId) || null;
  const isTicketServiceSelected =
    Boolean(selectedSvcObj && /(day\s*pass|pass|ticket|vé|entry)/i.test(selectedSvcObj.name)) ||
    business.booking_flow === 'ticket_entry';
  const effectiveBookingFlow = isTicketServiceSelected ? 'ticket_entry' : business.booking_flow;
  const flowMeta =
    BOOKING_FLOW_BY_LANG[selectedLang]?.[effectiveBookingFlow] ||
    BOOKING_FLOW_LABELS[effectiveBookingFlow] ||
    BOOKING_FLOW_LABELS.time_slot_appointment;
  const bUi = BOOKING_UI_BY_LANG[selectedLang] || BOOKING_UI_BY_LANG.en;
  const selectedBranch = branches.find((br) => br.id === selectedBranchId) || branches[0] || null;
  const ratingDims = business.schema_config?.ratingDimensions || ['Quality', 'Service', 'Value'];
  const isCompared = compareList.some((b) => b.id === business.id);
  const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${business.lat},${business.lng}`;

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-5 pb-28 lg:pb-14 space-y-5">
      {/* 1. Clean Editorial Venue Header (Utility actions grouped neatly on right — ZERO clutter on photo!) */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-500 hover:text-stone-900 dark:hover:text-white transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> {t('backDiscovery')}
          </Link>

          {/* Grouped Utility Actions: Save · Compare · Share */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleToggleSave}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold transition cursor-pointer ${
                isSaved
                  ? 'bg-rose-600 border-rose-600 text-white'
                  : 'bg-white dark:bg-zinc-900 border-stone-200 dark:border-zinc-800 text-stone-700 dark:text-stone-200 hover:border-stone-400'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${isSaved ? 'fill-white' : ''}`} />
              <span>{isSaved ? t('saved') : t('save')}</span>
            </button>
            <button
              type="button"
              onClick={() => toggleCompare(business)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold transition cursor-pointer ${
                isCompared
                  ? 'bg-stone-900 border-stone-900 text-amber-300 dark:bg-white dark:text-stone-950'
                  : 'bg-white dark:bg-zinc-900 border-stone-200 dark:border-zinc-800 text-stone-700 dark:text-stone-200 hover:border-stone-400'
              }`}
            >
              <Scale className="w-3.5 h-3.5" />
              <span>{isCompared ? '✓ PK' : 'PK'}</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                const url = window.location.href;
                try {
                  if (navigator.clipboard?.writeText) {
                    await navigator.clipboard.writeText(url);
                    notify(selectedLang === 'vi' ? 'Đã sao chép liên kết địa điểm!' : 'Venue link copied to clipboard!', 'success');
                  } else {
                    setShareFallbackUrl(url);
                  }
                } catch {
                  setShareFallbackUrl(url);
                }
              }}
              title={selectedLang === 'vi' ? 'Chia sẻ địa điểm' : 'Share venue'}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-stone-700 dark:text-stone-200 hover:border-stone-400 text-xs font-semibold transition cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span data-no-translate="true" className="hidden sm:inline">{selectedLang === 'vi' ? 'Chia sẻ' : 'Share'}</span>
            </button>
          </div>
        </div>

        {/* Title + Key Trust & Rating Line */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-stone-900 dark:bg-white text-white dark:text-stone-950 text-[11px] font-bold">
              {catName(business.category_slug, business.category_name)}
            </span>
            {business.ranking_badges.slice(0, 2).map((b) => (
              <span
                key={b}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100/90 dark:bg-amber-500/20 text-amber-900 dark:text-amber-300 text-[11px] font-bold"
              >
                <Award className="w-3 h-3 text-amber-600" /> {b}
              </span>
            ))}
          </div>

          <h1 data-no-translate="true" className="text-2xl sm:text-3xl font-display font-extrabold tracking-tight text-stone-900 dark:text-white">
            {business.name}
          </h1>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-stone-600 dark:text-stone-300 tabular-nums">
            <span className="inline-flex items-center gap-1 font-extrabold text-stone-900 dark:text-white">
              <Star className="w-4 h-4 fill-amber-400 text-amber-400" /> {Number(business.rating).toFixed(1)}
            </span>
            <span>({business.review_count} {t('reviews')})</span>
            <span className="text-stone-300 dark:text-zinc-700">·</span>
            <span className="font-bold text-stone-900 dark:text-white">{price(business.avg_spend_usd)}</span>
            <span className="text-stone-300 dark:text-zinc-700">·</span>
            <span>Trust {business.trust_index}%</span>
            {business.website?.includes('.example.com') ? (
              <>
                <span className="text-stone-300 dark:text-zinc-700">·</span>
                <span data-no-translate="true" className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-semibold">
                  {selectedLang === 'vi' ? 'Hồ sơ mô phỏng (Demo)' : 'Simulated Demo Profile'}
                </span>
              </>
            ) : business.verification_status === 'verified' ? (
              <>
                <span className="text-stone-300 dark:text-zinc-700">·</span>
                <span data-no-translate="true" className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                  <ShieldCheck className="w-4 h-4" /> {selectedLang === 'vi' ? 'Doanh nghiệp xác thực' : 'Verified Business'}
                </span>
              </>
            ) : null}
          </div>
        </div>
      </div>

      {/* 2. Tight 2-Column Workspace: Left (Photo + Compact Info Strip + Tabs) | Right (Unified Sticky Action Hub) */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-6 items-start">
        {/* LEFT COLUMN */}
        <div className="space-y-5 min-w-0">
          {/* Unobstructed Lush Hero Photo */}
          <div className="relative aspect-[16/9] rounded-3xl overflow-hidden bg-stone-200 dark:bg-zinc-800 shadow-md">
            <img
              src={business.cover_image}
              alt={business.name}
              onError={(e) => {
                e.currentTarget.src = 'https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=1000&q=80';
              }}
              className="w-full h-full object-cover"
            />
          </div>

          {/* Tight Compact Venue Details Strip (Zero wasted white space!) */}
          <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-stone-200/90 dark:border-zinc-800 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="min-w-0 space-y-1">
                <div data-no-translate="true" className="font-bold text-stone-900 dark:text-white">
                  {selectedBranch?.address || business.address}
                </div>
                <div data-no-translate="true" className="text-stone-500">
                  {selectedLang === 'vi'
                    ? business.district.replace('District ', 'Quận ').replace('Thao Dien', 'Thảo Điền')
                    : business.district}{' '}
                  · {business.city_id === 'city_hcmc' && selectedLang === 'vi' ? 'TP. Hồ Chí Minh' : business.city_name}
                </div>
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-no-translate="true"
                  className="inline-flex items-center gap-1 font-bold text-indigo-600 dark:text-indigo-400 hover:underline pt-0.5"
                >
                  <Navigation className="w-3.5 h-3.5" />{' '}
                  {selectedLang === 'vi' ? 'Chỉ đường trên Google Maps' : 'Directions in Google Maps'}
                </a>
              </div>
            </div>

            <div className="space-y-2 sm:border-s sm:border-stone-100 sm:dark:border-zinc-800 sm:ps-4">
              {branches.length > 0 && (
                <div className="flex items-center gap-2">
                  <Building className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                  <select
                    aria-label={selectedLang === 'vi' ? 'Chọn chi nhánh' : 'Select branch'}
                    value={selectedBranchId}
                    onChange={(e) => setSelectedBranchId(e.target.value)}
                    className="flex-1 px-2.5 py-1.5 rounded-xl bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-xs font-semibold truncate"
                  >
                    {branches.map((br) => (
                      <option key={br.id} value={br.id}>
                        {br.branch_name} ({br.opening_hours})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div data-no-translate="true" className="flex flex-wrap items-center gap-x-4 gap-y-1 text-stone-600 dark:text-stone-300">
                {(selectedBranch?.phone || business.phone) && (
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-stone-400" /> {selectedBranch?.phone || business.phone}
                  </span>
                )}
                {business.website && (
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <Globe className="w-3.5 h-3.5 text-stone-400" />
                    {business.website.includes('.example.com') ? (
                      <>
                        <span>{business.website.replace(/^https?:\/\//, '')}</span>
                        <span
                          title={selectedLang === 'vi' ? 'Hồ sơ minh họa ORBIS — dữ liệu mô phỏng, chưa liên kết tên miền thương mại thật' : 'ORBIS Demo Listing — simulated profile'}
                          className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-semibold"
                        >
                          {selectedLang === 'vi' ? 'Dữ liệu minh họa' : 'Demo'}
                        </span>
                      </>
                    ) : (
                      business.website.replace(/^https?:\/\//, '')
                    )}
                  </span>
                )}
              </div>
              {business.payment_methods && business.payment_methods.length > 0 && (
                <div className="text-[11px] text-stone-500">
                  {business.payment_methods.join(' · ')}
                </div>
              )}
            </div>
          </div>

          {/* Segmented Section Tabs */}
          <div className="flex gap-1.5 p-1 rounded-2xl bg-stone-200/70 dark:bg-zinc-900 w-fit">
            {[
              { id: 'overview', label: t('overviewTab') },
              { id: 'reviews', label: `${t('reviewsTab')} (${reviews.length})` },
              { id: 'qa', label: `${t('askEveryone')} (${questions.length})` },
            ].map((tab) => (
              <button
                type="button"
                key={tab.id}
                onClick={() => setActiveTab(tab.id as 'overview' | 'reviews' | 'qa')}
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-white dark:bg-zinc-800 text-stone-900 dark:text-white shadow-2xs'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab === 'overview' && (
            <div className="space-y-5">
              {/* Group-Buy Vouchers & Deals (High-value deals first!) */}
              {vouchers.length > 0 && (
                <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-stone-200/90 dark:border-zinc-800 space-y-3">
                  <h2 className="font-display font-bold text-base flex items-center gap-2">
                    <Ticket className="w-4 h-4 text-rose-600" /> Group-Buy Vouchers &amp; Packages
                  </h2>
                  <div className="space-y-2.5">
                    {vouchers.map((v) => {
                      const pct = Math.round(((v.original_price_usd - v.sale_price_usd) / v.original_price_usd) * 100);
                      return (
                        <div
                          key={v.id}
                          className="p-4 rounded-2xl border border-stone-200/80 dark:border-zinc-800 bg-stone-50/70 dark:bg-zinc-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-sm text-stone-900 dark:text-white">{v.title}</span>
                              {pct > 0 && (
                                <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-bold">
                                  -{pct}%
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-stone-500 mt-1">{v.description}</p>
                            <div className="text-[11px] text-stone-400 mt-1">
                              {v.sold_count} {selectedLang === 'vi' ? 'đã bán · Hoàn tiền mọi lúc trước khi sử dụng' : 'sold · Anytime Refund before redemption'}
                            </div>
                          </div>
                          <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                            <div className="text-end tabular-nums">
                              <div className="text-lg font-display font-extrabold text-rose-600 dark:text-rose-400">
                                {price(v.sale_price_usd)}
                              </div>
                              <div className="text-xs line-through text-stone-400">{price(v.original_price_usd)}</div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleBuyVoucher(v.id)}
                              className="px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 dark:bg-white dark:text-stone-950 text-white text-xs font-bold transition cursor-pointer"
                            >
                              {t('buyVoucher')}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Services / Menu / Transparent Pricing */}
              {services.length > 0 && (
                <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-stone-200/90 dark:border-zinc-800 space-y-2">
                  <h2 className="font-display font-bold text-base">{t('servicesTitle')}</h2>
                  <div className="divide-y divide-stone-100 dark:divide-zinc-800">
                    {services.map((s) => (
                      <div key={s.id} className="py-3 flex items-center justify-between gap-4">
                        <div className="space-y-0.5 min-w-0">
                          <div className="font-bold text-sm text-stone-900 dark:text-white">{s.name}</div>
                          <TranslatableText text={s.description} compact className="text-xs text-stone-500" />
                          <div className="text-[11px] text-stone-400">{s.duration_min} {selectedLang === 'vi' ? 'phút' : 'min'}</div>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <div data-no-translate="true" className="text-end tabular-nums">
                            <span className="font-display font-bold text-sm text-stone-900 dark:text-white">
                              {s.price_usd === 0 ? (selectedLang === 'vi' ? 'Miễn phí' : 'Free') : price(s.price_usd)}
                            </span>
                            {s.price_usd > 0 && (
                              <span className="block text-[11px] text-stone-500 dark:text-stone-400">
                                {/(for 2|dành cho 2)/i.test(s.name)
                                  ? selectedLang === 'vi' ? '/ gói (2 người)' : '/ pkg (2 guests)'
                                  : /(for 4|dành cho 4)/i.test(s.name)
                                  ? selectedLang === 'vi' ? '/ gói (4 người)' : '/ pkg (4 guests)'
                                  : (business.booking_flow === 'ticket_entry' || /(pass|ticket|vé)/i.test(s.name))
                                  ? selectedLang === 'vi' ? '/ vé' : '/ ticket'
                                  : /(suite|consultation|tư vấn|khám|checkup|package|gói|bundle)/i.test(s.name)
                                  ? selectedLang === 'vi' ? '/ gói' : '/ package'
                                  : selectedLang === 'vi' ? '/ người' : '/ person'}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedServiceId(s.id);
                              notify(`Selected "${s.name}" in booking panel`, 'info');
                            }}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                              selectedServiceId === s.id
                                ? 'bg-stone-900 dark:bg-white text-white dark:text-stone-950'
                                : 'bg-stone-100 dark:bg-zinc-800 text-stone-700 dark:text-stone-200 hover:bg-stone-200'
                            }`}
                          >
                            {selectedServiceId === s.id ? (selectedLang === 'vi' ? 'Đã chọn' : 'Selected') : selectedLang === 'vi' ? 'Chọn' : 'Select'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* About & Vertical-Specific Attributes */}
              <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-stone-200/90 dark:border-zinc-800 space-y-4">
                <div>
                  <h2 className="font-display font-bold text-base mb-1.5">
                    {t('aboutTitle')} <span data-no-translate="true">{business.name}</span>
                  </h2>
                  <TranslatableText
                    text={business.description}
                    sourceLang={business.description_lang}
                    className="text-sm text-stone-600 dark:text-stone-300 leading-relaxed"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-3 border-t border-stone-100 dark:border-zinc-800">
                  {Object.entries(business.vertical_attributes || {}).map(([k, v]) => {
                    const attrVi: Record<string, string> = {
                      Cuisine: 'Ẩm thực',
                      'Signature Dish': 'Món đặc trưng',
                      'Dietary Options': 'Tùy chọn ăn kiêng',
                      'Dress Code': 'Trang phục',
                      'Therapist Certification': 'Chứng chỉ trị liệu viên',
                      Hydrotherapy: 'Thủy trị liệu',
                      'Signature Ritual': 'Liệu trình đặc trưng',
                      'Medical License': 'Giấy phép y tế',
                      Specialties: 'Chuyên khoa',
                      'Insurance Partners': 'Bảo hiểm liên kết',
                      'Wait Time Avg': 'Thời gian chờ TB',
                      Languages: 'Ngôn ngữ phục vụ',
                      'Recommended Ages': 'Độ tuổi phù hợp',
                      'Safety Certification': 'Chứng nhận an toàn',
                      'Parent Lounge': 'Khu chờ phụ huynh',
                      'Café Onsite': 'Quán cà phê tại chỗ',
                      'Service Category': 'Loại hình dịch vụ',
                      'Turnaround Time': 'Thời gian đáp ứng',
                      Amenities: 'Tiện ích',
                      'Membership Plans': 'Gói thành viên',
                    };
                    const attrValVi: Record<string, string> = {
                      'TUV SUD & Soft-Fall Certified': 'Chứng nhận an toàn TUV SUD & Sàn cao su giảm chấn',
                      'TUV SUD Certified & Soft-Fall Flooring': 'Chứng nhận an toàn TUV SUD & Sàn cao su giảm chấn',
                      'Smart Casual': 'Lịch sự thoải mái (Smart Casual)',
                      'Full Plant-Based Tasting Available': 'Có thực đơn thuần chay đầy đủ',
                      'Contemporary Vietnamese Wood-Fire': 'Ẩm thực Việt đương đại nướng củi',
                      'Smoked Phu Quoc Cobia & Fermented Chili Glaze': 'Cá bớp Phú Quốc hun khói & Sốt ớt lên men',
                      'Specialty Coffee & High-Speed Wi-Fi': 'Cà phê đặc sản & Wi-Fi tốc độ cao',
                      'Organic Kids Kitchen': 'Bếp ăn hữu cơ cho bé',
                      '1 – 12 Years': '1 – 12 tuổi',
                      'Premium Coworking & Concierge': 'Coworking cao cấp & Hỗ trợ doanh nhân',
                      'Instant hot-desk / 4h express garment press': 'Chỗ ngồi linh hoạt tức thì / Giặt ủi nhanh quần áo trong 4 giờ',
                      'Podcast Studio, Dual 4K Monitors, Barista Coffee': 'Phòng thu Podcast, Màn hình kép 4K, Cà phê Barista',
                      'Day Pass, 10-Day Flex, Monthly Resident': 'Vé ngày, Gói 10 ngày linh hoạt, Thành viên tháng',
                    };
                    const label = selectedLang === 'vi' ? attrVi[k] || k : k;
                    const valStr = String(v);
                    const displayVal = selectedLang === 'vi' ? attrValVi[valStr] || valStr : valStr;
                    return (
                      <div key={k} className="p-3 rounded-xl bg-stone-50 dark:bg-zinc-800/60">
                        <div data-no-translate={selectedLang === 'vi' && attrVi[k] ? 'true' : undefined} className="text-[11px] font-bold uppercase tracking-wider text-stone-400">{label}</div>
                        <div data-no-translate={selectedLang === 'vi' && attrValVi[valStr] ? 'true' : undefined} className="text-xs sm:text-sm font-semibold text-stone-800 dark:text-stone-100 mt-0.5">{displayVal}</div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* ORBIS AI Review Consensus */}
              <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-stone-200/90 dark:border-zinc-800 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-500" />
                    <h2 className="font-display font-bold text-base">{t('aiSummaryTitle')}</h2>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-stone-100 dark:bg-zinc-800 text-stone-700 dark:text-stone-200 font-bold">
                      {aiSummary.confidence}% {selectedLang === 'vi' ? 'Độ tin cậy' : 'Confidence'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleReportAi}
                    className="inline-flex items-center gap-1 text-xs text-stone-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5" /> {t('reportAi')}
                  </button>
                </div>

                <TranslatableText
                  text={
                    selectedLang === 'vi'
                      ? aiSummary.executiveSummary
                          .replace(/^Commonly praised for:\s*/i, 'Thường được khen ngợi vì: ')
                          .replace(/\((\d+)x mentions\)/gi, '($1 lần nhắc)')
                          .replace(/\bWood-Fired\b/g, 'Nấu bằng lửa củi')
                          .replace(/\bDate Night\b/g, 'Phù hợp hẹn hò')
                          .replace(/\bMust-Eat\b/g, 'Top Ẩm Thực')
                          .replace(/\bGreat Service\b/g, 'Phục vụ tốt')
                          .replace(/\bVegetarian Friendly\b/g, 'Món chay')
                          .replace(/\bTransparent Pricing\b/g, 'Giá minh bạch')
                          .replace(/\bMultilingual\b/g, 'Đa ngôn ngữ')
                          .replace(/\bFast\b/g, 'Nhanh chóng')
                          .replace(/\bProfessional\b/g, 'Chuyên nghiệp')
                      : aiSummary.executiveSummary
                  }
                  sourceLang="en"
                  className="text-xs sm:text-sm text-stone-600 dark:text-stone-300 leading-relaxed"
                />

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-semibold tabular-nums">
                    <span className="text-emerald-600">{selectedLang === 'vi' ? 'Tích cực' : 'Positive'} {aiSummary.sentimentBreakdown.positive}%</span>
                    <span className="text-stone-500">{selectedLang === 'vi' ? 'Trung lập' : 'Neutral'} {aiSummary.sentimentBreakdown.neutral}%</span>
                    <span className="text-rose-600">{selectedLang === 'vi' ? 'Góp ý' : 'Critical'} {aiSummary.sentimentBreakdown.negative}%</span>
                  </div>
                  <div className="h-2 rounded-full overflow-hidden flex bg-stone-100 dark:bg-zinc-800">
                    <div className="bg-emerald-500" style={{ width: `${aiSummary.sentimentBreakdown.positive}%` }} />
                    <div className="bg-amber-400" style={{ width: `${aiSummary.sentimentBreakdown.neutral}%` }} />
                    <div className="bg-rose-500" style={{ width: `${aiSummary.sentimentBreakdown.negative}%` }} />
                  </div>
                </div>

                {Object.keys(aiSummary.dimensionAverages).length > 0 && (
                  <div className="grid grid-cols-3 gap-2">
                    {Object.entries(aiSummary.dimensionAverages).map(([dim, val]) => {
                      const DIM_VI: Record<string, string> = {
                        Cleanliness: 'Độ sạch sẽ',
                        Location: 'Vị trí',
                        Comfort: 'Thoải mái',
                        Technique: 'Kỹ thuật',
                        Atmosphere: 'Không gian',
                        Value: 'Giá trị',
                        Service: 'Dịch vụ',
                        Food: 'Món ăn',
                        Ambiance: 'Không gian',
                        Quality: 'Chất lượng',
                      };
                      return (
                        <div key={dim} className="p-2.5 rounded-xl bg-stone-50 dark:bg-zinc-800/60 text-center">
                          <div className="text-[11px] text-stone-500">{selectedLang === 'vi' ? DIM_VI[dim] || dim : dim}</div>
                          <div className="text-base font-display font-extrabold text-stone-900 dark:text-white tabular-nums">{val}</div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900">
                    <div data-no-translate="true" className="text-xs font-bold text-emerald-800 dark:text-emerald-300 mb-1.5">
                      {selectedLang === 'vi' ? 'Điểm mạnh nổi bật' : 'Key Strengths'}
                    </div>
                    <ul className="space-y-1 text-xs text-stone-700 dark:text-stone-200">
                      {aiSummary.pros.map((p, i) => {
                        const PRO_VI: Record<string, string> = {
                          'Wood-Fired': 'Nấu bằng lửa củi',
                          'Date Night': 'Phù hợp hẹn hò',
                          'Must-Eat': 'Top Ẩm Thực',
                          'Great Service': 'Phục vụ chu đáo',
                          'Vegetarian Friendly': 'Có thực đơn chay',
                          'Transparent Pricing': 'Giá niêm yết minh bạch',
                          Multilingual: 'Hỗ trợ đa ngôn ngữ',
                          Fast: 'Nhanh chóng',
                          Professional: 'Chuyên nghiệp',
                        };
                        const localizeProVi = (raw: string) => {
                          if (PRO_VI[raw]) return PRO_VI[raw];
                          return raw
                            .replace(/^Frequently praised for:\s*/i, 'Thường được khen ngợi vì: ')
                            .replace(/^Standout\s+(.+?)\s+rated\s+([\d.]+)\/5\s+across verified feedback$/i, 'Điểm nổi bật $1 đạt $2/5 qua đánh giá xác thực')
                            .replace(/^Recurring positive sentiment around\s+/i, 'Nhận xét tích cực lặp lại về ')
                            .replace(/^100% of reviews are backed by verified bookings or voucher redemptions$/i, '100% đánh giá đều gắn với lượt đặt chỗ hoặc đổi voucher xác thực')
                            .replace(/\(mentioned (\d+)x\)/gi, '($1 lần nhắc)')
                            .replace(/\bPrivate Suite\b/g, 'Phòng riêng')
                            .replace(/\bOrganic Oils\b/g, 'Tinh dầu hữu cơ')
                            .replace(/\bThermal Bath\b/g, 'Tắm khoáng nhiệt')
                            .replace(/\bWood-Fired\b/g, 'Nấu bằng lửa củi')
                            .replace(/\bDate Night\b/g, 'Phù hợp hẹn hò')
                            .replace(/\bMust-Eat\b/g, 'Top Ẩm Thực')
                            .replace(/\bMust-Stay\b/g, 'Đáng lưu trú')
                            .replace(/\bRooftop Onsen\b/g, 'Onsen sân thượng')
                            .replace(/\bOnsen\b/g, 'Suối khoáng Onsen')
                            .replace(/\bSerene\b/g, 'Yên tĩnh thư thái')
                            .replace(/\bLuxury\b/g, 'Sang trọng')
                            .replace(/\bCleanliness\b/g, 'Độ sạch sẽ')
                            .replace(/\bLocation\b/g, 'Vị trí')
                            .replace(/\bComfort\b/g, 'Sự thoải mái')
                            .replace(/\bTechnique\b/g, 'Kỹ thuật trị liệu')
                            .replace(/\bworth\b/gi, 'đáng giá')
                            .replace(/\bspotless\b/gi, 'sạch sẽ không tì vết')
                            .replace(/\brelaxing\b/gi, 'thư giãn')
                            .replace(/\bclean\b/gi, 'sạch sẽ')
                            .replace(/\bhelpful\b/gi, 'nhiệt tình')
                            .replace(/\bfriendly\b/gi, 'thân thiện')
                            .replace(/\bauthentic\b/gi, 'chuẩn vị')
                            .replace(/\bdelicious\b/gi, 'ngon miệng')
                            .replace(/\battentive\b/gi, 'chu đáo')
                            .replace(/\bfresh\b/gi, 'tươi mới')
                            .replace(/\bcozy\b/gi, 'ấm cúng')
                            .replace(/\bquiet\b/gi, 'yên tĩnh')
                            .replace(/\bprofessional\b/gi, 'chuyên nghiệp')
                            .replace(/\btransparent\b/gi, 'minh bạch')
                            .replace(/\)\)+/g, ')');
                        };
                        const label = selectedLang === 'vi' ? localizeProVi(p) : p;
                        return (
                          <li key={i} className="flex items-start gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                            {selectedLang === 'vi' || selectedLang === 'en' ? (
                              <span>{label}</span>
                            ) : (
                              <TranslatableText text={p} sourceLang="en" compact allowAuto />
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                  <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900">
                    <div data-no-translate="true" className="text-xs font-bold text-amber-800 dark:text-amber-300 mb-1.5">
                      {selectedLang === 'vi' ? 'Lưu ý nhỏ' : 'Watch-Outs'}
                    </div>
                    <ul className="space-y-1 text-xs text-stone-700 dark:text-stone-200">
                      {aiSummary.cons.map((c, i) => {
                        const conVi = c.replace(
                          /^No major recurring complaints identified; advance reservation still advised on weekends$/i,
                          'Không ghi nhận phàn nàn lặp lại đáng kể; vẫn nên đặt chỗ trước vào cuối tuần'
                        );
                        return (
                          <li key={i} className="flex items-start gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                            {selectedLang === 'vi' ? (
                              conVi !== c ? <span>{conVi}</span> : <TranslatableText text={c} sourceLang="en" compact allowAuto />
                            ) : selectedLang === 'en' ? (
                              <span>{c}</span>
                            ) : (
                              <TranslatableText text={c} sourceLang="en" compact allowAuto />
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'reviews' && (
            <div className="space-y-4">
              <form
                onSubmit={handleSubmitReview}
                className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-stone-200/90 dark:border-zinc-800 space-y-3.5"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-bold text-base">{t('writeReview')}</h3>
                  <span className="text-[11px] text-stone-400">Protected by AI Anti-Fraud</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className="text-[11px] font-semibold text-stone-500 block mb-1">Overall (1–5)</label>
                    <input
                      type="number"
                      min={1}
                      max={5}
                      step={0.5}
                      value={reviewRating}
                      onChange={(e) => setReviewRating(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-xs font-bold"
                    />
                  </div>
                  {ratingDims.map((dim) => (
                    <div key={dim}>
                      <label className="text-[11px] font-semibold text-stone-500 block mb-1">{dim}</label>
                      <input
                        type="number"
                        min={1}
                        max={5}
                        step={0.5}
                        value={dimScores[dim] ?? 5}
                        onChange={(e) => setDimScores((p) => ({ ...p, [dim]: Number(e.target.value) }))}
                        className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-xs"
                      />
                    </div>
                  ))}
                </div>

                <textarea
                  rows={3}
                  required
                  value={reviewContent}
                  onChange={(e) => setReviewContent(e.target.value)}
                  placeholder="Share honest details in any language..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-stone-900"
                />

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      placeholder={selectedLang === 'vi' ? `Chi tiêu (${selectedCurrency})` : `Spend (${selectedCurrency})`}
                      value={reviewSpend}
                      onChange={(e) => setReviewSpend(e.target.value)}
                      className="w-44 px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-xs"
                    />
                    <label className="px-3 py-2 rounded-xl bg-stone-100 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-xs font-semibold cursor-pointer hover:border-stone-400">
                      + Photo
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = () => {
                            if (typeof reader.result === 'string') {
                              setReviewPhotos((prev) => [...prev.slice(0, 2), reader.result as string]);
                            }
                          };
                          reader.readAsDataURL(file);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                  <button
                    type="submit"
                    disabled={submittingReview}
                    className="px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 dark:bg-white dark:text-stone-950 text-white text-xs font-bold transition cursor-pointer"
                  >
                    {submittingReview ? 'Publishing...' : 'Publish Verified Review'}
                  </button>
                </div>
                {reviewPhotos.length > 0 && (
                  <div className="flex gap-2">
                    {reviewPhotos.map((src, i) => (
                      <img key={i} src={src} alt="Upload preview" className="w-16 h-16 rounded-xl object-cover border border-stone-200" />
                    ))}
                  </div>
                )}
              </form>

              <div className="space-y-3.5">
                {reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-stone-200/90 dark:border-zinc-800 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <img src={rev.author_avatar} alt={rev.author_name} className="w-9 h-9 rounded-full object-cover" />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm text-stone-900 dark:text-white">{rev.author_name}</span>
                            <span className="px-1.5 py-0.5 rounded bg-stone-100 dark:bg-zinc-800 text-[10px] font-bold">
                              LV{rev.author_level}
                            </span>
                            {rev.is_verified_visit ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                                <CheckCircle2 className="w-3 h-3" /> {t('verifiedVisit')}
                              </span>
                            ) : null}
                          </div>
                          <div className="text-[11px] text-stone-500">
                            {new Date(rev.created_at).toLocaleDateString()}
                            {rev.spend_usd ? ` · ${price(rev.spend_usd)}` : ''}
                          </div>
                        </div>
                      </div>
                      <div className="inline-flex items-center gap-1 font-bold text-xs text-stone-900 dark:text-white tabular-nums">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" /> {rev.overall_rating}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {Object.entries(rev.dimension_scores || {}).map(([k, v]) => (
                        <span key={k} className="text-[11px] px-2 py-0.5 rounded-md bg-stone-100 dark:bg-zinc-800 text-stone-600 dark:text-stone-300">
                          {k}: <strong>{v}</strong>
                        </span>
                      ))}
                    </div>

                    <TranslatableText
                      text={rev.content}
                      sourceLang={rev.detected_lang}
                      className="text-xs sm:text-sm text-stone-700 dark:text-stone-200 leading-relaxed"
                    />

                    {rev.photos && rev.photos.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {rev.photos.map((photo, idx) => (
                          <img key={idx} src={photo} alt="Review attachment" className="w-24 h-24 rounded-xl object-cover border border-stone-200 dark:border-zinc-700" />
                        ))}
                      </div>
                    )}

                    {rev.merchant_reply && (
                      <div className="p-3 rounded-xl bg-stone-50 dark:bg-zinc-800/70 border-s-2 border-stone-900 dark:border-white text-xs">
                        <div className="font-bold text-stone-900 dark:text-white mb-0.5">Merchant Response</div>
                        <TranslatableText text={rev.merchant_reply} compact className="text-stone-600 dark:text-stone-300" />
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-2 border-t border-stone-100 dark:border-zinc-800">
                      <button
                        type="button"
                        onClick={async () => {
                          if (!requireLogin()) return;
                          try {
                            await apiRequest(`/businesses/reviews/${rev.id}/helpful`, { method: 'POST' });
                            notify('Marked review helpful!', 'info');
                            loadDetail();
                          } catch (err) {
                            notify(err instanceof Error ? err.message : 'Could not vote', 'error');
                          }
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-500 hover:text-stone-900 dark:hover:text-white cursor-pointer"
                      >
                        <ThumbsUp className="w-3.5 h-3.5" /> Helpful ({rev.helpful_count})
                      </button>
                      <span className="text-[11px] text-stone-400">Fraud risk: {rev.fraud_score}/100</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'qa' && (
            <div className="space-y-3.5">
              <form onSubmit={handleAskQuestion} className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-stone-200/90 dark:border-zinc-800 flex gap-2">
                <input
                  type="text"
                  value={newQuestion}
                  onChange={(e) => setNewQuestion(e.target.value)}
                  placeholder="Ask past visitors anything (parking, English staff, dress code)..."
                  className="flex-1 px-3.5 py-2 rounded-xl bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-xs sm:text-sm"
                />
                <button type="submit" className="px-4 py-2 rounded-xl bg-stone-900 dark:bg-white text-white dark:text-stone-950 text-xs font-bold cursor-pointer">
                  Ask Everyone
                </button>
              </form>

              {questions.map((q) => (
                <div key={q.id} className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-stone-200/90 dark:border-zinc-800 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <span className="px-2 py-0.5 rounded-md bg-stone-900 dark:bg-white text-white dark:text-stone-950 text-[11px] font-bold mt-0.5">Q</span>
                    <div className="flex-1">
                      <TranslatableText text={q.question} sourceLang={q.detected_lang} className="font-bold text-sm text-stone-900 dark:text-white" />
                      <div className="text-[11px] text-stone-400 mt-0.5">Asked by {q.author_name}</div>
                    </div>
                  </div>
                  <div className="space-y-2 ps-7">
                    {q.answers.map((a) => (
                      <div key={a.id} className="p-3 rounded-xl bg-stone-50 dark:bg-zinc-800/70 text-xs space-y-1">
                        <TranslatableText text={a.answer} compact className="text-stone-700 dark:text-stone-200" />
                        <div className="text-[11px] text-stone-500">
                          {a.author_name} · LV{a.author_level} {a.is_verified_visitor ? '· ✓ Verified Visitor' : ''}
                        </div>
                      </div>
                    ))}
                    <div className="flex gap-2 pt-1">
                      <input
                        type="text"
                        value={answerDrafts[q.id] || ''}
                        onChange={(e) => setAnswerDrafts((p) => ({ ...p, [q.id]: e.target.value }))}
                        placeholder="Share a firsthand answer..."
                        className="flex-1 px-3 py-1.5 rounded-xl bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => handleAnswerQuestion(q.id)}
                        className="px-3 py-1.5 rounded-xl bg-stone-900 dark:bg-white text-white dark:text-stone-950 text-xs font-semibold cursor-pointer"
                      >
                        Answer
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* RIGHT STICKY COLUMN: Unified Action Hub (Chat + Check-In + Booking + Instant Pay + Queue) */}
        <aside className="sticky top-16 space-y-3.5">
          {/* 2 Equal Crisp Engagement Buttons (Chat & Check-In — NEVER floating awkwardly on the photo!) */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={openDirectChat}
              className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-2xl bg-white dark:bg-zinc-900 border border-stone-200/90 dark:border-zinc-800 hover:border-stone-900 dark:hover:border-white text-xs font-bold text-stone-900 dark:text-white transition cursor-pointer shadow-2xs"
            >
              <MessageSquare className="w-4 h-4 text-indigo-600 shrink-0" />
              <span className="truncate">Chat</span>
            </button>
            <button
              type="button"
              onClick={handleCheckIn}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-2xl border text-xs font-bold transition cursor-pointer shadow-2xs ${
                checkedInBadge
                  ? 'bg-emerald-600 border-emerald-600 text-white'
                  : 'bg-white dark:bg-zinc-900 border-stone-200/90 dark:border-zinc-800 hover:border-emerald-600 text-stone-900 dark:text-white'
              }`}
            >
              <Stamp className={`w-4 h-4 shrink-0 ${checkedInBadge ? 'text-white' : 'text-emerald-600'}`} />
              <span data-no-translate="true" key={checkedInBadge || 'checkin-idle'} className="truncate">
                {checkedInBadge ? `✓ ${checkedInBadge}` : selectedLang === 'vi' ? 'Check-in tại điểm' : 'Check-In'}
              </span>
            </button>
          </div>

          {/* Primary Booking Card */}
          <form
            onSubmit={handleBook}
            className="p-5 rounded-3xl bg-white dark:bg-zinc-900 border border-stone-200/90 dark:border-zinc-800 shadow-lg shadow-stone-900/5 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 data-no-translate="true" className="font-display font-bold text-base flex items-center gap-2">
                <Calendar className="w-4 h-4 text-rose-600" /> {flowMeta.title}
              </h3>
              <span data-no-translate="true" className="text-xs font-bold text-stone-600 dark:text-stone-300 tabular-nums text-end">
                {(() => {
                  const selSvc = services.find((s) => s.id === selectedServiceId);
                  if (selSvc && selSvc.price_usd > 0) {
                    const isTicketSvc = business.booking_flow === 'ticket_entry' || /(day\s*pass|pass|ticket|vé|entry)/i.test(selSvc.name);
                    const isNightSvc = business.booking_flow === 'room_stay' && !isTicketSvc;
                    const unitSuffix = isTicketSvc
                      ? (selectedLang === 'vi' ? '/ vé' : selectedLang === 'ja' ? '/枚' : selectedLang === 'fr' ? '/ billet' : selectedLang === 'th' ? '/ ใบ' : '/ ticket')
                      : isNightSvc
                        ? (selectedLang === 'vi' ? '/ đêm' : selectedLang === 'ja' ? '/泊' : selectedLang === 'fr' ? '/ nuit' : selectedLang === 'th' ? '/ คืน' : '/ night')
                        : '';
                    return unitSuffix
                      ? `${price(selSvc.price_usd)} ${unitSuffix}`
                      : `${bUi.pkgLabel} ${price(selSvc.price_usd)}`;
                  }
                  return `${price(business.avg_spend_usd)} ${bUi.avgSuffix}`;
                })()}
              </span>
            </div>

            {services.length > 0 && (
              <div>
                <label data-no-translate="true" className="text-[11px] font-semibold text-stone-500 block mb-1">
                  {bUi.svcLabel}
                </label>
                <select
                  value={selectedServiceId}
                  onChange={(e) => setSelectedServiceId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-xs font-medium"
                >
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.price_usd === 0 ? 'Free' : price(s.price_usd)})
                    </option>
                  ))}
                </select>
                {(() => {
                  const selSvc = services.find((s) => s.id === selectedServiceId);
                  if (!selSvc || selSvc.price_usd <= 0) return null;
                  const isTicket = business.booking_flow === 'ticket_entry' || /(day\s*pass|pass|ticket|vé|entry)/i.test(selSvc.name);
                  const isNightStay = business.booking_flow === 'room_stay' && !isTicket;
                  const isFixedPkg = !isTicket && !isNightStay && /(for 2|for 4|suite|consultation|tư vấn|khám|checkup|package|gói|bundle)/i.test(selSvc.name);
                  const unitLocal = getRoundedLocalAmount(selSvc.price_usd, selectedCurrency);
                  const safeGuests = Math.max(1, Number.isFinite(partySize) ? partySize : 1);
                  const totalLocal = isFixedPkg ? unitLocal : unitLocal * safeGuests;
                  const unitWord = isNightStay
                    ? (safeGuests === 1 ? bUi.nightSingle : bUi.nightPlural)
                    : isTicket
                      ? (safeGuests === 1 ? bUi.ticketSingle : bUi.ticketPlural)
                      : (safeGuests === 1 ? bUi.guestSingle : bUi.guestPlural);
                  return (
                    <div data-no-translate="true" className="mt-1.5 space-y-1 text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                      {selectedBranch && (
                        <div className="flex items-center justify-between text-stone-600 dark:text-stone-300">
                          <span>{bUi.branchLabel}</span>
                          <span className="font-semibold truncate max-w-[200px]">{selectedBranch.branch_name}</span>
                        </div>
                      )}
                      <div className="flex items-center justify-between">
                        <span>
                          {isFixedPkg
                            ? bUi.fixedPkg
                            : `${safeGuests} ${unitWord} × ${formatLocalAmount(unitLocal, selectedCurrency)}`}
                        </span>
                        <span className="font-bold text-rose-600 dark:text-rose-400">
                          {bUi.estTotal} {formatLocalAmount(totalLocal, selectedCurrency)}
                        </span>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label data-no-translate="true" className="text-[11px] font-semibold text-stone-500 block mb-1">
                  {bUi.date}
                </label>
                <input
                  type="date"
                  min={todayStr}
                  value={bookingDate}
                  onChange={(e) => {
                    const val = e.target.value;
                    setBookingDate(val);
                    if (val && val < todayStr) {
                      setBookingError(bUi.pastDateErr);
                    } else {
                      setBookingError(null);
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-xs"
                />
              </div>
              <div>
                <label data-no-translate="true" className="text-[11px] font-semibold text-stone-500 block mb-1">{bUi.time}</label>
                <input
                  type="time"
                  required
                  value={bookingTime}
                  onChange={(e) => {
                    setBookingTime(e.target.value);
                    setBookingError(null);
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-[100px_1fr] gap-2.5">
              <div>
                <label className="text-[11px] font-semibold text-stone-500 block mb-1">{flowMeta.sizeLabel}</label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={partySize}
                  onChange={(e) => setPartySize(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-xs font-bold"
                />
              </div>
              <div>
                <label data-no-translate="true" className="text-[11px] font-semibold text-stone-500 block mb-1">{bUi.notes}</label>
                <input
                  type="text"
                  value={bookingNotes}
                  onChange={(e) => setBookingNotes(e.target.value)}
                  placeholder={
                    business.category_slug === 'healthcare'
                      ? selectedLang === 'vi' ? 'Triệu chứng, dị ứng thuốc, bảo hiểm...' : 'Symptoms, allergies, insurance...'
                      : business.category_slug === 'dining'
                        ? selectedLang === 'vi' ? 'Phòng riêng, dị ứng thực phẩm...' : 'Table preference, allergies...'
                        : business.category_slug === 'auto'
                          ? selectedLang === 'vi' ? 'Dòng xe, biển số, tình trạng...' : 'Car model, plate, notes...'
                          : selectedLang === 'vi' ? 'Yêu cầu đặc biệt...' : 'Special requests...'
                  }
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-xs"
                />
              </div>
            </div>

            {bookingError && (
              <div data-no-translate="true" className="text-xs font-medium text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 rounded-xl px-3 py-2">
                {bookingError}
              </div>
            )}

            <button
              type="submit"
              disabled={!bookingDate || bookingDate < todayStr || !bookingTime.trim() || partySize < 1 || partySize > 20}
              className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-sm transition cursor-pointer shadow-sm"
            >
              <span data-no-translate="true">{flowMeta.cta}</span>
            </button>

            {/* Instant Pay integrated cleanly below Primary CTA */}
            {business.supports_instant_pay ? (
              <div className="pt-3.5 mt-1 border-t border-stone-100 dark:border-zinc-800 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold flex items-center gap-1 text-stone-900 dark:text-white">
                    <Zap className="w-3.5 h-3.5 text-amber-500" /> {t('instantPay')}
                  </span>
                  <span className="font-bold text-rose-600">-{business.instant_pay_discount_pct}%</span>
                </div>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={1}
                    placeholder={`${bUi.billAmount} (${selectedCurrency})`}
                    value={instantBill}
                    onChange={(e) => setInstantBill(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleInstantPay}
                    data-no-translate="true"
                    className="px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 dark:bg-white dark:text-stone-950 text-white text-xs font-bold cursor-pointer"
                  >
                    {bUi.pay}
                  </button>
                </div>
                {selectedCurrency !== 'USD' && (
                  <p data-no-translate="true" className="text-[10px] text-stone-400">
                    {selectedCurrency} {bUi.indicativeFx}
                  </p>
                )}
              </div>
            ) : null}

            {/* Remote Queue integrated cleanly when supported */}
            {business.supports_queue ? (
              <div className="pt-3 border-t border-stone-100 dark:border-zinc-800 flex items-center justify-between gap-2">
                <div className="text-xs">
                  <div className="font-bold text-stone-900 dark:text-white flex items-center gap-1">
                    <Ticket className="w-3.5 h-3.5 text-sky-600" /> {t('joinQueue')}
                  </div>
                  <div data-no-translate="true" className="text-[11px] text-stone-500">
                    {queueResult
                      ? `#${queueResult.ticketNumber} · ${queueResult.aheadCount} ${selectedLang === 'vi' ? 'người trước' : 'ahead'} (~${queueResult.estWaitMin} ${selectedLang === 'vi' ? 'phút' : 'min'})`
                      : bUi.liveWait}
                  </div>
                </div>
                {!queueResult && (
                  <button
                    type="button"
                    onClick={handleJoinQueue}
                    className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold cursor-pointer shrink-0"
                  >
                    <span data-no-translate="true">{bUi.takeTicket}</span>
                  </button>
                )}
              </div>
            ) : null}
          </form>
        </aside>
      </div>

      {/* Real-Time Customer <-> Merchant Direct Chat Drawer */}
      {chatOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-stone-950/60 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 shadow-2xl overflow-hidden flex flex-col max-h-[75vh]">
            <div className="px-5 py-3.5 bg-stone-950 text-white flex items-center justify-between">
              <div>
                <div className="font-display font-bold text-sm">
                  Direct Chat · <span data-no-translate="true">{business.name}</span>
                </div>
                <div className="text-[11px] text-stone-400">Messages sync directly to the Merchant Inbox</div>
              </div>
              <button
                type="button"
                onClick={() => setChatOpen(false)}
                className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-2.5 min-h-[220px]">
              {chatMessages.length === 0 ? (
                <div className="text-center text-xs text-stone-400 py-10">
                  Ask the merchant directly about availability, custom requests, or language support.
                </div>
              ) : (
                chatMessages.map((m) => (
                  <div
                    key={m.id}
                    className={`p-3 rounded-2xl text-xs max-w-[85%] ${
                      m.sender_role === 'customer'
                        ? 'ms-auto bg-stone-900 text-white'
                        : 'me-auto bg-stone-100 dark:bg-zinc-800 text-stone-800 dark:text-stone-100'
                    }`}
                  >
                    <div className="font-bold text-[10px] opacity-75 mb-0.5">
                      {m.sender_role === 'merchant' ? `${business.name} (Merchant)` : m.sender_name}
                    </div>
                    <div>{m.body}</div>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={sendDirectChat} className="p-3 border-t border-stone-200 dark:border-zinc-800 flex gap-2">
              <input
                type="text"
                value={chatDraft}
                onChange={(e) => setChatDraft(e.target.value)}
                placeholder="Type a message to the merchant..."
                className="flex-1 px-3.5 py-2 rounded-xl bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-xs"
              />
              <button type="submit" className="px-4 py-2 rounded-xl bg-stone-900 dark:bg-white text-white dark:text-stone-950 text-xs font-bold inline-flex items-center gap-1 cursor-pointer">
                <Send className="w-3.5 h-3.5" /> Send
              </button>
            </form>
          </div>
        </div>
      )}

      {reportModalOpen && (
        <div data-no-translate="true" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/60 backdrop-blur-sm">
          <form
            onSubmit={submitReportAi}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-stone-900 dark:text-white flex items-center gap-2">
                <Flag className="w-4 h-4 text-rose-600" />
                {selectedLang === 'vi' ? 'Báo cáo thông tin AI chưa chính xác' : 'Report Inaccurate AI Summary'}
              </h3>
              <button
                type="button"
                aria-label={selectedLang === 'vi' ? 'Đóng' : 'Close'}
                onClick={() => setReportModalOpen(false)}
                className="px-2.5 py-1 rounded-lg text-xs font-semibold text-stone-500 hover:bg-stone-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="space-y-2">
              {[
                { id: 'inaccurate_summary', label: selectedLang === 'vi' ? 'Tóm tắt AI sai ý đánh giá' : 'AI summary misrepresents reviews' },
                { id: 'bad_translation', label: selectedLang === 'vi' ? 'Bản dịch chưa tự nhiên / sai nghĩa' : 'Inaccurate or unnatural translation' },
                { id: 'outdated_info', label: selectedLang === 'vi' ? 'Thông tin giá hoặc dịch vụ cũ' : 'Outdated pricing or venue details' },
                { id: 'other', label: selectedLang === 'vi' ? 'Lý do khác' : 'Other issue' },
              ].map((opt) => (
                <label key={opt.id} className="flex items-center gap-2.5 p-2.5 rounded-xl border border-stone-200 dark:border-zinc-800 cursor-pointer hover:bg-stone-50 dark:hover:bg-zinc-800/60 text-xs font-medium">
                  <input
                    type="radio"
                    name="reportReason"
                    value={opt.id}
                    checked={reportReason === opt.id}
                    onChange={(e) => setReportReason(e.target.value)}
                    className="accent-rose-600"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
            <textarea
              rows={2}
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder={selectedLang === 'vi' ? 'Mô tả thêm chi tiết (không bắt buộc)...' : 'Additional details (optional)...'}
              className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-stone-200 dark:border-zinc-700 text-xs font-semibold cursor-pointer"
              >
                {selectedLang === 'vi' ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={reportSubmitting}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {reportSubmitting ? '...' : selectedLang === 'vi' ? 'Gửi báo cáo' : 'Submit Report'}
              </button>
            </div>
          </form>
        </div>
      )}

      {shareFallbackUrl && (
        <div data-no-translate="true" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/60 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 shadow-2xl p-5 space-y-3">
            <div className="font-display font-bold text-sm text-stone-900 dark:text-white">
              {selectedLang === 'vi' ? 'Sao chép liên kết địa điểm' : 'Copy venue link'}
            </div>
            <input
              type="text"
              readOnly
              value={shareFallbackUrl}
              onFocus={(e) => e.target.select()}
              className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-xs font-mono"
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShareFallbackUrl(null)}
                className="px-4 py-2 rounded-xl bg-stone-900 dark:bg-white text-white dark:text-stone-900 text-xs font-bold cursor-pointer"
              >
                {selectedLang === 'vi' ? 'Đóng' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
