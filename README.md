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
