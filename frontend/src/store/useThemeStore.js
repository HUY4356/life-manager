import { useSyncExternalStore } from 'react';
import { authStore } from './useAuthStore.js';
import { authApi } from '../api/auth.js';

const THEME_KEY = 'lm_theme';
const VALID_THEMES = ['light', 'dark', 'system'];

let listeners = [];
const mql =
  typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null;

function readStoredTheme() {
  try {
    const val = localStorage.getItem(THEME_KEY);
    return VALID_THEMES.includes(val) ? val : 'system';
  } catch {
    return 'system';
  }
}

let currentTheme = readStoredTheme();

function computeResolved(theme) {
  if (theme === 'dark') return 'dark';
  if (theme === 'light') return 'light';
  return mql?.matches ? 'dark' : 'light';
}

let currentResolved = computeResolved(currentTheme);

function applyDom(resolved) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const isDark = resolved === 'dark';
  root.classList.toggle('dark', isDark);
  root.setAttribute('data-theme', isDark ? 'dark' : 'light');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', isDark ? '#0f172a' : '#0095FF');
  }
}

// Khởi tạo ngay khi module được nạp
applyDom(currentResolved);

if (mql) {
  mql.addEventListener('change', () => {
    if (currentTheme !== 'system') return;
    currentResolved = computeResolved('system');
    applyDom(currentResolved);
    listeners.forEach((fn) => fn());
  });
}

function notify() {
  listeners.forEach((fn) => fn());
}

export const themeStore = {
  getTheme() {
    return currentTheme;
  },
  getResolved() {
    return currentResolved;
  },
  subscribe(fn) {
    listeners.push(fn);
    return () => {
      listeners = listeners.filter((f) => f !== fn);
    };
  },
  setTheme(next, { persistRemote = true } = {}) {
    const valid = VALID_THEMES.includes(next) ? next : 'system';
    currentTheme = valid;
    currentResolved = computeResolved(valid);
    try {
      localStorage.setItem(THEME_KEY, valid);
    } catch {
      // ignore
    }
    applyDom(currentResolved);
    notify();

    if (persistRemote && authStore.isAuthenticated) {
      authApi.updateSettings({ theme: valid }).catch(() => {
        // Không làm gián đoạn trải nghiệm UI nếu offline
      });
    }
  },
  toggle() {
    const next = currentResolved === 'dark' ? 'light' : 'dark';
    this.setTheme(next, { persistRemote: true });
    return next;
  },
};

export function useTheme() {
  const theme = useSyncExternalStore(
    themeStore.subscribe,
    () => themeStore.getTheme(),
    () => 'system',
  );
  const resolvedTheme = useSyncExternalStore(
    themeStore.subscribe,
    () => themeStore.getResolved(),
    () => 'light',
  );
  return {
    theme,
    resolvedTheme,
    isDark: resolvedTheme === 'dark',
    setTheme: (next, opts) => themeStore.setTheme(next, opts),
    toggle: () => themeStore.toggle(),
  };
}
