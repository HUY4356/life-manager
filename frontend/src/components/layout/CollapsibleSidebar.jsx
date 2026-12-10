/* Lucian UX/UI Prompt #417 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#417 */

import { useCallback, useId, useLayoutEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { LogOut, Plus } from 'lucide-react';
import { ThemeToggle } from '../ui/ThemeToggle.jsx';
import './CollapsibleSidebar.css';

export function CollapsibleSidebar({
  groups,
  isRail,
  onToggleRail,
  unreadCount = 0,
  user,
  avatarSrc,
  userInitial = 'U',
  onLogout,
}) {
  const location = useLocation();
  const navId = useId();
  const navRef = useRef(null);
  const [pillState, setPillState] = useState({ y: 0, visible: false });

  const syncPillPosition = useCallback(() => {
    const navEl = navRef.current;
    if (!navEl) return;
    const activeLink = navEl.querySelector('a.u417-it[aria-current="page"]');
    const activeRow = activeLink?.closest('li');
    if (activeRow) {
      setPillState({ y: activeRow.offsetTop, visible: true });
    } else {
      setPillState((prev) => ({ ...prev, visible: false }));
    }
  }, []);

  useLayoutEffect(() => {
    syncPillPosition();
  }, [location.pathname, isRail, groups, syncPillPosition]);

  const handleNavKeyDown = (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') {
      return;
    }
    const navEl = navRef.current;
    if (!navEl) return;
    const items = Array.from(navEl.querySelectorAll('a.u417-it'));
    if (items.length === 0) return;

    const currentIdx = items.indexOf(document.activeElement);
    if (currentIdx === -1 && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) return;

    e.preventDefault();
    let nextIdx = 0;
    if (e.key === 'ArrowDown') {
      nextIdx = (currentIdx + 1) % items.length;
    } else if (e.key === 'ArrowUp') {
      nextIdx = (currentIdx - 1 + items.length) % items.length;
    } else if (e.key === 'End') {
      nextIdx = items.length - 1;
    }
    items[nextIdx]?.focus();
  };

  return (
    <div className={`ux u417${isRail ? ' is-rail' : ''}`}>
      <aside className="u417-sb" aria-label="Điều hướng chính">
        {/* Brand Header */}
        <Link
          to="/"
          className="u417-hd"
          title={isRail ? 'Life Manager — Tổng quan' : undefined}
        >
          <span className="u417-mk" aria-hidden="true">
            LM
          </span>
          <span className="u417-lb u417-hd-text">
            <b>Life Manager</b>
            <small>Tài chính & Thời biểu</small>
          </span>
        </Link>

        {/* Quick Create CTA */}
        <Link
          to="/giao-dich?new=1"
          className="u417-cta"
          title={isRail ? 'Ghi chép thu chi' : undefined}
          aria-label="Ghi chép thu chi"
        >
          <Plus strokeWidth={2.5} aria-hidden="true" />
          <span className="u417-lb">Ghi chép thu chi</span>
        </Link>

        {/* Scrollable Nav Items with Sliding Pill Highlight */}
        <div className="u417-scroll">
          <ul
            id={navId}
            ref={navRef}
            className="u417-nav"
            onKeyDown={handleNavKeyDown}
          >
            <li
              className="u417-pl"
              aria-hidden="true"
              style={{
                '--py': `${pillState.y}px`,
                opacity: pillState.visible ? 1 : 0,
              }}
            />
            {groups.flatMap((group) => [
              <li key={`grp-${group.label}`} className="u417-grp" aria-hidden="true">
                <span className="u417-grp-tx">{group.label}</span>
              </li>,
              ...group.items.map((item) => {
                const Icon = item.icon;
                const badgeVal = item.badgeKey === 'unread' && unreadCount > 0 ? unreadCount : 0;
                return (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.end}
                      title={isRail ? item.label : undefined}
                      aria-label={item.label}
                      className="u417-it"
                    >
                      <Icon aria-hidden="true" />
                      <span className="u417-lb">{item.label}</span>
                      {badgeVal > 0 && (
                        <span className="u417-bd" aria-hidden="true">
                          {badgeVal > 99 ? '99+' : badgeVal}
                        </span>
                      )}
                    </NavLink>
                  </li>
                );
              }),
            ])}
          </ul>
        </div>

        {/* Footer: ThemeToggle, User Profile, Logout */}
        <div className="u417-ft">
          <div className="u417-ft-row">
            <Link
              to="/cai-dat"
              className="u417-user"
              title={isRail ? user?.name || 'Hồ sơ & Cài đặt' : undefined}
            >
              {avatarSrc ? (
                <img src={avatarSrc} alt="Avatar" className="u417-avatar" />
              ) : (
                <span className="u417-avatar-fallback">{userInitial}</span>
              )}
              <span className="u417-lb u417-user-meta">
                <strong>{user?.name || 'Người dùng'}</strong>
                <span>{user?.email}</span>
              </span>
            </Link>
            <ThemeToggle className="shrink-0" />
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="u417-logout"
            title={isRail ? 'Đăng xuất' : undefined}
            aria-label="Đăng xuất"
          >
            <LogOut aria-hidden="true" />
            <span className="u417-lb">Đăng xuất</span>
          </button>
        </div>

        {/* Floating Collapse/Expand Circular Toggle on Right Border */}
        <button
          type="button"
          className="u417-tg"
          onClick={onToggleRail}
          aria-expanded={!isRail}
          aria-controls={navId}
          aria-label={isRail ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
          title={isRail ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
        >
          <svg viewBox="0 0 12 12" aria-hidden="true">
            <path d="M7.5 2.5 4 6l3.5 3.5" />
          </svg>
        </button>
      </aside>
    </div>
  );
}
