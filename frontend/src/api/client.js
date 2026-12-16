import { authStore, getCurrentUserId } from '../store/useAuthStore';
import { API_BASE_URL } from './base.js';
import {
  assignClientId,
  enqueueMutation,
  getCachedResponse,
  isSyncableMutation,
  removeCachedResponse,
  setCachedResponse,
} from '../lib/offlineDb.js';

let refreshPromise = null;

export { API_BASE_URL };

/** Chuyển đường dẫn tương đối (/uploads/...) sang URL gọi qua API proxy */
export function resolveAssetUrl(url) {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
    return url;
  }
  if (url.startsWith('/')) {
    return `${API_BASE_URL}${url}`;
  }
  return `${API_BASE_URL}/${url}`;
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

/** Lỗi mất mạng thân thiện với người dùng (không lộ "Failed to fetch"). */
function offlineError(isWrite) {
  return new ApiError(
    0,
    'OFFLINE',
    isWrite
      ? 'Cần kết nối mạng để thực hiện thao tác này.'
      : 'Không có kết nối mạng và chưa có dữ liệu đã lưu cho mục này.',
  );
}

/** Tự làm mới access token khi gặp 401 (chỉ một lượt, tránh vòng lặp) */
async function refreshAccessToken() {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    const refreshToken = authStore.refreshToken;
    if (!refreshToken) throw new ApiError(401, 'NO_REFRESH_TOKEN', 'Không có refresh token');

    try {
      const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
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

/** Lấy đường dẫn API tương đối (bỏ origin nếu input là URL đầy đủ). */
function normalizePath(input) {
  if (input.startsWith('http://') || input.startsWith('https://')) {
    try {
      const url = new URL(input);
      return `${url.pathname}${url.search}`;
    } catch {
      return input;
    }
  }
  return input;
}

/** Khóa cache đọc ổn định giữa URL tương đối và URL tuyệt đối. */
function cacheKeyFor(input) {
  const path = normalizePath(input);
  if (API_BASE_URL && path.startsWith(`${API_BASE_URL}/`)) {
    return path.slice(API_BASE_URL.length);
  }
  return path;
}

/** Phản hồi tạm cho thao tác đã xếp hàng, để UI cập nhật ngay khi offline. */
function optimisticResponse(method, path, body) {
  if (method === 'DELETE') return null;
  const pathname = path.split('?')[0];
  if (pathname === '/notifications/read-all' || pathname === '/notifications/read') {
    return { count: 0, _offline: true };
  }
  if (body && typeof body === 'object' && !Array.isArray(body)) {
    return { ...body, _offline: true };
  }
  return { _offline: true };
}

/**
 * Đưa thao tác ghi vào outbox IndexedDB khi không gọi được server.
 * Trả về { queued: false } nếu endpoint không thuộc phạm vi đồng bộ
 * (đăng nhập, upload, admin...).
 */
async function tryEnqueue(method, input, rawBody) {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    return { queued: false };
  }
  const path = normalizePath(input);
  if (!isSyncableMutation(method, path)) {
    return { queued: false };
  }

  let body;
  if (typeof rawBody === 'string') {
    try {
      body = JSON.parse(rawBody);
    } catch {
      return { queued: false };
    }
  } else if (rawBody !== undefined) {
    body = rawBody;
  }

  const finalBody = assignClientId(method, path, body);
  try {
    await enqueueMutation({
      method,
      path,
      body: finalBody,
      ownerId: getCurrentUserId(),
    });
  } catch {
    // IndexedDB bị chặn/đầy: để lỗi mạng hiện ra thay vì giả vờ đã lưu.
    return { queued: false };
  }

  // Cập nhật hồ sơ ngay trên thiết bị để sidebar/avatar phản ánh thay đổi offline.
  if (method === 'PATCH' && path.split('?')[0] === '/auth/me' && finalBody) {
    authStore.user = { ...(authStore.user ?? {}), ...finalBody };
  }

  return { queued: true, response: optimisticResponse(method, path, finalBody) };
}

/** Gửi request kèm token, tự refresh khi 401, tự xếp hàng khi offline. */
export async function request(input, options = {}) {
  const url = input.startsWith('http') ? input : `${API_BASE_URL}${input}`;
  const { offlineQueue = true, cacheResponse = true, ...fetchOptions } = options;
  const method = String(fetchOptions.method ?? 'GET').toUpperCase();
  const headers = { ...fetchOptions.headers };
  const token = authStore.accessToken;
  if (token) headers.Authorization = `Bearer ${token}`;

  // Không thử refresh token cho các endpoint xác thực công khai: 401 ở đây là
  // sai thông tin đăng nhập / token không hợp lệ, cần trả đúng lỗi cho người dùng
  // thay vì biến thành "phiên đăng nhập đã hết hạn".
  const isAuthEndpoint = /^\/auth\/(login|register|refresh|forgot-password|reset-password)(\/|$|\?)/.test(
    normalizePath(input),
  );
  const isWrite = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);
  const isRead = method === 'GET';
  const cacheKey = isRead && cacheResponse ? cacheKeyFor(input) : null;
  // Chỉ cache dữ liệu gắn với người dùng khi đã biết id, tránh lẫn dữ liệu
  // giữa các tài khoản trên cùng trình duyệt.
  const ownerId = getCurrentUserId();
  const cacheAllowed = Boolean(cacheKey) && (!token || Boolean(ownerId));

  // Đang offline: xếp hàng ngay, không chờ fetch thất bại.
  if (offlineQueue && isWrite && typeof navigator !== 'undefined' && navigator.onLine === false) {
    const queued = await tryEnqueue(method, input, fetchOptions.body);
    if (queued.queued) {
      // Xoá bản ghi đã cache để UI ẩn ngay khi người dùng xóa mềm offline.
      if (method === 'DELETE' && cacheKey) await removeCachedResponse(cacheKey, ownerId);
      return queued.response;
    }
  }

  // Đang offline: trả dữ liệu đã lưu trước khi thử mạng.
  if (cacheKey && typeof navigator !== 'undefined' && navigator.onLine === false) {
    const cached = await getCachedResponse(cacheKey, ownerId);
    if (cached !== undefined) return cached;
  }

  let res;
  try {
    res = await fetch(url, { ...fetchOptions, headers });
  } catch {
    // Mất mạng giữa chừng: thao tác ghi được xếp hàng, thao tác đọc dùng cache.
    if (offlineQueue && isWrite) {
      const queued = await tryEnqueue(method, input, fetchOptions.body);
      if (queued.queued) return queued.response;
    }
    if (cacheKey) {
      const cached = await getCachedResponse(cacheKey, ownerId);
      if (cached !== undefined) return cached;
    }
    throw offlineError(isWrite);
  }

  // Nếu 401 -> thử refresh token rồi retry 1 lần
  if (res.status === 401 && !isAuthEndpoint) {
    try {
      await refreshAccessToken();
    } catch {
      authStore.clear();
      throw new ApiError(401, 'SESSION_EXPIRED', 'Phiên đăng nhập đã hết hạn');
    }
    headers.Authorization = `Bearer ${authStore.accessToken}`;
    try {
      res = await fetch(url, { ...fetchOptions, headers });
    } catch {
      if (cacheKey) {
        const cached = await getCachedResponse(cacheKey, ownerId);
        if (cached !== undefined) return cached;
      }
      throw offlineError(isWrite);
    }
  }

  if (!res.ok) {
    let code = 'BAD_REQUEST';
    let message = 'Lỗi kết nối';
    let details;
    let body;
    try {
      body = await res.json();
      code = body.error || code;
      message = body.message || message;
      details = body.details;
    } catch {
      message = res.statusText || message;
    }

    // Service worker đời cũ có thể trả 503 OFFLINE thay vì để fetch thất bại.
    if (cacheKey && res.status === 503 && body?.error === 'OFFLINE') {
      const cached = await getCachedResponse(cacheKey, ownerId);
      if (cached !== undefined) return cached;
    }

    throw new ApiError(res.status, code, message, details);
  }

  if (res.status === 204) return null;
  const data = await res.json();
  if (cacheAllowed) {
    // Không chờ ghi cache: UI không nên bị chậm vì IndexedDB.
    setCachedResponse(cacheKey, data, ownerId);
  }
  return data;
}

/** Tải ảnh nhị phân trực tiếp lên POST /uploads?kind=avatar|receipt|other */
export async function uploadImage(file, kind = 'other') {
  if (!file || typeof file.size !== 'number') {
    throw new ApiError(400, 'EMPTY_UPLOAD', 'Chưa chọn ảnh');
  }
  try {
    return await request(`/uploads?kind=${encodeURIComponent(kind)}`, {
      method: 'POST',
      headers: { 'Content-Type': file.type || 'image/png' },
      body: file,
      // Ảnh không đồng bộ nhị phân; luôn cần mạng.
      offlineQueue: false,
    });
  } catch (err) {
    if (err instanceof ApiError) {
      // Fastify/proxy trả 413 kèm thông báo tiếng Anh ("Request body is too large")
      // hoặc trang HTML của Nginx/Render -> đổi sang thông báo thân thiện.
      if (err.status === 413) {
        const isTechnical =
          !err.message ||
          /too large|payload|entity/i.test(err.message) ||
          err.code === 'FST_ERR_CTP_BODY_TOO_LARGE';
        throw new ApiError(
          413,
          'FILE_TOO_LARGE',
          isTechnical ? 'Ảnh vượt quá giới hạn 10MB' : err.message,
        );
      }
      if (err.status === 502 || err.status === 503 || err.status === 504) {
        throw new ApiError(
          err.status,
          'UPLOAD_UNAVAILABLE',
          'Máy chủ chưa sẵn sàng hoặc tải ảnh quá lâu, vui lòng thử lại',
        );
      }
    }
    throw err;
  }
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
