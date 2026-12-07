import { z } from 'zod';
import { idParams } from '../../lib/schemas.js';
import * as service from './lich-lap-lai.service.js';

const loaiLapEnum = z.enum(['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY']);

export const recurrenceInputSchema = z.object({
  loaiLap:       loaiLapEnum,
  khoangCach:    z.number().int().min(1).default(1),
  ngayTrongTuan: z.string().trim().regex(/^(MO|TU|WE|TH|FR|SA|SU)(,(MO|TU|WE|TH|FR|SA|SU))*$/).nullish(),
  soLanLap:      z.number().int().min(1).nullish(),
  ngayKet:       z.coerce.date().nullish(),
  ngayKetThuc:   z.coerce.date().nullish(),
});

const updateSchema = recurrenceInputSchema.partial();
const createSchema = recurrenceInputSchema.extend({ id: z.string().uuid().optional() });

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
