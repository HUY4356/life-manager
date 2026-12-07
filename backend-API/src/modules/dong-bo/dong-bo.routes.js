import { z } from 'zod';
import { prisma } from '../../db.js';
import * as service from './dong-bo.service.js';

const pullQuery = z.object({
  cursor:   z.string().trim().min(1).max(4000).optional(),
  limit:    z.coerce.number().int().min(1).max(500).default(200),
  entities: z.union([z.string().trim().max(500), z.array(z.string().trim().max(100)).max(20)]).optional(),
});

const pushBody = z.object({
  deviceId: z.string().trim().min(1).max(100).default('default'),
  operations: z
    .array(
      z.object({
        clientMutationId:  z.string().trim().min(1).max(100),
        method:            z.enum(['POST', 'PUT', 'PATCH', 'DELETE']),
        path:              z.string().trim().min(1).max(1000),
        body:              z.any().optional(),
        ifUnmodifiedSince: z.coerce.date().optional(),
      }),
    )
    .min(1)
    .max(service.MAX_PUSH_OPERATIONS),
});

// Các route có dạng /<resource>/:id — dùng để kiểm tra xung đột phiên bản.
const CONFLICT_MODELS = {
  accounts: 'account',
  categories: 'category',
  transactions: 'transaction',
  transfers: 'transfer',
  budgets: 'budget',
  'savings-goals': 'savingsGoal',
  'event-groups': 'eventGroup',
  'recurrence-rules': 'recurrenceRule',
  events: 'event',
  'recurring-bills': 'recurringBill',
  debts: 'debt',
};

/**
 * Kiểm tra optimistic concurrency cho các thao tác sửa/xóa.
 * Client gửi header `If-Unmodified-Since: <updatedAt>` (thường lấy từ bản ghi cục bộ).
 * Nếu server đã có bản mới hơn -> 409 SYNC_CONFLICT kèm bản ghi hiện tại để client hợp nhất.
 *
 * Không có header thì giữ nguyên hành vi cũ (last-write-wins).
 */
export function registerSyncConflictGuard(app) {
  app.addHook('preHandler', async (request, reply) => {
    const baseHeader = request.headers['if-unmodified-since'];
    if (!baseHeader) return;
    if (!['PATCH', 'PUT', 'DELETE'].includes(request.method)) return;
    if (!request.user?.sub) return;

    const routeUrl = request.routeOptions?.url ?? request.routerPath ?? '';
    // Lấy segment đầu của URL thật (ổn định kể cả khi route được đăng ký qua prefix).
    const pathname = (request.url ?? routeUrl).split('?')[0];
    const resource = pathname.split('/').filter(Boolean)[0];
    if (!resource) return;

    const model = CONFLICT_MODELS[resource];

    const raw = Array.isArray(baseHeader) ? baseHeader[0] : baseHeader;
    const baseDate = new Date(raw);
    if (Number.isNaN(baseDate.getTime())) {
      return reply.code(400).send({
        error: 'INVALID_IF_UNMODIFIED_SINCE',
        message: 'Header If-Unmodified-Since phải là thời gian ISO 8601 hợp lệ',
      });
    }

    // Hồ sơ người dùng không có :id trên URL, kiểm tra trực tiếp theo user hiện tại.
    if (resource === 'auth') {
      if (
        request.method === 'PATCH' &&
        (pathname === '/auth/me' || pathname === '/auth/me/avatar')
      ) {
        const profile = await prisma.user.findUnique({
          where: { id: request.user.sub },
          select: { updatedAt: true },
        });
        if (profile && profile.updatedAt > baseDate) {
          return reply.code(409).send({
            error: 'SYNC_CONFLICT',
            message: 'Hồ sơ đã được thay đổi ở thiết bị khác',
            server: profile,
          });
        }
      }
      return;
    }

    // Cài đặt người dùng cũng là một bản ghi duy nhất theo user (không có :id).
    if (resource === 'settings') {
      if (request.method === 'PATCH') {
        const setting = await prisma.userSetting.findUnique({
          where: { userId: request.user.sub },
          select: { updatedAt: true },
        });
        if (setting && setting.updatedAt > baseDate) {
          return reply.code(409).send({
            error: 'SYNC_CONFLICT',
            message: 'Cài đặt đã được thay đổi ở thiết bị khác',
            server: setting,
          });
        }
      }
      return;
    }

    if (!model) return;

    // Một số route con thao tác trên bản ghi khác với :id của route cha.
    // Kiểm tra xung đột trên đúng bản ghi bị sửa/xóa để tránh 409 giả.
    if (resource === 'debts' && request.params?.paymentId) {
      const payment = await prisma.debtPayment.findFirst({
        where: { id: request.params.paymentId, debt: { userId: request.user.sub } },
      });
      if (!payment) return;
      if (request.method === 'DELETE' && payment.deletedAt) return;
      if (payment.updatedAt > baseDate) {
        return reply.code(409).send({
          error: 'SYNC_CONFLICT',
          message: 'Khoản thanh toán đã được thay đổi ở thiết bị khác',
          server: payment,
        });
      }
      return;
    }

    if (resource === 'events' && request.params?.txId) {
      const tx = await prisma.transaction.findFirst({
        where: { id: request.params.txId, userId: request.user.sub },
      });
      if (!tx) return;
      if (request.method === 'DELETE' && tx.deletedAt) return;
      if (tx.updatedAt > baseDate) {
        return reply.code(409).send({
          error: 'SYNC_CONFLICT',
          message: 'Giao dịch đã được thay đổi ở thiết bị khác',
          server: tx,
        });
      }
      return;
    }

    const id = request.params?.id;
    if (!id) return;

    const row = await prisma[model].findFirst({
      where: { id, userId: request.user.sub },
    });
    // Không tìm thấy thì để route trả 404 như bình thường.
    if (!row) return;

    // Xóa lại một bản ghi đã xóa mềm coi như thành công (idempotent), không báo xung đột.
    if (request.method === 'DELETE' && row.deletedAt) return;

    if (row.updatedAt > baseDate) {
      return reply.code(409).send({
        error: 'SYNC_CONFLICT',
        message: 'Bản ghi đã được thay đổi ở thiết bị khác',
        server: row,
      });
    }
  });
}

export default async function syncRoutes(app) {
  app.addHook('onRequest', app.authenticate);

  /** GET /sync/state — thông tin giao thức, giới hạn và danh sách entity. */
  app.get('/state', async () => service.state());

  /** GET /sync/pull?cursor=&limit=&entities= — lấy thay đổi gia tăng (kể cả tombstone). */
  app.get('/pull', async (request) => {
    const query = pullQuery.parse(request.query);
    return service.pull(request.user.sub, query);
  });

  /** GET /sync/reference — danh mục chuẩn/icon/tiền tệ để cache offline. */
  app.get('/reference', async () => service.reference());

  /** POST /sync/push — chạy lại hàng đợi thao tác offline, có idempotency theo mutation id. */
  app.post('/push', async (request) => {
    const input = pushBody.parse(request.body);
    return service.push(request.server, request.user.sub, request.headers.authorization, input);
  });
}
