import { z } from 'zod';
import { booleanQuery, idParams } from '../../lib/schemas.js';
import { runSystemJobs } from '../he-thong/scheduler.js';
import * as service from './quan-tri.service.js';

const userListQuery = z.object({
  search:   z.string().trim().optional(),
  isLocked: booleanQuery.optional(),
  role:     z.enum(['USER', 'ADMIN']).optional(),
  page:     z.coerce.number().int().min(1).default(1),
  limit:    z.coerce.number().int().min(1).max(100).default(20),
});

const lockSchema = z.object({
  reason: z.string().trim().max(300).optional(),
});

const resetPassSchema = z.object({
  newPassword: z.string().min(8).max(128).optional(),
});

const roleSchema = z.object({
  role: z.enum(['USER', 'ADMIN']),
});

const auditQuery = z.object({
  userId: z.string().uuid().optional(),
  action: z.string().trim().optional(),
  page:   z.coerce.number().int().min(1).default(1),
  limit:  z.coerce.number().int().min(1).max(100).default(30),
});

const categoryTypeQuery = z.object({
  type: z.enum(['INCOME', 'EXPENSE']).optional(),
});

const iconListQuery = z.object({
  category: z.string().trim().max(50).optional(),
});

const broadcastSchema = z.object({
  title:   z.string().trim().min(1).max(200),
  content: z.string().trim().min(1).max(2000),
  type:    z.enum(['REMINDER', 'BILL', 'DEBT', 'SAVINGS', 'BUDGET', 'SYSTEM']).default('SYSTEM'),
  userIds: z.array(z.string().uuid()).optional(),
});

const standardCatCreate = z.object({
  name:      z.string().trim().min(1).max(100),
  type:      z.enum(['INCOME', 'EXPENSE']),
  icon:      z.string().trim().max(50).nullish(),
  color:     z.string().trim().max(20).nullish(),
  sortOrder: z.number().int().min(0).default(0),
  isActive:  z.boolean().default(true),
});
const standardCatUpdate = standardCatCreate.partial();

const iconCreate = z.object({
  code:     z.string().trim().min(1).max(50),
  name:     z.string().trim().min(1).max(100),
  category: z.string().trim().max(50).nullish(),
  url:      z.string().trim().max(500).nullish(),
});
const iconUpdate = iconCreate.partial();

const currencyCreate = z.object({
  code:         z.string().trim().length(3).toUpperCase(),
  name:         z.string().trim().min(1).max(100),
  symbol:       z.string().trim().min(1).max(10),
  exchangeRate: z.number().positive().default(1),
  isDefault:    z.boolean().default(false),
  isActive:     z.boolean().default(true),
});
const currencyUpdate = currencyCreate.omit({ code: true }).partial();

/** Routes đọc dữ liệu hệ thống dùng chung cho mọi user đã đăng nhập (/system). */
export async function systemPublicRoutes(app) {
  app.addHook('onRequest', app.authenticate);

  app.get('/categories', async (request) => {
    const { type } = categoryTypeQuery.parse(request.query ?? {});
    return service.listStandardCategories({ activeOnly: true, ...(type && { type }) });
  });

  app.get('/icons', async (request) => {
    const { category } = iconListQuery.parse(request.query ?? {});
    return service.listIcons({ category });
  });

  app.get('/currencies', async () => service.listCurrencies({ activeOnly: true }));
}

/** Routes quản trị viên (/admin) — yêu cầu role = ADMIN. */
export default async function adminRoutes(app) {
  app.addHook('onRequest', app.requireAdmin);

  // ── Quản lý người dùng (Use Case 9) ─────────────────────────────────────────
  app.get('/users', async (request) => {
    const query = userListQuery.parse(request.query);
    return service.listUsers(query);
  });

  app.get('/users/:id', async (request) => {
    const { id } = idParams.parse(request.params);
    return service.getUserDetail(id);
  });

  app.patch('/users/:id/lock', async (request) => {
    const { id } = idParams.parse(request.params);
    const { reason } = request.body ? lockSchema.parse(request.body) : {};
    return service.lockUser(request.user.sub, id, reason, request.ip);
  });

  app.patch('/users/:id/unlock', async (request) => {
    const { id } = idParams.parse(request.params);
    return service.unlockUser(request.user.sub, id, request.ip);
  });

  app.post('/users/:id/reset-password', async (request) => {
    const { id } = idParams.parse(request.params);
    const { newPassword } = request.body ? resetPassSchema.parse(request.body) : {};
    return service.adminResetPassword(request.user.sub, id, newPassword, request.ip);
  });

  app.patch('/users/:id/role', async (request) => {
    const { id } = idParams.parse(request.params);
    const { role } = roleSchema.parse(request.body);
    return service.updateUserRole(request.user.sub, id, role, request.ip);
  });

  app.get('/users/:id/logs', async (request) => {
    const { id } = idParams.parse(request.params);
    const query = auditQuery.parse({ ...request.query, userId: id });
    return service.listAuditLogs(query);
  });

  app.get('/audit-logs', async (request) => {
    const query = auditQuery.parse(request.query);
    return service.listAuditLogs(query);
  });

  // ── Gửi thông báo toàn hệ thống (Use Case 2) ────────────────────────────────
  app.post('/notifications/broadcast', async (request) => {
    const input = broadcastSchema.parse(request.body);
    return service.broadcastNotification(request.user.sub, input, request.ip);
  });

  // ── Quản lý danh mục chuẩn (Use Case 10) ────────────────────────────────────
  app.get('/standard-categories', async (request) => {
    const { type } = categoryTypeQuery.parse(request.query ?? {});
    return service.listStandardCategories({ type });
  });

  app.post('/standard-categories', async (request, reply) => {
    const input = standardCatCreate.parse(request.body);
    return reply.code(201).send(await service.createStandardCategory(input));
  });

  app.patch('/standard-categories/:id', async (request) => {
    const { id } = idParams.parse(request.params);
    const input = standardCatUpdate.parse(request.body);
    return service.updateStandardCategory(id, input);
  });

  app.delete('/standard-categories/:id', async (request, reply) => {
    const { id } = idParams.parse(request.params);
    await service.deleteStandardCategory(id);
    return reply.code(204).send();
  });

  // ── Quản lý thư viện biểu tượng (Use Case 10) ───────────────────────────────
  app.get('/icons', async (request) => {
    const { category } = iconListQuery.parse(request.query ?? {});
    return service.listIcons({ category });
  });

  app.post('/icons', async (request, reply) => {
    const input = iconCreate.parse(request.body);
    return reply.code(201).send(await service.createIcon(input));
  });

  app.patch('/icons/:id', async (request) => {
    const { id } = idParams.parse(request.params);
    const input = iconUpdate.parse(request.body);
    return service.updateIcon(id, input);
  });

  app.delete('/icons/:id', async (request, reply) => {
    const { id } = idParams.parse(request.params);
    await service.deleteIcon(id);
    return reply.code(204).send();
  });

  // ── Cấu hình đơn vị tiền tệ (Use Case 10) ───────────────────────────────────
  app.get('/currencies', async () => service.listCurrencies());

  app.post('/currencies', async (request, reply) => {
    const input = currencyCreate.parse(request.body);
    return reply.code(201).send(await service.createCurrency(input));
  });

  app.patch('/currencies/:id', async (request) => {
    const { id } = idParams.parse(request.params);
    const input = currencyUpdate.parse(request.body);
    return service.updateCurrency(id, input);
  });

  app.delete('/currencies/:id', async (request, reply) => {
    const { id } = idParams.parse(request.params);
    await service.deleteCurrency(id);
    return reply.code(204).send();
  });

  // ── Chạy ngay tác vụ tự động ────────────────────────────────────────────────
  app.post('/scheduler/run', async () => runSystemJobs());
}
