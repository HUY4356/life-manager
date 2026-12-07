import { api } from './client.js';
import { authStore } from '../store/useAuthStore.js';

export const authApi = {
  register: (data) => api.post('/auth/register', data),
  login: (data) => api.post('/auth/login', data),
  refresh: (data) => api.post('/auth/refresh', data),
  logout: (data) => api.post('/auth/logout', data),
  me: () => api.get('/auth/me'),
  changePassword: (data) => api.post('/auth/me/change-password', data),
  updateProfile: (data) => api.patch('/auth/me', data),
  // User settings
  getSettings: () => api.get('/user-settings'),
  updateSettings: (data) => api.patch('/user-settings', data),
};

/** Lưu session sau khi đăng nhập / lấy thông tin me */
export function setSession({ accessToken, refreshToken, user }) {
  authStore.accessToken = accessToken;
  authStore.refreshToken = refreshToken;
  authStore.user = user;
  authStore.persistRefreshToSecure();
}

export function clearSession() {
  authStore.clear();
}