/* Lucian UX/UI Prompt #219 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#219 */
import { flushSync } from 'react-dom';
import { Monitor } from 'lucide-react';
import { useTheme } from '../../store/useThemeStore.js';
import { useQueryClient } from '../../app/providers.jsx';

const REVEAL_DURATION = 700;
const REVEAL_EASING = 'cubic-bezier(0.65, 0, 0.35, 1)';

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function supportsViewTransition() {
  return typeof document !== 'undefined' && typeof document.startViewTransition === 'function';
}

/**
 * Đổi theme kèm hiệu ứng circular-reveal toàn viewport (View Transitions API).
 * Tâm vòng tròn lấy từ chính phần tử được bấm, bán kính phủ tới góc xa nhất màn hình.
 * Fallback: đổi theme tức thì khi trình duyệt không hỗ trợ hoặc người dùng bật
 * prefers-reduced-motion.
 */
export function applyThemeWithReveal(origin, mutate) {
  if (!origin || !supportsViewTransition() || prefersReducedMotion()) {
    mutate();
    return;
  }

  const rect = origin.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  const endRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  );

  let transition;
  try {
    transition = document.startViewTransition(() => {
      // flushSync để DOM (class .dark + data-theme) chốt xong trước khi
      // trình duyệt chụp snapshot "new" của transition.
      flushSync(() => mutate());
    });
  } catch {
    mutate();
    return;
  }

  transition.ready
    .then(() => {
      document.documentElement.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${endRadius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: REVEAL_DURATION,
          easing: REVEAL_EASING,
          pseudoElement: '::view-transition-new(root)',
        },
      );
    })
    .catch(() => {
      // Transition bị huỷ (ví dụ bấm liên tục) — theme đã đổi xong trong callback.
    });
}

const SUN_ICON = (
  <svg className="ux-tg-sun h-3.5 w-3.5" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
    <circle cx="8" cy="8" r="3" fill="currentColor" />
    <g stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
      <path d="M8 1.5v1.4M8 13.1v1.4M1.5 8h1.4M13.1 8h1.4M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1" />
    </g>
  </svg>
);

const MOON_ICON = (
  <svg className="ux-tg-moon h-3.5 w-3.5" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
    <path d="M13.5 9.8A5.6 5.6 0 0 1 6.2 2.5a5.6 5.6 0 1 0 7.3 7.3z" fill="currentColor" />
  </svg>
);

export function ThemeToggle({ variant = 'icon', tone = 'default', className = '' }) {
  const { theme, isDark, setTheme, toggle } = useTheme();
  const queryClient = useQueryClient();

  const persist = () => {
    queryClient.invalidateQueries({ queryKey: ['settings'] });
  };

  const handleToggle = (event) => {
    applyThemeWithReveal(event.currentTarget, () => toggle());
    persist();
  };

  const handleSelect = (event, next) => {
    if (next === theme || next === 'system') {
      setTheme(next);
      persist();
      return;
    }
    applyThemeWithReveal(event.currentTarget, () => setTheme(next));
    persist();
  };

  if (variant === 'segmented') {
    const items = [
      { id: 'light', label: 'Sáng', icon: null },
      { id: 'dark', label: 'Tối', icon: null },
      { id: 'system', label: 'Tự động', icon: Monitor },
    ];
    return (
      <div
        className={`grid grid-cols-3 gap-1 rounded-lg bg-gray-100 p-1 dark:bg-slate-800 ${className}`}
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
              onClick={(event) => handleSelect(event, item.id)}
              aria-pressed={active}
              className={`inline-flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? 'bg-white text-primary-700 shadow-sm dark:bg-slate-900 dark:text-green-400'
                  : 'text-gray-600 hover:text-gray-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {Icon ? (
                <Icon className="h-3.5 w-3.5" />
              ) : item.id === 'dark' ? (
                MOON_ICON
              ) : (
                SUN_ICON
              )}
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
      className={`ux-theme-toggle ${tone === 'hero' ? 'ux-theme-toggle--hero' : ''} ${className}`}
    >
      {SUN_ICON}
      {MOON_ICON}
    </button>
  );
}
