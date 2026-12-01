import { z } from 'zod';
import * as service from './ngan-sach.service.js';

const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Tháng phải có dạng YYYY-MM');

const upsertSchema = z.object({
  categoryId: z.string().uuid(),
  month,
  limitAmount: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});

const idParams = z.object({ id: z.string().uuid() });
const listQuery = z.object({ month });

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

  app.delete('/:id', async (request, reply) => {
    const { id } = idParams.parse(request.params);
    await service.remove(request.user.sub, id);
    return reply.code(204).send();
  });
}
