# TechNest – Tình trạng triển khai mã nguồn

Cập nhật: 15-12-2026

Tài liệu này phân biệt code đã bổ sung với các bước chưa được kiểm chứng trên môi trường chạy thật. Không đánh dấu chức năng là nghiệm thu chỉ dựa trên sự hiện diện của file hoặc API.

## 1. Cơ sở đối chiếu

- Báo cáo khóa luận `2311553796_NguyenDinhHieu_23DTH2B_KLTN.pdf`.
- Baseline kỹ thuật trong `docs/03_TechNest_Technical_Framework_Implementation_Guide.docx`.
- 29 yêu cầu chức năng, OpenAPI contract và `docs/DECISION_REGISTER.md`.
- Prisma schema gồm 21 model.

## 2. Frontend đã bổ sung

- Catalog lấy dữ liệu từ API, có tìm kiếm, lọc danh mục/thương hiệu/khoảng giá, sắp xếp và phân trang.
- Trang chi tiết hỗ trợ chọn biến thể/SKU và hiển thị giá/tồn theo biến thể.
- Customer: đăng nhập/đăng ký, cart, checkout, hồ sơ, địa chỉ thêm/sửa/xóa, đổi mật khẩu, lịch sử đơn, chi tiết đơn, sửa snapshot địa chỉ khi PENDING, hủy đơn PENDING và xem trạng thái payment/refund/shipping.
- Checkout: lấy phí ship hiện tại từ cửa hàng; preview coupon; giữ idempotency key khi gửi lại checkout.
- Payment UI phân biệt MoMo Mock và Sandbox; Mock Payment hiển thị rõ không có tiền thật.
- Admin: dashboard, CRUD cơ bản sản phẩm/danh mục/thương hiệu/SKU, ảnh Cloudinary, điều chỉnh kho và lịch sử ledger, khách hàng, tạo/sửa/bật/tắt khuyến mãi, xem chi tiết đơn, shipment Mock, COD confirmation, payment/refund, report và shipping fee.

## 3. Backend đã bổ sung

- Module User profile/address/password và cập nhật snapshot địa chỉ đơn PENDING.
- Admin CRUD Product/Category/Brand/Variant; upload signature Cloudinary; ngừng kinh doanh thay vì xóa vật lý.
- Inventory adjustment với idempotency key, conditional update, ledger và kiểm soát không giảm tồn thấp hơn số lượng đang giữ.
- Promotion validation, mức tối thiểu, loại giảm phần trăm/cố định, mức giảm tối đa, lượt dùng toàn hệ thống/theo khách; reserve khi checkout, apply khi delivered và payment success, release khi hủy.
- Checkout COD và MOMO; snapshot OrderItems; shipping-fee snapshot; giữ stock trong transaction; clear cart khi transaction thành công; checkout idempotency.
- COD cash confirmation chỉ sau khi đơn DELIVERED.
- MoMo Mock và khung tạo payment Sandbox, xác minh chữ ký IPN, partner/access key, orderId, amount và requestId; late callback không mở lại Order CANCELLED. requestId được giới hạn theo chiều dài yêu cầu của MoMo.
- Shipment Mock với attempts tuần tự 1–3; DELIVERY_FAILED → RETURNING → RETURNED; giữ lại tồn cho lần giao tiếp theo.
- Refund attempts, cấm retry khi trạng thái trước PENDING/không rõ; hỗ trợ resolve kết quả refund Mock.
- Revenue report theo tháng giao thành công có Payment SUCCESS; không tính phí vận chuyển.
- Job quá hạn phân biệt: MoMo chưa thanh toán 15 phút; Admin confirmation 24 giờ cho mọi phương thức.
- Refresh-token rotation có conditional claim; mỗi protected request kiểm tra user đang ACTIVE. Cookie Refresh cấu hình SameSite qua `COOKIE_SAME_SITE`; chế độ `none` bắt buộc `COOKIE_SECURE=true`.
- Money helper chuyển đổi Decimal sang minor units bằng `BigInt` để tính tiền.

## 4. Database và migration

- Giữ 21 Prisma models.
- Thêm `checkout_idempotency_key` nullable cho Order cùng unique constraint theo user.
- Có migration khởi tạo schema và migration business constraints/partial indexes.
- Có `migration_lock.toml` cho PostgreSQL.
- Seed tạo Admin từ env, phí giao hàng mặc định 30.000 VND, danh mục/thương hiệu/sản phẩm demo và ledger tồn kho ban đầu.

## 5. Bảo vệ nghiệp vụ và các giới hạn quan trọng

- MoMo mặc định là `mock`; không thu tiền thật. Sandbox cần credentials và IPN URL public.
- Refund MoMo Sandbox chưa có API refund tự động/reconciliation hoàn chỉnh. Refund thật vẫn phải được đối soát; không đánh dấu thành công chỉ bằng thao tác Mock.
- Nếu MoMo báo thành công cho một attempt khác sau khi Order đã có payment SUCCESS, attempt thứ hai được ghi nhận FAILED kèm audit yêu cầu đối soát thủ công để không vi phạm unique-success-per-order. Không tự hoàn một phần vì chính sách hoàn tiền không bao gồm phí ship.
- Cloudinary cần cấu hình tài khoản; chưa có credentials trong gói. Upload từ trình duyệt hiện kiểm tra JPG/PNG/WebP và kích thước tối đa 5MB trước khi gửi.
- API contract trong `docs/openapi.yaml` vẫn cần tiếp tục đối chiếu chi tiết với toàn bộ đường dẫn thực tế; source giữ một số route alias tương thích với API cũ.

## 6. Chưa được kiểm chứng trong môi trường tạo gói

- `npm install` bị timeout; không xác nhận dependency installation.
- Chưa chạy TypeScript semantic typecheck hoặc `npm run build` có đầy đủ dependencies/generated Prisma client.
- Chưa chạy `prisma validate`, `prisma migrate deploy` hoặc seed trên PostgreSQL 18 thật.
- Chưa chạy integration/concurrency/security tests.
- `npm test` có unit test cho money helper; chưa tương đương 73 test case acceptance trong workbook.
- MoMo Sandbox, Cloudinary và public IPN chưa được cấu hình/xác minh.

## 7. Hướng dẫn kiểm thử

Theo `docs/TESTING_GUIDE.md`. Kiểm thử từ database sạch, bắt đầu với Customer register/login → browse/select SKU → cart → checkout COD/Mock MoMo → Admin confirm → Mock shipment → Delivered → COD collection → report. Sau đó thử promotion, customer account, cancel, stock concurrency, payment retries và refund Mock. Ghi lại request/response, ảnh lỗi và trạng thái DB cho từng case.
