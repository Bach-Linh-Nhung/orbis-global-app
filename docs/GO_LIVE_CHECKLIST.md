# Hướng Dẫn Đưa ORBIS Đi Vào Hoạt Động Thực Tế (Go-Live Playbook)

Toàn bộ mã nguồn ứng dụng, cơ sở dữ liệu, AI, đa ngôn ngữ, phân quyền công ty 4 cấp, 6 dòng doanh thu, trang pháp lý GDPR/App Store (`/legal`), cơ chế sao lưu nóng DB, và 2 project native `ios/` + `android/` **đã sẵn sàng**.  
Để đưa app ra thị trường cho người dùng thật & doanh nghiệp thật giao dịch tiền thật, bạn chỉ cần thực hiện đúng **5 bước vận hành ngoài hệ thống** sau:

---

## Bước 1: Thuê Server + Tên Miền + SSL HTTPS (15 phút)
1. Mua tên miền (ví dụ: `orbis.vn` hoặc `orbisapp.com`).
2. Thuê 1 máy chủ Linux Cloud VPS (DigitalOcean, Hetzner, AWS Lightsail hoặc GCP Compute Engine — cấu hình khởi điểm 2 vCPU / 4GB RAM, khoảng 15–25 USD/tháng) đã cài Docker & Docker Compose.
3. Sao chép mã nguồn dự án lên server và tạo file cấu hình thật từ mẫu:
   ```bash
   cp .env.example .env
   ```
4. Tạo chuỗi bảo mật `JWT_SECRET` ngẫu nhiên 64 ký tự:
   ```bash
   openssl rand -hex 32
   ```
   Điền vào file `.env`:
   ```env
   NODE_ENV=production
   JWT_SECRET=<chuỗi-64-ký-tự-vừa-tạo>
   CORS_ORIGIN=https://yourdomain.com,capacitor://localhost,http://localhost
   ENABLE_DEMO_MODE=false
   ```
5. Khởi chạy toàn bộ ứng dụng bằng 1 lệnh Docker (dữ liệu được lưu bền vững trong volume `orbis_data`):
   ```bash
   docker compose up -d --build
   ```
6. Trỏ tên miền về IP server và bật chứng chỉ SSL HTTPS miễn phí (dùng Caddy, Nginx + Let's Encrypt, hoặc Cloudflare Tunnel trỏ về `http://127.0.0.1:4000`).

---

## Bước 2: Kích Hoạt Thanh Toán Tiền Thật (Stripe) & AI Thương Mại (Gemini 2.0)
ORBIS đã tích hợp sẵn các adapter thật trong mã nguồn — **không cần sửa code**, chỉ cần điền khóa vào `.env` và restart container:
1. **Stripe (Nhận thẻ Visa/Mastercard/Apple Pay/Google Pay & thanh toán cho Merchant)**:
   - Đăng ký tài khoản doanh nghiệp tại https://dashboard.stripe.com
   - Lấy `STRIPE_SECRET_KEY=sk_live_...` dán vào `.env`.
   - Kiểm tra tại `/admin > Finance & Settlement` hoặc `/admin > System, Go-Live & Backup`: trạng thái Stripe sẽ tự chuyển sang **READY / Live**.
2. **Gemini 2.0 Flash AI (Tăng cường trợ lý Orbis Aura đa ngôn ngữ)**:
   - Lấy API Key tại https://aistudio.google.com/apikey
   - Dán vào `GEMINI_API_KEY=...` trong `.env`.
3. Khởi động lại container để áp dụng khóa mới:
   ```bash
   docker compose restart orbis-app
   ```

---

## Bước 3: Phát Hành Lên Apple App Store & Google Play Store
Project native đã được tạo sẵn trong thư mục `ios/` và `android/` bằng Capacitor 8:
1. **Cập nhật URL server thật** trong `capacitor.config.ts` (hoặc biến môi trường API khi build web) trỏ về `https://yourdomain.com`.
2. **Đồng bộ bản build mới nhất**:
   ```bash
   npm run mobile:sync
   ```
3. **Phát hành iOS (Apple App Store)**:
   - Đăng ký tài khoản Apple Developer Program (99 USD/năm).
   - Chạy `npm run mobile:ios` để mở Xcode → chọn Team/Signing Certificate → `Product > Archive` → Upload lên App Store Connect.
   - Dán link trang pháp lý đã xây sẵn: `https://yourdomain.com/legal` vào mục **Privacy Policy URL** & **Support URL** (đã có sẵn nút tự xóa tài khoản tuân thủ Apple Guideline 5.1.1(v)).
4. **Phát hành Android (Google Play Store)**:
   - Đăng ký Google Play Console (25 USD một lần).
   - Chạy `npm run mobile:android` để mở Android Studio → `Build > Generate Signed App Bundle (.aab)` → Upload lên Google Play Console.

---

## Bước 4: Thiết Lập Tổ Chức Nhân Sự 4 Cấp & Dữ Liệu Thật
1. Đăng nhập tài khoản **Cấp 1 (Super Admin)** đầu tiên và đổi mật khẩu mạnh, sau đó vào `/admin > Phân Quyền 4 Cấp & Users` để tạo tài khoản riêng cho đội ngũ:
   - **Cấp 1 (`super_admin`)**: Founder / CTO (quản trị toàn hệ thống, ngành nghề, sao lưu DB).
   - **Cấp 2 (`ops_director`)**: Giám đốc Vận hành & Kế toán (đối soát 8%, quản trị quảng cáo, trao huy hiệu).
   - **Cấp 3 (`trust_manager`)**: Trưởng nhóm Kiểm duyệt & Pháp chế (xác minh giấy phép doanh nghiệp, duyệt Creator, xử lý gian lận).
   - **Cấp 4 (`support_staff`)**: CSKH tuyến đầu (duyệt hàng đợi review spam & giải quyết tranh chấp).
2. Mời nhóm doanh nghiệp tiên phong (50–100 cửa hàng đầu tiên theo 1 thành phố mũi nhọn như TP.HCM hoặc Hà Nội) đăng ký tại `/merchant` và bật xác minh `Verified` trên `/admin`.

---

## Bước 5: Sao Lưu Tự Động & Mở Rộng Quy Mô
- **Sao lưu dữ liệu nóng (Zero-Downtime Backup)**:
  - Trên giao diện: vào `/admin > System, Go-Live & Backup` → bấm **+ Create DB Snapshot**.
  - Tự động mỗi ngày bằng cron trên server:
    ```bash
    0 3 * * * docker exec orbis-orbis-app-1 node scripts/backup.mjs
    ```
- **Giám sát hiệu suất**: Theo dõi Uptime, độ trễ API (ms), RAM, dung lượng DB và số lỗi 5xx trực tiếp trong `/admin > System, Go-Live & Backup` hoặc endpoint `/api/health`.
- **Khi vượt 50.000 người dùng hoạt động/ngày**: Chuyển từ SQLite sang cụm **PostgreSQL 16 + PostGIS + Redis** đã cấu hình sẵn trong `docker-compose.yml` (`docker compose --profile scale up -d`) và `docs/postgres_schema.sql`.
