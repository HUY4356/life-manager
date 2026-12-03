import { z } from 'zod';
import { booleanQuery, idParams } from '../../lib/schemas.js';
import * as service from './nhac-nho.service.js';

const methodEnum = z.enum(['PUSH', 'EMAIL', 'IN_APP']);
const minutesRule = z.number().int().min(0).max(60 * 24 * 30);

const createEventReminderSchema = z.object({
  id:            z.string().uuid().optional(),
  eventId:       z.string().uuid(),
  thoiGianTruoc: minutesRule,
  phuongThuc:    methodEnum.default('IN_APP'),
});

const createBillReminderSchema = z.object({
  id:              z.string().uuid().optional(),
  recurringBillId: z.string().uuid(),
  thoiGianTruoc:   minutesRule,
  phuongThuc:      methodEnum.default('IN_APP'),
});

const createDebtReminderSchema = z.object({
  id:            z.string().uuid().optional(),
  debtId:        z.string().uuid(),
  thoiGianTruoc: minutesRule,
  phuongThuc:    methodEnum.default('IN_APP'),
});

const updateSchema = z.object({
  thoiGianTruoc: minutesRule.optional(),
  phuongThuc:    methodEnum.optional(),
});

const listQuery = z.object({ isSent: booleanQuery.optional() });

export default async function reminderRoutes(app) {
  app.addHook('onRequest', app.authenticate);

  // GET /reminders?isSent=false
  app.get('/', async (request) => {
    const { isSent } = listQuery.parse(request.query);
    return service.list(request.user.sub, { isSent });
  });

  app.get('/:id', async (request) => {
    const { id } = idParams.parse(request.params);
    return service.get(request.user.sub, id);
  });

  // POST /reminders/event — nhắc cho sự kiện
  app.post('/event', async (request, reply) => {
    const input = createEventReminderSchema.parse(request.body);
    return reply.code(201).send(
      await service.createForEvent(request.user.sub, input.eventId, input),
    );
  });

  // POST /reminders/bill — nhắc cho hóa đơn định kỳ
  app.post('/bill', async (request, reply) => {
    const input = createBillReminderSchema.parse(request.body);
    return reply.code(201).send(
      await service.createForBill(request.user.sub, input.recurringBillId, input),
    );
  });

  // POST /reminders/debt — nhắc hạn chót trả nợ / thu nợ
  app.post('/debt', async (request, reply) => {
    const input = createDebtReminderSchema.parse(request.body);
    return reply.code(201).send(
      await service.createForDebt(request.user.sub, input.debtId, input),
    );
  });

  app.patch('/:id', async (request) => {
    const { id } = idParams.parse(request.params);
    const input = updateSchema.parse(request.body);
    return service.update(request.user.sub, id, input);
  });

  // DELETE /reminders/:id
  app.delete('/:id', async (request, reply) => {
    const { id } = idParams.parse(request.params);
    await service.remove(request.user.sub, id);
    return reply.code(204).send();
  });
}
