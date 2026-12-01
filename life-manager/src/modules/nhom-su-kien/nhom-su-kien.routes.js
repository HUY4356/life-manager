import { z } from 'zod';
import * as service from './nhom-su-kien.service.js';

const createSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(100),
  color: z.string().trim().max(20).nullish(),
});

const updateSchema = createSchema.omit({ id: true }).partial();
const idParams = z.object({ id: z.string().uuid() });

export default async function eventGroupRoutes(app) {
  app.addHook('onRequest', app.authenticate);

  // GET /event-groups
  app.get('/', async (request) => service.list(request.user.sub));

  // GET /event-groups/:id
  app.get('/:id', async (request) => {
    const { id } = idParams.parse(request.params);
    return service.get(request.user.sub, id);
  });

  // POST /event-groups
  app.post('/', async (request, reply) => {
    const input = createSchema.parse(request.body);
    return reply.code(201).send(await service.create(request.user.sub, input));
  });

  // PATCH /event-groups/:id
  app.patch('/:id', async (request) => {
    const { id } = idParams.parse(request.params);
    const input = updateSchema.parse(request.body);
    return service.update(request.user.sub, id, input);
  });

  // DELETE /event-groups/:id
  app.delete('/:id', async (request, reply) => {
    const { id } = idParams.parse(request.params);
    await service.remove(request.user.sub, id);
    return reply.code(204).send();
  });
}
