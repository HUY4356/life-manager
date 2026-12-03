import { z } from 'zod';
import { booleanQuery, idParams, paginationQuery } from '../../lib/schemas.js';
import * as service from './vi-tien.service.js';

const accountTypes = ['CASH', 'BANK', 'EWALLET', 'CREDIT', 'SAVINGS'];

const createSchema = z.object({
  id:             z.string().uuid().optional(),
  name:           z.string().trim().min(1).max(100),
  type:           z.enum(accountTypes).default('CASH'),
  currency:       z.string().trim().length(3).toUpperCase().default('VND'),
  initialBalance: z.number().int().default(0),
  icon:           z.string().trim().max(50).nullish(),
  color:          z.string().trim().max(20).nullish(),
  isHidden:       z.boolean().default(false),
});

const updateSchema = createSchema
  .omit({ id: true })
  .extend({ isActive: z.boolean().optional() })
  .partial();

const listQuery = z.object({
  includeLocked:  booleanQuery.default(true),
  includeHidden:  booleanQuery.default(true),
  forTransaction: booleanQuery.default(false),
});

const lockBodySchema = z.object({
  hideFromTransactions: z.boolean().default(true),
});

const deleteQuerySchema = z.object({
  transferToAccountId: z.string().uuid().optional(),
});

const statsQuerySchema = z.object({
  from: z.coerce.date().optional(),
  to:   z.coerce.date().optional(),
});

export default async function accountRoutes(app) {
  app.addHook('onRequest', app.authenticate);

  app.get('/', async (request) => {
    const query = listQuery.parse(request.query);
    return service.list(request.user.sub, query);
  });

  /** GET /accounts/summary — Tổng số dư và danh sách ví */
  app.get('/summary', async (request) => service.summary(request.user.sub));

  app.get('/:id', async (request) => {
    const { id } = idParams.parse(request.params);
    return service.get(request.user.sub, id);
  });

  /** GET /accounts/:id/transactions — Lịch sử giao dịch của ví */
  app.get('/:id/transactions', async (request) => {
    const { id } = idParams.parse(request.params);
    const query = paginationQuery.parse(request.query);
    return service.getTransactions(request.user.sub, id, query);
  });

  /** GET /accounts/:id/stats — Thống kê dòng tiền theo ví */
  app.get('/:id/stats', async (request) => {
    const { id } = idParams.parse(request.params);
    const query = statsQuerySchema.parse(request.query);
    return service.stats(request.user.sub, id, query);
  });

  app.post('/', async (request, reply) => {
    const input = createSchema.parse(request.body);
    return reply.code(201).send(await service.create(request.user.sub, input));
  });

  app.patch('/:id', async (request) => {
    const { id } = idParams.parse(request.params);
    const input = updateSchema.parse(request.body);
    return service.update(request.user.sub, id, input);
  });

  /** PATCH /accounts/:id/lock — Khóa / lưu trữ ví và ẩn khỏi thu chi */
  app.patch('/:id/lock', async (request) => {
    const { id } = idParams.parse(request.params);
    const body = request.body ? lockBodySchema.parse(request.body) : {};
    return service.lock(request.user.sub, id, body);
  });

  /** PATCH /accounts/:id/unlock — Mở khóa ví */
  app.patch('/:id/unlock', async (request) => {
    const { id } = idParams.parse(request.params);
    return service.unlock(request.user.sub, id);
  });

  /** DELETE /accounts/:id?transferToAccountId=<uuid> — Xóa ví (tùy chọn chuyển dữ liệu sang ví khác) */
  app.delete('/:id', async (request, reply) => {
    const { id } = idParams.parse(request.params);
    const { transferToAccountId } = deleteQuerySchema.parse(request.query);
    await service.remove(request.user.sub, id, { transferToAccountId });
    return reply.code(204).send();
  });
}
