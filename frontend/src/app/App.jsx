import { Outlet, useNavigate } from 'react-router-dom';
import { useQueryClient } from './providers.jsx';
import { authStore } from '../store/useAuthStore.js';
import { clearSession } from '../api/auth.js';
import { useIsDesktop } from '../hooks/useMediaQuery.jsx';

export default function App() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const isDesktop = useIsDesktop();

  const handleLogout = () => {
    clearSession();
    queryClient.clear();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Mobile bottom tab (hiện khi < 768px) */}
      {!isDesktop && (
        <nav className="fixed bottom-0 left-0 right-0 border-t border-gray-200 bg-white z-50">
          <div className="flex justify-around py-2">
            <a
              href="/"
              className="flex flex-col items-center gap-1 text-xs text-primary-600"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg>
              <span>Trang chủ</span>
            </a>
            <a
              href="/lich"
              className="flex flex-col items-center gap-1 text-xs text-gray-400 hover:text-primary-600"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
              <span>Lịch</span>
            </a>
            <a
              href="/thong-bao"
              className="flex flex-col items-center gap-1 text-xs text-gray-400 hover:text-primary-600"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v1.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" /></svg>
              <span>Thông báo</span>
            </a>
            <button
              onClick={handleLogout}
              className="flex flex-col items-center gap-1 text-xs text-gray-400 hover:text-danger-600"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" /></svg>
              <span>Đăng xuất</span>
            </button>
          </div>
        </nav>
      )}

      {/* Desktop sidebar (hiện khi >= 768px) */}
      {isDesktop && (
        <aside className="fixed left-0 top-0 h-full w-64 border-r border-gray-200 bg-white z-40">
          <div className="p-4">
            <div className="flex items-center gap-2 mb-6">
              <div className="w-8 h-8 rounded-lg bg-primary-600 flex items-center justify-center text-white text-lg">LM</div>
              <span className="font-bold text-lg text-gray-800">Life Manager</span>
            </div>
            <nav className="space-y-1">
              <a href="/" className={navItem('/')}><span className="flex items-center gap-2"><span className="w-5">🏠</span> Trang chủ</span></a>
              <a href="/lich" className={navItem('/lich')}>Lịch</a>
              <a href="/giao-dich" className={navItem('/giao-dich')}>Giao dịch</a>
              <a href="/vi-tien" className={navItem('/vi-tien')}>Ví tiền</a>
              <a href="/ngan-sach" className={navItem('/ngan-sach')}>Ngân sách</a>
              <a href="/tiet-kiem" className={navItem('/tiet-kiem')}>Tiết kiệm</a>
              <a href="/so-no" className={navItem('/so-no')}>Sổ nợ</a>
              <a href="/hoa-don" className={navItem('/hoa-don')}>Hóa đơn</a>
              <a href="/thong-bao" className={navItem('/thong-bao')}>Thông báo</a>
              <a href="/cai-dat" className={navItem('/cai-dat')}>Cài đặt</a>
            </nav>
          </div>
          <div className="absolute bottom-0 left-0 w-full p-4 border-t border-gray-200">
            <button onClick={handleLogout} className="w-full btn-secondary">
              Đăng xuất
            </button>
          </div>
        </aside>
      )}

      <main className={`mt-4 px-4 ${isDesktop ? 'ml-64' : ''} xl:ml-64 max-w-7xl mx-auto pb-20`}>
        <Outlet />
      </main>
    </div>
  );
}

function navItem(path) {
  return `text-sm rounded-lg px-3 py-2 flex items-center gap-2 transition-colors ${
    path === '/' ? 'bg-primary-50 text-primary-700 font-medium' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
  }`;
}