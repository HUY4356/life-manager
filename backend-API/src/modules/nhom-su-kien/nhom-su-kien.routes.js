import { z } from 'zod';
import { idParams } from '../../lib/schemas.js';
import * as service from './nhom-su-kien.service.js';

const createSchema = z.object({
  id:    z.string().uuid().optional(),
  name:  z.string().trim().min(1).max(100),
  color: z.string().trim().max(20).nullish(),
});

const updateSchema = createSchema.omit({ id: true }).partial();

const statsQuery = z
  .object({
    from: z.coerce.date(),
    to:   z.coerce.date(),
  })
  .refine((q) => q.to > q.from, { message: '"to" phải lớn hơn "from"', path: ['to'] });

export default async function eventGroupRoutes(app) {
  app.addHook('onRequest', app.authenticate);

  app.get('/', async (request) => service.list(request.user.sub));

  /** GET /event-groups/stats?from=&to= — Thống kê thời gian theo nhóm sự kiện */
  app.get('/stats', async (request) => {
    const query = statsQuery.parse(request.query);
    return service.statsByGroup(request.user.sub, query);
  });

  app.get('/:id', async (request) => {
    const { id } = idParams.parse(request.params);
    return service.get(request.user.sub, id);
  });

  app.get('/:id/stats', async (request) => {
    const { id } = idParams.parse(request.params);
    const query = statsQuery.parse(request.query);
    return service.statsByGroup(request.user.sub, { ...query, groupId: id });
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
