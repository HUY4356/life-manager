import { useState, useSyncExternalStore } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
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
  Plus,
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
import { CollapsibleSidebar } from '../components/layout/CollapsibleSidebar.jsx';

const SIDEBAR_STORAGE_KEY = 'lm-sidebar-collapsed';

const PAGE_TITLES = {
  '/bao-cao': 'Báo cáo & Thống kê',
  '/giao-dich': 'Giao dịch & Chuyển khoản',
  '/vi-tien': 'Ví tiền',
  '/danh-muc': 'Danh mục',
  '/ngan-sach': 'Ngân sách',
  '/tiet-kiem': 'Mục tiêu tiết kiệm',
  '/so-no': 'Sổ nợ',
  '/hoa-don': 'Hóa đơn & Nhắc nhở',
  '/lich': 'Lịch trình & Sự kiện',
  '/thong-bao': 'Thông báo',
  '/cai-dat': 'Hồ sơ & Cài đặt',
  '/quan-tri': 'Quản trị hệ thống',
};

function readInitialSidebarCollapsed() {
  try {
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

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

const MOBILE_LEFT_TABS = [
  { to: '/', label: 'Tổng quan', icon: Home, end: true },
  { to: '/vi-tien', label: 'Ví tiền', icon: Wallet },
];
const MOBILE_RIGHT_TAB = { to: '/giao-dich', label: 'Thu/Chi', icon: ArrowLeftRight };
const MOBILE_TAB_PATHS = new Set(['/', '/vi-tien', '/giao-dich']);

export default function App() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const isDesktop = useIsDesktop();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => readInitialSidebarCollapsed());

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // Bỏ qua lỗi lưu storage
      }
      return next;
    });
  };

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
  const isMobileDashboard = !isDesktop && location.pathname === '/';
  const subPageTitle = PAGE_TITLES[location.pathname] || 'Life Manager';

  return (
    <div className="min-h-screen bg-[#F4F8F4] dark:bg-slate-950 flex flex-col md:flex-row">
      {/* Desktop Sidebar (>= 768px) — Lucian UX/UI #417 */}
      {isDesktop && (
        <CollapsibleSidebar
          groups={groups}
          isRail={sidebarCollapsed}
          onToggleRail={toggleSidebar}
          unreadCount={unreadCount}
          user={user}
          avatarSrc={avatarSrc}
          userInitial={userInitial}
          onLogout={handleLogout}
        />
      )}

      {/* Mobile Compact Back-Navigation Header (< 768px, only on non-dashboard sub-pages) */}
      {!isDesktop && !isMobileDashboard && (
        <header className="sticky top-0 z-40 min-h-[3.5rem] py-2 pt-[calc(env(safe-area-inset-top,0px)+0.5rem)] bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200/80 dark:border-slate-800 px-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
              className="p-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
              aria-label="Quay lại"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="font-bold text-base text-slate-900 dark:text-slate-100 truncate">
              {subPageTitle}
            </h1>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <ThemeToggle />
            <Link
              to="/thong-bao"
              className="relative p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Thông báo"
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </Link>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Mở menu"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </header>
      )}

      {/* Main Content (100% full-width fluid on desktop, full-bleed hero on mobile dashboard) */}
      <div
        className={`flex-1 min-w-0 relative transition-[padding] duration-500 ease-out ${
          isDesktop ? (sidebarCollapsed ? 'md:pl-[82px]' : 'md:pl-[318px]') : ''
        }`}
      >
        {!isMobileDashboard && (
          <div className="pointer-events-none absolute inset-x-0 top-0 h-56 bg-gradient-to-b from-[#EAF6EB]/70 via-[#F2F9F2]/40 to-transparent dark:from-white/[0.03] dark:via-transparent" />
        )}
        <main
          className={
            isMobileDashboard
              ? 'relative w-full max-w-none mx-0 px-0 py-0 pb-24'
              : 'relative w-full max-w-none mx-0 px-4 md:px-6 py-4 sm:py-6 pb-24 md:pb-8'
          }
        >
          {!isMobileDashboard && <OfflineBanner />}
          <Outlet
            context={{
              openDrawer: () => setDrawerOpen(true),
              unreadCount,
              user,
              avatarSrc,
              userInitial,
            }}
          />
        </main>
      </div>

      {/* Mobile Bottom Navigation (< 768px) */}
      {!isDesktop && (
        <nav className="fixed bottom-0 left-0 right-0 border-t border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur z-40 pb-safe shadow-[0_-4px_20px_-6px_rgba(46,155,58,0.12)]">
          <div className="grid grid-cols-5 items-end py-1.5">
            {MOBILE_LEFT_TABS.map((tab) => {
              const Icon = tab.icon;
              return (
                <NavLink
                  key={tab.to}
                  to={tab.to}
                  end={tab.end}
                  className={({ isActive }) =>
                    `flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium ${
                      isActive ? 'text-[#228B22] dark:text-[#6FBF73] font-semibold' : 'text-slate-500 dark:text-slate-400'
                    }`
                  }
                >
                  <Icon className="w-5 h-5" />
                  <span>{tab.label}</span>
                </NavLink>
              );
            })}

            <div className="flex flex-col items-center justify-center -mt-4">
              <Link
                to="/giao-dich?new=1"
                aria-label="Ghi chép nhanh"
                className="w-11 h-11 rounded-full bg-gradient-to-br from-[#228B22] to-[#2E9B3A] text-white shadow-lg shadow-[#228B22]/35 flex items-center justify-center ring-4 ring-white dark:ring-slate-900 active:scale-95 transition-transform"
              >
                <Plus className="w-6 h-6 stroke-[2.5]" />
              </Link>
              <span className="text-[10px] font-medium text-[#228B22] dark:text-[#6FBF73] mt-0.5">
                Ghi chép
              </span>
            </div>

            {(() => {
              const RightIcon = MOBILE_RIGHT_TAB.icon;
              return (
                <NavLink
                  to={MOBILE_RIGHT_TAB.to}
                  className={({ isActive }) =>
                    `flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium ${
                      isActive ? 'text-[#228B22] dark:text-[#6FBF73] font-semibold' : 'text-slate-500 dark:text-slate-400'
                    }`
                  }
                >
                  <RightIcon className="w-5 h-5" />
                  <span>{MOBILE_RIGHT_TAB.label}</span>
                </NavLink>
              );
            })()}

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium ${
                drawerOpen || !MOBILE_TAB_PATHS.has(location.pathname)
                  ? 'text-[#228B22] dark:text-[#6FBF73] font-semibold'
                  : 'text-slate-500 dark:text-slate-400'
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
                  <div className="w-9 h-9 rounded-full bg-primary-100 text-primary-700 dark:bg-[#1D2B1E] dark:text-[#78C67E] flex items-center justify-center font-bold">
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
                                ? 'bg-primary-50 text-primary-700 font-medium dark:bg-primary-700/20 dark:text-[#78C67E]'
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
    </div>
  );
}
