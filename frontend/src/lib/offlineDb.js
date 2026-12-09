import { clear, createStore, get, set, update, del } from 'idb-keyval';

/**
 * Kho dữ liệu offline (IndexedDB).
 *
 * - outbox: hàng đợi thao tác ghi (POST/PUT/PATCH/DELETE) chưa gửi được lên server.
 * - conflicts: thao tác bị server từ chối (4xx/409) để người dùng đối chiếu.
 * - deviceId: định danh thiết bị, backend dùng cùng clientMutationId để chống trùng.
 * - syncCursor: mốc pull gia tăng gần nhất.
 * - responses: bản sao phản hồi GET để đọc khi mất mạng.
 *
 * Module này chỉ nói chuyện với IndexedDB, không gọi mạng và không import auth store
 * để tránh phụ thuộc vòng.
 */
const store = createStore('life-manager', 'offline');
// idb-keyval mở DB bằng `indexedDB.open(name)` không tăng version, nên khi DB đã
// tồn tại nó KHÔNG tạo thêm object store thứ hai. Trước đây `responses` dùng chung
// DB 'life-manager' với `offline` nên store không bao giờ được tạo và mọi lần đọc
// cache API đều thất bại âm thầm. Dùng DB riêng cho cache phản hồi để đảm bảo store
// luôn tồn tại.
const responseStore = createStore('life-manager-api-cache', 'responses');

const OUTBOX_KEY = 'outbox';
const CONFLICTS_KEY = 'conflicts';
const DEVICE_KEY = 'deviceId';
const CURSOR_KEY = 'syncCursor';
const BASELINE_KEY = 'syncBaseline';
const API_CACHE_NAME = 'lm-api-v1';

const listeners = new Set();

/** UUID v4, có fallback cho trình duyệt không hỗ trợ crypto.randomUUID (non-secure context). */
function newId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function notify() {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // Một listener lỗi không được làm hỏng các listener khác.
    }
  }
}

export function subscribeOutbox(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Định danh thiết bị ổn định cho tới khi người dùng xóa dữ liệu trình duyệt. */
export async function getDeviceId() {
  let id = await get(DEVICE_KEY, store);
  if (!id) {
    id = newId();
    await set(DEVICE_KEY, id, store);
  }
  return id;
}

export async function getSyncCursor(ownerId = null) {
  const entry = await get(CURSOR_KEY, store);
  if (!entry) return null;
  // Bản ghi cũ (trước khi có ownerId) chỉ dùng khi chưa đăng nhập.
  if (typeof entry === 'string') return ownerId ? null : entry;
  if (entry.ownerId && entry.ownerId !== ownerId) return null;
  return entry.cursor ?? null;
}

export async function setSyncCursor(cursor, ownerId = null) {
  if (!cursor) {
    const entry = await get(CURSOR_KEY, store);
    if (!entry || typeof entry === 'string' || entry.ownerId === ownerId) {
      await del(CURSOR_KEY, store);
    }
    return;
  }
  await set(CURSOR_KEY, { ownerId: ownerId ?? null, cursor }, store);
}

/** Đã pull lần đầu chưa (kể cả khi tài khoản chưa có dữ liệu nên cursor rỗng). */
export async function hasSyncBaseline(ownerId = null) {
  const entry = await get(BASELINE_KEY, store);
  if (!entry) return false;
  if (entry === true) return true;
  if (entry.ownerId && entry.ownerId !== ownerId) return false;
  return Boolean(entry.done);
}

export async function markSyncBaseline(ownerId = null) {
  await set(BASELINE_KEY, { ownerId: ownerId ?? null, done: true }, store);
}

export async function getOutbox() {
  return (await get(OUTBOX_KEY, store)) ?? [];
}

export async function getPendingCount() {
  return (await getOutbox()).length;
}

// Cùng danh sách với PUSH_ALLOWED_PREFIXES / PUSH_ALLOWED_EXACT ở backend.
const SYNCABLE_PREFIXES = [
  '/accounts',
  '/categories',
  '/transactions',
  '/transfers',
  '/budgets',
  '/savings-goals',
  '/event-groups',
  '/recurrence-rules',
  '/events',
  '/recurring-bills',
  '/debts',
  '/reminders',
  '/notifications',
  '/settings',
];
const SYNCABLE_EXACT = new Set(['PATCH /auth/me']);

// POST chỉ để đọc/kiểm tra, không được đưa vào hàng đợi ghi.
const NON_SYNCABLE_EXACT = new Set(['POST /events/check-conflict']);

// Các endpoint tạo mới nhận id UUID do client sinh (idempotent khi retry).
const CREATE_COLLECTIONS = new Set([
  '/accounts',
  '/categories',
  '/transactions',
  '/transfers',
  '/savings-goals',
  '/event-groups',
  '/recurrence-rules',
  '/events',
  '/recurring-bills',
  '/debts',
]);

export function isSyncableMutation(method, path) {
  const m = String(method ?? 'GET').toUpperCase();
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(m)) return false;
  const pathname = String(path ?? '').split('?')[0];
  if (NON_SYNCABLE_EXACT.has(`${m} ${pathname}`)) return false;
  if (SYNCABLE_EXACT.has(`${m} ${pathname}`)) return true;
  return SYNCABLE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/**
 * Gắn id do client sinh cho thao tác tạo mới.
 * Backend dùng id này trong findExistingById nên replay không tạo bản ghi trùng.
 */
export function assignClientId(method, path, body) {
  if (String(method).toUpperCase() !== 'POST') return body;
  const pathname = String(path ?? '').split('?')[0];
  if (!CREATE_COLLECTIONS.has(pathname)) return body;
  if (body && typeof body === 'object' && !Array.isArray(body) && !body.id) {
    return { ...body, id: newId() };
  }
  return body;
}

export async function enqueueMutation({ method, path, body, ownerId }) {
  const item = {
    clientMutationId: newId(),
    method: String(method).toUpperCase(),
    path,
    ...(body !== undefined ? { body } : {}),
    ...(ownerId ? { ownerId } : {}),
    createdAt: new Date().toISOString(),
  };
  // `update` đọc-ghi trong cùng một transaction IndexedDB nên hai tab
  // cùng thêm thao tác sẽ không ghi đè lên nhau.
  await update(
    OUTBOX_KEY,
    (items) => [...(Array.isArray(items) ? items : []), item],
    store,
  );
  notify();
  return item;
}

export function removeMutations(ids) {
  if (!ids.length) return Promise.resolve();
  const remove = new Set(ids);
  return update(
    OUTBOX_KEY,
    (items) =>
      (Array.isArray(items) ? items : []).filter(
        (item) => !remove.has(item.clientMutationId),
      ),
    store,
  ).then(() => notify());
}

export async function getConflicts() {
  return (await get(CONFLICTS_KEY, store)) ?? [];
}

export async function addConflicts(conflicts) {
  if (!conflicts.length) return;
  await update(
    CONFLICTS_KEY,
    (existing) => [...(Array.isArray(existing) ? existing : []), ...conflicts].slice(-100),
    store,
  );
  notify();
}

export async function clearConflicts() {
  try {
    await del(CONFLICTS_KEY, store);
  } catch {
    // IndexedDB bị chặn: không thể xóa, bỏ qua.
  }
  notify();
}

/** Xóa một số bản ghi xung đột theo clientMutationId (dùng khi người dùng chọn "thử lại" hoặc "hủy từng thao tác"). */
export async function removeConflicts(ids) {
  if (!ids.length) return Promise.resolve();
  const remove = new Set(ids);
  await update(
    CONFLICTS_KEY,
    (existing) =>
      (Array.isArray(existing) ? existing : []).filter(
        (item) => !remove.has(item.clientMutationId),
      ),
    store,
  );
  notify();
}

/**
 * Lưu bản sao phản hồi GET để đọc khi mất mạng.
 * `ownerId` giúp không trả dữ liệu của tài khoản trước cho tài khoản khác trên cùng thiết bị.
 */
export async function setCachedResponse(key, data, ownerId = null) {
  try {
    await set(key, { ownerId: ownerId ?? null, at: Date.now(), data }, responseStore);
  } catch {
    // IndexedDB đầy hoặc bị chặn: bỏ qua, không làm hỏng luồng chính.
  }
}

/** Đọc phản hồi GET đã lưu; trả `undefined` nếu không có hoặc khác người dùng. */
export async function getCachedResponse(key, ownerId = null) {
  try {
    const entry = await get(key, responseStore);
    if (!entry) return undefined;
    if (entry.ownerId && entry.ownerId !== ownerId) return undefined;
    return entry.data;
  } catch {
    return undefined;
  }
}

/** Xóa phản hồi GET đã lưu (dùng sau khi xóa mềm bản ghi khi offline để UI ẩn ngay). */
export async function removeCachedResponse(key, ownerId = null) {
  try {
    await del(key, responseStore);
  } catch {
    // IndexedDB bị chặn: bỏ qua, không làm hỏng luồng chính.
  }
  notify();
}

/** Xóa sạch hàng đợi khi đăng xuất, tránh đẩy nhầm dữ liệu sang tài khoản khác. */
export async function clearOfflineData() {
  await del(OUTBOX_KEY, store).catch(() => undefined);
  await del(CONFLICTS_KEY, store).catch(() => undefined);
  await del(CURSOR_KEY, store).catch(() => undefined);
  await del(BASELINE_KEY, store).catch(() => undefined);
  await clear(responseStore).catch(() => undefined);
  try {
    if (typeof caches !== 'undefined') {
      // Dọn cache API của phiên bản service worker cũ (nếu có).
      await caches.delete(API_CACHE_NAME);
    }
  } catch {
    // Trình duyệt không hỗ trợ Cache Storage hoặc đang ở chế độ riêng tư.
  }
  notify();
}

/** Thông tin giao thức đồng bộ (/sync/state): phiên bản, mốc thời gian server... */
const PROTOCOL_KEY = 'syncProtocol';

export async function getSyncProtocolState() {
  return get(PROTOCOL_KEY, store);
}

export async function setSyncProtocolState(state) {
  await set(PROTOCOL_KEY, { ...state, at: Date.now() }, store);
  notify();
}

/** Dữ liệu tham chiếu để cache offline (/sync/reference): danh mục chuẩn, icon, tiền tệ... */
const REFERENCE_PREFIX = 'ref:';

export async function setReferenceData(key, data) {
  try {
    await set(`${REFERENCE_PREFIX}${key}`, { at: Date.now(), data }, responseStore);
  } catch {
    // IndexedDB đầy/bị chặn: bỏ qua, không làm hỏng luồng chính.
  }
  notify();
}

export async function getReferenceData(key) {
  try {
    const entry = await get(`${REFERENCE_PREFIX}${key}`, responseStore);
    return entry ? entry.data : undefined;
  } catch {
    return undefined;
  }
}
