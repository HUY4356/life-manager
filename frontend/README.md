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

## Offline-first

Frontend hoạt động theo mô hình offline-first tối thiểu:

- **Đọc khi mất mạng:** mỗi phản hồi `GET` thành công được lưu vào IndexedDB theo từng
  người dùng. Khi không có mạng, `client.js` trả dữ liệu đã lưu để các trang vẫn hiển thị.
- **Ghi khi mất mạng:** thao tác `POST/PUT/PATCH/DELETE` trên các module dữ liệu
  (ví), giao dịch, ngân sách, tiết kiệm, nợ, hóa đơn, lịch, nhắc nhở, thông báo, cài đặt)
  được đưa vào **outbox** trong IndexedDB. Khi có mạng, outbox được đẩy qua
  `POST /sync/push`; backend chạy lại từng thao tác qua route REST tương ứng.
- **Chống trùng:** mỗi thao tác có `clientMutationId`; các endpoint tạo mới nhận thêm
  `id` UUID do client sinh. Một thao tác đã thành công sẽ không bị chạy lại khi retry.
- **Phát hiện thay đổi từ thiết bị khác:** định kỳ (và khi có mạng trở lại) frontend gọi
  `GET /sync/pull` theo cursor. Nếu có thay đổi, React Query refetch dữ liệu mới.
- **App shell:** service worker cache HTML/JS/CSS/icon để mở ứng dụng khi offline. Service
  worker **không** cache dữ liệu API; dữ liệu API do IndexedDB quản lý theo người dùng.
- **React Query:** đặt `networkMode: 'always'` cho cả query và mutation. Mặc định `'online'`
  khiến React Query tạm dừng query khi `navigator.onLine === false`, làm trang tải lại lúc mất
  mạng bị kẹt ở trạng thái loading dù dữ liệu đã có trong IndexedDB (và mutation không được
  đưa vào outbox).
- **IndexedDB:** cache phản hồi GET nằm ở DB riêng `life-manager-api-cache` (store `responses`),
  tách khỏi DB `life-manager` (outbox/cursor). `idb-keyval` không tạo thêm object store trong
  một DB đã tồn tại, nên gộp chung sẽ khiến cache API không bao giờ được ghi.

Thanh trạng thái phía trên nội dung hiển thị khi đang offline, còn thao tác chờ, đang đồng
bộ hoặc có thao tác bị server từ chối.

### Kiểm tra offline

Service worker chỉ đăng ký ở bản build production, không đăng ký khi `npm run dev`:

```powershell
npm run build
npm run preview
```

Mở `http://localhost:4173`, đăng nhập, mở vài trang để dữ liệu được cache, sau đó bật
DevTools → Network → **Offline** rồi tải lại trang. Ứng dụng vẫn mở, dữ liệu đã xem vẫn
hiển thị; thử tạo một giao dịch mới, thanh trạng thái sẽ báo thao tác đang chờ. Tắt chế độ
offline, thao tác sẽ tự đồng bộ.

### Giới hạn đã biết

- Chỉ thao tác trên các module dữ liệu người dùng được xếp hàng. Đăng nhập, đăng ký, upload
  ảnh và module quản trị luôn cần mạng.
- Ảnh không đồng bộ nhị phân; chỉ URL ảnh được lưu trong dữ liệu nghiệp vụ.
- Thao tác tạo/sửa khi offline được lưu trong outbox và hiển thị trạng thái chờ; danh sách
  trên trang sẽ cập nhật sau khi đồng bộ xong (không chèn bản ghi tạm vào mọi bộ lọc).
- Đăng xuất sẽ thử đồng bộ trước; nếu vẫn còn thao tác chờ, ứng dụng cảnh báo và chỉ xóa
  outbox/cache sau khi bạn xác nhận.
- Dữ liệu offline nằm trong IndexedDB của trình duyệt; xóa dữ liệu trang sẽ xóa luôn cache.

## Cài đặt ứng dụng (PWA)

- `vite-plugin-pwa` sinh `sw.js` và `manifest.webmanifest` ở bản build, tự chèn script đăng ký
  với `registerType: 'autoUpdate'`. Không còn service worker viết tay trong `public/`.
- Icon cài đặt nằm ở `public/icons/` (192, 512, maskable), `public/icons/logo-256.png` (logo trong
  giao diện) và `public/apple-touch-icon.png`. Ảnh gốc dùng để xuất icon: `design/icon-source.png`.
- Workbox cache app shell (`js`, `css`, `html`, ảnh, icon) nhưng đặt **NetworkOnly** cho toàn bộ
  `/api/*`, `/sync/*` và request khác origin — service worker không cache hay giả lập API, nhờ đó
  không làm sai lệch cơ chế đồng bộ offline bằng IndexedDB của ứng dụng.
- Giao diện cài đặt: nút **“Tải về thiết bị”** ở trang đăng nhập, footer và màn hình Cài đặt;
  modal hướng dẫn 3 tab (Android / iOS / Máy tính) tự chọn tab theo thiết bị; banner gợi ý riêng
  cho iOS Safari (ẩn 3 ngày sau khi đóng).
- Trình duyệt chỉ cho cài PWA khi chạy **HTTPS** hoặc `localhost`. Kiểm tra bằng
  `npm run build` + `npm run preview`, mở `http://localhost:4173` bằng Chrome/Edge (hoặc Safari
  trên iPhone) và dùng nút cài đặt.

## Kiểm tra chất lượng

Repo chưa cấu hình ESLint; CI kiểm tra bằng `npm run build`. Khi thêm ESLint, hãy cài dependency
và cập nhật `package-lock.json` để `npm ci` trong CI/Docker vẫn chạy được.
