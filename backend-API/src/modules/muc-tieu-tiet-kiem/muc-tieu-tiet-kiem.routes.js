import { z } from 'zod';
import { idParams } from '../../lib/schemas.js';
import * as service from './muc-tieu-tiet-kiem.service.js';

const createSchema = z.object({
  id:            z.string().uuid().optional(),
  name:          z.string().trim().min(1).max(200),
  targetAmount:  z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  currentAmount: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).default(0),
  startDate:     z.coerce.date(),
  targetDate:    z.coerce.date().nullish(),
  icon:          z.string().trim().max(50).nullish(),
  color:         z.string().trim().max(20).nullish(),
  note:          z.string().trim().max(500).nullish(),
});

const updateSchema = createSchema
  .omit({ id: true })
  .extend({ isCompleted: z.boolean().optional() })
  .partial();

const transferGoalSchema = z.object({
  transactionId: z.string().uuid().optional(), // client tự sinh để retry không tạo trùng
  amount:        z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  accountId:     z.string().uuid().optional(), // ví trích tiền / nhận tiền
  note:          z.string().trim().max(500).optional(),
});

export default async function savingsGoalRoutes(app) {
  app.addHook('onRequest', app.authenticate);

  app.get('/', async (request) => {
    const goals = await service.list(request.user.sub);
    return goals.map(service.withProgress);
  });

  app.get('/:id', async (request) => {
    const { id } = idParams.parse(request.params);
    return service.withProgress(await service.get(request.user.sub, id));
  });

  app.post('/', async (request, reply) => {
    const input = createSchema.parse(request.body);
    const goal = await service.create(request.user.sub, input);
    return reply.code(201).send(service.withProgress(goal));
  });

  app.patch('/:id', async (request) => {
    const { id } = idParams.parse(request.params);
    const input = updateSchema.parse(request.body);
    return service.withProgress(await service.update(request.user.sub, id, input));
  });

  // POST /savings-goals/:id/deposit — trích tiền từ ví (nếu truyền accountId) vào mục tiêu
  app.post('/:id/deposit', async (request) => {
    const { id } = idParams.parse(request.params);
    const input = transferGoalSchema.parse(request.body);
    return service.withProgress(await service.deposit(request.user.sub, id, input));
  });

  // POST /savings-goals/:id/withdraw — rút tiền từ mục tiêu (có thể hoàn về ví)
  app.post('/:id/withdraw', async (request) => {
    const { id } = idParams.parse(request.params);
    const input = transferGoalSchema.parse(request.body);
    return service.withProgress(await service.withdraw(request.user.sub, id, input));
  });

  app.delete('/:id', async (request, reply) => {
    const { id } = idParams.parse(request.params);
    await service.remove(request.user.sub, id);
    return reply.code(204).send();
  });
}
