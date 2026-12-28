# ORBIS — Tài Liệu Kiến Trúc Hệ Thống & Cơ Sở Dữ Liệu Toàn Cầu

## 1. Tầm Nhìn Kiến Trúc
ORBIS được thiết kế theo mô hình **Modular Monolith sẵn sàng tách Microservices** (Clean Layered Architecture), hỗ trợ triển khai đa vùng địa lý (Multi-Region), đa ngôn ngữ (i18n + RTL + Real-Time Translation Pipeline), đa tiền tệ và mở rộng ngành nghề động (Schema-Driven Verticals).

```
┌────────────────────────────────────────────────────────────────────────────┐
│                     CLIENT LAYER (Web / Mobile PWA / iOS / Android)        │
│   Consumer Super-App  │  Community & Creator  │  Merchant Portal  │  Admin │
│   React 19 + TS + Tailwind + Leaflet Maps + Web Speech + i18n/RTL + Theme  │
└────────────────────────────────────┬───────────────────────────────────────┘
                                     │ HTTPS / REST JSON + JWT + Locale Headers
┌────────────────────────────────────▼───────────────────────────────────────┐
│                         API GATEWAY & MIDDLEWARE                           │
│  Security Headers │ Rate Limiter │ JWT Auth + RBAC │ Locale/Currency │ Audit│
└────────────────────────────────────┬───────────────────────────────────────┘
                                     │
┌────────────────────────────────────▼───────────────────────────────────────┐
│                         CORE DOMAIN SERVICES                               │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌──────────────────┐  │
│  │ Discovery &  │ │ Vertical &   │ │ Booking,     │ │ Community,       │  │
│  │ Geo-Search   │ │ POI Catalog  │ │ Queue & Pay  │ │ Creator & Trust  │  │
│  └──────────────┘ └──────────────┘ └──────────────┘ └──────────────────┘  │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌──────────────────┐  │
│  │ Merchant     │ │ Ads Engine   │ │ AI Engine    │ │ Real Translation │  │
│  │ Operations   │ │ (Sponsored)  │ │ (Aura/Fraud) │ │ & Global i18n    │  │
│  └──────────────┘ └──────────────┘ └──────────────┘ └──────────────────┘  │
└────────────────────────────────────┬───────────────────────────────────────┘
                                     │
┌────────────────────────────────────▼───────────────────────────────────────┐
│                     DATA & INTEGRATION LAYER                               │
│   SQLite (WAL + FTS5) for zero-config local runtime                        │
│   PostgreSQL 16 + PostGIS + Redis schema & Docker Compose for Production   │
│   Adapters: LLM (Gemini/OpenAI + Local NLP) │ Translation │ Payment │ Maps │
└────────────────────────────────────────────────────────────────────────────┘
```

## 2. Thiết Kế Cơ Sở Dữ Liệu (27 Bảng Chuẩn Hóa)

### 2.1 Nhóm Địa Lý, Ngôn Ngữ & Danh Mục Động
1. `countries` — Mã quốc gia ISO, tiền tệ mặc định, múi giờ, đơn vị đo lường, phương thức thanh toán địa phương, quy định tuân thủ pháp lý (GDPR/PDPA/CCPA).
2. `cities` — Thành phố, tọa độ trung tâm (`lat`, `lng`), trạng thái hoạt động, dân số/mức phổ biến.
3. `languages` — Ngôn ngữ hệ thống (`code`, `name`, `native_name`, `is_rtl`, `is_active`).
4. `categories` — Ngành nghề động (`slug`, `icon`, `color`, `parent_id`, `booking_flow`, `schema_config` JSON định nghĩa bộ lọc riêng, thuộc tính riêng và 3 tiêu chí chấm điểm riêng).

### 2.2 Nhóm Người Dùng, Phân Quyền & Hội Viên
5. `users` — Tài khoản, mật khẩu băm `scrypt`, vai trò (`consumer`, `creator`, `merchant`, `admin`, `moderator`), cấp bậc `level` (1–8), `reputation_points`, `membership_tier`, ngôn ngữ & tiền tệ ưa thích, `trust_score`, `is_suspended`.
6. `user_follows` — Quan hệ theo dõi giữa người dùng và nhà sáng tạo nội dung.
7. `user_favorites` — Danh sách địa điểm đã lưu / bộ sưu tập.
8. `notifications` — Thông báo thông minh theo ngữ cảnh (đặt chỗ, voucher, phản hồi review, nhiệm vụ, cảnh báo bảo mật).
9. `creator_missions` & `user_missions` — Nhiệm vụ tích điểm, phần thưởng, chiến dịch trải nghiệm miễn phí (Insider Trials) & tiếp thị giới thiệu (Affiliate).

### 2.3 Nhóm Doanh Nghiệp, Chi Nhánh, Dịch Vụ & Ưu Đãi
10. `businesses` — Thực thể doanh nghiệp (POI): tên, ngành nghề, thành phố, tọa độ địa lý, mức giá (`price_tier` 1–4), chi tiêu trung bình (`avg_spend_usd`), trạng thái xác minh (`verified`, `pending`), `ranking_badges` (Must-Visit, Must-Eat, Must-Stay, Pinnacle Diamond), `vertical_attributes` JSON, điểm trung bình & tổng lượt đánh giá, tỷ lệ tin cậy.
11. `business_branches` — Hỗ trợ doanh nghiệp quản lý nhiều chi nhánh (địa chỉ, giờ mở cửa, hotline, tọa độ riêng).
12. `business_services` — Danh mục sản phẩm, thực đơn, gói dịch vụ, bảng giá đa tiền tệ, thời lượng.
13. `vouchers` — Voucher/Group-buy, giá gốc, giá ưu đãi, tồn kho, số lượng đã bán, điều kiện sử dụng, hạn dùng.
14. `merchant_staff` — Nhân sự doanh nghiệp và phân quyền chi tiết (`owner`, `manager`, `staff`, `analyst`).

### 2.4 Nhóm Đánh Giá, Hỏi Đáp & Cộng Đồng
15. `reviews` — Đánh giá đa chiều (`overall_rating`, `dimension_scores` JSON theo từng ngành), văn bản, ảnh/video JSON, `spend_amount`, `is_verified_visit`, `detected_lang`, `fraud_score`, `fraud_reasons` JSON, `moderation_status` (`approved`, `flagged`, `rejected`), phản hồi chính thức của doanh nghiệp (`merchant_reply`).
16. `review_helpful` — Tương tác hữu ích cho đánh giá.
17. `business_questions` & `business_answers` — Hệ thống "Ask Everyone" (问大家).
18. `community_posts` — Bài đăng trải nghiệm cộng đồng (ảnh/video ngắn, hành trình, gắn POI & dịch vụ, chủ đề/hashtag, cờ công khai tài trợ `is_sponsored_disclosure`, `fraud_score`).
19. `post_interactions` — Thích, lưu, bình luận trên bài đăng cộng đồng.

### 2.5 Nhóm Giao Dịch O2O, Xếp Hàng & Thanh Toán
20. `bookings` — Đặt bàn, đặt lịch hẹn, đặt phòng, đặt vé, điều phối thợ tại nhà (theo `booking_flow`), ngày giờ, số lượng khách/dịch vụ, ghi chú, trạng thái (`pending`, `confirmed`, `checked_in`, `completed`, `cancelled`).
21. `queue_tickets` — Xếp hàng lấy số từ xa (mã số, vị trí chờ, thời gian ước tính, trạng thái).
22. `orders` — Đơn mua voucher, thanh toán nhanh tại quầy (`instant_pay`), gói dịch vụ, mã QR đổi quà (`redemption_code`), trạng thái thanh toán, hỗ trợ hoàn tiền (`refund_requested`, `refunded`), hoa hồng nền tảng.
23. `settlements` — Bảng đối soát và thanh toán định kỳ cho doanh nghiệp.

### 2.6 Nhóm Quảng Cáo, Dịch Thuật, AI & Kiểm Toán Hệ Thống
24. `ad_campaigns` — Chiến dịch quảng cáo của doanh nghiệp (từ khóa, ngân sách, CPC, lượt hiển thị, lượt nhấp, tách biệt rõ ràng với kết quả tự nhiên bằng nhãn `Sponsored`).
25. `translations_cache` — Bộ nhớ đệm dịch thuật đa ngôn ngữ theo hàm băm SHA-256 (`source_hash`, `source_lang`, `target_lang`, `translated_text`, `provider`).
26. `ai_feedback` & `disputes` — Báo cáo sai sót AI (Explainability & Control) và quản lý khiếu nại/tranh chấp khách hàng - doanh nghiệp.
27. `audit_logs` — Nhật ký hoạt động bất biến cho mọi thao tác nhạy cảm (đăng nhập, sửa ngành nghề, kiểm duyệt, hoàn tiền, đối soát, quảng cáo).

## 3. Bảo Mật, Quyền Riêng Tư & Tuân Thủ Toàn Cầu
- **Xác thực**: Mật khẩu băm bằng `crypto.scrypt` kèm salt ngẫu nhiên 16 byte; JWT ký HMAC-SHA256 kèm thời hạn token.
- **Phân quyền (RBAC)**: Kiểm soát theo vai trò (`consumer`, `creator`, `merchant`, `moderator`, `admin`) và kiểm tra quyền sở hữu tài nguyên (ownership check) trên mọi endpoint B2B/Admin.
- **Chống gian lận (Anti-Fraud)**: Chấm điểm thời gian thực đa tín hiệu (giao dịch xác thực, độ tương đồng văn bản, dấu hiệu spam/số điện thoại/link, bất thường tần suất, xung đột điểm số) + hàng đợi kiểm duyệt Admin.
- **Minh bạch quảng cáo**: Kết quả quảng cáo được gắn cờ `is_sponsored: true`, hiển thị huy hiệu `Sponsored` riêng biệt và không bao giờ cộng điểm vào Organic Rating hay Must-Visit Rankings.
- **Tuân thủ đa thị trường**: Hỗ trợ xuất dữ liệu cá nhân, kiểm soát thông báo, và metadata tuân thủ theo từng quốc gia (GDPR EU, PDPA Singapore, APPI Japan, Luật An ninh mạng VN, CCPA US, UAE PDPL).
