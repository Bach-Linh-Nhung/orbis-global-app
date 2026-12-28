# Nghiên Cứu Toàn Diện Dianping (大众点评) & Bảng Đối Chiếu Tính Năng — ORBIS Global Super-App

> **Trạng thái nghiên cứu**: Đã xác minh chéo từ nhiều nguồn (trang chính thức `dianping.com`, 36Kr, PingWest, BJNews, Jiemian, Sinorbis, Woshipm, phân tích hệ sinh thái Meituan-Dianping).  
> **Thương hiệu triển khai**: **ORBIS** — Siêu ứng dụng khám phá, đánh giá, cộng đồng và giao dịch dịch vụ địa phương toàn cầu đa ngành nghề, đa quốc gia, đa ngôn ngữ.

---

## 1. Phân Tích Chuyên Sâu Hệ Sinh Thái Dianping (大众点评)

### 1.1 Bản chất mô hình & Vòng lặp tin cậy (O2O Trust Loop)
Dianping không chỉ là một ứng dụng đánh giá nhà hàng (như Yelp giai đoạn đầu), mà là **hệ điều hành tiêu dùng địa phương toàn ngành nghề (Full-Category Local Life OS)** kết hợp 4 trụ cột:
1. **Lớp Khám Phá & Cộng Đồng (种草 / Notes & Community)**: Bảng tin hình ảnh, video ngắn, nhật ký trải nghiệm từ người dùng thật & nhà sáng tạo (KOC/KOL, LV1–LV8, 橙V).
2. **Lớp Xác Minh & Đánh Giá Tin Cậy (拔草校验 / Trust & Anti-Fraud)**: Đánh giá đa chiều theo từng ngành, gắn nhãn giao dịch thực, hệ thống hỏi đáp "问大家" (Ask Everyone), bảng xếp hạng thuật toán ("必"系列) và tuyển chọn chuyên gia ("黑珍珠").
3. **Lớp Giao Dịch Khép Kín (交易闭环 / O2O Fulfillment)**: Mua voucher/gói dịch vụ (团购), đặt bàn/đặt lịch/đặt phòng (预约), xếp hàng lấy số từ xa (排队取号), thanh toán tại quầy ưu đãi (买单).
4. **Lớp Doanh Nghiệp & Quảng Cáo (B端赋能 / 点评管家 + 推广通 + 霸王餐)**: Cổng quản trị đa chi nhánh, phân tích dữ liệu, chiến dịch dùng thử miễn phí tạo đánh giá mồi hợp lệ, và quảng cáo đấu thầu tách biệt rõ với kết quả tự nhiên.

### 1.2 Cấu trúc ngành nghề toàn diện của Dianping (Đã xác minh)
Dianping chia thành hàng chục kênh ngành lớn và hàng trăm tiểu mục, bao phủ toàn bộ nhu cầu đời sống:
1. **Ẩm thực & Đồ uống (美食)**: Nhà hàng, Fine Dining, Lẩu, Nướng, Cà phê, Trà, Bánh, Ẩm thực địa phương.
2. **Khách sạn & Lưu trú (酒店/民宿)**: Khách sạn cao cấp, Resort, Boutique Hotel, Homestay/Ryokan.
3. **Du lịch, Tham quan & Trải nghiệm (景点/旅游)**: Danh thắng, Bảo tàng, Tour địa phương, Vé trải nghiệm, Suối nước nóng.
4. **Mua sắm & Trung tâm thương mại (购物)**: Mall, Thời trang, Mỹ phẩm, Cửa hàng miễn thuế, Chợ thủ công/Concept store.
5. **Spa, Massage & Chăm sóc sắc đẹp (丽人/美容SPA)**: Facial, Trị liệu cơ thể, Massage truyền thống, Onsen/Sauna.
6. **Salon Tóc, Nail, Mi & Thẩm mỹ (美发/美甲/医美)**: Cắt/uốn/nhuộm, Nail/Eyelash, Thẩm mỹ nội khoa/da liễu.
7. **Thể hình, Yoga & Thể thao (运动健身)**: Gym, Yoga, Pilates, Bơi lội, Cầu lông, Tennis, Leo núi trong nhà, Golf.
8. **Vui chơi, Giải trí & Về đêm (休闲娱乐)**: Rạp chiếu phim, KTV, Escape Room (密室逃脱), Board game (剧本杀), Live music, Bowling.
9. **Gia đình, Công viên & Trẻ em (亲子)**: Khu vui chơi trẻ em, Công viên giải trí, Chụp ảnh gia đình, Bơi thủy liệu.
10. **Giáo dục, Đào tạo & Ngoại ngữ (学习培训)**: Ngoại ngữ, Âm nhạc/Hội họa, Kỹ năng nghề, Lập trình/STEM, Phòng tự học.
11. **Chăm sóc sức khỏe & Y tế (医疗健康)**: Phòng khám đa khoa/chuyên khoa, Nha khoa, Khám tổng quát, Nhãn khoa, Y học cổ truyền.
12. **Dịch vụ Thú cưng (宠物)**: Bệnh viện thú y, Spa/Grooming, Khách sạn thú cưng, Huấn luyện & Đồ dùng.
13. **Cưới hỏi, Chụp ảnh & Sự kiện (结婚/摄影)**: Studio cưới, Tiệc cưới, Tổ chức sự kiện, Thuê váy/vest, Trang sức.
14. **Dịch vụ Gia đình, Sửa chữa & Vệ sinh (家政/维修/家装)**: Giúp việc theo giờ, Vệ sinh chuyên sâu, Sửa điện lạnh/điện nước, Chuyển nhà, Thiết kế nội thất.
15. **Dịch vụ Ô tô & Xe máy (爱车)**: Bảo dưỡng định kỳ, Rửa xe detailing, Sửa chữa/thay lốp, Kiểm định, Sạc & bảo dưỡng xe điện (EV).
16. **Dịch vụ Đời sống & Công việc địa phương (生活服务)**: Giặt ủi cao cấp, Không gian làm việc chung (Coworking), In ấn, May đo, Sửa đồ hiệu.

### 1.3 Phân biệt tính năng Đã Xác Minh vs Chưa Xác Minh / Đặc thù nội địa
- **Đã xác minh (Verified from official/industry sources)**: Toàn bộ 16+ ngành nghề trên; Review đa tiêu chí kèm ảnh/video; Huy hiệu tiêu dùng thực; Bảng xếp hạng "必吃榜 / 必玩榜 / 必住榜 / 必逛榜" và "黑珍珠" (1-3 Kim Cương); Hỏi đáp cộng đồng "问大家"; Đặt bàn/Đặt lịch/Xếp hàng từ xa "排队取号"; Group-buy Voucher "团购" & Thanh toán tại quầy "买单"; Cộng đồng bài viết/ghi chú "笔记/种草"; Hệ thống cấp bậc LV1–LV8 & nhà sáng tạo (với tuyên bố chính thức của Dianping rằng trọng số cơ bản của review LV8 bằng người dùng mới, ưu tiên chất lượng & tính xác thực); AI Assistant "点仔" (tìm quán, gợi ý, đồng hành); Hệ thống chống gian lận đa tín hiệu; Cổng商家后台 / 点评管家; Quảng cáo 推广通; Chiến dịch trải nghiệm 霸王餐; Khu vực 海外站 cho khách du lịch.
- **Chưa xác minh chi tiết nội bộ / Đặc thù độc quyền (Unverified proprietary internals)**: Công thức trọng số toán học bí mật của thuật toán chống gian lận nội bộ Dianping; Tỷ lệ hoa hồng chính xác theo từng hợp đồng thương mại từng thành phố; Tích hợp hạ tầng thanh toán nội địa đóng (WeChat Pay Mini-Program / Meituan Wallet nội bộ). Trong ORBIS, các phần này được thiết kế bằng kiến trúc mở, minh bạch, giải thích được (Explainable AI & Transparent Ad Labeling) và cổng thanh toán toàn cầu linh hoạt.

---

## 2. Bảng Đối Chiếu Tính Năng Toàn Diện (Dianping vs. ORBIS)

| Nhóm tính năng | Tính năng trên Dianping | Xác minh | Tương đương trên ORBIS | Trạng thái triển khai mục tiêu |
|---|---|---:|---|---|
| **1. Ngành nghề & Danh mục** | 16+ ngành dọc toàn diện + tiểu mục | Đã xác minh | 16 ngành dọc mặc định + **Dynamic Vertical Builder** (Admin thêm ngành mới tức thì không cần rebuild) | Triển khai đầy đủ (Live DB schema) |
| **1. Ngành nghề & Danh mục** | Bộ lọc & tiêu chí chấm điểm riêng từng ngành | Đã xác minh | JSON Schema riêng cho mỗi ngành (thuộc tính, bộ lọc, 3 tiêu chí đánh giá, luồng đặt dịch vụ) | Triển khai đầy đủ |
| **2. Khám phá & Tìm kiếm** | Tìm kiếm văn bản, đa bộ lọc, theo vị trí & bán kính | Đã xác minh | Omni-search đa chiều + FTS + Khoảng cách Haversine + Lọc động theo ngành | Triển khai đầy đủ |
| **2. Khám phá & Tìm kiếm** | Tìm kiếm giọng nói & hình ảnh | Đã xác minh | Voice Search (Web Speech API) + Visual/Image Search (phân tích ảnh/metadata tìm địa điểm) | Triển khai đầy đủ |
| **2. Khám phá & Tìm kiếm** | Tìm kiếm xuyên ngôn ngữ | Mở rộng toàn cầu | Cross-language search (tìm bằng tiếng Việt/Anh/Trung/Nhật/Ả Rập ra địa điểm mọi quốc gia) | Triển khai đầy đủ |
| **2. Khám phá & Tìm kiếm** | Bản đồ tương tác POI | Đã xác minh | Interactive Leaflet Map + OpenStreetMap + Custom Markers + Lọc theo vùng & khoảng cách | Triển khai đầy đủ |
| **2. Khám phá & Tìm kiếm** | Bảng xếp hạng (必吃/必玩/必住/必逛/黑珍珠) | Đã xác minh | **Orbis Guides & Rankings**: Must-Visit, Must-Eat, Must-Stay, Must-Experience, Pinnacle Diamond | Triển khai đầy đủ |
| **3. Chi tiết POI & Đánh giá** | Trang doanh nghiệp đa chi nhánh, bảng giá, thực đơn | Đã xác minh | Trang chi tiết đa chi nhánh, dịch vụ/giá đa tiền tệ, thuộc tính chuyên ngành, giờ mở cửa | Triển khai đầy đủ |
| **3. Chi tiết POI & Đánh giá** | Đánh giá văn bản, ảnh, video, chi tiêu trung bình | Đã xác minh | Review đa tiêu chí + Upload ảnh/video URL + Verified Visit Badge + Spend per person | Triển khai đầy đủ |
| **3. Chi tiết POI & Đánh giá** | Hỏi đáp cộng đồng "问大家" | Đã xác minh | **Ask Everyone (Q&A)** — Đặt câu hỏi & người từng trải nghiệm trả lời trực tiếp | Triển khai đầy đủ |
| **4. Giao dịch O2O** | Đặt bàn / Đặt lịch / Đặt phòng / Đặt vé / Gọi thợ | Đã xác minh | **Unified Vertical Booking Engine** thích ứng theo từng ngành (table, slot, stay, ticket, dispatch) | Triển khai đầy đủ |
| **4. Giao dịch O2O** | Xếp hàng lấy số từ xa (排队取号) | Đã xác minh | **Remote Live Queue** (lấy số thứ tự, ước tính thời gian chờ, trạng thái trực tiếp) | Triển khai đầy đủ |
| **4. Giao dịch O2O** | Mua Voucher / Combo giảm giá (团购) | Đã xác minh | **Deals & Vouchers** + Mã QR đổi tại quầy + Hạn dùng + Chính sách hoàn tiền | Triển khai đầy đủ |
| **4. Giao dịch O2O** | Thanh toán nhanh tại quầy (买单) | Đã xác minh | **Instant Pay** áp dụng giảm giá hội viên & điểm thưởng + quản lý đơn & hoàn tiền | Triển khai đầy đủ |
| **5. Cộng đồng & Creator** | Bảng tin khám phá, bài viết/video ngắn (笔记/种草) | Đã xác minh | **Orbis Moments Feed**: Bài đăng ảnh/video, gắn thẻ POI & dịch vụ, lộ trình trải nghiệm | Triển khai đầy đủ |
| **5. Cộng đồng & Creator** | Cấp bậc LV1–LV8, BXH Reviewer, Nhiệm vụ & Thưởng | Đã xác minh | **Creator Tiers (LV1–LV8)**, BXH Reviewer, Missions, Points, Insider Free Trials (霸王餐), Affiliate | Triển khai đầy đủ |
| **6. Doanh nghiệp (B2B)** | Cổng 点评管家 (Hồ sơ, chi nhánh, đơn, voucher, phản hồi) | Đã xác minh | **Orbis Merchant Portal**: Xác minh, đa chi nhánh, dịch vụ, lịch hẹn, đổi QR voucher, phản hồi review | Triển khai đầy đủ |
| **6. Doanh nghiệp (B2B)** | Quảng cáo đấu thầu 推广通 | Đã xác minh | **Orbis Promote (CPC/CPM Ads)** với nhãn `Sponsored` minh bạch, tách biệt hoàn toàn organic | Triển khai đầy đủ |
| **6. Doanh nghiệp (B2B)** | Doanh thu, đối soát, phân quyền nhân viên | Đã xác minh | Revenue & Payout Settlement Ledger + Staff RBAC Management | Triển khai đầy đủ |
| **7. Đa quốc gia & Dịch thuật** | 海外站 (chủ yếu tiếng Trung) | Đã xác minh (giới hạn) | **Global Native Multi-Language**: 10 ngôn ngữ UI, RTL (Arabic), đa tiền tệ, múi giờ, **Dịch thuật thật hoạt động tức thì** cho mọi UGC/menu/review + chuyển đổi Gốc/Dịch | Vượt trội Dianping |
| **8. Trí tuệ nhân tạo (AI)** | Trợ lý AI 点仔 + Chống gian lận | Đã xác minh | **Orbis Aura AI**: Tìm kiếm tự nhiên, tóm tắt ưu/nhược điểm từ review thật, phân tích cảm xúc, chấm điểm chống gian lận thời gian thực, cố vấn doanh nghiệp + Báo cáo sai sót AI | Triển khai đầy đủ |
| **9. Quản trị (Admin)** | Hệ thống vận hành & kiểm duyệt tổng thể | Đã xác minh | **Global Admin Console**: Quản trị User/Merchant/Vertical/City/Language/Moderation/Ads/Disputes/RBAC/Audit Logs | Triển khai đầy đủ |
| **10. Thanh toán thẻ thật / SMS OTP / Push Native** | Alipay / WeChat Pay / Carrier SMS | Phụ thuộc bên thứ 3 | Kiến trúc Payment/SMS/LLM Adapter chuẩn sẵn sàng cắm Stripe/Adyen/Twilio/Gemini API Key; chạy đầy đủ sandbox nội bộ khi chưa có khóa ngoài | Phụ thuộc khóa API ngoài khi lên Production |
