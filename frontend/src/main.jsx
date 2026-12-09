import React from 'react';
import ReactDOM from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import { Providers } from './app/providers.jsx';
import { router } from './app/router.jsx';
import { initPWAInstall } from './hooks/usePWAInstall.js';
import './styles/index.css';

// Bắt sự kiện beforeinstallprompt ngay từ đầu, trước khi các trang lazy được tải,
// để nút "Tải về thiết bị" không bỏ lỡ thời điểm trình duyệt cho phép cài.
initPWAInstall();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Providers>
      <RouterProvider router={router} />
    </Providers>
  </React.StrictMode>,
);

// Service worker (/sw.js) do vite-plugin-pwa sinh ra và tự chèn script đăng ký
// trong bản build (registerType: 'autoUpdate'). Không cần đăng ký thủ công ở đây.
