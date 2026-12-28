# ORBIS Global Super-App — Tài Liệu REST API

Base URL cục bộ: `http://127.0.0.1:4000/api`  
Xác thực: `Authorization: Bearer <JWT_TOKEN>`

## 1. Hệ thống Toàn cầu, Bản đồ, Dịch thuật & AI (`/api/meta`)
| Method | Endpoint | Mô tả |
|---|---|---|
| `GET` | `/api/health` | Kiểm tra sức khỏe hệ thống |
| `GET` | `/api/meta/bootstrap` | Trả về toàn bộ quốc gia, thành phố, tiền tệ, ngôn ngữ (LTR/RTL) và danh mục ngành động (`schema_config`) |
| `GET` | `/api/meta/rankings` | Bảng xếp hạng Orbis Must-Visit / Must-Eat / Must-Stay / Pinnacle Diamond (tách biệt hoàn toàn quảng cáo) |
| `POST` | `/api/meta/translate` | Dịch thuật thật đa ngôn ngữ (đơn lẻ hoặc theo lô `items[]`) kèm bộ nhớ đệm SQLite (`translations_cache`) |
| `POST` | `/api/meta/detect-language` | Tự động nhận diện ngôn ngữ văn bản |
| `POST` | `/api/meta/ai/concierge` | Trợ lý AI **Orbis Aura** tìm kiếm dịch vụ bằng ngôn ngữ tự nhiên xuyên ngôn ngữ |

## 2. Tài khoản, Hồ sơ & Cá nhân hóa (`/api/auth`)
| Method | Endpoint | Mô tả |
|---|---|---|
| `POST` | `/api/auth/register` | Đăng ký tài khoản mới (`consumer`, `creator`, `merchant`) với mật khẩu băm `scrypt` |
| `POST` | `/api/auth/login` | Đăng nhập email & mật khẩu, trả về JWT |
| `POST` | `/api/auth/demo-login` | Chuyển đổi nhanh vai trò demo (`consumer`, `creator`, `merchant`, `admin`) |
| `GET` | `/api/auth/me` | Lấy hồ sơ, danh sách yêu thích, người đang theo dõi & thông báo |
| `PATCH` | `/api/auth/me` | Cập nhật ngôn ngữ, tiền tệ, thành phố và hồ sơ |
| `POST` | `/api/auth/favorites/:businessId` | Lưu / bỏ lưu địa điểm yêu thích |
| `POST` | `/api/auth/follow/:targetUserId` | Theo dõi / bỏ theo dõi nhà sáng tạo nội dung |

## 3. Khám phá Doanh nghiệp, Đánh giá & Hỏi đáp (`/api/businesses`)
| Method | Endpoint | Mô tả |
|---|---|---|
| `GET` | `/api/businesses` | Tìm kiếm đa chiều (`q`, `cityId`, `categorySlug`, `priceTier`, `tag`, `sort`, `lat`, `lng`), tìm xuyên ngôn ngữ, tách riêng `sponsored[]` và `items[]` |
| `GET` | `/api/businesses/:idOrSlug` | Chi tiết POI đầy đủ: chi nhánh, dịch vụ, voucher, đánh giá, Q&A "Ask Everyone", và **AI Review Consensus** |
| `POST` | `/api/businesses/:id/reviews` | Gửi đánh giá đa tiêu chí kèm chấm điểm chống gian lận thời gian thực (AI Fraud Score 0–100) |
| `POST` | `/api/businesses/reviews/:reviewId/helpful` | Đánh dấu đánh giá hữu ích |
| `POST` | `/api/businesses/:id/questions` | Đặt câu hỏi trong mục "Ask Everyone" (问大家) |
| `POST` | `/api/businesses/questions/:questionId/answers` | Trả lời câu hỏi cộng đồng |
| `POST` | `/api/businesses/ai-feedback` | Báo cáo sai sót AI (cơ chế kiểm soát & minh bạch AI) |

## 4. Đặt lịch, Xếp hàng từ xa, Voucher & Thanh toán (`/api/commerce`)
| Method | Endpoint | Mô tả |
|---|---|---|
| `POST` | `/api/commerce/bookings` | Đặt bàn / đặt lịch hẹn / đặt phòng / đặt vé / gọi thợ tại nhà theo `booking_flow` của từng ngành |
| `GET` | `/api/commerce/bookings/my` | Lịch sử đặt chỗ của người dùng |
| `PATCH` | `/api/commerce/bookings/:id/cancel` | Hủy đặt chỗ |
| `POST` | `/api/commerce/queue` | Lấy số xếp hàng từ xa (Remote Queue) |
| `POST` | `/api/commerce/orders` | Mua Voucher (`orderType: 'voucher'`) hoặc Thanh toán nhanh tại quầy (`orderType: 'instant_pay'`) |
| `POST` | `/api/commerce/orders/:id/refund` | Hoàn tiền tức thì cho voucher chưa sử dụng |
| `POST` | `/api/commerce/disputes` | Tạo khiếu nại / tranh chấp |

## 5. Cộng đồng & Nhà Sáng Tạo Nội Dung (`/api/community`)
| Method | Endpoint | Mô tả |
|---|---|---|
| `GET` | `/api/community/posts` | Bảng tin khám phá, chủ đề thịnh hành, BXH Reviewer LV1–LV8, nhiệm vụ & chiến dịch dùng thử miễn phí |
| `POST` | `/api/community/posts` | Đăng bài trải nghiệm, lịch trình, gắn thẻ địa điểm & công khai tài trợ |
| `POST` | `/api/community/posts/:id/like` | Thích / bỏ thích bài viết |
| `POST` | `/api/community/posts/:id/comments` | Bình luận bài viết |
| `POST` | `/api/community/missions/:id/claim` | Tham gia nhiệm vụ / đăng ký trải nghiệm miễn phí (Insider Free Trial) |

## 6. Cổng Doanh Nghiệp (`/api/merchant`, Role: `merchant` | `admin`)
| Method | Endpoint | Mô tả |
|---|---|---|
| `GET` | `/api/merchant/overview` | Tổng quan đa doanh nghiệp, GMV, đối soát thanh toán, quảng cáo |
| `GET` | `/api/merchant/businesses/:id/workspace` | Không gian quản trị chi tiết + **AI Service Quality Advisor** |
| `POST` | `/api/merchant/businesses` | Đăng ký doanh nghiệp mới |
| `POST` | `/api/merchant/businesses/:id/services` | Thêm dịch vụ / thực đơn / bảng giá |
| `POST` | `/api/merchant/businesses/:id/vouchers` | Tạo chương trình Voucher / Group-buy |
| `POST` | `/api/merchant/redeem` | Quét / xác thực mã QR đổi voucher tại quầy |
| `POST` | `/api/merchant/reviews/:reviewId/reply` | Phản hồi chính thức đánh giá khách hàng |
| `POST` | `/api/merchant/businesses/:id/ads` | Khởi chạy chiến dịch quảng cáo Sponsored (CPC) |
| `POST` | `/api/merchant/businesses/:id/staff` | Phân quyền nhân sự doanh nghiệp |

## 7. Quản trị Toàn cầu (`/api/admin`, Role: `admin` | `moderator`)
| Method | Endpoint | Mô tả |
|---|---|---|
| `GET` | `/api/admin/dashboard` | Dữ liệu điều hành tổng thể, hàng đợi chống gian lận, đối soát, tranh chấp, nhật ký kiểm toán |
| `POST` | `/api/admin/categories` | **Tạo ngành nghề mới động (Dynamic Vertical Builder)** không cần build lại ứng dụng |
| `POST` | `/api/admin/cities` | Mở rộng thành phố mới toàn cầu |
| `POST` | `/api/admin/languages` | Thêm ngôn ngữ mới (LTR / RTL) |
| `PATCH` | `/api/admin/reviews/:id/moderate` | Phê duyệt / từ chối đánh giá bị AI gắn cờ gian lận |
| `PATCH` | `/api/admin/businesses/:id` | Xác minh doanh nghiệp & trao huy hiệu Must-Visit / Pinnacle |
| `PATCH` | `/api/admin/users/:id` | Phân quyền, xác minh Creator hoặc khóa tài khoản |
| `PATCH` | `/api/admin/disputes/:id` | Xử lý tranh chấp |
