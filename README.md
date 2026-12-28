# ORBIS — Global Multi-Vertical Local Services & Discovery Super-App

**ORBIS** là siêu ứng dụng khám phá, đánh giá tin cậy, cộng đồng trải nghiệm và giao dịch dịch vụ địa phương toàn cầu đa ngành nghề — được kiến trúc để cạnh tranh trực tiếp với hệ sinh thái Dianping (大众点评) ở quy mô quốc tế.

## Tính Năng Nổi Bật
- **16+ Ngành Nghề Toàn Diện & Mở Rộng Động (Dynamic Vertical Builder)**: Ẩm thực, Khách sạn/Resort, Du lịch/Tham quan, Mua sắm/Mall, Spa/Wellness, Tóc/Nail/Thẩm mỹ, Gym/Yoga/Thể thao, Giải trí/Rạp phim, Công viên/Trẻ em, Giáo dục/Ngoại ngữ, Y tế/Nha khoa, Thú cưng/Thú y, Cưới hỏi/Sự kiện, Gia đình/Sửa chữa/Vệ sinh, Ô tô/EV, Coworking/Đời sống — Admin có thể thêm ngành nghề mới ngay trên giao diện mà **không cần build lại ứng dụng**.
- **Đa Quốc Gia, Đa Ngôn Ngữ, RTL & Dịch Thuật Thật**: 8 thành phố toàn cầu, 10 ngôn ngữ UI (bao gồm Tiếng Ả Rập viết từ phải sang trái `dir="rtl"`), quy đổi đa tiền tệ (`USD`, `VND`, `JPY`, `CNY`, `EUR`, `GBP`, `SGD`, `AED`, `KRW`, `THB`), đơn vị `km`/`mi`, và **dịch thuật trực tiếp có bộ nhớ đệm DB** cho mọi đánh giá, mô tả, thực đơn và hỏi đáp kèm nút chuyển đổi Bản dịch / Bản gốc.
- **Trí Tuệ Nhân Tạo Giải Thích Được (Orbis Aura AI)**: Tìm kiếm dịch vụ bằng ngôn ngữ tự nhiên xuyên ngôn ngữ, tóm tắt hàng loạt đánh giá thành ưu/nhược điểm & biểu đồ cảm xúc, chấm điểm chống đánh giá giả & spam thời gian thực (0–100), cố vấn chất lượng dịch vụ cho doanh nghiệp và nút báo cáo sai sót AI.
- **Bản Đồ Tương Tác & Tìm Kiếm Đa Phương Thức**: Bản đồ Leaflet/OpenStreetMap trực tiếp, tìm kiếm văn bản, tìm kiếm giọng nói (Web Speech API), tìm kiếm hình ảnh, và khoảng cách Haversine.
- **Giao Dịch O2O Khép Kín**: Đặt chỗ thích ứng theo từng ngành, Xếp hàng lấy số từ xa (Remote Queue), Mua Voucher/Combo giảm giá kèm mã QR, Thanh toán nhanh tại quầy (Instant Pay) và Hoàn tiền bất cứ lúc nào trước khi dùng.
- **Cổng Doanh Nghiệp & Admin Toàn Cầu**: Quản trị đa chi nhánh, quét mã đổi voucher, quảng cáo Sponsored minh bạch tách biệt hoàn toàn với xếp hạng tự nhiên, quản lý nhân sự RBAC, hàng đợi kiểm duyệt gian lận và Nhật ký kiểm toán (Audit Logs).

## Cài Đặt & Khởi Chạy Nhanh
```bash
# 1. Cài đặt dependencies
npm install

# 2. Khởi chạy chế độ phát triển (Backend :4000 + Frontend :5173)
npm run dev

# 3. Hoặc build & chạy bản Production hợp nhất trên cổng 4000
npm run build
npm start

# 4. Chạy bộ kiểm thử tích hợp & bảo mật tự động
npm test
```

## Tài Khoản Demo (Hoặc dùng nút 1-Click trên giao diện Sign In)
- **Consumer (LV5)**: `maya@orbis.app` / `Orbis123!`
- **Top Creator (LV8)**: `kenji@orbis.app` / `Orbis123!`
- **Merchant Partner**: `merchant@orbis.app` / `Orbis123!`
- **Global Admin**: `admin@orbis.app` / `Orbis123!`

## Tài Liệu Đi Kèm
- [Nghiên cứu Dianping & Bảng Đối Chiếu Tính Năng](./docs/DIANPING_RESEARCH_AND_PARITY.md)
- [Kiến Trúc Hệ Thống & Cơ Sở Dữ Liệu](./docs/ARCHITECTURE.md)
- [Tài Liệu REST API](./docs/API.md)
- [PostgreSQL + PostGIS Production Schema](./docs/postgres_schema.sql)
