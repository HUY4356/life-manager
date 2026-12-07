import { z } from 'zod';
import { monthParam } from '../../lib/schemas.js';
import * as service from './tong-quan.service.js';

const dashboardQuery = z.object({
  month:        monthParam.optional(),
  upcomingDays: z.coerce.number().int().min(1).max(90).default(7),
  recent:       z.coerce.number().int().min(1).max(50).default(10),
});

export default async function dashboardRoutes(app) {
  app.addHook('onRequest', app.authenticate);

  /**
   * GET /dashboard?month=YYYY-MM&upcomingDays=7&recent=10
   * Một request trả đủ dữ liệu cho màn hình Home.
   */
  app.get('/', async (request) => {
    const query = dashboardQuery.parse(request.query);
    return service.dashboard(request.user.sub, query);
  });
}
