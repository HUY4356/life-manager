import { z } from 'zod';
import { idParams } from '../../lib/schemas.js';
import { recurrenceInputSchema } from '../lich-lap-lai/lich-lap-lai.routes.js';
import * as service from './su-kien.service.js';

const statusEnum = z.enum(['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED']);

const createSchema = z.object({
  id:               z.string().uuid().optional(),
  groupId:          z.string().uuid().nullish(),
  recurrenceRuleId: z.string().uuid().nullish(),
  recurrence:       recurrenceInputSchema.optional(),
  title:            z.string().trim().min(1).max(200),
  description:      z.string().trim().max(2000).nullish(),
  location:         z.string().trim().max(200).nullish(),
  startAt:          z.coerce.date(),
  endAt:            z.coerce.date(),
  allDay:           z.boolean().default(false),
  rrule:            z.string().trim().max(300).nullish(),
  remindMinutes:    z.number().int().min(0).max(60 * 24 * 30).nullish(),
  reminderMethod:   z.enum(['PUSH', 'EMAIL', 'IN_APP']).default('IN_APP'),
  color:            z.string().trim().max(20).nullish(),
  trangThai:        statusEnum.nullish(),
  trangThaiBan:     z.boolean().optional(),
  transactionIds:   z.array(z.string().uuid()).optional(),
  rejectOnConflict: z.boolean().default(false),
});

const updateSchema = createSchema.omit({ id: true }).partial();

const listQuery = z
  .object({
    from:      z.coerce.date().optional(),
    to:        z.coerce.date().optional(),
    view:      z.enum(['day', 'week', 'month']).optional(),
    date:      z.coerce.date().optional(),
    groupId:   z.string().uuid().optional(),
    trangThai: statusEnum.optional(),
  })
  .refine((q) => Boolean(q.view || (q.from && q.to)), {
    message: 'Cần truyền cặp (from, to) hoặc chế độ view=day|week|month',
    path: ['from'],
  })
  .refine((q) => !q.from || !q.to || q.to > q.from, {
    message: '"to" phải lớn hơn "from"',
    path: ['to'],
  })
  .refine((q) => !q.from || !q.to || q.to.getTime() - q.from.getTime() <= 366 * 24 * 60 * 60 * 1000, {
    message: 'Khoảng thời gian tối đa 366 ngày',
    path: ['to'],
  });

const conflictCheckSchema = z.object({
  startAt:        z.coerce.date(),
  endAt:          z.coerce.date(),
  excludeEventId: z.string().uuid().optional(),
});

const statusBodySchema = z.object({
  trangThai:    statusEnum,
  trangThaiBan: z.boolean().optional(),
});

const rescheduleSchema = z.object({
  startAt:          z.coerce.date(),
  endAt:            z.coerce.date(),
  rejectOnConflict: z.boolean().default(false),
});

const linkTxParams = z.object({
  id:   z.string().uuid(),
  txId: z.string().uuid(),
});

export default async function eventRoutes(app) {
  app.addHook('onRequest', app.authenticate);

  // GET /events?from=...&to=... hoặc GET /events?view=week&date=2026-12-01
  app.get('/', async (request) => {
    const query = listQuery.parse(request.query);
    return service.listOccurrences(request.user.sub, query);
  });

  /** POST /events/check-conflict — Kiểm tra trùng lịch (+kiemTraXungDot) */
  app.post('/check-conflict', async (request) => {
    const input = conflictCheckSchema.parse(request.body);
    return service.checkConflicts(request.user.sub, input);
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

  /** PATCH /events/:id/status — Cập nhật trạng thái (+capNhatTrangThai) */
  app.patch('/:id/status', async (request) => {
    const { id } = idParams.parse(request.params);
    const input = statusBodySchema.parse(request.body);
    return service.updateStatus(request.user.sub, id, input);
  });

  /** PATCH /events/:id/complete — Đánh dấu hoàn thành nhanh */
  app.patch('/:id/complete', async (request) => {
    const { id } = idParams.parse(request.params);
    return service.updateStatus(request.user.sub, id, { trangThai: 'COMPLETED', trangThaiBan: false });
  });

  /** PATCH /events/:id/reschedule — Dời lịch (+doiLich) */
  app.patch('/:id/reschedule', async (request) => {
    const { id } = idParams.parse(request.params);
    const input = rescheduleSchema.parse(request.body);
    return service.reschedule(request.user.sub, id, input);
  });

  /** POST /events/:id/transactions/:txId — Gắn giao dịch thu/chi vào sự kiện */
  app.post('/:id/transactions/:txId', async (request) => {
    const { id, txId } = linkTxParams.parse(request.params);
    return service.linkTransaction(request.user.sub, id, txId);
  });

  /** DELETE /events/:id/transactions/:txId — Gỡ giao dịch liên kết */
  app.delete('/:id/transactions/:txId', async (request) => {
    const { id, txId } = linkTxParams.parse(request.params);
    return service.unlinkTransaction(request.user.sub, id, txId);
  });

  app.delete('/:id', async (request, reply) => {
    const { id } = idParams.parse(request.params);
    await service.remove(request.user.sub, id);
    return reply.code(204).send();
  });
}
