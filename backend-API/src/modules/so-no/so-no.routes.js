import { z } from 'zod';
import { idParams } from '../../lib/schemas.js';
import * as service from './so-no.service.js';

const debtTypeEnum = z.enum(['LEND', 'BORROW']);
const debtStatusEnum = z.enum(['OPEN', 'PARTIAL', 'SETTLED']);

const createSchema = z.object({
  id:             z.string().uuid().optional(),
  type:           debtTypeEnum,
  counterparty:   z.string().trim().min(1).max(100),
  totalAmount:    z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  interestRate:   z.number().min(0).max(100).default(0),
  startDate:      z.coerce.date(),
  dueDate:        z.coerce.date().nullish(),
  note:           z.string().trim().max(500).nullish(),
  accountId:      z.string().uuid().optional(), // ví phát sinh giao dịch ban đầu
  remindMinutes:  z.number().int().min(0).max(60 * 24 * 30).nullish(),
  reminderMethod: z.enum(['PUSH', 'EMAIL', 'IN_APP']).default('IN_APP'),
});

const updateSchema = createSchema
  .omit({ id: true, type: true, accountId: true, remindMinutes: true, reminderMethod: true })
  .extend({ status: debtStatusEnum.optional() })
  .partial();

const paymentSchema = z.object({
  id:        z.string().uuid().optional(), // client tự sinh để retry không tạo trùng
  amount:    z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  paidAt:    z.coerce.date().optional(),
  note:      z.string().trim().max(500).optional(),
  accountId: z.string().uuid().optional(), // ví trả nợ / thu nợ
});

const paymentParams = z.object({ id: z.string().uuid(), paymentId: z.string().uuid() });
const listQuery = z.object({
  status: debtStatusEnum.optional(),
  type:   debtTypeEnum.optional(),
});

export default async function debtRoutes(app) {
  app.addHook('onRequest', app.authenticate);

  // GET /debts?status=OPEN&type=BORROW
  app.get('/', async (request) => {
    const { status, type } = listQuery.parse(request.query);
    const debts = await service.list(request.user.sub, { status, type });
    return debts.map(service.withInterest);
  });

  /** GET /debts/summary — Tổng hợp tình hình vay & cho vay */
  app.get('/summary', async (request) => service.summary(request.user.sub));

  app.get('/:id', async (request) => {
    const { id } = idParams.parse(request.params);
    return service.withInterest(await service.get(request.user.sub, id));
  });

  app.post('/', async (request, reply) => {
    const input = createSchema.parse(request.body);
    return reply.code(201).send(service.withInterest(await service.create(request.user.sub, input)));
  });

  app.patch('/:id', async (request) => {
    const { id } = idParams.parse(request.params);
    const input = updateSchema.parse(request.body);
    return service.withInterest(await service.update(request.user.sub, id, input));
  });

  // POST /debts/:id/payments — ghi nhận thanh toán (có thể gắn ví tiền)
  app.post('/:id/payments', async (request, reply) => {
    const { id } = idParams.parse(request.params);
    const input = paymentSchema.parse(request.body);
    return reply.code(201).send(await service.addPayment(request.user.sub, id, input));
  });

  // DELETE /debts/:id/payments/:paymentId — xóa khoản thanh toán
  app.delete('/:id/payments/:paymentId', async (request, reply) => {
    const { id, paymentId } = paymentParams.parse(request.params);
    await service.removePayment(request.user.sub, id, paymentId);
    return reply.code(204).send();
  });

  app.delete('/:id', async (request, reply) => {
    const { id } = idParams.parse(request.params);
    await service.remove(request.user.sub, id);
    return reply.code(204).send();
  });
}
