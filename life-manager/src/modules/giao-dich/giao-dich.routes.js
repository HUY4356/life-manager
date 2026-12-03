import { z } from 'zod';
import { idParams } from '../../lib/schemas.js';
import * as service from './giao-dich.service.js';

const type = z.enum(['INCOME', 'EXPENSE']);
// Số tiền luôn là số nguyên dương (đơn vị nhỏ nhất của tiền tệ); loại thu/chi quyết định dấu.
const amount = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);

const createSchema = z.object({
  id:              z.string().uuid().optional(),
  accountId:       z.string().uuid(),
  categoryId:      z.string().uuid().nullish(),
  type,
  amount,
  note:            z.string().trim().max(500).nullish(),
  receiptImageUrl: z.string().trim().max(2000).nullish(),
  eventId:         z.string().uuid().nullish(),
  debtId:          z.string().uuid().nullish(),
  savingsGoalId:   z.string().uuid().nullish(),
  occurredAt:      z.coerce.date().default(() => new Date()),
});

const updateSchema = createSchema.omit({ id: true }).partial();

const listQuery = z.object({
  type:         type.optional(),
  accountId:    z.string().uuid().optional(),
  categoryId:   z.string().uuid().optional(),
  eventId:      z.string().uuid().optional(),
  debtId:       z.string().uuid().optional(),
  from:         z.coerce.date().optional(),
  to:           z.coerce.date().optional(),
  updatedSince: z.coerce.date().optional(),
  page:         z.coerce.number().int().min(1).default(1),
  limit:        z.coerce.number().int().min(1).max(200).default(50),
});

const summaryQuery = z.object({
  from:      z.coerce.date(),
  to:        z.coerce.date(),
  accountId: z.string().uuid().optional(),
});

export default async function transactionRoutes(app) {
  app.addHook('onRequest', app.authenticate);

  app.get('/', async (request) => {
    const query = listQuery.parse(request.query);
    return service.list(request.user.sub, query);
  });

  // Đặt trước '/:id' để không bị nhầm "summary" thành id
  app.get('/summary', async (request) => {
    const query = summaryQuery.parse(request.query);
    return service.summary(request.user.sub, query);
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

  app.delete('/:id', async (request, reply) => {
    const { id } = idParams.parse(request.params);
    await service.remove(request.user.sub, id);
    return reply.code(204).send();
  });
}
