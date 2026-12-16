# Life Manager

Ứng dụng quản lý **tài chính cá nhân** và **thời biểu**: ví tiền, thu/chi, ngân sách, tiết kiệm, nợ, hóa đơn định kỳ, sự kiện/lịch, thông báo và ảnh hóa đơn.

- **Frontend:** React 18 + Vite + Tailwind CSS, PWA offline-first (IndexedDB + Service Worker).
- **Backend:** Node.js + Fastify + Prisma + PostgreSQL.
- **Hạ tầng local:** Docker Compose (PostgreSQL + API + Nginx phục vụ frontend).

---

## 1. Yêu cầu

- **Docker Desktop** (Windows/macOS) hoặc **Docker Engine + Docker Compose v2** (Linux).
- **Node.js 20+** nếu chạy frontend/backend trực tiếp trên máy (không bắt buộc khi chạy hoàn toàn bằng Docker).
- **Git** để clone source.
- Các cổng đang trống: `8080` (web), `3000` (API). PostgreSQL trong Docker Compose gốc không mở ra máy host.

Kiểm tra phiên bản:

```powershell
docker --version
docker compose version
node --version   # chỉ cần nếu chạy ngoài Docker
```

---

## 2. Khởi chạy nhanh toàn bộ hệ thống bằng Docker (khuyến nghị)

### Bước 1 — Clone source và vào thư mục dự án

```powershell
git clone https://github.com/HUY4356/life-manager.git
cd life-manager
```

### Bước 2 — Tạo các file cấu hình

**Windows PowerShell:**

```powershell
Copy-Item backend-API/.env.example backend-API/.env
Copy-Item .env.example .env
```

**macOS / Linux / Git Bash:**

```bash
cp backend-API/.env.example backend-API/.env
cp .env.example .env
```

Mở `backend-API/.env` và đổi `JWT_SECRET` thành chuỗi ngẫu nhiên dài. Có thể tạo bằng Node.js:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

> `backend-API/.env` là bắt buộc — Docker Compose đọc file này qua `env_file`. Nếu thiếu, lệnh `docker compose up` sẽ báo lỗi.
>
> Khi chạy bằng Docker Compose, `DATABASE_URL` được Compose tự ghép từ các biến `POSTGRES_*` trong `.env` ở thư mục gốc, nên giá trị mẫu trong `backend-API/.env` không ảnh hưởng. Nếu chạy backend trực tiếp trên máy (mục 4.2), hãy sửa `DATABASE_URL` trong `backend-API/.env` thành chuỗi kết nối PostgreSQL thật.
>
> Khi triển khai trên máy chủ công khai, đổi cả `POSTGRES_PASSWORD` trong `.env` ở thư mục gốc thành chuỗi ngẫu nhiên, an toàn cho URL (ví dụ chuỗi hex).

### Bước 3 — Build và khởi động

Từ thư mục gốc dự án:

```powershell
docker compose up -d --build
```

Lần đầu sẽ build image backend/frontend và khởi động PostgreSQL, có thể mất vài phút. Backend tự chạy `prisma migrate deploy` trước khi khởi động API.

Kiểm tra trạng thái:

```powershell
docker compose ps
```

Khi cả `db`, `backend-api`, `frontend` đều `healthy`/`running` là hệ thống đã sẵn sàng.

### Bước 4 — Mở ứng dụng

| Thành phần | Địa chỉ |
|---|---|
| Giao diện web | <http://localhost:8080> |
| API trực tiếp | <http://localhost:3000> |
| Swagger UI | <http://localhost:3000/docs> |
| OpenAPI JSON | <http://localhost:3000/openapi.json> |
| Health check | <http://localhost:3000/health> |
| Readiness (kiểm tra DB) | <http://localhost:3000/health/ready> |

Vào web, bấm **Đăng ký** để tạo tài khoản. Hệ thống tự tạo ví “Tiền mặt” và các danh mục mặc định cho tài khoản mới.

### Bước 5 — (Tùy chọn) Nạp dữ liệu mẫu và tài khoản admin

Sau khi hệ thống chạy:

```powershell
docker compose exec backend-api npm run db:seed
```

Seed tạo danh mục chuẩn, icon, tiền tệ và tài khoản admin. Nếu không khai báo, seed dùng giá trị mặc định trong code:

```dotenv
ADMIN_EMAIL=admin@lifemanager.local
ADMIN_PASSWORD=Admin@123456
```

Muốn dùng tài khoản admin khác, thêm hai biến trên vào `backend-API/.env` **trước khi chạy seed lần đầu** (seed chỉ tạo tài khoản nếu email chưa tồn tại). Hãy đổi mật khẩu mặc định ngay sau khi đăng nhập nếu triển khai thật.

---

## 3. Các lệnh Docker thường dùng

```powershell
# Xem log
docker compose logs -f backend-api frontend

# Xem log riêng backend
docker compose logs -f backend-api

# Khởi động lại API sau khi đổi code
docker compose up -d --build backend-api

# Khởi động lại frontend
docker compose up -d --build frontend

# Dừng toàn bộ container, giữ nguyên dữ liệu
docker compose down

# Khởi động lại các container đã build
docker compose up -d

# Chạy migration thủ công
docker compose exec backend-api npx prisma migrate deploy

# Mở PostgreSQL
docker compose exec db psql -U lifemanager -d lifemanager
```

> **Cảnh báo:** `docker compose down -v` sẽ xóa volume `postgres_data`, tức là **mất toàn bộ dữ liệu**, bao gồm cả ảnh hóa đơn/ảnh bìa/ảnh đại diện (ảnh lưu trong PostgreSQL). Chỉ dùng khi thực sự muốn reset hệ thống.

### Dữ liệu được lưu ở đâu?

- Toàn bộ dữ liệu nghiệp vụ và ảnh tải lên nằm trong PostgreSQL, volume `postgres_data`.
- Ảnh hóa đơn, ảnh bìa, ảnh đại diện được lưu trong bảng `tep_tin` (cột `data` kiểu `bytea`), tối đa **10MB/ảnh**.
- Dừng container bằng `docker compose down` không làm mất dữ liệu.

### Sao lưu / phục hồi PostgreSQL

```powershell
# Sao lưu
docker compose exec -T db pg_dump -U lifemanager lifemanager > backup.sql

# Phục hồi
Get-Content backup.sql | docker compose exec -T db psql -U lifemanager -d lifemanager
```

> Nếu đã đổi `POSTGRES_USER` / `POSTGRES_DB` trong `.env`, thay `lifemanager` trong lệnh trên bằng giá trị tương ứng. File `backup.sql` chứa cả dữ liệu lẫn ảnh trong bảng `tep_tin`, nên hãy bảo quản cẩn thận.

---

## 4. Chạy khi phát triển (không dùng toàn bộ Docker)

### 4.1. Frontend + backend trong Docker, sửa frontend bằng Vite

Cách này phù hợp khi chỉnh giao diện:

```powershell
# Terminal 1 — từ thư mục gốc
docker compose up -d db backend-api

# Terminal 2
cd frontend
npm ci
npm run dev
```

Mở <http://localhost:5173>. Vite tự chuyển tiếp `/api/*` sang `http://localhost:3000`.

### 4.2. Chạy backend trực tiếp trên máy

Yêu cầu Node.js 20+ và PostgreSQL (có thể dùng Docker):

```powershell
cd backend-API

# Tạo DB local, mở cổng 5432 ra máy host
docker compose up -d db

npm ci
npm run db:generate
npm run db:deploy
npm run db:seed        # tùy chọn

npm run dev
```

API chạy tại <http://localhost:3000>. Trước khi chạy, sửa `DATABASE_URL` trong `backend-API/.env` trỏ tới PostgreSQL thật (file `.env.example` chỉ có giá trị mẫu), ví dụ với DB bật bằng `docker compose up -d db` ở trên:

```dotenv
DATABASE_URL="postgresql://lifemanager:lifemanager@localhost:5432/lifemanager?schema=public"
```

Nếu cổng `5432` đang bị chiếm, đổi mapping trong `backend-API/docker-compose.yml` hoặc dùng một PostgreSQL sẵn có và sửa `DATABASE_URL`.

> Lưu ý: `backend-API/docker-compose.yml` và `docker-compose.yml` ở thư mục gốc là hai cấu hình DB khác nhau (volume khác nhau). Chỉ nên dùng một trong hai cho một luồng phát triển.

### 4.3. Chạy cả frontend và backend trực tiếp

```powershell
# Terminal 1
cd backend-API
docker compose up -d db
npm run dev

# Terminal 2
cd frontend
npm ci
npm run dev
```

Mặc định frontend gọi `/api`; nếu muốn gọi thẳng API khác origin, tạo `frontend/.env` từ `frontend/.env.example`:

```dotenv
VITE_API_BASE_URL=http://localhost:3000
```

Đồng thời cấu hình `CORS_ORIGIN` trong `backend-API/.env` cho đúng origin frontend.

### 4.4. Kiểm tra bản build/PWA

```powershell
cd frontend
npm run build
npm run preview
```

Mở <http://localhost:4173>. Service Worker chỉ hoạt động ở `localhost` hoặc HTTPS.

---

## 5. Cấu hình môi trường

### 5.1. `.env` ở thư mục gốc (Docker Compose)

| Biến | Mặc định | Mô tả |
|---|---|---|
| `POSTGRES_USER` | `lifemanager` | Tên đăng nhập PostgreSQL |
| `POSTGRES_PASSWORD` | `lifemanager` | Mật khẩu PostgreSQL — đổi khi triển khai thật |
| `POSTGRES_DB` | `lifemanager` | Tên database |
| `API_PORT` | `3000` | Cổng API trên máy host |
| `WEB_PORT` | `8080` | Cổng web trên máy host |
| `UPLOAD_MAX_BYTES` | `10485760` | Giới hạn ảnh tải lên (10MB) |
| `NODE_ENV` | `development` | Đặt `production` khi triển khai |
| `TRUST_PROXY` | `false` | Đặt `1` khi API nằm sau Nginx/Render |

### 5.2. `backend-API/.env`

Các biến quan trọng:

| Biến | Mặc định | Mô tả |
|---|---|---|
| `DATABASE_URL` | giá trị mẫu | Chuỗi kết nối PostgreSQL; phải sửa khi chạy backend trực tiếp, Compose ghi đè khi chạy Docker |
| `JWT_SECRET` | — | **Bắt buộc**; chuỗi bí mật ký JWT |
| `PORT` / `HOST` | `3000` / `0.0.0.0` | Cổng và địa chỉ API |
| `ACCESS_TOKEN_TTL` | `15m` | Thời hạn access token |
| `REFRESH_TOKEN_TTL_DAYS` | `30` | Thời hạn refresh token (ngày) |
| `CORS_ORIGIN` | `*` | Danh sách origin được gọi API, cách nhau bởi dấu phẩy |
| `TZ_OFFSET_MINUTES` | `420` | Múi giờ tính ngày/tháng (UTC+7) |
| `TRUST_PROXY` | `false` | Số hop proxy tin cậy (`1` với Nginx/Render) |
| `RATE_LIMIT_MAX` | `300` | Giới hạn request/phút/IP |
| `API_DOCS_ENABLED` | `true` | Bật/tắt Swagger UI và OpenAPI |
| `APP_PUBLIC_URL` | `http://localhost:5173` | URL frontend để tạo link đặt lại mật khẩu |
| `RESEND_API_KEY` | trống | Khóa gửi email qua Resend |
| `EMAIL_FROM` | `Life Manager <...>` | Địa chỉ gửi email |
| `UPLOAD_MAX_BYTES` | `10485760` | Giới hạn ảnh (tối đa 10MB) |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | `admin@lifemanager.local` / `Admin@123456` (mặc định trong `seed.js`, có thể không có trong `.env.example`) | Tài khoản admin khi chạy seed |

> Khi chạy bằng Docker Compose gốc, các biến `DATABASE_URL`, `HOST`, `NODE_ENV`, `TRUST_PROXY`, `UPLOAD_MAX_BYTES` được lấy/ghi đè từ `.env` ở thư mục gốc.

### 5.3. `frontend/.env`

| Biến | Mặc định | Mô tả |
|---|---|---|
| `VITE_API_BASE_URL` | `/api` | URL gốc của API. Mặc định dùng proxy của Vite/Nginx |

`VITE_API_BASE_URL` được nhúng lúc **build**, nên sau khi đổi cần build lại frontend.

---

## 6. Kiểm thử và build

### Backend

```powershell
cd backend-API

# Unit test, không cần DB
npm test

# End-to-end smoke test — cần API + PostgreSQL đang chạy
npm run smoke

# Smoke test tới server khác
$env:SMOKE_BASE_URL='https://api.example.com'; npm run smoke
```

Smoke test tự đăng ký tài khoản tạm, kiểm tra xác thực, ví, giao dịch, ngân sách, tiết kiệm, nợ, sự kiện, hóa đơn định kỳ, đồng bộ offline rồi xóa tài khoản.

### Frontend

```powershell
cd frontend
npm run build
```

### CI

Workflow `.github/workflows/ci.yml` tự chạy khi push/pull request:

- Unit test + smoke test backend trên PostgreSQL service.
- Build frontend production.
- Build Docker image backend.

---

## 7. Triển khai trên Render

Có thể tách thành 2 service: **backend API (Docker)** và **frontend (Static Site hoặc Docker)**, dùng chung **Render PostgreSQL**.

### 7.1. Backend API

- Tạo **Web Service** từ repository, chọn **Docker**.
- Root Directory: `backend-API`.
- Dockerfile: `backend-API/Dockerfile`.
- Tạo **Render PostgreSQL**, rồi đặt biến môi trường cho web service:

```dotenv
DATABASE_URL=<Internal Database URL của Render PostgreSQL>
JWT_SECRET=<chuỗi ngẫu nhiên dài>
NODE_ENV=production
TRUST_PROXY=1
CORS_ORIGIN=https://<domain-frontend>
UPLOAD_MAX_BYTES=10485760
API_DOCS_ENABLED=false
APP_PUBLIC_URL=https://<domain-frontend>
```

- `PORT` do Render tự cấp, không cần đặt.
- Container tự chạy `prisma migrate deploy` trước khi khởi động API.
- Nếu dùng seed/admin, thêm `ADMIN_EMAIL`, `ADMIN_PASSWORD` và chạy seed qua Render Shell hoặc job một lần.

### 7.2. Frontend

**Cách A — Static Site (khuyến nghị nếu chỉ dùng web):**

- Root Directory: `frontend`.
- Build Command: `npm ci && npm run build`.
- Publish Directory: `dist`.
- Biến môi trường lúc build:

```dotenv
VITE_API_BASE_URL=https://<domain-backend>.onrender.com
```

- Cấu hình rewrite mọi đường dẫn SPA về `/index.html`.
- Đặt `CORS_ORIGIN` ở backend đúng domain frontend.

**Cách B — Docker + Nginx:**

- Dùng `frontend/Dockerfile`.
- Đặt `API_UPSTREAM` trỏ tới URL nội bộ/URL công khai của backend.
- Nginx đã cấu hình proxy `/api/*`, giới hạn body 12MB và timeout 300s cho ảnh tối đa 10MB.

### Lưu ý khi dùng Render

- Ảnh lưu trong PostgreSQL nên không mất khi Render khởi động lại; hãy backup database định kỳ.
- Gói Render free có thể “ngủ” khi không dùng; request đầu tiên có thể chậm.
- Ảnh tối đa 10MB; nếu Dashboard có đặt `UPLOAD_MAX_BYTES` cũ, đổi thành `10485760` hoặc xóa biến để dùng mặc định mới.
- Không commit file `.env`; dùng biến môi trường của Render.

---

## 8. Cấu trúc dự án

```text
life-manager/
├─ frontend/                 # React + Vite + Tailwind + PWA
│  ├─ src/
│  ├─ public/
│  ├─ nginx.conf.template    # Nginx production, proxy /api
│  └─ Dockerfile
├─ backend-API/              # Fastify + Prisma + PostgreSQL
│  ├─ prisma/
│  │  ├─ schema.prisma
│  │  ├─ migrations/
│  │  └─ seed.js
│  ├─ src/
│  │  ├─ modules/            # xác thực, ví, giao dịch, ngân sách, sự kiện...
│  │  ├─ app.js
│  │  └─ server.js
│  ├─ tests/
│  └─ Dockerfile
├─ docker-compose.yml        # PostgreSQL + API + frontend
├─ .env.example
└─ README.md
```

### Các nhóm chức năng chính

- Đăng ký, đăng nhập, quên/đổi mật khẩu, quản lý phiên.
- Ví tiền, thu/chi, chuyển khoản, danh mục.
- Ngân sách, mục tiêu tiết kiệm, sổ nợ, hóa đơn định kỳ.
- Sự kiện/lịch, thông báo, nhật ký hoạt động.
- Ảnh hóa đơn, ảnh bìa, ảnh đại diện (tối đa 10MB).
- Offline-first: cache đọc + outbox thao tác ghi trong IndexedDB, đồng bộ qua `/sync/push` và `/sync/pull`.
  Service Worker chỉ cache app shell, **không** cache `/api/`, `/sync/` hay URL thuộc `VITE_API_BASE_URL` (luôn `NetworkOnly`).
- Trang quản trị cho tài khoản admin.

---

## 9. Xử lý sự cố thường gặp

| Hiện tượng | Cách xử lý |
|---|---|
| `failed to connect to the docker API` | Bật Docker Desktop rồi thử lại |
| `env file ... backend-API/.env not found` | Copy `backend-API/.env.example` thành `backend-API/.env` |
| Backend thoát vì thiếu `JWT_SECRET` | Đặt `JWT_SECRET` trong `backend-API/.env` |
| Web mở được nhưng gọi API lỗi 502/504 | Backend chưa healthy; xem `docker compose logs -f backend-api`, chờ DB/migration xong |
| Cổng 8080 hoặc 3000 bị chiếm | Đổi `WEB_PORT` / `API_PORT` trong `.env`, chạy lại `docker compose up -d` |
| Đổi `POSTGRES_PASSWORD` nhưng không đăng nhập được DB | Mật khẩu cũ đã ghi vào volume; cần `ALTER USER` hoặc reset volume nếu chấp nhận mất dữ liệu |
| Upload ảnh báo 413 | Ảnh vượt 10MB hoặc `UPLOAD_MAX_BYTES` đang thấp; đặt `10485760`, rebuild/restart backend |
| Ảnh iPhone `.heic` không tải được | Chuyển sang JPEG/PNG; hệ thống hỗ trợ JPEG, PNG, WebP, GIF, AVIF |
| PWA không nhận bản mới | Hard reload, xóa Service Worker/cache; PWA chỉ chạy trên HTTPS hoặc localhost |
| Prisma báo migration drift | `docker compose exec backend-api npx prisma migrate status`, kiểm tra migration trong `backend-API/prisma/migrations` |
| Quên mật khẩu không gửi được email | Cấu hình `RESEND_API_KEY`, `EMAIL_FROM`, `APP_PUBLIC_URL`; ở development API trả `resetToken` để test |

---

## 10. Bảo mật trước khi public

- Đổi `JWT_SECRET` và `POSTGRES_PASSWORD` sang chuỗi ngẫu nhiên mạnh.
- Chạy sau HTTPS/reverse proxy.
- Đặt `CORS_ORIGIN` đúng domain, không dùng `*` nếu không cần.
- Đặt `API_DOCS_ENABLED=false` ở production.
- Không commit `.env`, backup định kỳ PostgreSQL.
- Mật khẩu người dùng được hash bằng bcrypt; không lưu mật khẩu thô.

---

## 11. Tài liệu chi tiết

- Backend/API: [`backend-API/README.md`](backend-API/README.md)
- Frontend/PWA/offline: [`frontend/README.md`](frontend/README.md)
