import { set } from 'idb-keyval';

const ACCESS_KEY = 'lm_access_token';
const REFRESH_KEY = 'lm_refresh_token';
const USER_KEY = 'lm_user';

let listeners = [];
let cachedUserRaw;
let cachedUserObj = null;

function notify() {
  listeners.forEach((fn) => fn());
}

export const authStore = {
  get accessToken() {
    return localStorage.getItem(ACCESS_KEY) ?? null;
  },
  set accessToken(value) {
    const prev = localStorage.getItem(ACCESS_KEY) ?? null;
    const next = value || null;
    if (prev === next) return;
    if (next) localStorage.setItem(ACCESS_KEY, next);
    else localStorage.removeItem(ACCESS_KEY);
    notify();
  },
  get refreshToken() {
    return localStorage.getItem(REFRESH_KEY) ?? null;
  },
  set refreshToken(value) {
    const prev = localStorage.getItem(REFRESH_KEY) ?? null;
    const next = value || null;
    if (prev === next) return;
    if (next) localStorage.setItem(REFRESH_KEY, next);
    else localStorage.removeItem(REFRESH_KEY);
    notify();
  },
  get user() {
    const raw = localStorage.getItem(USER_KEY);
    if (raw !== cachedUserRaw) {
      cachedUserRaw = raw;
      try {
        cachedUserObj = raw ? JSON.parse(raw) : null;
      } catch {
        cachedUserObj = null;
      }
    }
    return cachedUserObj;
  },
  set user(value) {
    const nextRaw = value ? JSON.stringify(value) : null;
    if (nextRaw === cachedUserRaw) return;
    cachedUserRaw = nextRaw;
    cachedUserObj = value ?? null;
    if (nextRaw) localStorage.setItem(USER_KEY, nextRaw);
    else localStorage.removeItem(USER_KEY);
    notify();
  },
  get isAuthenticated() {
    return Boolean(this.accessToken);
  },
  subscribe(fn) {
    listeners.push(fn);
    return () => {
      listeners = listeners.filter((f) => f !== fn);
    };
  },
  clear() {
    localStorage.removeItem(ACCESS_KEY);
    localStorage.removeItem(REFRESH_KEY);
    localStorage.removeItem(USER_KEY);
    cachedUserRaw = null;
    cachedUserObj = null;
    notify();
  },
  async persistRefreshToSecure() {
    // Placeholder: trên Capacitor sẽ lưu vào Capacitor Preferences / Secure Storage
    try {
      const refresh = this.refreshToken;
      if (refresh) await set(REFRESH_KEY, refresh);
    } catch {
      // ignore
    }
  },
};

/**
 * Id người dùng hiện tại. Ưu tiên hồ sơ đã tải; nếu chưa có thì đọc `sub` trong JWT.
 * Dùng để gắn chủ cho outbox/cache offline, tránh lẫn dữ liệu giữa các tài khoản.
 */
export function getCurrentUserId() {
  const fromProfile = authStore.user?.id;
  if (fromProfile) return fromProfile;

  const token = authStore.accessToken;
  if (!token) return null;
  try {
    if (typeof globalThis.atob !== 'function') return null;
    const payload = token.split('.')[1];
    if (!payload) return null;
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
    // JWT dùng base64url không padding; atob cần đủ 4 ký tự.
    const padded = normalized.padEnd(
      normalized.length + ((4 - (normalized.length % 4)) % 4),
      '=',
    );
    const decoded = JSON.parse(globalThis.atob(padded));
    return typeof decoded?.sub === 'string' ? decoded.sub : null;
  } catch {
    return null;
  }
}
