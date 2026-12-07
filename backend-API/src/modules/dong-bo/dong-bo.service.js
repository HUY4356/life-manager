import { prisma } from '../../db.js';
import { AppError } from '../../errors.js';

/**
 * Đồng bộ offline.
 *
 * Mô hình:
 * - Server là nguồn dữ liệu chuẩn (source of truth).
 * - Client giữ dữ liệu cục bộ + một hàng đợi thao tác (outbox).
 * - Khi có mạng: POST /sync/push để đẩy hàng đợi, rồi GET /sync/pull để lấy thay đổi.
 * - Pull là at-least-once: client phải upsert theo id, không được giả định mỗi bản ghi
 *   chỉ xuất hiện đúng một lần (do cursor dùng mốc thời gian).
 */

const SYNC_ENTITIES = {
  profile:        { model: 'user',           where: (userId) => ({ id: userId }), profile: true },
  setting:        { model: 'userSetting',    where: (userId) => ({ userId }) },
  account:        { model: 'account',        where: (userId) => ({ userId }) },
  category:       { model: 'category',       where: (userId) => ({ userId }) },
  transaction:    { model: 'transaction',    where: (userId) => ({ userId }) },
  transfer:       { model: 'transfer',       where: (userId) => ({ userId }) },
  budget:         { model: 'budget',         where: (userId) => ({ userId }) },
  savingsGoal:    { model: 'savingsGoal',    where: (userId) => ({ userId }) },
  eventGroup:     { model: 'eventGroup',     where: (userId) => ({ userId }) },
  recurrenceRule: { model: 'recurrenceRule', where: (userId) => ({ userId }) },
  event:          { model: 'event',          where: (userId) => ({ userId }) },
  recurringBill:  { model: 'recurringBill',  where: (userId) => ({ userId }) },
  debt:           { model: 'debt',           where: (userId) => ({ userId }) },
  debtPayment:    { model: 'debtPayment',    where: (userId) => ({ debt: { userId } }) },
};

const PROFILE_SELECT = {
  id: true,
  email: true,
  username: true,
  name: true,
  phone: true,
  avatarUrl: true,
  birthDate: true,
  role: true,
  isLocked: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
};

const CURSOR_EPOCH_ID = '00000000-0000-0000-0000-000000000000';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_PULL_LIMIT = 500;
const MAX_PUSH_OPERATIONS = 100;

// Chỉ cho phép đẩy các route dữ liệu của chính người dùng. Không cho đẩy
// /sync (đệ quy), /admin, /system hoặc các route đăng nhập/đăng ký.
const PUSH_ALLOWED_PREFIXES = [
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

// Chỉ cho phép cập nhật hồ sơ qua sync, không cho đổi mật khẩu/xóa tài khoản.
const PUSH_ALLOWED_EXACT = new Set(['PATCH /auth/me']);

function encodeCursor({ t, id }) {
  return Buffer.from(JSON.stringify({ v: 1, t: t.toISOString(), id }), 'utf8').toString('base64url');
}

function decodeCursor(raw) {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    if (parsed?.v !== 1 || typeof parsed.id !== 'string' || !UUID_PATTERN.test(parsed.id)) {
      throw new Error('bad cursor');
    }
    const t = new Date(parsed.t);
    if (Number.isNaN(t.getTime())) throw new Error('bad cursor time');
    return { t, id: parsed.id };
  } catch {
    throw new AppError(400, 'Cursor đồng bộ không hợp lệ', 'INVALID_SYNC_CURSOR');
  }
}

function resolveEntities(raw) {
  if (!raw) return Object.keys(SYNC_ENTITIES);
  const list = Array.isArray(raw) ? raw : [raw];
  const names = [
    ...new Set(
      list
        .flatMap((value) => String(value).split(','))
        .map((value) => value.trim())
        .filter(Boolean),
    ),
  ];
  const unknown = names.filter((name) => !SYNC_ENTITIES[name]);
  if (unknown.length > 0) {
    throw new AppError(
      400,
      `Loại dữ liệu đồng bộ không hợp lệ: ${unknown.join(', ')}`,
      'INVALID_SYNC_ENTITY',
    );
  }
  return names;
}

/**
 * Pull gia tăng. Không truyền cursor => lấy toàn bộ dữ liệu (theo từng trang).
 * Trả cả bản ghi đã xóa mềm (deletedAt != null) để client xóa dữ liệu cục bộ.
 */
export async function pull(userId, { cursor, limit = 200, entities } = {}) {
  const safeLimit = Math.min(Math.max(Number(limit) || 200, 1), MAX_PULL_LIMIT);
  const start = decodeCursor(cursor) ?? { t: new Date(0), id: CURSOR_EPOCH_ID };
  const selected = resolveEntities(entities);

  const groups = await Promise.all(
    selected.map(async (entity) => {
      const cfg = SYNC_ENTITIES[entity];
      const rows = await prisma[cfg.model].findMany({
        where: {
          ...cfg.where(userId),
          OR: [
            { updatedAt: { gt: start.t } },
            { updatedAt: start.t, id: { gt: start.id } },
          ],
        },
        orderBy: [{ updatedAt: 'asc' }, { id: 'asc' }],
        take: safeLimit + 1,
        ...(cfg.profile && { select: PROFILE_SELECT }),
      });
      return { entity, rows };
    }),
  );

  const merged = [];
  for (const group of groups) {
    for (const row of group.rows) merged.push({ entity: group.entity, row });
  }

  merged.sort((a, b) => {
    const byTime = a.row.updatedAt.getTime() - b.row.updatedAt.getTime();
    if (byTime !== 0) return byTime;
    return a.row.id < b.row.id ? -1 : a.row.id > b.row.id ? 1 : 0;
  });

  const page = merged.slice(0, safeLimit);
  const hasMore = merged.length > safeLimit;
  const last = page[page.length - 1];

  return {
    changes: page.map(({ entity, row }) => ({
      entity,
      id: row.id,
      updatedAt: row.updatedAt,
      deletedAt: row.deletedAt ?? null,
      data: { ...row, deletedAt: row.deletedAt ?? null },
    })),
    nextCursor: last ? encodeCursor({ t: last.row.updatedAt, id: last.row.id }) : (cursor ?? null),
    hasMore,
    serverTime: new Date(),
  };
}

/** Dữ liệu tham chiếu dùng chung (danh mục chuẩn, icon, tiền tệ) để client cache offline. */
export async function reference() {
  const [categories, icons, currencies] = await Promise.all([
    prisma.standardCategory.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    }),
    prisma.iconLibrary.findMany({ orderBy: { code: 'asc' } }),
    prisma.currency.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } }),
  ]);

  return { serverTime: new Date(), categories, icons, currencies };
}

export function state() {
  return {
    protocolVersion: 1,
    serverTime: new Date(),
    entities: Object.keys(SYNC_ENTITIES),
    pull: { defaultLimit: 200, maxLimit: MAX_PULL_LIMIT },
    push: {
      maxOperations: MAX_PUSH_OPERATIONS,
      methods: ['POST', 'PUT', 'PATCH', 'DELETE'],
      allowedPrefixes: PUSH_ALLOWED_PREFIXES,
      allowedExact: [...PUSH_ALLOWED_EXACT],
    },
    notes: [
      'Pull là at-least-once: upsert theo (entity, id).',
      'Bản ghi đã xóa mềm vẫn được trả về với deletedAt != null.',
      'Gửi ifUnmodifiedSince cho thao tác sửa/xóa để nhận 409 SYNC_CONFLICT khi có xung đột.',
      'Reminder/Notification/ActivityLog là dữ liệu do server sinh, không nằm trong feed pull.',
      'Setting (cài đặt người dùng) nằm trong feed pull với entity "setting" và được cập nhật qua PATCH /settings.',
      'Tệp tải lên (/uploads) không đồng bộ nhị phân; chỉ đồng bộ URL ảnh trong dữ liệu nghiệp vụ.',
      'Nếu lọc theo entities, phải dùng cùng tập entity cho mọi lần pull gia tăng; đổi tập thì bỏ cursor.',
    ],
  };
}

function assertAllowedPushPath(method, path) {
  if (typeof path !== 'string' || !path.startsWith('/')) {
    throw new AppError(400, 'Đường dẫn thao tác đồng bộ không hợp lệ', 'INVALID_SYNC_PATH');
  }
  if (path.includes('..') || path.includes('\\') || path.includes('://')) {
    throw new AppError(400, 'Đường dẫn thao tác đồng bộ không hợp lệ', 'INVALID_SYNC_PATH');
  }
  // Chặn cả dạng mã hóa URL của '..', '/', '\' để không lách kiểm tra đường dẫn.
  const lowered = path.toLowerCase();
  if (lowered.includes('%2e') || lowered.includes('%2f') || lowered.includes('%5c')) {
    throw new AppError(400, 'Đường dẫn thao tác đồng bộ không hợp lệ', 'INVALID_SYNC_PATH');
  }

  const pathname = path.split('?')[0];
  if (PUSH_ALLOWED_EXACT.has(`${method} ${pathname}`)) return;

  const allowed = PUSH_ALLOWED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
  if (!allowed) {
    throw new AppError(
      400,
      `Không được phép đồng bộ đường dẫn ${method} ${pathname}`,
      'SYNC_PATH_NOT_ALLOWED',
    );
  }
}

function parseInjectedResponse(res) {
  if (res.statusCode === 204) return null;
  const payload = res.payload;
  if (!payload) return null;

  const contentType = String(res.headers?.['content-type'] ?? '');
  if (contentType.includes('application/json')) {
    try {
      return JSON.parse(payload);
    } catch {
      return payload;
    }
  }
  return payload;
}

/**
 * Nhận hàng đợi thao tác offline và chạy lại qua chính các route REST hiện có.
 * Nhờ vậy toàn bộ validation/nghiệp vụ (số dư, ngân sách, nhắc nhở...) được tái sử dụng.
 *
 * Mỗi thao tác có clientMutationId; kết quả 2xx được lưu lại để retry không chạy lần hai.
 * Các endpoint tạo mới đều nhận id UUID do client sinh, nên retry trực tiếp cũng an toàn.
 */
export async function push(app, userId, authorization, { deviceId = 'default', operations }) {
  const results = [];

  for (const op of operations) {
    const cached = await prisma.syncMutation.findUnique({
      where: {
        userId_deviceId_clientMutationId: {
          userId,
          deviceId,
          clientMutationId: op.clientMutationId,
        },
      },
    });

    if (cached) {
      results.push({
        clientMutationId: op.clientMutationId,
        statusCode: cached.statusCode,
        body: cached.responseText ? JSON.parse(cached.responseText) : null,
        replayed: true,
      });
      continue;
    }

    assertAllowedPushPath(op.method, op.path);

    const headers = { authorization, 'x-internal-sync': '1' };
    if (op.body !== undefined && op.body !== null) headers['content-type'] = 'application/json';
    if (op.ifUnmodifiedSince) {
      headers['if-unmodified-since'] = op.ifUnmodifiedSince.toISOString();
    }

    let res;
    try {
      res = await app.inject({
        method: op.method,
        url: op.path,
        headers,
        ...(op.body !== undefined && op.body !== null && { payload: op.body }),
      });
    } catch (err) {
      results.push({
        clientMutationId: op.clientMutationId,
        statusCode: 500,
        body: { error: 'SYNC_INJECT_FAILED', message: err.message },
        replayed: false,
      });
      continue;
    }

    let statusCode = res.statusCode;
    let body = parseInjectedResponse(res);

    // Xóa một bản ghi đã bị xóa trước đó (do retry hoặc thiết bị khác) coi như thành công.
    if (op.method === 'DELETE' && statusCode === 404) {
      statusCode = 204;
      body = null;
    }

    // Chỉ cache kết quả thành công. Lỗi 4xx/5xx để client sửa rồi retry.
    if (statusCode >= 200 && statusCode < 300) {
      try {
        await prisma.syncMutation.create({
          data: {
            userId,
            deviceId,
            clientMutationId: op.clientMutationId,
            statusCode,
            responseText: body === null ? null : JSON.stringify(body),
          },
        });
      } catch (err) {
        // Hai request đồng thời cùng mutation id: bản còn lại đã thắng.
        // Trả kết quả đã lưu của bản thắng để hai client thấy cùng một kết quả.
        if (err.code === 'P2002') {
          const winner = await prisma.syncMutation.findUnique({
            where: {
              userId_deviceId_clientMutationId: {
                userId,
                deviceId,
                clientMutationId: op.clientMutationId,
              },
            },
          });
          if (winner) {
            results.push({
              clientMutationId: op.clientMutationId,
              statusCode: winner.statusCode,
              body: winner.responseText ? JSON.parse(winner.responseText) : null,
              replayed: true,
            });
            continue;
          }
        }
        throw err;
      }
    }

    results.push({
      clientMutationId: op.clientMutationId,
      statusCode,
      body,
      replayed: false,
    });
  }

  return { results, serverTime: new Date() };
}

export { MAX_PUSH_OPERATIONS };
