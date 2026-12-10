# Life Manager API

Backend quản lý **tài chính cá nhân** và **thời biểu**, viết bằng JavaScript (Node.js + Fastify + Prisma + PostgreSQL).
Toàn bộ nghiệp vụ nằm ở đây; web, Android (Capacitor) và desktop (PWA/Electron) chỉ làm giao diện và gọi API.

## Chạy lần đầu

Yêu cầu: Node.js 20+, Docker (để chạy PostgreSQL).

```bash
npm install
cp .env.example .env          # rồi đổi JWT_SECRET thành chuỗi ngẫu nhiên dài
npm run db:up                 # bật PostgreSQL bằng docker compose
npm run db:generate           # sinh Prisma Client
npx prisma migrate deploy     # tạo bảng theo migration
npm run db:seed               # (tùy chọn) danh mục chuẩn + tài khoản admin
npm run dev                   # http://localhost:3000
```

Kiểm tra:

```bash
curl http://localhost:3000/health        # {"ok":true} — tiến trình còn sống
curl http://localhost:3000/health/ready  # {"ok":true,"db":"up"} — DB truy cập được
```

Tài liệu API:

- Swagger UI: <http://localhost:3000/docs>
- OpenAPI JSON: <http://localhost:3000/openapi.json>

Tắt tài liệu ở production bằng `API_DOCS_ENABLED=false`.

Nếu đã có sẵn PostgreSQL, sửa `DATABASE_URL` trong `.env` và bỏ qua bước `db:up`.

### Smoke test

Sau khi server đã chạy và migrate xong:

```bash
npm run smoke
```

Script tự đăng ký một tài khoản tạm, kiểm tra health/readiness, xác thực, ví, giao dịch, ngân sách, tiết kiệm, nợ, sự kiện, hóa đơn định kỳ, `/sync/push`, `/sync/pull`, chống xung đột và tombstone, rồi xóa tài khoản. Có thể trỏ sang server khác:

```bash
SMOKE_BASE_URL=https://api.example.com npm run smoke
```

Trên PowerShell:

```powershell
$env:SMOKE_BASE_URL='https://api.example.com'; npm run smoke
```

Mặc định script tính tháng theo `Asia/Ho_Chi_Minh`; đổi bằng `SMOKE_TIME_ZONE` nếu `TZ_OFFSET_MINUTES` của server khác.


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

Tất cả route (trừ `/health`, `/health/ready` và `/auth/*`) cần header `Authorization: Bearer <accessToken>`.

| Nhóm | Route | Mô tả |
|---|---|---|
| Auth | `POST /auth/register` | Đăng ký (tự tạo ví "Tiền mặt" và danh mục mặc định) |
| | `POST /auth/login` | Đăng nhập, trả `accessToken` + `refreshToken` |
| | `POST /auth/refresh` | Đổi `refreshToken` lấy cặp token mới (xoay vòng) |
| | `POST /auth/logout` | Hủy `refreshToken` |
| | `GET /auth/me` | Thông tin người dùng |
| Tổng quan | `GET /dashboard?month=&upcomingDays=&recent=` | Một request trả đủ dữ liệu cho màn hình Home |
| Cài đặt | `GET/PATCH /settings` | Tiền tệ, múi giờ, giao diện, bật/tắt thông báo |
| Tải ảnh | `POST /uploads?kind=avatar\|receipt` | Body nhị phân `image/*`, trả URL ảnh |
| | `GET/DELETE /uploads/:id` | Xem ảnh (công khai) / xóa ảnh của mình |
| Ví | `GET/POST /accounts`, `GET/PATCH/DELETE /accounts/:id` | Mỗi ví trả kèm `balance` (số dư hiện tại) |
| Danh mục | `GET/POST /categories`, `PATCH/DELETE /categories/:id` | `?type=INCOME\|EXPENSE` để lọc |
| Giao dịch | `GET/POST /transactions`, `GET/PATCH/DELETE /transactions/:id` | Lọc: `type, accountId, categoryId, from, to, page, limit` |
| | `GET /transactions/summary?from=&to=` | Tổng thu, tổng chi, chi tiết theo danh mục |
| Ngân sách | `GET /budgets?month=2026-11` | Hạn mức kèm `spent`, `remaining`, `percentUsed` |
| | `PUT /budgets` | Tạo hoặc ghi đè hạn mức `{categoryId, month, limitAmount}` |
| | `DELETE /budgets/:id` | |
| Lịch | `GET /events?from=&to=` | Các lần diễn ra trong khoảng (đã bung sự kiện lặp) |
| | `POST /events`, `GET/PATCH/DELETE /events/:id` | |
| Đồng bộ | `GET /sync/state` | Thông tin giao thức, giới hạn và danh sách entity |
| | `GET /sync/pull?cursor=&limit=&entities=` | Lấy thay đổi gia tăng (kể cả bản ghi đã xóa mềm) |
| | `GET /sync/reference` | Danh mục chuẩn, icon, tiền tệ để cache offline |
| | `POST /sync/push` | Chạy lại hàng đợi thao tác offline (idempotent) |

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

Lỗi luôn có dạng `{ "error": "MÃ_LỖI", "message": "..." }`; lỗi dữ liệu (400) có thêm `details`. Mọi response có header `x-request-id`, lỗi có thêm `requestId` để đối chiếu log.

### Quên mật khẩu qua email

Đặt `RESEND_API_KEY`, `EMAIL_FROM` và `APP_PUBLIC_URL` để API gửi email chứa link:

```text
${APP_PUBLIC_URL}/reset-password?token=<token>
```

Ở development (không cấu hình Resend), API trả thêm `resetToken` trong response để test nhanh. Ở production, token **không** được trả ra và chỉ gửi qua email.

### Bảo mật cơ bản

- Security headers: `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS khi `NODE_ENV=production`.
- Rate limit toàn cục mỗi IP (`RATE_LIMIT_MAX`, mặc định 300/phút); `/auth/*` có giới hạn riêng thấp hơn.
- Body limit 5MB cho JSON. Ảnh tải lên dùng endpoint riêng với giới hạn `UPLOAD_MAX_BYTES` (mặc định 2MB).

### Màn hình Home (`GET /dashboard`)

Trả trong một request:

- `summary`: tổng số dư, thu/chi tháng hiện tại, thu/chi hôm nay, tỷ lệ tiết kiệm, số thông báo chưa đọc.
- `accounts`: danh sách ví kèm số dư hiện tại.
- `budgets`: ngân sách tháng kèm `spent`, `remaining`, `percentUsed`, `status` (`NORMAL` / `WARNING` / `EXCEEDED`).
- `upcoming`: sự kiện `upcomingDays` ngày tới, hóa đơn đến hạn 30 ngày, khoản nợ quá hạn/sắp đến hạn.
- `savingsGoals`, `recentTransactions`, `notifications`.
- `settings`: tiền tệ, ngôn ngữ, giao diện để client hiển thị đúng.

Tham số: `month=YYYY-MM`, `upcomingDays=1..90` (mặc định 7), `recent=1..50` (mặc định 10).

### Cài đặt người dùng (`/settings`)

`GET /settings` tự tạo bản ghi mặc định ở lần đọc đầu tiên. `PATCH /settings` nhận một phần:

```json
{
  "language": "vi",
  "currency": "VND",
  "timeZone": "Asia/Ho_Chi_Minh",
  "weekStart": 1,
  "theme": "system",
  "defaultAccountId": "…",
  "notifyPush": true,
  "notifyEmail": false,
  "notifyBill": true,
  "notifyBudget": true,
  "notifyDebt": true,
  "monthlyStartDay": 1,
  "extra": { "homeLayout": ["balance", "budget"] }
}
```

`defaultAccountId` phải là ví đang tồn tại của chính người dùng. Cài đặt cũng nằm trong feed `/sync/pull` với entity `setting` và có thể cập nhật qua `/sync/push` (`PATCH /settings`).

### Tải ảnh lên (`/uploads`)

Ảnh gửi dạng **nhị phân thô**, không cần multipart. API kiểm tra magic bytes và chỉ nhận JPEG, PNG, WebP, GIF, AVIF (không nhận SVG để tránh XSS).

```bash
# Ảnh đại diện
curl -X POST "localhost:3000/uploads?kind=avatar" \
  -H "authorization: Bearer $TOKEN" \
  -H "content-type: image/jpeg" \
  --data-binary @avatar.jpg

# Ảnh hóa đơn
curl -X POST "localhost:3000/uploads?kind=receipt" \
  -H "authorization: Bearer $TOKEN" \
  -H "content-type: image/png" \
  --data-binary @hoadon.png
```

Kết quả:

```json
{
  "id": "…",
  "url": "/uploads/…",
  "absoluteUrl": "https://api.example.com/uploads/…",
  "mimeType": "image/jpeg",
  "size": 184320,
  "kind": "avatar",
  "createdAt": "2026-12-07T10:00:00.000Z"
}
```

Gán `avatarUrl` bằng `url` trả về qua `PATCH /auth/me/avatar` (dùng `absoluteUrl` nếu giao diện chạy ở origin khác API). Ảnh được lưu trong PostgreSQL (`bytea`) nên không mất khi Render/Docker khởi động lại; với ảnh lớn hoặc số lượng nhiều nên chuyển sang S3/R2 và chỉ lưu URL. Ảnh phục vụ công khai theo UUID khó đoán, có `ETag` và cache 1 năm.

### Test tự động & CI

```bash
npm test        # unit test (node:test), không cần DB
npm run smoke   # end-to-end, cần server + PostgreSQL đang chạy
```

Unit test kiểm tra tính toán ngày/tháng theo múi giờ, schema Zod, magic bytes của ảnh, cài đặt người dùng và tính hợp lệ của toàn bộ `$ref` trong OpenAPI.

Workflow `.github/workflows/ci.yml` (ở thư mục gốc repo) chạy:

1. `npm ci` + `prisma generate` + `prisma migrate deploy` trên PostgreSQL service.
2. `npm test`.
3. Khởi động API nền rồi chạy `npm run smoke`.
4. `docker build` để kiểm tra Dockerfile.


## Chạy offline trên thiết bị & đồng bộ

Backend này là nguồn dữ liệu chuẩn (source of truth). Để ứng dụng dùng được khi không có mạng, client (PWA/Android/desktop) giữ một cơ sở dữ liệu cục bộ và một **hàng đợi thao tác (outbox)**:

- Đọc/ghi bình thường trên DB cục bộ khi offline.
- Khi có mạng: đẩy outbox lên `POST /sync/push`, rồi kéo thay đổi mới về bằng `GET /sync/pull`.
- Server xóa mềm mọi bản ghi nghiệp vụ, nên pull luôn trả được “bia mộ” (tombstone) cho client xóa dữ liệu cục bộ.

### 1. Đồng bộ lần đầu (bootstrap)

```bash
GET /sync/state          # kiểm tra protocolVersion, giới hạn, danh sách entity
GET /sync/reference      # cache danh mục chuẩn / icon / tiền tệ
GET /sync/pull?limit=200 # không truyền cursor = lấy từ đầu
```

Lặp `GET /sync/pull` với `cursor` của trang trước cho đến khi `hasMore = false`, rồi lưu `nextCursor` vào DB cục bộ.

### 2. Pull gia tăng

```http
GET /sync/pull?cursor=<nextCursor>&limit=200&entities=account,transaction,event
```

```json
{
  "changes": [
    {
      "entity": "transaction",
      "id": "…",
      "updatedAt": "2026-12-02T10:00:00.000Z",
      "deletedAt": null,
      "data": { "id": "…", "amount": 45000, "…": "…" }
    }
  ],
  "nextCursor": "eyJ2IjoxLCJ0Ijoi…",
  "hasMore": false,
  "serverTime": "2026-12-02T10:00:01.000Z"
}
```

- `entity` gồm: `profile`, `setting`, `account`, `category`, `transaction`, `transfer`, `budget`, `savingsGoal`, `eventGroup`, `recurrenceRule`, `event`, `recurringBill`, `debt`, `debtPayment`.
- `deletedAt != null` → xóa bản ghi tương ứng ở local.
- Pull là **at-least-once**: luôn upsert theo `(entity, id)`, không giả định mỗi bản ghi chỉ xuất hiện một lần.
- `nextCursor` là opaque string; client không tự tạo.
- Nếu dùng `entities=...`, hãy dùng **cùng một tập entity** cho mọi lần pull gia tăng (cursor dùng chung một mốc thời gian). Muốn đổi tập entity, bỏ cursor để pull lại từ đầu. Cách đơn giản nhất là không truyền `entities` để đồng bộ toàn bộ.

### 3. Push hàng đợi offline

```http
POST /sync/push
{
  "deviceId": "may-tinh-ba",
  "operations": [
    {
      "clientMutationId": "8f14e45f-ea2b-4c3e-9a1e-0d1f2a3b4c5d",
      "method": "POST",
      "path": "/transactions",
      "body": {
        "id": "2f1c…",
        "accountId": "…",
        "type": "EXPENSE",
        "amount": 45000,
        "occurredAt": "2026-12-02T09:30:00+07:00"
      }
    },
    {
      "clientMutationId": "…",
      "method": "PATCH",
      "path": "/budgets/…",
      "ifUnmodifiedSince": "2026-12-02T08:00:00.000Z",
      "body": { "limitAmount": 3000000 }
    }
  ]
}
```

- `clientMutationId` do client sinh và **giữ nguyên khi retry**. Kết quả 2xx được server lưu lại, nên gửi lại cùng mã sẽ không chạy thao tác lần hai.
- Các endpoint tạo mới đều nhận `id` UUID do client sinh; retry trực tiếp (không qua `/sync/push`) cũng không tạo trùng.
- Các thao tác đặc biệt nhận thêm ID giao dịch để retry an toàn khi có ví: `POST /debts/:id/payments` (`id`), `POST /recurring-bills/:id/pay` (`transactionId`), `POST /savings-goals/:id/deposit|withdraw` (`transactionId`). Trường hợp không truyền ví, `/sync/push` vẫn bảo đảm idempotent nhờ `clientMutationId`.
- `DELETE` trả 404 vì bản ghi đã bị xóa trước đó được coi là thành công (204).
- Tối đa 100 thao tác mỗi lần push; nên chia nhỏ outbox.

### 4. Xử lý xung đột

Mặc định server áp dụng **last-write-wins**. Để phát hiện xung đột, client gửi kèm header `If-Unmodified-Since: <updatedAt>` (hoặc field `ifUnmodifiedSince` trong từng operation của `/sync/push`):

- Nếu server chưa đổi bản ghi → thao tác chạy bình thường.
- Nếu server đã có bản mới hơn → `409`:

```json
{
  "error": "SYNC_CONFLICT",
  "message": "Bản ghi đã được thay đổi ở thiết bị khác",
  "server": { "id": "…", "updatedAt": "…", "…": "…" }
}
```

Client nên pull lại bản ghi/feed, hợp nhất (hoặc cho người dùng chọn), rồi retry với `clientMutationId` mới và `ifUnmodifiedSince` mới.

### 5. Lưu ý triển khai

- `reminder`, `notification`, `activityLog` là dữ liệu do server sinh, không nằm trong feed pull. Client lấy chúng qua các route thường khi online.
- Bảng `dong_bo_thao_tac` lưu kết quả push và được scheduler dọn sau 30 ngày.
- Muốn chạy API ngay trên thiết bị (không cần Internet), dùng `docker compose up -d` + `npm start` với PostgreSQL cục bộ. Khi có mạng, client có thể đổi `baseUrl` sang server trung tâm và dùng đúng giao thức `/sync` ở trên. Việc hợp nhất hai **server** với nhau (server-to-server) chưa nằm trong phạm vi này; kiến trúc khuyến nghị là client offline-first.


## Quy ước thiết kế (offline & đồng bộ)

- **UUID do client sinh được**: mọi route tạo mới đều nhận `id` tùy chọn (kể cả `/reminders/event|bill|debt`). Gửi lại cùng `id` thì trả bản ghi đã có thay vì tạo trùng, nên hàng đợi offline có thể gửi lại thoải mái. (`/budgets` là upsert theo `categoryId + month`, tự nó đã idempotent; vẫn nhận `id` khi tạo mới.)
- **Xóa mềm** (`deletedAt`) ở các bảng dữ liệu người dùng. `GET /sync/pull` trả cả bản ghi đã xóa kể từ cursor, dùng cho đồng bộ gia tăng. `GET /transactions?updatedSince=<ISO time>` vẫn dùng được cho riêng giao dịch. Nhắc nhở/thông báo là dữ liệu do server sinh nên không có tombstone.
- **Push idempotent**: `POST /sync/push` nhận `clientMutationId`; kết quả 2xx được lưu để retry không chạy lại.
- **Xung đột**: gửi `If-Unmodified-Since` để nhận `409 SYNC_CONFLICT`; không gửi thì last-write-wins.
- **Số tiền** là số nguyên dương (đơn vị nhỏ nhất, VND không có phần lẻ); `type` (INCOME/EXPENSE) quyết định dấu. Không dùng số thực.
- **Múi giờ**: thời gian lưu và trả về dạng UTC (ISO 8601). Việc tính "đầu tháng" của ngân sách và thứ trong tuần của lịch lặp dựa trên `TZ_OFFSET_MINUTES` (mặc định 420 = UTC+7).
- **Lịch lặp** dùng chuẩn iCalendar RRULE, chỉ cho phép lặp theo ngày/tuần/tháng/năm.
- Mọi truy vấn đều lọc theo `userId` lấy từ token, người dùng không thể đọc dữ liệu của nhau.

## Triển khai

### Docker

`Dockerfile` là multi-stage: cài dependency + `prisma generate` ở stage build, stage runtime chỉ chứa `node_modules`, `prisma/`, `src/`. Healthcheck của image gọi `/health/ready` nên container chỉ được coi là khỏe khi PostgreSQL truy cập được.

Chạy API + PostgreSQL bằng compose:

```bash
cp .env.example .env            # đặt JWT_SECRET mạnh, CORS_ORIGIN thật
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.yml -f docker-compose.prod.yml logs -f api
curl http://localhost:3000/health/ready
```

Lệnh khởi động của container chạy `prisma migrate deploy` trước rồi mới `node src/server.js`. Nếu muốn tách migration khỏi lúc khởi động (khuyến nghị khi có nhiều replica), bỏ `command` trong `docker-compose.prod.yml` và chạy migrate như một bước release riêng:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml run --rm api npx prisma migrate deploy
```

Build/chạy thủ công không dùng compose:

```bash
docker build -t life-manager-api .
docker run --rm -p 3000:3000 --env-file .env -e "DATABASE_URL=postgresql://lifemanager:lifemanager@host.docker.internal:5432/lifemanager?schema=public" life-manager-api
```

### Vận hành

- **Bắt buộc** đặt `JWT_SECRET` mạnh, `NODE_ENV=production`, `CORS_ORIGIN` là danh sách origin thật của web/app (Capacitor Android gọi từ `https://localhost`), và chạy sau HTTPS.
- Đặt sau Nginx/Caddy thì đặt `TRUST_PROXY=1` (số hop) hoặc dải IP proxy để `request.ip` và rate limit đúng. Không bật nếu client kết nối trực tiếp.
- Scheduler dùng khóa trong bảng `khoa_tac_vu`: nhiều instance API dùng chung PostgreSQL vẫn chỉ một instance chạy tác vụ tự động. Nếu một instance chết khi đang giữ khóa, khóa tự hết hạn sau `SCHEDULER_LOCK_TTL_SECONDS` (mặc định 300 giây).
- `/health` chỉ kiểm tra tiến trình; dùng `/health/ready` cho load balancer/Docker/K8s vì route này kiểm tra cả DB.
- Quên mật khẩu: đặt `RESEND_API_KEY` + `EMAIL_FROM` + `APP_PUBLIC_URL` để gửi email thật. Nếu thiếu, production sẽ không gửi được mail (chỉ log cảnh báo).
- Giới hạn request: `RATE_LIMIT_MAX` (mặc định 300/phút/IP). Nếu API nằm sau proxy, đặt `TRUST_PROXY` đúng để rate limit dùng IP thật.
- Tải ảnh: `UPLOAD_MAX_BYTES` (mặc định 2MB, tối đa 10MB). Ảnh lưu trong PostgreSQL nên dung lượng DB tăng theo ảnh; với ảnh lớn/nhiều nên chuyển sang S3/R2.
- Tài liệu API: `/docs` và `/openapi.json`; đặt `API_DOCS_ENABLED=false` nếu không muốn công khai.
- Backup PostgreSQL định kỳ (`pg_dump`), vì đây là dữ liệu tài chính.


## Việc nên làm tiếp

1. Viết client offline-first thật (IndexedDB/SQLite + outbox) dùng `/sync/push` và `/sync/pull`.
2. Bảng `tasks` (việc cần làm) cho thời biểu.
3. Chuyển upload ảnh sang object storage (S3/R2/Supabase Storage) khi số lượng/lưu lượng tăng; thêm xử lý resize/thumbnail.
4. Push notification (FCM/APNs) và gửi email nhắc nhở ngoài email đặt lại mật khẩu.
5. Nếu cần chạy server trên từng thiết bị và hợp nhất server-to-server, bổ sung tiến trình đồng bộ hai chiều giữa các instance.


cd backend-API
$env:DATABASE_URL="postgresql://life_manager_db_30sj_user:btxYDp5Aogc3saASzDdyRlG4DErWjPVR@dpg-dcb6vc8u01pc73fe2f5g-a.singapore-postgres.render.com/life_manager_db_30sj"
$env:ADMIN_EMAIL="admin@huy.com"
$env:ADMIN_PASSWORD="huy.123!"
npm ci
npx prisma generate
node prisma/seed.js