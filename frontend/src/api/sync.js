import { useSyncExternalStore } from 'react';
import { API_BASE_URL } from './base.js';
import { authStore, getCurrentUserId } from '../store/useAuthStore.js';
import {
  addConflicts,
  getConflicts,
  getDeviceId,
  getOutbox,
  getPendingCount,
  getReferenceData,
  getSyncCursor,
  getSyncProtocolState,
  hasSyncBaseline,
  markSyncBaseline,
  removeMutations,
  setReferenceData,
  setSyncCursor,
  setSyncProtocolState,
  subscribeOutbox,
} from '../lib/offlineDb.js';

/**
 * Đồng bộ offline.
 *
 * - Ghi khi offline: đưa thao tác vào outbox (xem client.js), rồi POST /sync/push
 *   khi có mạng. Backend chạy lại từng thao tác qua đúng route REST hiện có nên
 *   toàn bộ validation (số dư, ngân sách, nhắc nhở...) được tái sử dụng.
 * - Đọc khi offline: client.js lưu phản hồi GET vào IndexedDB và trả lại khi mất mạng.
 * - Phát hiện thay đổi từ thiết bị khác: GET /sync/pull theo cursor, nếu có thay đổi
 *   thì báo cho React Query refetch.
 */
const MAX_PUSH_OPERATIONS = 100;
const MAX_PULL_PAGES = 50;
const PULL_LIMIT = 500;
const BACKGROUND_SYNC_MS = 5 * 60_000;

const internal = {
  online: typeof navigator === 'undefined' ? true : navigator.onLine,
  pending: 0,
  syncing: false,
  conflicts: 0,
  lastSyncAt: null,
  lastChangedAt: 0,
  lastError: null,
};

let snapshot = { ...internal };
const listeners = new Set();

function emit() {
  snapshot = { ...internal };
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // Bỏ qua listener lỗi.
    }
  }
}

export function subscribeSync(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getSyncState() {
  return snapshot;
}

/** Hook React để hiển thị trạng thái offline/đang đồng bộ. */
export function useSyncStatus() {
  return useSyncExternalStore(subscribeSync, getSyncState, getSyncState);
}

async function refreshCounters() {
  try {
    const [pending, conflicts] = await Promise.all([getPendingCount(), getConflicts()]);
    internal.pending = pending;
    internal.conflicts = conflicts.length;
  } catch {
    // IndexedDB không dùng được: giữ nguyên số đếm cũ.
  }
  emit();
}

async function tryRefreshToken() {
  const refreshToken = authStore.refreshToken;
  if (!refreshToken) return false;
  try {
    const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) return false;
    const data = await res.json();
    if (data.accessToken) authStore.accessToken = data.accessToken;
    if (data.refreshToken) authStore.refreshToken = data.refreshToken;
    if (data.user) authStore.user = data.user;
    return Boolean(data.accessToken);
  } catch {
    return false;
  }
}

/** Fetch có token, tự làm mới token một lần khi 401. */
async function authedFetch(path, options = {}) {
  const url = path.startsWith('http') ? path : `${API_BASE_URL}${path}`;
  const doFetch = () =>
    fetch(url, {
      ...options,
      headers: {
        ...(options.headers ?? {}),
        Authorization: `Bearer ${authStore.accessToken}`,
      },
    });

  let res = await doFetch();
  if (res.status === 401 && (await tryRefreshToken())) {
    res = await doFetch();
  }
  // Token đã hết hạn và không làm mới được: kết thúc phiên để người dùng đăng nhập lại.
  // Outbox được giữ nguyên để đồng bộ sau khi đăng nhập lại cùng tài khoản.
  if (res.status === 401) authStore.clear();
  return res;
}

async function sendPush(deviceId, batch) {
  const payload = JSON.stringify({
    deviceId,
    operations: batch.map((item) => ({
      clientMutationId: item.clientMutationId,
      method: item.method,
      path: item.path,
      ...(item.body !== undefined ? { body: item.body } : {}),
      ...(item.ifUnmodifiedSince ? { ifUnmodifiedSince: item.ifUnmodifiedSince } : {}),
    })),
  });

  return authedFetch('/sync/push', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payload,
  });
}

function statusOf(result) {
  const value = Number(result?.statusCode);
  return Number.isFinite(value) ? value : 0;
}

/** Lỗi tạm thời: giữ thao tác lại để lần sau thử tiếp. */
function isRetryableStatus(status) {
  return status === 0 || status === 401 || status === 408 || status === 429 || status >= 500;
}

let inFlight = null;

/** Đẩy toàn bộ hàng đợi lên server. Trả về số thao tác đã đồng bộ thành công. */
export function flushOutbox() {
  if (inFlight) return inFlight;

  inFlight = (async () => {
    if (!authStore.accessToken) return 0;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return 0;

    await refreshCounters();
    if (internal.pending === 0) return 0;

    internal.syncing = true;
    emit();

    let changed = 0;
    const ownerId = getCurrentUserId();

    try {
      const deviceId = await getDeviceId();
      let guard = 0;

      // Mỗi vòng xử lý tối đa 100 thao tác; lặp tới khi hết hàng đợi.
      while (guard < 50) {
        guard += 1;
        const all = await getOutbox();
        // Chỉ đẩy thao tác của tài khoản hiện tại. Thao tác cũ không có ownerId
        // vẫn được đẩy để không bỏ sót dữ liệu trước khi nâng cấp.
        const mine = all.filter((item) => !item.ownerId || item.ownerId === ownerId);
        if (mine.length === 0) break;

        const batch = mine.slice(0, MAX_PUSH_OPERATIONS);
        const res = await sendPush(deviceId, batch);

        if (!res.ok) {
          internal.lastError = res.status === 401 ? 'AUTH' : `HTTP_${res.status}`;
          break;
        }

        const data = await res.json();
        const batchIds = new Set(batch.map((item) => item.clientMutationId));
        const done = [];
        const conflicts = [];
        let retryable = false;

        for (const result of data.results ?? []) {
          if (!batchIds.has(result.clientMutationId)) continue;

          const status = statusOf(result);
          if (status >= 200 && status < 300) {
            done.push(result.clientMutationId);
            changed += 1;
          } else if (isRetryableStatus(status)) {
            // Lỗi tạm thời phía server: giữ lại để lần sau thử tiếp.
            retryable = true;
          } else {
            // 4xx/409: thao tác không thể áp dụng, chuyển sang danh sách xung đột.
            const original = batch.find(
              (item) => item.clientMutationId === result.clientMutationId,
            );
            done.push(result.clientMutationId);
            conflicts.push({
              ...(original ?? {}),
              statusCode: status,
              error: result.body,
              at: new Date().toISOString(),
            });
          }
        }

        // Lưu xung đột trước khi xóa khỏi outbox: nếu IndexedDB lỗi thì thao tác
        // vẫn còn trong hàng đợi, không bị mất âm thầm.
        if (conflicts.length) await addConflicts(conflicts);
        await removeMutations(done);
        await refreshCounters();

        internal.lastError = conflicts.length
          ? 'CONFLICT'
          : retryable
            ? 'SERVER'
            : null;

        // Không xóa được gì hoặc còn lỗi tạm thời -> dừng, tránh vòng lặp nóng.
        if (done.length === 0 || retryable) break;
      }

      if (changed > 0) {
        internal.lastSyncAt = new Date().toISOString();
        internal.lastChangedAt = Date.now();
        internal.lastError = null;
      }
    } catch (err) {
      internal.lastError = err?.message ?? 'NETWORK';
    } finally {
      internal.syncing = false;
      await refreshCounters();
    }

    return changed;
  })();

  inFlight.then(
    () => {
      inFlight = null;
    },
    () => {
      inFlight = null;
    },
  );
  return inFlight;
}

let pullInFlight = null;

/**
 * Pull gia tăng để biết dữ liệu có thay đổi ở thiết bị khác hay không.
 * Không lưu toàn bộ payload vào bộ nhớ: React Query sẽ refetch qua REST khi có thay đổi,
 * còn dữ liệu đọc offline do client.js cache theo từng endpoint.
 */
export function pullRemoteChanges() {
  if (pullInFlight) return pullInFlight;

  pullInFlight = (async () => {
    if (!authStore.accessToken) return 0;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return 0;

    await refreshCounters();
    // Còn thao tác chờ thì chưa pull, tránh ghi đè trạng thái local bằng dữ liệu cũ.
    if (internal.pending > 0) return 0;

    let changed = 0;
    let guard = 0;
    const ownerId = getCurrentUserId();

    try {
      let cursor = await getSyncCursor(ownerId);
      // Lần pull đầu tiên chỉ lập mốc; các lần sau thấy thay đổi là refetch.
      // Dùng cờ riêng vì tài khoản mới có thể chưa có cursor (chưa có dữ liệu).
      const baselineDone = await hasSyncBaseline(ownerId);
      const hadCursor = Boolean(cursor) || baselineDone;
      while (guard < MAX_PULL_PAGES) {
        guard += 1;
        const query = new URLSearchParams({ limit: String(PULL_LIMIT) });
        if (cursor) query.set('cursor', cursor);
        const requestedCursor = cursor;

        const res = await authedFetch(`/sync/pull?${query.toString()}`);
        if (res.status === 400) {
          // Cursor không còn hợp lệ: bỏ mốc và lập lại ở lần đồng bộ sau.
          await setSyncCursor(null, ownerId);
          return 0;
        }
        if (!res.ok) return 0;

        const data = await res.json();
        changed += Array.isArray(data.changes) ? data.changes.length : 0;

        const next = data.nextCursor ?? null;
        if (next) {
          cursor = next;
          await setSyncCursor(next, ownerId);
        }

        if (!data.hasMore) break;
        if (!next || next === requestedCursor) break;
      }

      await markSyncBaseline(ownerId);

      // Lần đầu chỉ lập mốc pull; các trang vừa tải dữ liệu nên không cần refetch.
      if (hadCursor && changed > 0) {
        internal.lastSyncAt = new Date().toISOString();
        internal.lastChangedAt = Date.now();
        emit();
      }
      return changed;
    } catch {
      // Lỗi mạng trong lúc pull không ảnh hưởng hàng đợi ghi.
      return 0;
    }
  })();

  pullInFlight.then(
    () => {
      pullInFlight = null;
    },
    () => {
      pullInFlight = null;
    },
  );
  return pullInFlight;
}

/** Kiểm tra phiên bản giao thức đồng bộ từ server (/sync/state). */
export async function fetchProtocolState() {
  if (!authStore.accessToken) return null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  try {
    const res = await authedFetch('/sync/state');
    if (!res.ok) return null;
    const data = await res.json();
    await setSyncProtocolState(data);
    return data;
  } catch {
    return null;
  }
}

/** Tải dữ liệu tham chiếu để cache offline (/sync/reference). */
export async function pullReference() {
  if (!authStore.accessToken) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  try {
    const res = await authedFetch('/sync/reference');
    if (!res.ok) return;
    const data = await res.json();
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      await Promise.all(
        Object.entries(data).map(([key, value]) => setReferenceData(key, value)),
      );
    }
  } catch {
    // Lỗi tải tham chiếu không làm gián đoạn luồng đồng bộ chính.
  }
}

let syncInFlight = null;

/** Đẩy hàng đợi rồi kiểm tra thay đổi từ thiết bị khác. */
export function syncNow() {
  if (syncInFlight) return syncInFlight;

  syncInFlight = (async () => {
    const pushed = await flushOutbox();
    const pulled = await pullRemoteChanges();
    await Promise.all([fetchProtocolState(), pullReference()]).catch(() => undefined);
    return { pushed, pulled };
  })();

  syncInFlight.then(
    () => {
      syncInFlight = null;
    },
    () => {
      syncInFlight = null;
    },
  );
  return syncInFlight;
}

let initialized = false;

/** Gắn listener online/offline và tự đồng bộ khi có mạng. Gọi một lần khi app khởi động. */
export function initSync() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  subscribeOutbox(() => {
    refreshCounters();
  });

  const runSync = () => {
    syncNow().catch(() => undefined);
  };

  window.addEventListener('online', () => {
    internal.online = true;
    emit();
    runSync();
  });
  window.addEventListener('offline', () => {
    internal.online = false;
    emit();
  });

  // Mở lại tab sau một thời gian dài: kiểm tra thay đổi mới.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && navigator.onLine) runSync();
  });

  refreshCounters();
  fetchProtocolState().catch(() => undefined);
  pullReference().catch(() => undefined);
  if (navigator.onLine) {
    setTimeout(runSync, 1500);
  }

  // Định kỳ kiểm tra thay đổi từ thiết bị khác và đẩy thao tác còn sót.
  setInterval(() => {
    if (navigator.onLine) runSync();
  }, BACKGROUND_SYNC_MS);

  // Dự phòng: nếu trình duyệt không bắn sự kiện online, vẫn thử lại định kỳ.
  setInterval(() => {
    if (navigator.onLine && internal.pending > 0 && !internal.syncing) {
      runSync();
    }
  }, 60_000);
}
