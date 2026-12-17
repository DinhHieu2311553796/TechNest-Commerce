# TechNest – Hướng dẫn chạy thử và gửi kết quả

Ngày cập nhật: 15-12-2026

Tài liệu này hướng dẫn kiểm thử theo thứ tự để dễ xác định lỗi. Đây là kịch bản kiểm thử thủ công; việc có kịch bản không đồng nghĩa test đã pass.

## A. Khởi động môi trường

1. Dùng Node.js 24.x.
2. Tạo `backend/.env` và `frontend/.env` từ các file `.env.example`.
3. Đặt `MOMO_MODE=mock`; không điền thông tin MoMo thật khi chỉ kiểm thử nội bộ.
4. Khởi động DB và chạy lệnh từ thư mục gốc:

```powershell
docker compose up -d postgres
npm install
npm run db:validate
npm run db:generate
npm run db:deploy
npm run db:seed
npm run dev
```

5. Kiểm tra `http://localhost:4000/health` trả `status: healthy`, rồi mở `http://localhost:5173`.

Seed Admin lấy từ `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PHONE`, `ADMIN_PASSWORD` trong `backend/.env`. Đăng nhập bằng thông tin local này; không sử dụng mật khẩu ví dụ ở môi trường công khai.

## B. Kiểm thử Customer

| ID | Thao tác | Kết quả mong đợi |
|---|---|---|
| C-01 | Mở trang chủ và trang sản phẩm | Danh mục/sản phẩm lấy từ PostgreSQL; không dùng dashboard giả. |
| C-02 | Tìm theo tên, lọc danh mục/thương hiệu, khoảng giá và sắp xếp | Danh sách và phân trang thay đổi theo điều kiện. |
| C-03 | Mở chi tiết sản phẩm có nhiều SKU | Chọn được biến thể; giá và tồn khả dụng đổi theo SKU. |
| C-04 | Đăng ký tài khoản với email/phone mới | Tạo Customer; không trả password hash/token refresh. |
| C-05 | Đăng xuất rồi đăng nhập | Đăng nhập thành công; refresh cookie HttpOnly được backend quản lý. |
| C-06 | Thử email hoặc phone đã đăng ký | Backend từ chối và hiển thị thông báo phù hợp. |
| C-07 | Thêm SKU vào giỏ, đổi số lượng, xóa SKU | Giỏ hàng gắn với tài khoản; tổng tiền cập nhật. |
| C-08 | Thử thêm quantity lớn hơn tồn khả dụng | Backend từ chối; checkout vẫn phải kiểm tra tồn kho lần cuối. |
| C-09 | Tạo, sửa, đặt mặc định và xóa địa chỉ | Chỉ thao tác được địa chỉ của tài khoản hiện tại; duy trì một địa chỉ mặc định. |
| C-10 | Cập nhật hồ sơ và đổi mật khẩu | Lưu thành công; sau đổi mật khẩu cần đăng nhập lại. |
| C-11 | Tạo checkout COD bằng địa chỉ đã lưu | Tạo Order PENDING, Payment COD/INTERNAL/PENDING, giữ tồn kho, clear cart sau commit. |
| C-12 | Tạo checkout bằng địa chỉ tùy chỉnh | Snapshot người nhận/tỉnh/phường/địa chỉ được lưu trên Order. |
| C-13 | Preview coupon hợp lệ/không hợp lệ | Backend tính discount; không áp dụng coupon vào phí ship. |
| C-14 | Vào chi tiết đơn PENDING và sửa địa chỉ | Snapshot đổi được; đơn CONFIRMED trở đi bị từ chối. |
| C-15 | Hủy đơn COD PENDING | Order CANCELLED; tồn giữ được release; coupon RESERVED thành RELEASED. |
| C-16 | Mở lịch sử/chi tiết đơn | Hiển thị sản phẩm snapshot, địa chỉ, payment, status history và shipments. |

## C. Kiểm thử Mock Payment / MoMo Sandbox

### Mock Payment (không có giao dịch tiền thật)

1. Đăng nhập Customer, thêm hàng và checkout chọn MoMo.
2. Frontend tạo Order và Payment attempt MOCK riêng sau checkout.
3. Màn hình Mock Payment nêu rõ đây là giao dịch mô phỏng.
4. Chọn xác nhận thanh toán mô phỏng.
5. Kiểm tra Payment thành SUCCESS, nhưng Order vẫn PENDING chờ Admin xác nhận.
6. Admin xác nhận đơn trong hạn 24 giờ.

Kiểm tra các trường hợp: nhấn xác nhận hai lần; thử payment đã hết hạn; thử thanh toán cho order người dùng khác; thử lại bằng idempotency key cũ; thử thanh toán Order CANCELLED.

### MoMo Sandbox (chỉ khi được cấp thông tin Sandbox)

- Chuyển `MOMO_MODE=sandbox` và điền đầy đủ cấu hình trong `.env`.
- `MOMO_IPN_URL` phải public/reachable từ MoMo Sandbox; URL localhost không đủ cho callback từ bên ngoài.
- Xác minh chữ ký, partner/access key, requestId, orderId và amount.
- Thử IPN lặp, callback fail, callback success, callback trễ sau khi Order đã CANCELLED.
- Không dùng redirect của trình duyệt làm bằng chứng thanh toán; trạng thái chỉ được cập nhật từ IPN hợp lệ.

Tích hợp refund provider MoMo tự động chưa hoàn chỉnh trong source này; không đánh dấu refund MoMo là đã trả tiền chỉ từ giao diện.

## D. Kiểm thử Admin

| ID | Thao tác | Kết quả mong đợi |
|---|---|---|
| A-01 | Đăng nhập bằng Admin seed | Vào được `/admin`; Customer không có quyền. |
| A-02 | Tạo sản phẩm | Sản phẩm xuất hiện trong catalog sau khi có SKU ACTIVE. |
| A-03 | Sửa/ngừng/kích hoạt sản phẩm | Trạng thái thay đổi; không xóa vật lý lịch sử đơn. |
| A-04 | Tạo/sửa/ngừng danh mục và thương hiệu | Dữ liệu cập nhật ở trang Admin và catalog. |
| A-05 | Tạo và sửa SKU | SKU unique; price dương; stock không thấp hơn reserved. |
| A-06 | Điều chỉnh kho tăng/giảm | Tồn không âm/không thấp hơn reserved; ghi InventoryTransaction. |
| A-07 | Gửi lặp inventory idempotency key | Không ghi nhận điều chỉnh trùng; request khác payload bị từ chối. |
| A-08 | Tạo promotion phần trăm/cố định | Lưu giới hạn, khung thời gian, usage limit. |
| A-09 | Tạo đơn dùng promotion | PromotionUsage RESERVED; khi hủy RELEASED. |
| A-10 | Admin xác nhận Order | COD có thể xác nhận; MoMo phải có Payment SUCCESS; quá 24h không được xác nhận. |
| A-11 | Hủy đơn chưa bàn giao | Hủy đơn, release tồn và coupon; nếu đã paid tạo Refund PENDING. |
| A-12 | Tạo shipment attempt | Chỉ đơn CONFIRMED/PROCESSING; tối đa 3 lần. |
| A-13 | Chuyển shipment PREPARING → PICKED_UP → IN_TRANSIT → DELIVERED | Order DELIVERED; xuất kho từ reserved và tạo ledger SALE. |
| A-14 | Giao thất bại → RETURNING → RETURNED | Release tồn; có thể tạo attempt tiếp theo nếu còn lượt và tồn đủ. |
| A-15 | COD delivered | Admin xác nhận thu đúng tổng tiền; Payment chuyển SUCCESS. |
| A-16 | Xem payments/refunds/report | Dữ liệu lấy từ DB; doanh thu chỉ tính Order DELIVERED có Payment SUCCESS, không tính phí ship. |
| A-17 | Refund Mock pending | Có thể mô phỏng SUCCESS/FAILED; không áp dụng cho provider MoMo. |
| A-18 | Retry refund FAILED | Sinh attempt mới; không retry khi còn PENDING hoặc SUCCESS. |
| A-19 | Cập nhật shipping fee | Đơn mới dùng phí mới; đơn cũ giữ snapshot phí. |

## E. Kiểm thử bảo mật và dữ liệu

- Customer gọi API `/admin/*` phải nhận 403.
- Customer A không được đọc/sửa cart, address hoặc order của Customer B.
- Tài khoản LOCKED không được gọi API yêu cầu xác thực.
- Không có password, refresh token thô, JWT secret, MoMo secret hoặc Cloudinary secret trong response/log/audit.
- Giá/stock/coupon/order total phải do backend xác thực; không tin giá do Frontend gửi lên.
- Gửi hai checkout đồng thời cho một SKU còn 1 sản phẩm: chỉ một checkout được reserve thành công; không có reserved âm/vượt stock.
- Chạy job expiry nhiều lần: không release tồn hoặc tạo Refund trùng.

## F. Unit tests hiện có

```powershell
npm test
```

Hiện source có unit test cho helper tiền tệ. Các test tích hợp PostgreSQL, MoMo Sandbox, Cloudinary, concurrency và toàn bộ workbook 73 test case vẫn cần chạy riêng.

## G. Cách gửi lỗi để sửa

Khi gặp lỗi, gửi lại:

1. Mã test (ví dụ C-11 hoặc A-13).
2. Bước vừa thực hiện và dữ liệu đã dùng (che email/số điện thoại thật, token, secret).
3. Kết quả mong đợi và kết quả thực tế.
4. Ảnh chụp màn hình lỗi.
5. Nội dung lỗi trong terminal Frontend/Backend và HTTP status/response body (xóa token/secret trước khi gửi).

Không gửi file `.env` hoặc mật khẩu Admin; chỉ gửi nội dung `.env.example` nếu cần đối chiếu tên biến.
