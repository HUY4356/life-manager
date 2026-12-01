import { z } from 'zod';
import * as service from './danh-muc.service.js';

const createSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(100),
  type: z.enum(['INCOME', 'EXPENSE']),
  color: z.string().trim().max(20).nullish(),
  icon: z.string().trim().max(50).nullish(),
});

// Không cho đổi loại thu/chi sau khi tạo, vì sẽ làm sai lệch các giao dịch cũ
const updateSchema = createSchema.omit({ id: true, type: true }).partial();
const idParams = z.object({ id: z.string().uuid() });
const listQuery = z.object({ type: z.enum(['INCOME', 'EXPENSE']).optional() });

export default async function categoryRoutes(app) {
  app.addHook('onRequest', app.authenticate);

  app.get('/', async (request) => {
    const query = listQuery.parse(request.query);
    return service.list(request.user.sub, query);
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
