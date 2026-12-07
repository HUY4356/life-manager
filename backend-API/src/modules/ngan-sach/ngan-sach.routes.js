import { z } from 'zod';
import { idParams, monthParam } from '../../lib/schemas.js';
import * as service from './ngan-sach.service.js';

const periodEnum = z.enum(['WEEKLY', 'MONTHLY', 'YEARLY', 'CUSTOM']);

const upsertSchema = z.object({
  // Client offline có thể sinh sẵn ID để giữ nguyên khóa cục bộ sau khi đồng bộ.
  id:             z.string().uuid().optional(),
  categoryId:     z.string().uuid(),
  month:          monthParam,
  name:           z.string().trim().min(1).max(100).nullish(),
  period:         periodEnum.default('MONTHLY'),
  startDate:      z.coerce.date().nullish(),
  endDate:        z.coerce.date().nullish(),
  limitAmount:    z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  alertThreshold: z.number().int().min(1).max(100).default(80),
  autoAlert:      z.boolean().default(true),
  autoRenew:      z.boolean().default(false),
});

const updateSchema = upsertSchema.omit({ categoryId: true, month: true }).partial();
const listQuery = z.object({ month: monthParam });
const renewBodySchema = z.object({ sourceMonth: monthParam.optional() });

export default async function budgetRoutes(app) {
  app.addHook('onRequest', app.authenticate);

  // GET /budgets?month=2026-11
  app.get('/', async (request) => {
    const { month } = listQuery.parse(request.query);
    return service.listWithUsage(request.user.sub, month);
  });

  // Tạo mới hoặc ghi đè hạn mức của (danh mục, tháng)
  app.put('/', async (request) => {
    const input = upsertSchema.parse(request.body);
    return service.upsert(request.user.sub, input);
  });

  app.post('/', async (request, reply) => {
    const input = upsertSchema.parse(request.body);
    return reply.code(201).send(await service.upsert(request.user.sub, input));
  });

  app.patch('/:id', async (request) => {
    const { id } = idParams.parse(request.params);
    const input = updateSchema.parse(request.body);
    return service.update(request.user.sub, id, input);
  });

  /** POST /budgets/renew — Gia hạn ngân sách tự động sang tháng tiếp theo */
  app.post('/renew', async (request) => {
    const body = request.body ? renewBodySchema.parse(request.body) : {};
    return service.renewForNextMonth(request.user.sub, body.sourceMonth);
  });

  app.delete('/:id', async (request, reply) => {
    const { id } = idParams.parse(request.params);
    await service.remove(request.user.sub, id);
    return reply.code(204).send();
  });
}
