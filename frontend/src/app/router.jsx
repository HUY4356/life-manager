import { lazy, Suspense, useSyncExternalStore } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import { authStore } from '../store/useAuthStore.js';

import App from './App.jsx';
import AuthLayout from './layouts/AuthLayout.jsx';
import MainLayout from './layouts/MainLayout.jsx';

const LoginPage = lazy(() => import('../features/auth/pages/Login.jsx'));
const RegisterPage = lazy(() => import('../features/auth/pages/Register.jsx'));
const ForgotPasswordPage = lazy(() => import('../features/auth/pages/ForgotPassword.jsx'));
const ResetPasswordPage = lazy(() => import('../features/auth/pages/ResetPassword.jsx'));
const DashboardPage = lazy(() => import('../features/dashboard/pages/Dashboard.jsx'));
const AccountsPage = lazy(() => import('../features/accounts/pages/AccountsPage.jsx'));
const CategoriesPage = lazy(() => import('../features/categories/pages/CategoriesPage.jsx'));
const TransactionsPage = lazy(() => import('../features/transactions/pages/TransactionsPage.jsx'));
const BudgetsPage = lazy(() => import('../features/budgets/pages/BudgetsPage.jsx'));
const SavingsPage = lazy(() => import('../features/savings/pages/SavingsPage.jsx'));
const DebtsPage = lazy(() => import('../features/debts/pages/DebtsPage.jsx'));
const BillsPage = lazy(() => import('../features/bills/pages/BillsPage.jsx'));
const EventsPage = lazy(() => import('../features/events/pages/EventsPage.jsx'));
const NotificationsPage = lazy(() => import('../features/notifications/pages/NotificationsPage.jsx'));
const ReportsPage = lazy(() => import('../features/reports/pages/ReportsPage.jsx'));
const SettingsPage = lazy(() => import('../features/settings/pages/SettingsPage.jsx'));
const AdminPage = lazy(() => import('../features/admin/pages/AdminPage.jsx'));

function PageFallback() {
  return <div className="py-12 text-center text-sm text-gray-400">Đang tải trang...</div>;
}

function RouteError() {
  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gray-50 dark:bg-slate-950">
      <div className="card max-w-md w-full text-center space-y-3">
        <h2 className="text-lg font-bold text-red-600">Đã xảy ra lỗi hiển thị</h2>
        <p className="text-sm text-gray-500">Vui lòng tải lại trang hoặc quay về trang chủ.</p>
        <div className="flex justify-center gap-2 pt-2">
          <button
            type="button"
            onClick={() => window.location.assign('/')}
            className="btn-primary text-sm"
          >
            Về trang chủ
          </button>
        </div>
      </div>
    </div>
  );
}

function withSuspense(node) {
  return <Suspense fallback={<PageFallback />}>{node}</Suspense>;
}

function RequireAuth({ children }) {
  const isAuthenticated = useSyncExternalStore(
    authStore.subscribe,
    () => authStore.isAuthenticated,
    () => false,
  );

  return isAuthenticated ? children : <Navigate to="/login" replace />;
}

function RequireAdmin({ children }) {
  const user = useSyncExternalStore(
    authStore.subscribe,
    () => authStore.user,
    () => null,
  );

  if (!authStore.isAuthenticated) return <Navigate to="/login" replace />;
  if (user && user.role !== 'ADMIN') return <Navigate to="/" replace />;
  return children;
}

function protect(node) {
  return (
    <RequireAuth>
      <MainLayout>{withSuspense(node)}</MainLayout>
    </RequireAuth>
  );
}

export const router = createBrowserRouter([
  {
    path: '/',
    element: <App />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: protect(<DashboardPage />) },
      { path: 'vi-tien', element: protect(<AccountsPage />) },
      { path: 'danh-muc', element: protect(<CategoriesPage />) },
      { path: 'giao-dich', element: protect(<TransactionsPage />) },
      { path: 'ngan-sach', element: protect(<BudgetsPage />) },
      { path: 'tiet-kiem', element: protect(<SavingsPage />) },
      { path: 'so-no', element: protect(<DebtsPage />) },
      { path: 'hoa-don', element: protect(<BillsPage />) },
      { path: 'lich', element: protect(<EventsPage />) },
      { path: 'thong-bao', element: protect(<NotificationsPage />) },
      { path: 'bao-cao', element: protect(<ReportsPage />) },
      { path: 'cai-dat', element: protect(<SettingsPage />) },
      {
        path: 'quan-tri',
        element: (
          <RequireAdmin>
            <MainLayout>{withSuspense(<AdminPage />)}</MainLayout>
          </RequireAdmin>
        ),
      },
    ],
  },
  {
    path: '/login',
    element: <AuthLayout bare>{withSuspense(<LoginPage />)}</AuthLayout>,
  },
  {
    path: '/register',
    element: <AuthLayout>{withSuspense(<RegisterPage />)}</AuthLayout>,
  },
  {
    path: '/forgot-password',
    element: <AuthLayout>{withSuspense(<ForgotPasswordPage />)}</AuthLayout>,
  },
  {
    path: '/reset-password',
    element: <AuthLayout>{withSuspense(<ResetPasswordPage />)}</AuthLayout>,
  },
  { path: '*', element: <Navigate to="/" replace /> },
]);
