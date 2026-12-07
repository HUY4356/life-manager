# Life Manager Frontend

## Chạy cùng backend ở máy local

```powershell
npm ci
npm run dev
```

Vite chạy frontend ở `http://localhost:5173` và chuyển `/api/*` tới `http://localhost:3000/*`.
Có thể đổi địa chỉ backend dev trong `vite.config.js`. Khi frontend gọi API ở origin khác,
đặt `VITE_API_BASE_URL` và cấu hình `CORS_ORIGIN` tương ứng ở backend.

## Build và đẩy image lên Docker Hub

Chạy từ thư mục gốc repo, thay `<dockerhub-user>` bằng tài khoản Docker Hub của bạn:

```powershell
docker build -t <dockerhub-user>/life-manager-web:latest ./frontend
docker login
docker push <dockerhub-user>/life-manager-web:latest
```

Mặc định image phục vụ SPA bằng Nginx và proxy `/api/*` tới `http://backend-api:3000/*`.
Khi chạy trong Docker, đặt `API_UPSTREAM` thành tên service/container backend trên cùng network:

```powershell
docker run --rm -p 8080:80 `
  --network <backend-docker-network> `
  -e API_UPSTREAM=http://backend-api:3000 `
  <dockerhub-user>/life-manager-web:latest
```

Thay `<backend-docker-network>` bằng network Docker mà backend đang tham gia.

Sau đó mở `http://localhost:8080`. Nếu API ở một domain riêng, build với
`--build-arg VITE_API_BASE_URL=https://api.example.com` và cấu hình CORS của backend để
cho phép domain frontend.
