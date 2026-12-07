import { z } from 'zod';
import { booleanQuery, idParams } from '../../lib/schemas.js';
import * as service from './hoa-don-dinh-ky.service.js';

const createSchema = z.object({
  id:             z.string().uuid().optional(),
  name:           z.string().trim().min(1).max(200),
  amount:         z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  rrule:          z.string().trim().min(1).max(300),
  categoryId:     z.string().uuid().nullish(),
  accountId:      z.string().uuid().nullish(),
  startDate:      z.coerce.date().optional(),
  note:           z.string().trim().max(500).nullish(),
  autoPay:        z.boolean().default(false),
  remindMinutes:  z.number().int().min(0).max(60 * 24 * 30).nullish(),
  reminderMethod: z.enum(['PUSH', 'EMAIL', 'IN_APP']).default('IN_APP'),
});

const updateSchema = createSchema
  .omit({ id: true, remindMinutes: true, reminderMethod: true })
  .extend({ isActive: z.boolean().optional() })
  .partial();

const markPaidSchema = z.object({
  transactionId: z.string().uuid().optional(), // client tự sinh để retry không tạo trùng
  accountId:     z.string().uuid().optional(),
  occurredAt:    z.coerce.date().optional(),
  note:          z.string().trim().max(500).optional(),
});

const listQuery = z.object({ isActive: booleanQuery.optional() });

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
    const input = request.body ? markPaidSchema.parse(request.body) : {};
    return service.markPaid(request.user.sub, id, input);
  });

  app.delete('/:id', async (request, reply) => {
    const { id } = idParams.parse(request.params);
    await service.remove(request.user.sub, id);
    return reply.code(204).send();
  });
}
