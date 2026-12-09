import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from '../../store/useThemeStore.js';
import { useQueryClient } from '../../app/providers.jsx';

export function ThemeToggle({ variant = 'icon', tone = 'default', className = '' }) {
  const { theme, isDark, setTheme, toggle } = useTheme();
  const queryClient = useQueryClient();

  const handleToggle = () => {
    toggle();
    queryClient.invalidateQueries({ queryKey: ['settings'] });
  };

  const handleSelect = (next) => {
    setTheme(next);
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
              onClick={() => handleSelect(item.id)}
              className={`inline-flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? 'bg-white dark:bg-slate-900 text-primary-700 dark:text-blue-400 shadow-sm'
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

  const toneClass =
    tone === 'hero'
      ? 'p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white backdrop-blur-sm'
      : 'p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800';

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={isDark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
      title={isDark ? 'Giao diện tối (bấm để bật sáng)' : 'Giao diện sáng (bấm để bật tối)'}
      className={`${toneClass} transition-colors ${className}`}
    >
      {isDark ? (
        <Sun className={`${tone === 'hero' ? 'w-4 h-4 text-amber-200' : 'w-5 h-5 text-amber-400'}`} />
      ) : (
        <Moon className={tone === 'hero' ? 'w-4 h-4' : 'w-5 h-5'} />
      )}
    </button>
  );
}
