# Hướng dẫn Deploy ORBIS lên Hạ tầng Thật (Render / Railway / VPS)

Để chấm dứt hoàn toàn lỗi `503`, `connection termination` và màn hình chờ `Enter site` của Pinggy miễn phí, hãy deploy ORBIS lên **Render** hoặc **Railway** (có sẵn `Dockerfile` và `render.yaml`).

## Cách 1: Deploy 1-Click lên Render (Khuyên dùng)
1. Đẩy thư mục dự án `orbis` lên một repo GitHub (Public hoặc Private).
2. Vào [dashboard.render.com](https://dashboard.render.com) → **New +** → **Blueprint** → chọn repo `orbis`.
3. Render sẽ tự đọc `render.yaml`, tạo server Docker, gắn ổ đĩa lưu SQLite (`/app/apps/api/data`) và tự sinh `JWT_SECRET`.
4. (Tuỳ chọn) Thêm biến môi trường `GEMINI_API_KEY` nếu muốn bật Gemini 2.0 Flash cho Trợ lý AI Orbis Aura.
5. Xong! Bạn sẽ nhận được domain HTTPS cố định `https://orbis-global-superapp.onrender.com` — không còn màn hình chờ, không giới hạn tunnel 60 phút.

## Cách 2: Deploy lên Railway
1. Cài Railway CLI hoặc kết nối GitHub repo trên [railway.app](https://railway.app).
2. Railway tự nhận `Dockerfile`, build và chạy trên port `4000`.
3. Gắn Volume vào `/app/apps/api/data` và đặt biến môi trường `NODE_ENV=production`, `JWT_SECRET=<chuỗi-bí-mật-32-ký-tự>`.
