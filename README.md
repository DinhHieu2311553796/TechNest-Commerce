# TechNest – Website bán hàng Node.js và React.js

TechNest là website bán thiết bị công nghệ, điện tử và phụ kiện. Source được chia rõ `frontend/`, `backend/` và PostgreSQL; backend tổ chức theo Modular Monolith và các module nghiệp vụ. Tài liệu thiết kế trong `docs/` là chuẩn đối chiếu khi phát triển.

## 1. Công nghệ

- Frontend: React 19, TypeScript, Vite 8, Tailwind CSS 4, React Router, Axios.
- Backend: Node.js 24, Express 5, TypeScript, Zod, JWT, Argon2id.
- Database: PostgreSQL 18, Prisma ORM 7 và PostgreSQL driver adapter.
- Media: Cloudinary (cần thông tin cấu hình riêng).
- Payment: COD, MoMo Mock cho kiểm thử; MoMo Sandbox chỉ hoạt động khi được cấu hình đầy đủ.
- Shipping: Mock Shipping, tối đa 3 lần giao theo quy tắc trạng thái.

## 2. Cấu trúc dự án

```text
TechNest_Project/
├── frontend/                     # React SPA – giao diện Customer và Admin
│   └── src/
│       ├── components/
│       ├── pages/
│       ├── services/              # API client
│       ├── data/                  # dữ liệu dự phòng/UI tĩnh nếu có
│       └── styles/
├── backend/                      # Express REST API
│   ├── prisma/
│   │   ├── migrations/            # migration có phiên bản
│   │   ├── schema.prisma
│   │   ├── seed.ts
│   │   └── migration_constraints.sql
│   └── src/
│       ├── config/
│       ├── controllers/
│       ├── middlewares/
│       ├── routes/
│       ├── services/
│       └── utils/
├── database/                     # tài liệu cơ sở dữ liệu
├── docs/                         # BRD, FRS, OpenAPI, quyết định, kiểm thử
├── docker-compose.yml
└── README.md
```

## 3. Yêu cầu môi trường

- Node.js 24.x (theo `.nvmrc`).
- npm tương thích với Node 24.
- Docker Desktop hoặc PostgreSQL 18 cài cục bộ.
- Trình duyệt hiện đại.

Trên Windows, mở PowerShell tại thư mục gốc dự án. Kiểm tra phiên bản:

```powershell
node -v
npm -v
```

## 4. Cài đặt và chạy lần đầu

### Bước 1 – Tạo file môi trường

```powershell
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

Mở `backend/.env`, thay hai secret JWT bằng chuỗi ngẫu nhiên riêng dài ít nhất 32 ký tự; đổi `ADMIN_PASSWORD`. Không chia sẻ hoặc commit file `.env`. `COOKIE_SAME_SITE=lax` phù hợp cấu hình local cùng site; chỉ dùng `none` khi chạy HTTPS và đặt `COOKIE_SECURE=true`. `MOMO_MODE=mock` là chế độ mặc định cho kiểm thử, không thu tiền thật.

### Bước 2 – Khởi động PostgreSQL 18

```powershell
docker compose up -d postgres
docker compose ps
```

PostgreSQL mặc định dùng database `technest`, user `technest`, port `5432`. Thông tin local này chỉ dành cho môi trường phát triển; thay đổi cả `docker-compose.yml` và `DATABASE_URL` khi dùng thông tin khác.

### Bước 3 – Cài dependencies

```powershell
npm install
```

### Bước 4 – Kiểm tra schema và sinh Prisma Client

```powershell
npm run db:validate
npm run db:generate
```

### Bước 5 – Áp dụng migrations và seed dữ liệu

Với database phát triển mới:

```powershell
npm run db:deploy
npm run db:seed
```

Hai migration được commit trong `backend/prisma/migrations/`: migration khởi tạo 21 bảng và migration business constraints/index. `db:deploy` áp dụng các migration đã có; không chạy `migration_constraints.sql` thủ công lần nữa vì nội dung của nó đã được chuyển vào migration versioned.

Nếu đang chủ động chỉnh schema trong môi trường phát triển, dùng `npm run db:migrate` để tạo migration mới. Không dùng `migrate dev` thay cho `migrate deploy` trên database triển khai/chia sẻ.

### Bước 6 – Chạy ứng dụng

```powershell
npm run dev
```

- Frontend: http://localhost:5173
- Backend health: http://localhost:4000/health
- API base: http://localhost:4000/api/v1
- OpenAPI: `docs/openapi.yaml`

Build và kiểm thử:

```powershell
npm run build
npm test
```

## 5. Chức năng đã có trong source

### Customer

- Đăng ký, đăng nhập, refresh phiên, đăng xuất và đổi mật khẩu.
- Tìm kiếm, lọc danh mục/thương hiệu/giá, sắp xếp và phân trang sản phẩm.
- Xem chi tiết sản phẩm, chọn SKU/thuộc tính biến thể.
- Giỏ hàng theo tài khoản; cập nhật số lượng và xóa sản phẩm.
- Quản lý hồ sơ và địa chỉ; checkout COD hoặc MoMo Mock/Sandbox theo cấu hình.
- Xem lịch sử/chi tiết đơn, lịch sử trạng thái, thông tin thanh toán/hoàn tiền/vận chuyển; hủy đơn PENDING; sửa địa chỉ snapshot khi đơn còn PENDING.

### Admin

- Dashboard dữ liệu thật từ database.
- Tạo/cập nhật/ngừng kinh doanh sản phẩm; quản lý SKU, danh mục, thương hiệu và ảnh sản phẩm.
- Điều chỉnh tồn kho có ghi ledger và idempotency.
- Tra cứu/khóa/mở khóa khách hàng.
- Quản lý mã giảm giá.
- Xác nhận/hủy đơn; quản lý lần giao Mock và trạng thái giao hàng.
- Tra cứu payment/refund; retry refund sau khi trạng thái trước được xác minh FAILED; mô phỏng kết quả refund Mock.
- Xác nhận tiền COD sau khi đơn đã DELIVERED.
- Báo cáo doanh thu theo tháng và cấu hình phí vận chuyển.

### Backend/system

- 21 Prisma models; migrations có phiên bản; SQL constraints và partial indexes.
- Reservation/consume/release tồn kho và inventory ledger.
- Promotion usage: RESERVED, APPLIED, RELEASED.
- Hai deadline riêng: MoMo chưa thanh toán 15 phút; Admin xác nhận 24 giờ.
- Xử lý đơn hết hạn định kỳ mỗi phút.
- Decimal money helper; refresh-token rotation và kiểm tra trạng thái tài khoản bị khóa.

## 6. Cấu hình dịch vụ ngoài

### MoMo

- Mặc định `MOMO_MODE=mock`. Thanh toán Mock chỉ để kiểm thử luồng đơn; không phải thanh toán MoMo thật.
- Muốn thử MoMo Sandbox, đặt `MOMO_MODE=sandbox` và điền `MOMO_PARTNER_CODE`, `MOMO_ACCESS_KEY`, `MOMO_SECRET_KEY`, `MOMO_ENDPOINT`, `MOMO_REDIRECT_URL`, `MOMO_IPN_URL` bằng thông tin Sandbox của bạn.
- IPN URL phải truy cập được từ hạ tầng MoMo Sandbox. `localhost` thường không nhận được callback từ bên ngoài; cần môi trường tunnel/development public hoặc máy chủ test phù hợp.
- Không dùng thông tin production hoặc giao dịch tiền thật trong bài kiểm thử.

### Cloudinary

Điền `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` và `CLOUDINARY_API_SECRET` trong `backend/.env`. Khi chưa có thông tin này, luồng upload ảnh thật sẽ không hoạt động. Website vẫn có thể kiểm thử các chức năng còn lại.

### Refund

Refund Mock có thể đổi kết quả để kiểm thử. Refund MoMo Sandbox thật hiện chưa có luồng gọi/đối soát hoàn tiền tự động hoàn chỉnh; các refund MoMo tạo ra ở trạng thái PENDING và cần xử lý/đối soát với nhà cung cấp trước khi xác nhận. Không xem bản ghi PENDING là tiền đã hoàn.

## 7. Kiểm thử

Đọc `docs/TESTING_GUIDE.md` để làm theo các kịch bản Customer/Admin. `npm test` chạy các unit test hiện có. Bộ 73 test case trong workbook thiết kế chưa được đánh dấu hoàn thành chỉ vì source đã có thêm code; cần chạy từng kịch bản trên PostgreSQL và ghi kết quả.

## 8. Giới hạn cần biết trước khi nghiệm thu

- Source trong gói này chưa được xác nhận build/test trên máy bạn hoặc PostgreSQL 18 thực tế. Cần chạy các bước cài đặt và kiểm thử ở trên.
- Môi trường tạo gói hiện không cài dependencies thành công do quá trình cài đặt bị timeout; vì vậy không tuyên bố `npm run build`, migration hoặc integration tests đã pass.
- MoMo Sandbox yêu cầu credentials và IPN URL truy cập được từ bên ngoài.
- Cloudinary yêu cầu thông tin tài khoản riêng.
- Refund provider thật chưa tự động hóa; chỉ có luồng Mock và bản ghi chờ đối soát.
- Danh mục public hiện tải và sắp xếp tập kết quả ở backend trước khi cắt trang. Phù hợp bộ dữ liệu đồ án nhỏ; cần tối ưu query/aggregation trước khi dùng catalog lớn.

Không đưa secrets, dữ liệu khách hàng thật hoặc thông tin thanh toán cá nhân vào bản ZIP dùng để chia sẻ/kiểm thử.
