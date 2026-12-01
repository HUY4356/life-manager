import { z } from 'zod';
import * as service from './lich-lap-lai.service.js';

const loaiLapEnum = z.enum(['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY']);

const createSchema = z.object({
  loaiLap: loaiLapEnum,
  khoangCach: z.number().int().min(1).default(1),
  soLanLap: z.number().int().min(1).nullish(),
  ngayKet: z.coerce.date().nullish(),
  ngayKetThuc: z.coerce.date().nullish(),
});

const updateSchema = createSchema.partial();
const idParams = z.object({ id: z.string().uuid() });

export default async function recurrenceRuleRoutes(app) {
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
