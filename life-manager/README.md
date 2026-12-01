# Life Manager API

Backend quản lý **tài chính cá nhân** và **thời biểu**, viết bằng JavaScript (Node.js + Fastify + Prisma + PostgreSQL).
Toàn bộ nghiệp vụ nằm ở đây; web, Android (Capacitor) và desktop (PWA/Electron) chỉ làm giao diện và gọi API.

## Chạy lần đầu

Yêu cầu: Node.js 20+, Docker (để chạy PostgreSQL).

```bash
npm install
cp .env.example .env          # rồi đổi JWT_SECRET thành chuỗi ngẫu nhiên dài
npm run db:up                 # bật PostgreSQL bằng docker compose
npx prisma migrate dev --name init   # tạo bảng và sinh Prisma Client
npm run dev                   # http://localhost:3000
```

Kiểm tra: `curl http://localhost:3000/health` → `{"ok":true}`.

Nếu đã có sẵn PostgreSQL, sửa `DATABASE_URL` trong `.env` và bỏ qua bước `db:up`.

## Cấu trúc

```
prisma/schema.prisma            các bảng
src/
  app.js                        khởi tạo Fastify, đăng ký route, xử lý lỗi chung
  server.js                     điểm vào
  config.js, db.js, errors.js
  plugins/auth.js               JWT
  lib/                          hàm dùng chung (ngày giờ, kiểm tra quyền sở hữu)
  modules/<tên>/
    <tên>.routes.js             nhận request + kiểm tra dữ liệu bằng Zod
    <tên>.service.js            nghiệp vụ (viết một lần ở đây) + truy cập DB
```

Thêm tính năng mới: tạo thư mục trong `modules/`, rồi đăng ký trong `src/app.js`.

## API

Tất cả route (trừ `/health` và `/auth/*`) cần header `Authorization: Bearer <accessToken>`.

| Nhóm | Route | Mô tả |
|---|---|---|
| Auth | `POST /auth/register` | Đăng ký (tự tạo ví "Tiền mặt" và danh mục mặc định) |
| | `POST /auth/login` | Đăng nhập, trả `accessToken` + `refreshToken` |
| | `POST /auth/refresh` | Đổi `refreshToken` lấy cặp token mới (xoay vòng) |
| | `POST /auth/logout` | Hủy `refreshToken` |
| | `GET /auth/me` | Thông tin người dùng |
| Ví | `GET/POST /accounts`, `GET/PATCH/DELETE /accounts/:id` | Mỗi ví trả kèm `balance` (số dư hiện tại) |
| Danh mục | `GET/POST /categories`, `PATCH/DELETE /categories/:id` | `?type=INCOME\|EXPENSE` để lọc |
| Giao dịch | `GET/POST /transactions`, `GET/PATCH/DELETE /transactions/:id` | Lọc: `type, accountId, categoryId, from, to, page, limit` |
| | `GET /transactions/summary?from=&to=` | Tổng thu, tổng chi, chi tiết theo danh mục |
| Ngân sách | `GET /budgets?month=2026-11` | Hạn mức kèm `spent`, `remaining`, `percentUsed` |
| | `PUT /budgets` | Tạo hoặc ghi đè hạn mức `{categoryId, month, limitAmount}` |
| | `DELETE /budgets/:id` | |
| Lịch | `GET /events?from=&to=` | Các lần diễn ra trong khoảng (đã bung sự kiện lặp) |
| | `POST /events`, `GET/PATCH/DELETE /events/:id` | |

Ví dụ nhanh:

```bash
# Đăng ký
curl -X POST localhost:3000/auth/register -H 'content-type: application/json' \
  -d '{"email":"toi@example.com","password":"matkhau-dai-8-ky-tu","name":"Tôi"}'

# Thêm một khoản chi (lấy accountId từ GET /accounts)
curl -X POST localhost:3000/transactions -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' \
  -d '{"accountId":"<uuid>","type":"EXPENSE","amount":45000,"note":"Cà phê"}'

# Sự kiện lặp thứ Hai và thứ Tư hằng tuần
curl -X POST localhost:3000/events -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' \
  -d '{"title":"Chạy bộ","startAt":"2026-11-23T05:00:00+07:00","endAt":"2026-11-23T06:00:00+07:00","rrule":"FREQ=WEEKLY;BYDAY=MO,WE"}'
```

Lỗi luôn có dạng `{ "error": "MÃ_LỖI", "message": "..." }`; lỗi dữ liệu (400) có thêm `details`.

## Quy ước thiết kế (để sau này thêm offline và đồng bộ không phải đập đi làm lại)

- **UUID do client sinh được**: các route tạo mới nhận `id` tùy chọn. Gửi lại cùng `id` thì trả bản ghi đã có thay vì tạo trùng, nên hàng đợi offline có thể gửi lại thoải mái.
- **Xóa mềm** (`deletedAt`) ở mọi bảng. `GET /transactions?updatedSince=<ISO time>` trả cả bản ghi đã xóa kể từ mốc đó, dùng cho đồng bộ gia tăng.
- **Số tiền** là số nguyên dương (đơn vị nhỏ nhất, VND không có phần lẻ); `type` (INCOME/EXPENSE) quyết định dấu. Không dùng số thực.
- **Múi giờ**: thời gian lưu và trả về dạng UTC (ISO 8601). Việc tính "đầu tháng" của ngân sách và thứ trong tuần của lịch lặp dựa trên `TZ_OFFSET_MINUTES` (mặc định 420 = UTC+7).
- **Lịch lặp** dùng chuẩn iCalendar RRULE, chỉ cho phép lặp theo ngày/tuần/tháng/năm.
- Mọi truy vấn đều lọc theo `userId` lấy từ token, người dùng không thể đọc dữ liệu của nhau.

## Triển khai

- Đóng gói bằng Docker hoặc chạy trực tiếp `npm start` sau khi `npx prisma migrate deploy`.
- Bắt buộc đặt `JWT_SECRET` mạnh, `CORS_ORIGIN` là danh sách origin thật của web/app (Capacitor Android gọi từ `https://localhost`), và chạy sau HTTPS.
- Backup PostgreSQL định kỳ (`pg_dump`), vì đây là dữ liệu tài chính.

## Việc nên làm tiếp

1. Chuyển khoản giữa các ví (giao dịch loại TRANSFER).
2. Bảng `tasks` (việc cần làm) cho thời biểu.
3. Hàng đợi thao tác offline ở client, tận dụng `id` UUID và `updatedSince` đã có sẵn.
4. Viết test tự động với PostgreSQL thật (chưa có trong khung này).
