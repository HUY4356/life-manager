import { z } from 'zod';
import * as service from './su-kien.service.js';

const createSchema = z.object({
  id: z.string().uuid().optional(),
  groupId: z.string().uuid().nullish(),
  recurrenceRuleId: z.string().uuid().nullish(),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).nullish(),
  location: z.string().trim().max(200).nullish(),
  startAt: z.coerce.date(),
  endAt: z.coerce.date(),
  allDay: z.boolean().default(false),
  // Chuẩn iCalendar RRULE, bỏ tiền tố "RRULE:", ví dụ "FREQ=WEEKLY;BYDAY=MO,WE;COUNT=10"
  rrule: z.string().trim().max(300).nullish(),
  remindMinutes: z.number().int().min(0).max(60 * 24 * 30).nullish(),
  color: z.string().trim().max(20).nullish(),
  trangThai: z.enum(['PENDING', 'CONFIRMED', 'CANCELLED']).nullish(),
  trangThaiBan: z.boolean().default(false),
});

const updateSchema = createSchema.omit({ id: true }).partial();
const idParams = z.object({ id: z.string().uuid() });

const listQuery = z
  .object({
    from: z.coerce.date(),
    to: z.coerce.date(),
  })
  .refine((q) => q.to > q.from, { message: '"to" phải lớn hơn "from"', path: ['to'] })
  .refine((q) => q.to.getTime() - q.from.getTime() <= 366 * 24 * 60 * 60 * 1000, {
    message: 'Khoảng thời gian tối đa 366 ngày',
    path: ['to'],
  });

export default async function eventRoutes(app) {
  app.addHook('onRequest', app.authenticate);

  // GET /events?from=2026-11-01T00:00:00Z&to=2026-12-01T00:00:00Z
  app.get('/', async (request) => {
    const query = listQuery.parse(request.query);
    return service.listOccurrences(request.user.sub, query);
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
