# TechNest — Decision Register

Ngày chuẩn hóa: 04-12-2026. Đây là bản ghi các quyết định nghiệp vụ/thiết kế đã được thống nhất trong cuộc trao đổi và dùng làm baseline cho BRD, FRS, OpenAPI, Prisma và Test Case.

| ID | Khu vực | Quyết định chuẩn | Ghi chú triển khai |
|---|---|---|---|
| D-001 | Phạm vi | Một cửa hàng, một kho mô phỏng | Không multi-vendor, không multi-warehouse trong MVP. |
| D-002 | Tác nhân | Guest, Customer, Admin | Scheduled Job và MoMo Gateway là actor kỹ thuật. |
| D-003 | Guest | Chỉ browse/search/filter/view | Guest không có cart/checkout; cần đăng nhập để mua. |
| D-004 | Kiến trúc | Modular Monolith | Một frontend SPA, một Express API, một PostgreSQL. |
| D-005 | Runtime | Node.js 24 | Chọn nhánh 24.11+ do Prisma quickstart hiện khuyến nghị Node 24; Node 24 là Maintenance LTS tại ngày rà soát. |
| D-006 | Frontend stack | React 19.3, TypeScript, Vite 8.4, Tailwind CSS 4.3 | Giao diện Modern; UI/Figma/Wireframe hoãn đến giai đoạn cuối. |
| D-007 | Backend stack | Express 5 + TypeScript | REST API versioned `/api/v1`; Zod validation, Helmet, CORS allowlist. |
| D-008 | Data stack | PostgreSQL 18 + Prisma ORM 7 stable | Prisma 8 vẫn là Release Candidate tại ngày rà soát 04-12-2026. |
| D-009 | Số bảng | 21 bảng/model | Bao gồm `system_settings`. |
| D-010 | Authentication | Access JWT 15 phút; Refresh 7 ngày | Access trong memory; Refresh cookie HttpOnly/Secure; DB chỉ lưu token hash; rotate/revoke; CSRF/SameSite phù hợp deployment. |
| D-011 | Registration | Không OTP hoặc email-link verification | Email và phone duy nhất; Customer ACTIVE sau đăng ký; Admin seed. |
| D-012 | Password | Argon2id | Không log password; đổi mật khẩu khi đăng nhập; forgot-password ngoài MVP. |
| D-013 | Catalog price | Giá nằm ở `product_variants` | Trang list hiển thị giá thấp nhất dạng “Từ …”; chi tiết đổi giá theo SKU. |
| D-014 | Product specs | `products.specifications` JSONB; `product_variants.attributes` JSONB | Specs dùng chung; attributes dành cho RAM/SSD/màu và biến thể. |
| D-015 | Product images | Cloudinary; JPG/JPEG/PNG/WebP; tối đa 5MB và 5 ảnh/sản phẩm | Tối đa một ảnh chính; không xóa vật lý sản phẩm/SKU đã có lịch sử đơn. |
| D-016 | Cart | Mỗi Customer có một cart | Một SKU một dòng; giá được tải lại từ DB; cart clear chỉ khi checkout transaction commit. |
| D-017 | Checkout total | `total = subtotal - discount_amount + shipping_fee` | Lưu snapshot địa chỉ, SKU/attributes và đơn giá; Decimal VND, không dùng float. |
| D-018 | Shipping fee | Mặc định 30.000 VND; Admin thay đổi bằng `system_settings` | Phí ship lưu snapshot trong Order; không dùng coupon để giảm phí ship; không hoàn phí ship. |
| D-019 | Inventory | `available = stock_quantity - reserved_quantity` | Reserve ở checkout; release khi hủy hợp lệ/hàng đã RETURNED; consume khi DELIVERED; transaction + row lock/conditional update + idempotency. |
| D-020 | Coupon | Tối đa một mã/đơn | PERCENTAGE/FIXED_AMOUNT; minimum order/max cap; không giảm phí ship. |
| D-021 | Promotion usage | RESERVED → APPLIED hoặc RELEASED | Reserve lúc tạo Order; release khi hủy; apply khi Order DELIVERED và có Payment SUCCESS. Đếm RESERVED+APPLIED trong transaction. |
| D-022 | COD | Tạo Payment COD/INTERNAL/PENDING tại Checkout | Admin chỉ xác nhận thu đủ tiền sau Shipment DELIVERED; trạng thái payment độc lập shipping. |
| D-023 | MoMo | Mock trước, MoMo Sandbox sau | Payment retry tạo attempt mới; Backend verify IPN signature/order/amount/request; tối đa một Payment SUCCESS/Order. |
| D-024 | Payment deadline | MoMo chưa thanh toán: 15 phút từ `orders.created_at` | Hết hạn: cancel order + release stock/promotion nếu chưa handed off. |
| D-025 | Admin deadline | 24 giờ từ `orders.created_at` cho mọi phương thức | COD chưa được Admin xác nhận: hủy; MoMo đã SUCCESS nhưng Admin chưa xác nhận: hủy + refund. Scheduled Job chạy mỗi phút. |
| D-026 | Order lifecycle | PENDING → CONFIRMED → PROCESSING → DELIVERED; CANCELLED là trạng thái cuối | Customer chỉ hủy PENDING; Admin hủy CONFIRMED/PROCESSING trước khi handed off hoặc sau khi tất cả hàng returned. |
| D-027 | Shipment | Order 1:N Shipment attempts, tối đa 3 | Lần tiếp theo chỉ sau khi lần trước RETURNED; Admin cập nhật Mock Shipping. |
| D-028 | Shipment failure | DELIVERY_FAILED → RETURNING → RETURNED | Chỉ giải phóng reservation khi xác nhận hàng về cửa hàng; retry phải kiểm tra và re-reserve tồn. |
| D-029 | Refund | Payment 1:N Refund attempts | Retry chỉ sau khi lần trước FAILED đã xác minh; không retry khi PENDING/không rõ; at most one SUCCESS full refund/payment; tổng hoàn không vượt product net. |
| D-030 | Late MoMo IPN | Order CANCELLED không được mở lại | Nếu IPN hợp lệ báo thu tiền sau hủy, tạo refund attempt idempotently. |
| D-031 | Cancel after confirm | Nếu chưa bàn giao vận chuyển, Admin có thể hủy | Nếu đã bàn giao, chờ hàng RETURNED rồi mới hủy và release stock. |
| D-032 | Revenue | Báo cáo theo tháng `orders.delivered_at` | Chỉ DELIVERED và có Payment SUCCESS; revenue = subtotal - discount_amount; exclude shipping fee. |
| D-033 | Out of scope | Wishlist, reviews/ratings, returns sau giao, online warranty, real carrier, Email/SMS/Push, forgot password OTP/email | Warranty duration chỉ hiển thị; không có online RMA workflow. |
| D-034 | Scheduled jobs | Expiry/reconciliation job mỗi phút | Idempotent; khóa/conditional transition; ghi OrderStatusHistory và AuditLog. |
| D-035 | UI scope | 15 màn hình; wireframe/Figma để cuối | Các chỉnh sửa UI đã xác định nhưng chưa vẽ/triển khai. |

## Canonical time fields
- `orders.payment_deadline_at`: nullable; chỉ MOMO; `created_at + 15 minutes`.
- `orders.admin_confirmation_deadline_at`: mọi Order; `created_at + 24 hours`.
- `payments.expires_at`: hạn của riêng payment-provider attempt nếu có; không thay thế Order payment deadline.
- `orders.delivered_at`: set exactly once khi Order chuyển DELIVERED; dùng báo cáo.

## Important technical invariants
- Unique email/normalized phone; unique SKU; unique Order number.
- `reserved_quantity <= stock_quantity`; không âm tồn kho hoặc reservation.
- Một Payment SUCCESS/Order (partial unique index).
- Một Refund SUCCESS/Payment trong chính sách MVP hoàn toàn bộ product-net (partial unique index); nhiều lần FAILED/PENDING được lưu riêng.
- Shipment attempts unique theo `(order_id, attempt_number)`; `attempt_number` trong 1..3.
- Inventory ledger có `idempotency_key` unique.
- `total_amount = subtotal - discount_amount + shipping_fee`; `discount_amount <= subtotal`.
- Sum refund SUCCESS được enforce ở service transaction vì không thể biểu diễn an toàn bằng CHECK row-level.

## UI fixes identified (not executed)
Bỏ rating/review, wishlist heart, giá cũ/nhãn giảm % không được hỗ trợ, miễn phí vận chuyển (phí ship mặc định là 30.000đ), hỗ trợ 24/7 chưa có; bỏ “đổi trả 7 ngày”; bỏ “Mua ngay” trong MVP; address chỉ Province/Ward/Address detail; dashboard không dùng số giả; ngừng kinh doanh thay vì xóa vật lý; bổ sung inventory reservation, shipment attempts, COD cash confirmation và shipping-fee settings. Wireframe/Figma vẫn deferred.
| D-036 | Order address amendment | Customer chỉ tự cập nhật snapshot địa chỉ của Order khi PENDING | Sau CONFIRMED, Customer không tự sửa; thay đổi hợp lệ ghi AuditLog qua PATCH `/me/orders/{orderId}/shipping-address`. |
