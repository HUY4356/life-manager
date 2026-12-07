import { get, set } from 'idb-keyval';

const ACCESS_KEY = 'lm_access_token';
const REFRESH_KEY = 'lm_refresh_token';
const USER_KEY = 'lm_user';

let listeners = [];

function notify() {
  listeners.forEach((fn) => fn());
}

export const authStore = {
  get accessToken() {
    return localStorage.getItem(ACCESS_KEY) ?? null;
  },
  set accessToken(value) {
    if (value) localStorage.setItem(ACCESS_KEY, value);
    else localStorage.removeItem(ACCESS_KEY);
    notify();
  },
  get refreshToken() {
    return localStorage.getItem(REFRESH_KEY) ?? null;
  },
  set refreshToken(value) {
    if (value) localStorage.setItem(REFRESH_KEY, value);
    else localStorage.removeItem(REFRESH_KEY);
    notify();
  },
  get user() {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },
  set user(value) {
    if (value) localStorage.setItem(USER_KEY, JSON.stringify(value));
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
    this.accessToken = null;
    this.refreshToken = null;
    this.user = null;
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