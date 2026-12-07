import Fastify from 'fastify';
import crypto from 'node:crypto';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import { ZodError } from 'zod';
import { config } from './config.js';
import { prisma } from './db.js';
import { AppError } from './errors.js';
import authPlugin from './plugins/auth.js';
import { openapiSpec } from './docs/openapi.js';
import { swaggerHtml } from './docs/swagger-html.js';

// ─── Routes ───────────────────────────────────────────────────────────────────
import authRoutes           from './modules/xac-thuc/xac-thuc.routes.js';
import accountRoutes        from './modules/vi-tien/vi-tien.routes.js';
import categoryRoutes       from './modules/danh-muc/danh-muc.routes.js';
import transactionRoutes    from './modules/giao-dich/giao-dich.routes.js';
import transferRoutes       from './modules/chuyen-khoan/chuyen-khoan.routes.js';
import budgetRoutes         from './modules/ngan-sach/ngan-sach.routes.js';
import savingsGoalRoutes    from './modules/muc-tieu-tiet-kiem/muc-tieu-tiet-kiem.routes.js';
import eventGroupRoutes     from './modules/nhom-su-kien/nhom-su-kien.routes.js';
import recurrenceRuleRoutes from './modules/lich-lap-lai/lich-lap-lai.routes.js';
import eventRoutes          from './modules/su-kien/su-kien.routes.js';
import recurringBillRoutes  from './modules/hoa-don-dinh-ky/hoa-don-dinh-ky.routes.js';
import debtRoutes           from './modules/so-no/so-no.routes.js';
import reminderRoutes       from './modules/nhac-nho/nhac-nho.routes.js';
import notificationRoutes   from './modules/thong-bao/thong-bao.routes.js';
import reportRoutes         from './modules/bao-cao/bao-cao.routes.js';
import dashboardRoutes      from './modules/tong-quan/tong-quan.routes.js';
import settingsRoutes       from './modules/cai-dat/cai-dat.routes.js';
import uploadRoutes         from './modules/tep-tin/tep-tin.routes.js';
import adminRoutes, { systemPublicRoutes } from './modules/quan-tri/quan-tri.routes.js';
import syncRoutes, { registerSyncConflictGuard } from './modules/dong-bo/dong-bo.routes.js';

// Prisma trả BigInt cho số tiền; JSON mặc định không serialize được BigInt.
// Số tiền VND luôn nằm trong vùng an toàn của Number (< 9e15) nên chuyển thẳng sang số.
BigInt.prototype.toJSON = function toJSON() {
  return Number(this);
};

/**
 * Kiểm tra nhanh kết nối DB cho readiness probe.
 * Có timeout để health check không bị treo khi PostgreSQL không phản hồi.
 */
async function checkDatabase(timeoutMs = 2000) {
  let timer;
  try {
    await Promise.race([
      prisma.$queryRaw`SELECT 1`,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('DB_HEALTH_TIMEOUT')), timeoutMs);
      }),
    ]);
    return { ok: true };
  } catch (error) {
    return { ok: false, error };
  } finally {
    clearTimeout(timer);
  }
}

const REQUEST_ID_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;
// Header chỉ dùng cho các request nội bộ do /sync/push replay qua app.inject.
// Listener ở tầng http.Server bên dưới xóa header này khỏi request từ mạng,
// nên client bên ngoài không thể giả để bỏ qua rate limit.
const INTERNAL_SYNC_HEADER = 'x-internal-sync';

/** Dùng lại x-request-id do client/proxy gửi nếu hợp lệ, nếu không sinh UUID mới. */
function genReqId(request) {
  const header = request.headers['x-request-id'];
  if (typeof header === 'string' && REQUEST_ID_PATTERN.test(header)) return header;
  return crypto.randomUUID();
}

export async function buildApp({ logger = true } = {}) {
  const app = Fastify({
    logger,
    trustProxy: config.trustProxy,
    genReqId,
    // JSON tối đa 5MB; ảnh dùng POST /uploads với giới hạn riêng (UPLOAD_MAX_BYTES).
    bodyLimit: 5 * 1024 * 1024,
  });

  // Request nội bộ (app.inject) không đi qua http.Server nên giữ được header đánh dấu.
  // Request thật từ mạng bị xóa header ngay trước khi Fastify đọc, tránh bị giả mạo.
  app.server.prependListener('request', (req) => {
    delete req.headers[INTERNAL_SYNC_HEADER];
  });

  // ─── Header bảo mật & request id ────────────────────────────────────────────
  app.addHook('onSend', async (request, reply, payload) => {
    reply.header('x-request-id', request.id);
    reply.header('x-content-type-options', 'nosniff');
    reply.header('x-frame-options', 'DENY');
    reply.header('referrer-policy', 'no-referrer');
    reply.header('permissions-policy', 'geolocation=(), microphone=(), camera=()');
    reply.header('cross-origin-opener-policy', 'same-origin');
    reply.header('x-dns-prefetch-control', 'off');
    reply.header('x-xss-protection', '0');
    if (config.nodeEnv === 'production') {
      reply.header('strict-transport-security', 'max-age=15552000; includeSubDomains');
    }
    return payload;
  });

  // Gắn requestId vào mọi lỗi dạng object để client đối chiếu với log.
  app.addHook('preSerialization', async (request, reply, payload) => {
    if (
      reply.statusCode >= 400 &&
      payload &&
      typeof payload === 'object' &&
      !Array.isArray(payload) &&
      payload.error &&
      !payload.requestId
    ) {
      return { ...payload, requestId: request.id };
    }
    return payload;
  });

  await app.register(cors, {
    origin: config.corsOrigin,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    exposedHeaders: ['x-request-id'],
  });

  await app.register(rateLimit, {
    global: true,
    max: config.rateLimitMax,
    timeWindow: '1 minute',
    // Health check của Render/Docker không nên bị tính vào hạn mức.
    // Thao tác replay nội bộ của /sync/push cũng không tiêu hạn mức của client.
    allowList: (request) => {
      if (request.headers[INTERNAL_SYNC_HEADER] === '1') return true;
      const path = request.url.split('?')[0];
      return path === '/health' || path === '/health/ready';
    },
    errorResponseBuilder: (request, context) => ({
      error: 'RATE_LIMITED',
      message: `Quá nhiều yêu cầu, vui lòng thử lại sau ${context.after}`,
      requestId: request.id,
    }),
  });

  await app.register(authPlugin);
  registerSyncConflictGuard(app);

  // ─── Error handler ──────────────────────────────────────────────────────────
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ZodError) {
      return reply.code(400).send({
        error: 'VALIDATION_ERROR',
        message: 'Dữ liệu không hợp lệ',
        details: error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      });
    }
    if (error instanceof AppError) {
      return reply.code(error.statusCode).send({ error: error.code, message: error.message });
    }
    if (error.code === 'P2002') {
      return reply.code(409).send({ error: 'CONFLICT', message: 'Dữ liệu đã tồn tại' });
    }
    if (error.code === 'P2025') {
      return reply.code(404).send({ error: 'NOT_FOUND', message: 'Dữ liệu không tồn tại' });
    }
    if (error.statusCode && error.statusCode < 500) {
      return reply
        .code(error.statusCode)
        .send({ error: error.code ?? 'BAD_REQUEST', message: error.message });
    }
    request.log.error(error);
    return reply.code(500).send({ error: 'INTERNAL', message: 'Lỗi máy chủ' });
  });

  app.setNotFoundHandler((request, reply) =>
    reply.code(404).send({ error: 'NOT_FOUND', message: 'Đường dẫn không tồn tại' }),
  );

  // ─── Health ─────────────────────────────────────────────────────────────────
  app.get('/health', async () => ({ ok: true }));

  /** Readiness: chỉ trả 200 khi DB truy cập được. Dùng cho Docker/K8s/load balancer. */
  app.get('/health/ready', async (request, reply) => {
    const db = await checkDatabase();
    if (!db.ok) {
      request.log.warn({ err: db.error }, 'Readiness check: DB không phản hồi');
      return reply.code(503).send({
        ok: false,
        db: 'down',
        uptime: Math.round(process.uptime()),
      });
    }
    return {
      ok: true,
      db: 'up',
      uptime: Math.round(process.uptime()),
    };
  });

  // ─── Tài liệu API ───────────────────────────────────────────────────────────
  app.get('/', async () => ({
    name: 'Life Manager API',
    ok: true,
    docs: config.apiDocsEnabled ? '/docs' : null,
  }));

  if (config.apiDocsEnabled) {
    // Spec viết tay trong src/docs/openapi.js (không cần thêm dependency).
    app.get('/openapi.json', async () => openapiSpec);
    // Swagger UI nạp từ CDN; tắt bằng API_DOCS_ENABLED=false.
    app.get('/docs', async (request, reply) =>
      reply.type('text/html; charset=utf-8').send(swaggerHtml),
    );
  }

  // ─── Auth & User ────────────────────────────────────────────────────────────
  await app.register(authRoutes, { prefix: '/auth' });

  // ─── Cài đặt & màn hình tổng quan ───────────────────────────────────────────
  await app.register(settingsRoutes,  { prefix: '/settings' });
  await app.register(dashboardRoutes, { prefix: '/dashboard' });

  // ─── Tệp tải lên (ảnh đại diện, ảnh hóa đơn) ────────────────────────────────
  await app.register(uploadRoutes, { prefix: '/uploads' });

  // ─── Tài chính ──────────────────────────────────────────────────────────────
  await app.register(accountRoutes,       { prefix: '/accounts' });
  await app.register(categoryRoutes,      { prefix: '/categories' });
  await app.register(transactionRoutes,   { prefix: '/transactions' });
  await app.register(transferRoutes,      { prefix: '/transfers' });
  await app.register(budgetRoutes,        { prefix: '/budgets' });
  await app.register(savingsGoalRoutes,   { prefix: '/savings-goals' });
  await app.register(debtRoutes,          { prefix: '/debts' });
  await app.register(recurringBillRoutes, { prefix: '/recurring-bills' });

  // ─── Lịch & Sự kiện ─────────────────────────────────────────────────────────
  await app.register(eventGroupRoutes,     { prefix: '/event-groups' });
  await app.register(recurrenceRuleRoutes, { prefix: '/recurrence-rules' });
  await app.register(eventRoutes,          { prefix: '/events' });

  // ─── Nhắc nhở, Thông báo & Báo cáo ──────────────────────────────────────────
  await app.register(reminderRoutes,     { prefix: '/reminders' });
  await app.register(notificationRoutes, { prefix: '/notifications' });
  await app.register(reportRoutes,       { prefix: '/reports' });

  // ─── Dữ liệu dùng chung & Quản trị Admin ────────────────────────────────────
  await app.register(systemPublicRoutes, { prefix: '/system' });
  await app.register(adminRoutes,        { prefix: '/admin' });

  // ─── Đồng bộ offline ────────────────────────────────────────────────────────
  await app.register(syncRoutes, { prefix: '/sync' });

  return app;
}
