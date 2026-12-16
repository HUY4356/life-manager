# Life Manager

## Chạy toàn bộ ứng dụng bằng Docker

Yêu cầu Docker Desktop hoặc Docker Engine có Docker Compose v2.

1. Tạo cấu hình API nếu chưa có:

   ```powershell
   if (!(Test-Path backend-API/.env)) {
     Copy-Item backend-API/.env.example backend-API/.env
   }
   ```

2. Tạo cấu hình Docker nếu cần đổi cổng hoặc PostgreSQL:

   ```powershell
   if (!(Test-Path .env)) {
     Copy-Item .env.example .env
   }
   ```

   Đổi `JWT_SECRET` trong `backend-API/.env` thành chuỗi ngẫu nhiên dài. Trước khi triển khai trên máy public, hãy đổi `POSTGRES_PASSWORD` trong `.env` thành chuỗi hex ngẫu nhiên.

3. Từ thư mục gốc chạy:

   ```powershell
   docker compose up -d --build
   ```

   Compose khởi động PostgreSQL, chờ DB sẵn sàng, chạy migration của Prisma rồi khởi động API và frontend.

4. Mở ứng dụng tại <http://localhost:8080>. Frontend chuyển tiếp `/api/*` đến API trong mạng Docker. API cũng có thể được gọi trực tiếp tại <http://localhost:3000>; Swagger UI ở <http://localhost:3000/docs>.

Xem trạng thái và log:

```powershell
docker compose ps
docker compose logs -f backend-api frontend
```

Dừng các container nhưng giữ dữ liệu PostgreSQL:

```powershell
docker compose down
```

Dữ liệu PostgreSQL nằm trong volume `postgres_data`. Chỉ dùng `docker compose down -v` khi chủ ý xóa database.

### Cấu hình khi triển khai

Đặt `JWT_SECRET` mạnh trong `backend-API/.env`, đặt `CORS_ORIGIN` theo domain cần thiết nếu API được gọi trực tiếp từ origin khác, và đổi thông tin PostgreSQL trong file `.env` ở thư mục gốc. Hãy dùng mật khẩu PostgreSQL URL-safe (chẳng hạn chuỗi hex ngẫu nhiên), vì Compose ghép mật khẩu đó vào `DATABASE_URL`. Đặt frontend sau HTTPS reverse proxy khi public ứng dụng.

Khi triển khai thật, đặt trong `.env` ở thư mục gốc:

```dotenv
NODE_ENV=production
TRUST_PROXY=1   # 1 hop proxy (Nginx/Render); dùng false nếu gọi trực tiếp
```

`NODE_ENV=production` giúp API không trả `resetToken` trong response quên mật khẩu và bật HSTS. Ngoài ra nên đặt `API_DOCS_ENABLED=false` nếu không muốn công khai `/docs`, và cấu hình `RESEND_API_KEY`, `EMAIL_FROM`, `APP_PUBLIC_URL` để gửi email đặt lại mật khẩu.

Ảnh tải lên (hóa đơn, ảnh bìa, ảnh đại diện) được lưu trong PostgreSQL, mặc định tối đa 10MB (`UPLOAD_MAX_BYTES=10485760`, trần cứng 10MB). Khi triển khai trên Render, nếu dashboard có đặt `UPLOAD_MAX_BYTES` thì đặt lại thành `10485760` (hoặc xóa biến để dùng mặc định mới); frontend chạy tĩnh trên Render cần `VITE_API_BASE_URL` trỏ tới API và `CORS_ORIGIN` tương ứng ở backend.
