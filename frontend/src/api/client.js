import { authStore } from '../store/useAuthStore';

let refreshPromise = null;

/** Lấy base URL từ env hoặc mặc định same-origin (/api proxy qua Vite dev) */
const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '/api').replace(/\/+$/, '');
export const API_BASE_URL = BASE_URL;

/** Chuyển đường dẫn tương đối (/uploads/...) sang URL gọi qua API proxy */
export function resolveAssetUrl(url) {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
    return url;
  }
  if (url.startsWith('/')) {
    return `${BASE_URL}${url}`;
  }
  return `${BASE_URL}/${url}`;
}

/** Chuẩn hoá lỗi từ API */
export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
    this.name = 'ApiError';
  }
}

/** Tự làm mới access token khi gặp 401 (chỉ một lượt, tránh vòng lặp) */
async function refreshAccessToken() {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    const refreshToken = authStore.refreshToken;
    if (!refreshToken) throw new ApiError(401, 'NO_REFRESH_TOKEN', 'Không có refresh token');

    try {
      const res = await fetch(`${BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!res.ok) throw new Error('refresh failed');
      const data = await res.json();
      authStore.accessToken = data.accessToken;
      authStore.refreshToken = data.refreshToken ?? authStore.refreshToken;
      authStore.user = data.user ?? authStore.user;
      return data.accessToken;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

/** Gửi request kèm token, tự refresh khi 401 */
export async function request(input, options = {}) {
  const url = input.startsWith('http') ? input : `${BASE_URL}${input}`;
  const headers = { ...options.headers };
  const token = authStore.accessToken;
  if (token) headers.Authorization = `Bearer ${token}`;

  let res = await fetch(url, { ...options, headers });

  // Nếu 401 -> thử refresh token rồi retry 1 lần
  if (res.status === 401 && !options._retried) {
    try {
      await refreshAccessToken();
      headers.Authorization = `Bearer ${authStore.accessToken}`;
      res = await fetch(url, { ...options, headers, _retried: true });
    } catch {
      authStore.clear();
      throw new ApiError(401, 'SESSION_EXPIRED', 'Phiên đăng nhập đã hết hạn');
    }
  }

  if (!res.ok) {
    let code = 'BAD_REQUEST';
    let message = 'Lỗi kết nối';
    let details;
    try {
      const body = await res.json();
      code = body.error || code;
      message = body.message || message;
      details = body.details;
    } catch {
      message = res.statusText || message;
    }
    throw new ApiError(res.status, code, message, details);
  }

  if (res.status === 204) return null;
  return res.json();
}

/** Tải ảnh nhị phân trực tiếp lên POST /uploads?kind=avatar|receipt|other */
export async function uploadImage(file, kind = 'other') {
  return request(`/uploads?kind=${encodeURIComponent(kind)}`, {
    method: 'POST',
    headers: { 'Content-Type': file.type || 'image/png' },
    body: file,
  });
}

/** Helper methods */
export const api = {
  get: (path, opts) => request(path, { ...opts, method: 'GET' }),
  post: (path, body, opts = {}) =>
    request(path, {
      ...opts,
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(opts.headers ?? {}) },
      body: JSON.stringify(body ?? {}),
    }),
  put: (path, body, opts = {}) =>
    request(path, {
      ...opts,
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...(opts.headers ?? {}) },
      body: JSON.stringify(body ?? {}),
    }),
  patch: (path, body, opts = {}) =>
    request(path, {
      ...opts,
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...(opts.headers ?? {}) },
      body: JSON.stringify(body ?? {}),
    }),
  delete: (path, opts = {}) => {
    const hasBody = opts.body !== undefined;
    return request(path, {
      ...opts,
      method: 'DELETE',
      ...(hasBody && {
        headers: { 'Content-Type': 'application/json', ...(opts.headers ?? {}) },
        body: typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body),
      }),
    });
  },
};
