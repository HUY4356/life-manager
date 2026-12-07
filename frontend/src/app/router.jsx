import { createBrowserRouter, navigate } from 'react-router-dom';
import { useEffect } from 'react';
import { authStore } from '../store/useAuthStore.js';
import { authApi } from '../api/auth.js';

import App from './App.jsx';
import AuthLayout from './layouts/AuthLayout.jsx';
import MainLayout from './layouts/MainLayout.jsx';

import LoginPage from '../features/auth/pages/Login.jsx';
import DashboardPage from '../features/dashboard/pages/Dashboard.jsx';

// Trang yêu cầu đăng nhập
const requireAuth = (element) => {
  return (props) => {
    const { isAuthenticated } = authStore;
    // Trong component thực tế ta sẽ dùng useNavigate; ở đây đơn giản hóa
    return element;
  };
};

export const router = createBrowserRouter([
  {
    path: '/',
    element: <App />,
    children: [
      {
        index: true,
        element: <DashboardPage />,
      },
      {
        path: 'login',
        element: (
          <AuthLayout>
            <LoginPage />
          </AuthLayout>
        ),
      },
      {
        path: 'register',
        element: (
          <AuthLayout>
            <div className="text-gray-500 text-sm mt-4">Trang đăng ký sắp ra mắt</div>
          </AuthLayout>
        ),
      },
      {
        path: 'vi-tien',
        element: <MainLayout><div className="text-gray-500 text-sm mt-4">Quản lý ví sắp ra mắt</div></MainLayout>,
      },
      {
        path: 'giao-dich',
        element: <MainLayout><div className="text-gray-500 text-sm mt-4">Giao dịch sắp ra mắt</div></MainLayout>,
      },
      {
        path: 'ngan-sach',
        element: <MainLayout><div className="text-gray-500 text-sm mt-4">Ngân sách sắp ra mắt</div></MainLayout>,
      },
      {
        path: 'tiet-kiem',
        element: <MainLayout><div className="text-gray-500 text-sm mt-4">Tiết kiệm sắp ra mắt</div></MainLayout>,
      },
      {
        path: 'so-no',
        element: <MainLayout><div className="text-gray-500 text-sm mt-4">Sổ nợ sắp ra mắt</div></MainLayout>,
      },
      {
        path: 'hoa-don',
        element: <MainLayout><div className="text-gray-500 text-sm mt-4">Hóa đơn sắp ra mắt</div></MainLayout>,
      },
      {
        path: 'lich',
        element: <MainLayout><div className="text-gray-500 text-sm mt-4">Lịch sắp ra mắt</div></MainLayout>,
      },
      {
        path: 'thong-bao',
        element: <MainLayout><div className="text-gray-500 text-sm mt-4">Thông báo sắp ra mắt</div></MainLayout>,
      },
      {
        path: 'cai-dat',
        element: <MainLayout><div className="text-gray-500 text-sm mt-4">Cài đặt sắp ra mắt</div></MainLayout>,
      },
    ],
  },
]);

// Xử lý auth state khi router khởi tạo
export function initAuth() {
  return authApi
    .me()
    .then((user) => {
      authStore.user = user;
    })
    .catch(() => {
      // Nếu không có token hoặc token hết hạn -> không làm gì, để route login xử lý
    });
}