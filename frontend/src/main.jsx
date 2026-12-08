import React from 'react';
import ReactDOM from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import { Providers } from './app/providers.jsx';
import { router } from './app/router.jsx';
import './styles/index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Providers>
      <RouterProvider router={router} />
    </Providers>
  </React.StrictMode>,
);

// Đăng ký service worker ở bản build để mở app và xem dữ liệu đã cache khi offline.
// Không đăng ký ở dev để tránh cache làm nhiễu quá trình phát triển.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Đăng ký thất bại (trình duyệt cũ / chế độ riêng tư) không được chặn app.
    });
  });
}
