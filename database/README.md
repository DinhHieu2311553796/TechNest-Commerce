# Database

Cơ sở dữ liệu sử dụng PostgreSQL 18 và Prisma ORM 7. Schema canonical nằm ở `../backend/prisma/schema.prisma`, gồm 21 model và các enum nghiệp vụ. Các CHECK constraint và partial unique index bổ sung nằm ở `../backend/prisma/migration_constraints.sql`.

Quy tắc quan trọng:
- Tồn khả dụng = `stock_quantity - reserved_quantity`.
- Giá bán nằm ở SKU (`product_variants.price`), không nằm ở Product.
- Tổng đơn = subtotal - discount_amount + shipping_fee.
- Phí ship mặc định 30.000 VND; đơn hàng lưu snapshot phí tại thời điểm tạo.
- MoMo chưa thanh toán hết hạn sau 15 phút; thời hạn Admin xác nhận là 24 giờ.
- Doanh thu tính theo `orders.delivered_at`, chỉ đơn DELIVERED có Payment SUCCESS; không gồm phí ship.
- Không xóa vật lý Product/SKU đã có lịch sử giao dịch.

Không chạy SQL constraints lặp lại nhiều lần vì các tên constraint/index đã được cố định và sẽ báo lỗi nếu tồn tại.
