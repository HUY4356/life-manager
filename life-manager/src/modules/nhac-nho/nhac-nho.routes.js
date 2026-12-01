import { z } from 'zod';
import * as service from './nhac-nho.service.js';

const methodEnum = z.enum(['PUSH', 'EMAIL', 'IN_APP']);

const createEventReminderSchema = z.object({
  eventId: z.string().uuid(),
  thoiGianTruoc: z.number().int().min(0).max(60 * 24 * 30), // phút, tối đa 30 ngày
  phuongThuc: methodEnum.default('IN_APP'),
});

const createBillReminderSchema = z.object({
  recurringBillId: z.string().uuid(),
  thoiGianTruoc: z.number().int().min(0).max(60 * 24 * 30),
  phuongThuc: methodEnum.default('IN_APP'),
});

const idParams = z.object({ id: z.string().uuid() });
const listQuery = z.object({ isSent: z.coerce.boolean().optional() });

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

  // DELETE /reminders/:id
  app.delete('/:id', async (request, reply) => {
    const { id } = idParams.parse(request.params);
    await service.remove(request.user.sub, id);
    return reply.code(204).send();
  });
}
