import { z } from 'zod';
import * as service from './vi-tien.service.js';

const accountTypes = ['CASH', 'BANK', 'EWALLET', 'CREDIT', 'SAVINGS'];

const createSchema = z.object({
  id: z.string().uuid().optional(), // client tự sinh để hỗ trợ offline/idempotent
  name: z.string().trim().min(1).max(100),
  type: z.enum(accountTypes).default('CASH'),
  currency: z.string().trim().length(3).toUpperCase().default('VND'),
  initialBalance: z.number().int().default(0),
});

const updateSchema = createSchema.omit({ id: true }).partial();
const idParams = z.object({ id: z.string().uuid() });

export default async function accountRoutes(app) {
  app.addHook('onRequest', app.authenticate);

  app.get('/', async (request) => service.list(request.user.sub));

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
