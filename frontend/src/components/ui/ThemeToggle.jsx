/* Lucian UX/UI Prompt #219 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#219 */

import { flushSync } from 'react-dom';
import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from '../../store/useThemeStore.js';
import { useQueryClient } from '../../app/providers.jsx';
import './ThemeToggle.css';

function runWithCircularReveal(anchorEl, applyThemeChange) {
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

  if (
    typeof document === 'undefined' ||
    typeof document.startViewTransition !== 'function' ||
    prefersReduced ||
    !anchorEl
  ) {
    applyThemeChange();
    return;
  }

  const rect = anchorEl.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  const endRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  );

  const root = document.documentElement;
  let transition;
  try {
    transition = document.startViewTransition(() => {
      root.classList.add('u219-no-tr');
      flushSync(() => {
        applyThemeChange();
      });
    });
  } catch {
    root.classList.remove('u219-no-tr');
    applyThemeChange();
    return;
  }

  transition.ready
    .then(() => {
      root.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${endRadius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: 700,
          easing: 'cubic-bezier(0.65, 0, 0.35, 1)',
          pseudoElement: '::view-transition-new(root)',
        },
      );
    })
    .catch(() => {});

  transition.finished
    .finally(() => {
      root.classList.remove('u219-no-tr');
    })
    .catch(() => {});
}

export function ThemeToggle({ variant = 'icon', tone = 'default', className = '' }) {
  const { theme, isDark, setTheme, toggle } = useTheme();
  const queryClient = useQueryClient();

  const handleToggle = (e) => {
    const btn = e.currentTarget;
    runWithCircularReveal(btn, () => {
      toggle();
    });
    queryClient.invalidateQueries({ queryKey: ['settings'] });
  };

  const handleSelect = (next, e) => {
    const targetDark =
      next === 'dark'
        ? true
        : next === 'light'
          ? false
          : Boolean(window.matchMedia?.('(prefers-color-scheme: dark)')?.matches);

    if (targetDark === isDark) {
      setTheme(next);
    } else {
      const btn = e.currentTarget;
      runWithCircularReveal(btn, () => {
        setTheme(next);
      });
    }
    queryClient.invalidateQueries({ queryKey: ['settings'] });
  };

  if (variant === 'segmented') {
    const items = [
      { id: 'light', label: 'Sáng', icon: Sun },
      { id: 'dark', label: 'Tối', icon: Moon },
      { id: 'system', label: 'Tự động', icon: Monitor },
    ];
    return (
      <div
        className={`grid grid-cols-3 gap-1 rounded-lg bg-gray-100 dark:bg-slate-800 p-1 ${className}`}
        role="group"
        aria-label="Chọn giao diện"
      >
        {items.map((item) => {
          const Icon = item.icon;
          const active = theme === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={(e) => handleSelect(item.id, e)}
              className={`inline-flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? 'bg-white dark:bg-slate-900 text-primary-700 dark:text-[#6FBF73] shadow-sm'
                  : 'text-gray-600 dark:text-slate-400 hover:text-gray-900 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={isDark ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối'}
      aria-pressed={isDark}
      title={isDark ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối'}
      className={`u219-tg${tone === 'hero' ? ' u219-tg--hero' : ''}${isDark ? ' is-dark' : ''} ${className}`}
    >
      <svg className="u219-sun" viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="8" cy="8" r="3" fill="currentColor" />
        <g stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
          <path d="M8 1.5v1.4M8 13.1v1.4M1.5 8h1.4M13.1 8h1.4M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1" />
        </g>
      </svg>
      <svg className="u219-moon" viewBox="0 0 16 16" aria-hidden="true">
        <path
          d="M13.5 9.8A5.6 5.6 0 0 1 6.2 2.5a5.6 5.6 0 1 0 7.3 7.3z"
          fill="currentColor"
        />
      </svg>
    </button>
  );
}
