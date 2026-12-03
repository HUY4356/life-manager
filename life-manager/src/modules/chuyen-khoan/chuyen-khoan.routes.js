import { z } from 'zod';
import { idParams } from '../../lib/schemas.js';
import * as service from './chuyen-khoan.service.js';

const createSchema = z.object({
  id:         z.string().uuid().optional(),
  sourceId:   z.string().uuid(),
  destId:     z.string().uuid(),
  amount:     z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  fee:        z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).default(0),
  note:       z.string().trim().max(500).nullish(),
  occurredAt: z.coerce.date().optional(),
});

const updateSchema = createSchema.omit({ id: true }).partial();

const listQuery = z.object({
  from:      z.coerce.date().optional(),
  to:        z.coerce.date().optional(),
  accountId: z.string().uuid().optional(),
  page:      z.coerce.number().int().min(1).default(1),
  limit:     z.coerce.number().int().min(1).max(200).default(50),
});

export default async function transferRoutes(app) {
  app.addHook('onRequest', app.authenticate);

  app.get('/', async (request) => {
    const query = listQuery.parse(request.query);
    return service.list(request.user.sub, query);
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
