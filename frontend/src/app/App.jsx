import { useState, useSyncExternalStore } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  Calendar,
  FolderTree,
  Home,
  LayoutGrid,
  LogOut,
  Menu,
  PiggyBank,
  Receipt,
  Scale,
  Settings,
  ShieldCheck,
  Target,
  Wallet,
  X,
} from 'lucide-react';
import { useQueryClient } from './providers.jsx';
import { authStore } from '../store/useAuthStore.js';
import { authApi, clearSession } from '../api/auth.js';
import { resolveAssetUrl } from '../api/client.js';
import { notificationsApi } from '../api/lifeApi.js';
import { getSyncState, syncNow } from '../api/sync.js';
import { useIsDesktop } from '../hooks/useMediaQuery.jsx';
import { ThemeToggle } from '../components/ui/ThemeToggle.jsx';
import { OfflineBanner } from '../components/ui/OfflineBanner.jsx';
import { InstallAppButton } from '../components/pwa/InstallAppButton.jsx';
import { IOSInstallBanner } from '../components/pwa/IOSInstallBanner.jsx';

const NAV_GROUPS = [
  {
    label: 'Chính',
    items: [
      { to: '/', label: 'Tổng quan', icon: Home, end: true },
      { to: '/bao-cao', label: 'Báo cáo & Thống kê', icon: BarChart3 },
    ],
  },
  {
    label: 'Tài chính',
    items: [
      { to: '/giao-dich', label: 'Giao dịch & Chuyển khoản', icon: ArrowLeftRight },
      { to: '/vi-tien', label: 'Ví tiền', icon: Wallet },
      { to: '/danh-muc', label: 'Danh mục', icon: FolderTree },
      { to: '/ngan-sach', label: 'Ngân sách', icon: Target },
      { to: '/tiet-kiem', label: 'Mục tiêu tiết kiệm', icon: PiggyBank },
      { to: '/so-no', label: 'Sổ nợ', icon: Scale },
      { to: '/hoa-don', label: 'Hóa đơn & Nhắc nhở', icon: Receipt },
    ],
  },
  {
    label: 'Lịch & Hệ thống',
    items: [
      { to: '/lich', label: 'Lịch trình & Sự kiện', icon: Calendar },
      { to: '/thong-bao', label: 'Thông báo', icon: Bell, badgeKey: 'unread' },
      { to: '/cai-dat', label: 'Hồ sơ & Cài đặt', icon: Settings },
    ],
  },
];

const MOBILE_TABS = [
  { to: '/', label: 'Tổng quan', icon: Home, end: true },
  { to: '/giao-dich', label: 'Thu/Chi', icon: ArrowLeftRight },
  { to: '/lich', label: 'Lịch', icon: Calendar },
  { to: '/vi-tien', label: 'Ví tiền', icon: Wallet },
];

export default function App() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const isDesktop = useIsDesktop();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const user = useSyncExternalStore(
    authStore.subscribe,
    () => authStore.user,
    () => null,
  );

  const { data: unreadData } = useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: () => notificationsApi.unread(),
    enabled: Boolean(authStore.accessToken),
    refetchInterval: 60_000,
  });

  const unreadCount = unreadData?.unreadCount ?? 0;

  const handleLogout = async () => {
    // Thử đẩy thao tác còn chờ trước khi đăng xuất; nếu vẫn còn thì cảnh báo.
    if (getSyncState().pending > 0) {
      await syncNow();
    }
    const pending = getSyncState().pending;
    if (
      pending > 0 &&
      !window.confirm(
        `Còn ${pending} thao tác chưa đồng bộ. Đăng xuất sẽ bỏ các thay đổi này. Tiếp tục?`,
      )
    ) {
      return;
    }

    const refreshToken = authStore.refreshToken;
    if (refreshToken) {
      try {
        await authApi.logout({ refreshToken });
      } catch {
        // Xóa phiên local ngay cả khi API không truy cập được.
      }
    }
    setDrawerOpen(false);
    await clearSession();
    queryClient.clear();
    navigate('/login');
  };

  const groups =
    user?.role === 'ADMIN'
      ? [
          ...NAV_GROUPS,
          {
            label: 'Quản trị',
            items: [{ to: '/quan-tri', label: 'Quản trị hệ thống', icon: ShieldCheck }],
          },
        ]
      : NAV_GROUPS;

  const avatarSrc = resolveAssetUrl(user?.avatarUrl);
  const userInitial = (user?.name || user?.email || 'U').charAt(0).toUpperCase();

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-slate-950 flex flex-col md:flex-row">
      {/* Desktop Sidebar (>= 768px) */}
      {isDesktop && (
        <aside className="fixed left-0 top-0 bottom-0 w-64 border-r border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-900 z-40 flex flex-col">
          <div className="px-4 py-4 border-b border-gray-100 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-primary-600 flex items-center justify-center text-white font-bold text-sm shadow-sm shrink-0">
                LM
              </div>
              <div className="min-w-0">
                <p className="font-bold text-base text-gray-900 dark:text-slate-100 leading-tight truncate">
                  Life Manager
                </p>
                <p className="text-[11px] text-gray-400 truncate">Tài chính & Thời biểu</p>
              </div>
            </div>
            <ThemeToggle />
          </div>

          <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
            {groups.map((group) => (
              <div key={group.label}>
                <p className="px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                  {group.label}
                </p>
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.end}
                        className={({ isActive }) =>
                          `text-sm rounded-lg px-3 py-2 flex items-center justify-between gap-2 transition-colors ${
                            isActive
                              ? 'bg-primary-50 text-primary-700 font-medium dark:bg-primary-700/20 dark:text-blue-300'
                              : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900 dark:text-slate-300 dark:hover:bg-slate-800'
                          }`
                        }
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon className="w-4 h-4 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {item.badgeKey === 'unread' && unreadCount > 0 && (
                          <span className="rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                            {unreadCount > 99 ? '99+' : unreadCount}
                          </span>
                        )}
                      </NavLink>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>

          <div className="p-3 border-t border-gray-100 dark:border-slate-800 space-y-2 shrink-0">
            <Link
              to="/cai-dat"
              className="flex items-center gap-2.5 p-2 rounded-lg hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors"
            >
              {avatarSrc ? (
                <img
                  src={avatarSrc}
                  alt="Avatar"
                  className="w-8 h-8 rounded-full object-cover border border-gray-200 dark:border-slate-700"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center text-xs font-bold">
                  {userInitial}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-gray-800 dark:text-slate-200 truncate">
                  {user?.name || 'Người dùng'}
                </p>
                <p className="text-xs text-gray-400 truncate">{user?.email}</p>
              </div>
            </Link>
            <button onClick={handleLogout} className="w-full btn-secondary text-xs py-1.5">
              <LogOut className="w-3.5 h-3.5" />
              Đăng xuất
            </button>
          </div>
        </aside>
      )}

      {/* Mobile Top Bar (< 768px) */}
      {!isDesktop && (
        <header className="sticky top-0 z-40 h-14 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-gray-200 dark:border-slate-800 px-4 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-primary-600 flex items-center justify-center text-white font-bold text-xs">
              LM
            </div>
            <span className="font-bold text-gray-900 dark:text-slate-100">Life Manager</span>
          </Link>
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <Link
              to="/thong-bao"
              className="relative p-2 rounded-lg text-gray-600 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-800"
              aria-label="Thông báo"
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </Link>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="p-2 rounded-lg text-gray-600 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-800"
              aria-label="Mở menu"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </header>
      )}

      {/* Main Content */}
      <div className={`flex-1 min-w-0 ${isDesktop ? 'md:pl-64' : ''}`}>
        <main className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-24 md:pb-8">
          <OfflineBanner />
          <Outlet />
          <footer className="mt-10 pt-4 border-t border-gray-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-gray-400">
            <span>© {new Date().getFullYear()} Life Manager</span>
            <InstallAppButton
              variant="ghost"
              label="Tải ứng dụng về thiết bị"
              showHelp={false}
              forceGuide
              align="center"
              buttonClassName="text-xs"
            />
          </footer>
        </main>
      </div>

      {/* Mobile Bottom Navigation (< 768px) */}
      {!isDesktop && (
        <nav className="fixed bottom-0 left-0 right-0 border-t border-gray-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur z-40 pb-safe">
          <div className="grid grid-cols-5 py-1.5">
            {MOBILE_TABS.map((tab) => {
              const Icon = tab.icon;
              return (
                <NavLink
                  key={tab.to}
                  to={tab.to}
                  end={tab.end}
                  className={({ isActive }) =>
                    `flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium ${
                      isActive ? 'text-primary-600 dark:text-blue-400' : 'text-gray-500 dark:text-slate-400'
                    }`
                  }
                >
                  <Icon className="w-5 h-5" />
                  <span>{tab.label}</span>
                </NavLink>
              );
            })}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium ${
                drawerOpen || !MOBILE_TABS.some((t) => t.to === location.pathname)
                  ? 'text-primary-600 dark:text-blue-400'
                  : 'text-gray-500 dark:text-slate-400'
              }`}
            >
              <LayoutGrid className="w-5 h-5" />
              <span>Thêm</span>
            </button>
          </div>
        </nav>
      )}

      {/* Mobile Full Menu Drawer */}
      {!isDesktop && drawerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex justify-end"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <div className="w-80 max-w-[85vw] h-full bg-white dark:bg-slate-900 flex flex-col shadow-xl">
            <div className="p-4 border-b border-gray-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                {avatarSrc ? (
                  <img src={avatarSrc} alt="Avatar" className="w-9 h-9 rounded-full object-cover" />
                ) : (
                  <div className="w-9 h-9 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center font-bold">
                    {userInitial}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-gray-900 dark:text-slate-100 truncate">
                    {user?.name || 'Người dùng'}
                  </p>
                  <p className="text-xs text-gray-400 truncate">{user?.email}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-4">
              {groups.map((group) => (
                <div key={group.label}>
                  <p className="px-3 mb-1 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                    {group.label}
                  </p>
                  <div className="space-y-0.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          end={item.end}
                          onClick={() => setDrawerOpen(false)}
                          className={({ isActive }) =>
                            `text-sm rounded-lg px-3 py-2.5 flex items-center justify-between gap-2 ${
                              isActive
                                ? 'bg-primary-50 text-primary-700 font-medium dark:bg-primary-700/20 dark:text-blue-300'
                                : 'text-gray-700 hover:bg-gray-100 dark:text-slate-200 dark:hover:bg-slate-800'
                            }`
                          }
                        >
                          <span className="flex items-center gap-3">
                            <Icon className="w-4 h-4 shrink-0" />
                            <span>{item.label}</span>
                          </span>
                          {item.badgeKey === 'unread' && unreadCount > 0 && (
                            <span className="rounded-full bg-red-500 px-2 py-0.5 text-[10px] font-semibold text-white">
                              {unreadCount}
                            </span>
                          )}
                        </NavLink>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="p-4 border-t border-gray-100 dark:border-slate-800 space-y-3 pb-safe">
              <ThemeToggle variant="segmented" />
              <button onClick={handleLogout} className="w-full btn-secondary">
                <LogOut className="w-4 h-4" />
                Đăng xuất
              </button>
            </div>
          </div>
        </div>
      )}

      <IOSInstallBanner />
    </div>
  );
}
