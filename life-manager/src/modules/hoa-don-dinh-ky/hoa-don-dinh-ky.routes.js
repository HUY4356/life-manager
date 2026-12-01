import { z } from 'zod';
import * as service from './hoa-don-dinh-ky.service.js';

const createSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(200),
  amount: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  rrule: z.string().trim().min(1).max(300),
  categoryId: z.string().uuid().nullish(),
  startDate: z.coerce.date().optional(),
  note: z.string().trim().max(500).nullish(),
  autoPay: z.boolean().default(false),
});

const updateSchema = createSchema
  .omit({ id: true })
  .extend({ isActive: z.boolean().optional() })
  .partial();

const markPaidSchema = z.object({
  accountId: z.string().uuid().optional(),
  occurredAt: z.coerce.date().optional(),
  note: z.string().trim().max(500).optional(),
});

const idParams = z.object({ id: z.string().uuid() });
const listQuery = z.object({ isActive: z.coerce.boolean().optional() });

export default async function recurringBillRoutes(app) {
  app.addHook('onRequest', app.authenticate);

  // GET /recurring-bills?isActive=true
  app.get('/', async (request) => {
    const { isActive } = listQuery.parse(request.query);
    return service.list(request.user.sub, { isActive });
  });

  app.get('/:id', async (request) => {
    const { id } = idParams.parse(request.params);
    return service.get(request.user.sub, id);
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

  // POST /recurring-bills/:id/pay — thanh toán hóa đơn
  app.post('/:id/pay', async (request) => {
    const { id } = idParams.parse(request.params);
    const input = markPaidSchema.parse(request.body);
    return service.markPaid(request.user.sub, id, input);
  });

  app.delete('/:id', async (request, reply) => {
    const { id } = idParams.parse(request.params);
    await service.remove(request.user.sub, id);
    return reply.code(204).send();
  });
}
