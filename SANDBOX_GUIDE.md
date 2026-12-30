# ORBIS Sandbox — Hướng dẫn dựng môi trường kiểm thử toàn diện

> Tài liệu này **không chứa mật khẩu thật, Stripe secret key hay API key**. Mọi khóa bí mật được nhập trực tiếp trong Render Environment hoặc truyền qua kênh bảo mật nội bộ.

## 1. Tạo dịch vụ Render Sandbox riêng (DB thử nghiệm độc lập)
1. Trên **Render Dashboard** → **New +** → **Web Service** → chọn repo `Bach-Linh-Nhung/orbis-global-app` (nhánh `main`, runtime `Docker`).
2. Đặt tên dịch vụ: `orbis-global-sandbox` (sẽ có link riêng dạng `https://orbis-global-sandbox.onrender.com`).
3. Thêm các biến môi trường (**Environment Variables**) theo [`render.sandbox.yaml`](./render.sandbox.yaml):
   - `NODE_ENV=staging`
   - `ORBIS_ENV=sandbox`
   - `PORT=4000`
   - `JWT_SECRET` *(Render tự sinh chuỗi ngẫu nhiên)*
   - `ENABLE_DEMO_MODE=true` *(chỉ bật trên Sandbox; Production có `NODE_ENV=production` và không đặt `ORBIS_ENV=sandbox` nên luôn khóa `demo-login`)*
   - `ALLOW_SANDBOX_PAYMENTS=true`
   - `DATABASE_PATH=/tmp/orbis.sandbox.sqlite` *(DB thử nghiệm tách biệt hoàn toàn với Production)*
   - `STRIPE_SECRET_KEY` *(chỉ chấp nhận khóa Test Mode `sk_test_...`; khóa live bị chặn tự động trên Sandbox)*
   - `STRIPE_WEBHOOK_SECRET` *(khóa Webhook `whsec_...` trỏ về `https://orbis-global-sandbox.onrender.com/api/commerce/webhooks/stripe`)*
   - `GOOGLE_MAPS_API_KEY` *(browser key đã giới hạn domain Sandbox + chỉ bật Maps JavaScript API & Directions API)*
   - `GOOGLE_MAPS_MAP_ID` *(Map ID từ Google Cloud Maps Management)*

## 2. Tài khoản kiểm thử theo từng vai trò (chỉ hoạt động trên Sandbox khi `ENABLE_DEMO_MODE=true`)
Trên Sandbox, QA có thể đăng nhập nhanh qua giao diện `/profile` hoặc gọi `POST /api/auth/demo-login` với `role`:
- `consumer` — Khách hàng
- `merchant` — Doanh nghiệp
- `creator` — Reviewer / Nhà sáng tạo
- `super_admin` — Admin L1
- `ops_director` — Nhân viên quản trị L2 (Tài chính & Vận hành)
- `trust_manager` — Nhân viên quản trị L3 (An toàn & Kiểm duyệt)
- `support_staff` — Nhân viên quản trị L4 (Hỗ trợ tuyến đầu)

> Nếu cần cấp mật khẩu riêng qua kênh bảo mật cho QA bên ngoài, không gửi trực tiếp trong nhóm chat công khai; dùng trình quản lý mật khẩu hoặc biến môi trường riêng.

## 3. Kiểm tra Commit SHA đang chạy
Gọi `GET /api/health` trên cả **Render Sandbox** và **Render Production** — trường `commitSha` trả về chính xác commit GitHub đang chạy (Render tự động truyền qua `RENDER_GIT_COMMIT`).

## 4. Các luồng API kiểm thử được phép trên Sandbox
- **Đăng nhập & phân quyền:** `POST /api/auth/demo-login`, `POST /api/auth/login`, `GET /api/admin/overview`, `GET /api/merchant/overview`
- **Đặt lịch & Hủy lịch:** `POST /api/commerce/bookings`, `POST /api/commerce/bookings/:id/cancel`
- **Voucher & Thanh toán thử (Stripe Test Mode):** `POST /api/commerce/payments/intent`, `POST /api/commerce/orders` (kèm `Idempotency-Key` để test chống giao dịch trùng)
- **Hoàn tiền thử & Webhook:** `POST /api/commerce/orders/:id/refund`, `POST /api/commerce/webhooks/stripe`
- **Đối soát & Hoa hồng:** `GET /api/merchant/settlements`, `GET /api/admin/accounting/export`
