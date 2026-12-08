import { api } from './client.js';
import { authStore } from '../store/useAuthStore.js';
import { clearOfflineData } from '../lib/offlineDb.js';

export const authApi = {
  register: (data) => api.post('/auth/register', data),
  login: (data) => api.post('/auth/login', data),
  forgotPassword: (data) => api.post('/auth/forgot-password', data),
  resetPassword: (data) => api.post('/auth/reset-password', data),
  refresh: (data) => api.post('/auth/refresh', data),
  logout: (data) => api.post('/auth/logout', data),
  me: () => api.get('/auth/me'),
  summary: () => api.get('/auth/me/summary'),
  activity: (params = '') => api.get(`/auth/me/activity${params}`),
  sessions: () => api.get('/auth/me/sessions'),
  revokeAllSessions: () => api.delete('/auth/me/sessions'),
  changePassword: (data) => api.post('/auth/me/change-password', data),
  updateProfile: (data) => api.patch('/auth/me', data),
  updateAvatar: (data) => api.patch('/auth/me/avatar', data),
  deleteAccount: (password) => api.delete('/auth/me', { body: { password } }),
  // User settings
  getSettings: () => api.get('/settings'),
  updateSettings: (data) => api.patch('/settings', data),
};

/** Lưu session sau khi đăng nhập / lấy thông tin me */
export async function setSession({ accessToken, refreshToken, user }) {
  const previousUserId = authStore.user?.id ?? null;
  const nextUserId = user?.id ?? null;
  // Đăng nhập tài khoản khác trên cùng trình duyệt: xóa dữ liệu offline cũ
  // TRƯỚC khi đặt token mới để không đẩy nhầm thao tác sang tài khoản khác.
  if (previousUserId && nextUserId && previousUserId !== nextUserId) {
    await clearOfflineData();
  }
  authStore.accessToken = accessToken;
  authStore.refreshToken = refreshToken;
  authStore.user = user;
  authStore.persistRefreshToSecure();
}

export async function clearSession() {
  // Xóa phiên trước để không phát sinh request mới, rồi xóa hàng đợi offline
  // và cache đọc để không đẩy nhầm dữ liệu sang tài khoản khác.
  authStore.clear();
  await clearOfflineData();
}
