import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowLeftRight,
  BarChart3,
  Bell,
  Calendar,
  ChevronsLeft,
  ChevronsRight,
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
import './sidebar-nav.css';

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
  const navRef = useRef(null);
  const navContentRef = useRef(null);
  const pillRef = useRef(null);
  const pillInitializedRef = useRef(false);
  const pillNodeRef = useRef(null);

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

  // Thanh highlight trượt nảy (Lucian UX/UI #417): bám theo mục đang active
  // trong vùng cuộn của sidebar, kể cả khi đổi nhóm menu hoặc thu gọn sidebar.
  useLayoutEffect(() => {
    const nav = navRef.current;
    const pill = pillRef.current;
    if (!nav || !pill) return undefined;

    const syncPill = () => {
      const activeItem = nav.querySelector('a[aria-current="page"]');
      if (!activeItem) {
        pill.style.opacity = '0';
        return;
      }

      const containerRect = nav.getBoundingClientRect();
      const activeRect = activeItem.getBoundingClientRect();
      const py = activeRect.top - containerRect.top + nav.scrollTop;
      const height = activeItem.offsetHeight;

      // Lần đầu (F5) hoặc khi sidebar được mount lại (đổi breakpoint): đặt pill
      // đúng vị trí ngay, không trượt từ trên đỉnh xuống.
      const isFirstPaint = !pillInitializedRef.current || pillNodeRef.current !== pill;
      if (isFirstPaint) {
        pillNodeRef.current = pill;
        pill.style.transition = 'none';
        pill.style.setProperty('--py', `${py}px`);
        pill.style.height = `${height}px`;
        pill.style.opacity = '1';
        void pill.offsetWidth;
        pillInitializedRef.current = true;
        requestAnimationFrame(() => {
          pill.style.transition = '';
        });
        return;
      }

      pill.style.setProperty('--py', `${py}px`);
      pill.style.height = `${height}px`;
      pill.style.opacity = '1';
    };

    syncPill();
    const frame = requestAnimationFrame(syncPill);
    window.addEventListener('resize', syncPill);

    // Font tải xong hoặc nội dung đổi chiều cao (badge, đổi nhóm menu) có thể
    // làm lệch toạ độ → đo lại để pill luôn khớp mục đang active.
    let resizeObserver;
    if (typeof ResizeObserver === 'function' && navContentRef.current) {
      resizeObserver = new ResizeObserver(syncPill);
      resizeObserver.observe(navContentRef.current);
    }
    let cancelled = false;
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!cancelled) syncPill();
      });
    }

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', syncPill);
      resizeObserver?.disconnect();
    };
  }, [location.pathname, sidebarCollapsed, user?.role, isDesktop]);

  return (
    <div className="min-h-screen bg-[#F4F8F4] dark:bg-slate-950 flex flex-col md:flex-row">
      {/* Desktop Sidebar (>= 768px) */}
      {isDesktop && (
        <aside
          className={`fixed left-0 top-0 bottom-0 ${
            sidebarCollapsed ? 'w-20' : 'w-72'
          } transition-all duration-300 border-r border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 z-40 flex flex-col shadow-[2px_0_16px_-6px_rgba(46,155,58,0.08)] dark:shadow-none`}
        >
          <div
            className={`px-3 py-4 border-b border-slate-100 dark:border-slate-800 flex shrink-0 ${
              sidebarCollapsed ? 'flex-col items-center gap-2' : 'items-center justify-between gap-2'
            }`}
          >
            <Link
              to="/"
              className={`flex items-center gap-2.5 min-w-0 ${sidebarCollapsed ? 'justify-center' : ''}`}
              title={sidebarCollapsed ? 'Life Manager' : undefined}
            >
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#228B22] to-[#2E9B3A] flex items-center justify-center text-white font-bold text-sm shadow-sm shadow-[#228B22]/25 shrink-0">
                LM
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0">
                  <p className="font-bold text-lg text-slate-900 dark:text-slate-100 leading-tight truncate">
                    Life Manager
                  </p>
                  <p className="text-[11px] text-slate-400 truncate">Tài chính & Thời biểu</p>
                </div>
              )}
            </Link>

            <div className={`flex items-center ${sidebarCollapsed ? 'gap-1' : 'gap-1 shrink-0'}`}>
              {!sidebarCollapsed && <ThemeToggle />}
              <button
                type="button"
                onClick={toggleSidebar}
                aria-label={sidebarCollapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
                title={sidebarCollapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
                className="p-2 rounded-xl text-slate-500 hover:text-[#228B22] hover:bg-[#EAF6EB]/70 dark:text-slate-400 dark:hover:bg-slate-800 transition-colors"
              >
                {sidebarCollapsed ? (
                  <ChevronsRight className="w-4 h-4" />
                ) : (
                  <ChevronsLeft className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          <div className={`px-3 pt-3 shrink-0 ${sidebarCollapsed ? 'flex justify-center' : ''}`}>
            <Link
              to="/giao-dich?new=1"
              title="Ghi chép thu chi"
              className={
                sidebarCollapsed
                  ? 'w-11 h-11 rounded-xl bg-gradient-to-r from-[#228B22] to-[#2E9B3A] text-white flex items-center justify-center shadow-md shadow-[#228B22]/25 hover:brightness-105 active:scale-95 transition-all'
                  : 'w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#228B22] to-[#2E9B3A] text-white text-lg font-semibold shadow-md shadow-[#228B22]/25 hover:brightness-105 active:scale-[0.99] transition-all'
              }
            >
              <Plus className="w-4 h-4 stroke-[2.5] shrink-0" />
              {!sidebarCollapsed && <span className="truncate">Ghi chép thu chi</span>}
            </Link>
          </div>

          <nav ref={navRef} className="u417-nav flex-1 overflow-y-auto px-2.5 py-3">
            <div ref={pillRef} className="u417-pl" aria-hidden="true" />
            <div ref={navContentRef} className="space-y-5">
              {groups.map((group) => (
                <div key={group.label}>
                  {!sidebarCollapsed && (
                    <p className="px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 truncate">
                      {group.label}
                    </p>
                  )}
                  <div className="space-y-0.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          end={item.end}
                          title={sidebarCollapsed ? item.label : undefined}
                          className={({ isActive }) =>
                            `u417-it relative text-lg rounded-xl flex items-center transition-colors ${
                              sidebarCollapsed
                                ? 'justify-center px-2 py-2.5'
                                : 'justify-between gap-2 px-3 py-1.5'
                            } ${
                              isActive
                                ? 'text-[#228B22] font-semibold dark:text-[#78C67E]'
                                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                            }`
                          }
                        >
                          <span
                            className={`flex items-center min-w-0 ${
                              sidebarCollapsed ? 'justify-center' : 'gap-2.5'
                            }`}
                          >
                            <Icon className="w-[18px] h-[18px] shrink-0" />
                            {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                          </span>
                          {item.badgeKey === 'unread' && unreadCount > 0 && (
                            <span
                              className={
                                sidebarCollapsed
                                  ? 'absolute top-1.5 right-2 w-2 h-2 rounded-full bg-rose-500'
                                  : 'rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-semibold text-white'
                              }
                            >
                              {!sidebarCollapsed ? (unreadCount > 99 ? '99+' : unreadCount) : null}
                            </span>
                          )}
                        </NavLink>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </nav>

          <div className="p-3 border-t border-slate-100 dark:border-slate-800 space-y-2 shrink-0">
            {sidebarCollapsed ? (
              <div className="flex flex-col items-center gap-2">
                <ThemeToggle />
                <Link
                  to="/cai-dat"
                  title={user?.name || 'Hồ sơ & Cài đặt'}
                  className="p-1 rounded-xl hover:bg-[#F4F8F4] dark:hover:bg-slate-800 transition-colors"
                >
                  {avatarSrc ? (
                    <img
                      src={avatarSrc}
                      alt="Avatar"
                      className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-slate-700"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-[#EAF6EB] text-[#228B22] flex items-center justify-center text-xs font-bold">
                      {userInitial}
                    </div>
                  )}
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Đăng xuất"
                  aria-label="Đăng xuất"
                  className="p-2 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:text-slate-400 dark:hover:bg-slate-800 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <>
                <Link
                  to="/cai-dat"
                  className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-[#F4F8F4] dark:hover:bg-slate-800 transition-colors"
                >
                  {avatarSrc ? (
                    <img
                      src={avatarSrc}
                      alt="Avatar"
                      className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-slate-700"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-[#EAF6EB] text-[#228B22] flex items-center justify-center text-xs font-bold">
                      {userInitial}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-lg font-semibold text-slate-800 dark:text-slate-200 truncate">
                      {user?.name || 'Người dùng'}
                    </p>
                    <p className="text-xs text-slate-400 truncate">{user?.email}</p>
                  </div>
                </Link>
                <button onClick={handleLogout} className="w-full btn-secondary text-xs py-1.5">
                  <LogOut className="w-3.5 h-3.5" />
                  Đăng xuất
                </button>
              </>
            )}
          </div>
        </aside>
      )}

      {/* Mobile Compact Back-Navigation Header (< 768px, only on non-dashboard sub-pages) */}
      {!isDesktop && !isMobileDashboard && (
        <header className="sticky top-0 z-40 pt-[calc(env(safe-area-inset-top,0px)+8px)] pb-2.5 px-3 bg-[#F4F8F4]/90 dark:bg-[#0A0A0B]/90 backdrop-blur-xl flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
              className="w-9 h-9 rounded-full bg-white dark:bg-[#1B1B1D] border border-[#E4EEE5] dark:border-white/10 text-slate-700 dark:text-slate-200 shadow-sm flex items-center justify-center shrink-0 active:scale-95 transition-transform"
              aria-label="Quay lại"
            >
              <ArrowLeft className="w-[18px] h-[18px]" />
            </button>
            <div className="min-w-0">
              <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-slate-400 dark:text-slate-500 leading-none">
                Life Manager
              </p>
              <h1 className="mt-0.5 font-semibold text-[15px] leading-tight text-slate-900 dark:text-slate-100 truncate">
                {subPageTitle}
              </h1>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <ThemeToggle />
            <Link
              to="/thong-bao"
              className="relative w-9 h-9 rounded-full bg-white dark:bg-[#1B1B1D] border border-[#E4EEE5] dark:border-white/10 text-slate-600 dark:text-slate-300 shadow-sm flex items-center justify-center active:scale-95 transition-transform"
              aria-label="Thông báo"
            >
              <Bell className="w-[18px] h-[18px]" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-[#F4F8F4] dark:ring-[#0A0A0B]">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </Link>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="w-9 h-9 rounded-full bg-white dark:bg-[#1B1B1D] border border-[#E4EEE5] dark:border-white/10 text-slate-600 dark:text-slate-300 shadow-sm flex items-center justify-center active:scale-95 transition-transform"
              aria-label="Mở menu"
            >
              <Menu className="w-[18px] h-[18px]" />
            </button>
          </div>
        </header>
      )}

      {/* Main Content (100% full-width fluid on desktop, full-bleed hero on mobile dashboard) */}
      <div
        className={`flex-1 min-w-0 relative transition-all duration-300 ${
          isDesktop ? (sidebarCollapsed ? 'md:pl-20' : 'md:pl-72') : ''
        }`}
      >
        {!isMobileDashboard && (
          <div className="pointer-events-none absolute inset-x-0 top-0 h-56 bg-gradient-to-b from-[#EAF6EB]/70 via-[#F4F8F4]/40 to-transparent dark:from-white/[0.03] dark:via-transparent" />
        )}
        <main
          className={
            isMobileDashboard
              ? 'relative w-full max-w-none mx-0 px-0 py-0 pb-28'
              : 'relative w-full max-w-none mx-0 px-4 md:px-6 py-4 sm:py-6 pb-28 md:pb-8'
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
        <nav className="md:hidden fixed inset-x-0 bottom-0 z-40 px-3 pb-[calc(env(safe-area-inset-bottom,0px)+8px)] pt-2 pointer-events-none">
          <div className="pointer-events-auto relative rounded-[24px] border border-[#E3EEE4] dark:border-white/10 bg-white/95 dark:bg-[#141416]/95 backdrop-blur-xl shadow-[0_18px_40px_-22px_rgba(15,23,42,0.4)]">
            <div className="grid grid-cols-5 items-end px-1.5 pt-1.5 pb-1">
              {MOBILE_LEFT_TABS.map((tab) => {
                const Icon = tab.icon;
                return (
                  <NavLink
                    key={tab.to}
                    to={tab.to}
                    end={tab.end}
                    className={({ isActive }) =>
                      `flex flex-col items-center justify-center gap-1 py-0.5 text-[10px] transition-colors ${
                        isActive
                          ? 'text-primary-700 dark:text-[#78C67E] font-semibold'
                          : 'text-slate-400 dark:text-slate-500 font-medium'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <span
                          className={`flex h-7 w-10 items-center justify-center rounded-xl transition-colors ${
                            isActive ? 'bg-primary-50 dark:bg-[#1B2A1C]' : ''
                          }`}
                        >
                          <Icon className={`w-[21px] h-[21px] ${isActive ? 'stroke-[2.2]' : 'stroke-[1.8]'}`} />
                        </span>
                        <span>{tab.label}</span>
                      </>
                    )}
                  </NavLink>
                );
              })}

              <Link
                to="/giao-dich?new=1"
                aria-label="Ghi chép nhanh"
                className="flex flex-col items-center justify-center gap-1 text-[10px] font-semibold text-primary-700 dark:text-[#78C67E]"
              >
                <span className="-mt-4 w-10 h-10 rounded-2xl bg-gradient-to-br from-[#2E9B3A] to-[#228B22] text-white shadow-lg shadow-primary-600/30 ring-4 ring-[#F4F8F4] dark:ring-[#141416] flex items-center justify-center active:scale-95 transition-transform">
                  <Plus className="w-5 h-5 stroke-[2.5]" />
                </span>
                <span>Ghi chép</span>
              </Link>

              {(() => {
                const RightIcon = MOBILE_RIGHT_TAB.icon;
                return (
                  <NavLink
                    to={MOBILE_RIGHT_TAB.to}
                    className={({ isActive }) =>
                      `flex flex-col items-center justify-center gap-1 py-0.5 text-[10px] transition-colors ${
                        isActive
                          ? 'text-primary-700 dark:text-[#78C67E] font-semibold'
                          : 'text-slate-400 dark:text-slate-500 font-medium'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <span
                          className={`flex h-7 w-10 items-center justify-center rounded-xl transition-colors ${
                            isActive ? 'bg-primary-50 dark:bg-[#1B2A1C]' : ''
                          }`}
                        >
                          <RightIcon className={`w-[21px] h-[21px] ${isActive ? 'stroke-[2.2]' : 'stroke-[1.8]'}`} />
                        </span>
                        <span>{MOBILE_RIGHT_TAB.label}</span>
                      </>
                    )}
                  </NavLink>
                );
              })()}

              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className={`flex flex-col items-center justify-center gap-1 py-0.5 text-[10px] transition-colors ${
                  drawerOpen || !MOBILE_TAB_PATHS.has(location.pathname)
                    ? 'text-primary-700 dark:text-[#78C67E] font-semibold'
                    : 'text-slate-400 dark:text-slate-500 font-medium'
                }`}
              >
                <span
                  className={`flex h-7 w-10 items-center justify-center rounded-xl transition-colors ${
                    drawerOpen || !MOBILE_TAB_PATHS.has(location.pathname)
                      ? 'bg-primary-50 dark:bg-[#1B2A1C]'
                      : ''
                  }`}
                >
                  <LayoutGrid className="w-[21px] h-[21px]" />
                </span>
                <span>Thêm</span>
              </button>
            </div>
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
