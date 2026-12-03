import { z } from 'zod';
import * as service from './bao-cao.service.js';

const rangeQuery = z
  .object({
    from: z.coerce.date(),
    to:   z.coerce.date(),
  })
  .refine((q) => q.to > q.from, { message: '"to" phải lớn hơn "from"', path: ['to'] });

const cashflowQuery = z
  .object({
    from:      z.coerce.date(),
    to:        z.coerce.date(),
    groupBy:   z.enum(['day', 'week', 'month']).default('day'),
    accountId: z.string().uuid().optional(),
  })
  .refine((q) => q.to > q.from, { message: '"to" phải lớn hơn "from"', path: ['to'] });

const byCategoryQuery = z
  .object({
    from:      z.coerce.date(),
    to:        z.coerce.date(),
    type:      z.enum(['INCOME', 'EXPENSE']).optional(),
    accountId: z.string().uuid().optional(),
  })
  .refine((q) => q.to > q.from, { message: '"to" phải lớn hơn "from"', path: ['to'] });

export default async function reportRoutes(app) {
  app.addHook('onRequest', app.authenticate);

  /** GET /reports/overview?from=&to= — Báo cáo tổng quan */
  app.get('/overview', async (request) => {
    const query = rangeQuery.parse(request.query);
    return service.overview(request.user.sub, query);
  });

  /** GET /reports/cashflow?from=&to=&groupBy=day|week|month — Biểu đồ dòng tiền */
  app.get('/cashflow', async (request) => {
    const query = cashflowQuery.parse(request.query);
    return service.cashflow(request.user.sub, query);
  });

  /** GET /reports/by-category?from=&to=&type=EXPENSE — Tỷ trọng theo danh mục */
  app.get('/by-category', async (request) => {
    const query = byCategoryQuery.parse(request.query);
    return service.byCategory(request.user.sub, query);
  });

  /** GET /reports/by-account?from=&to= — Dòng tiền theo từng ví */
  app.get('/by-account', async (request) => {
    const query = rangeQuery.parse(request.query);
    return service.byAccount(request.user.sub, query);
  });

  /** GET /reports/events?from=&to= — Thống kê thời gian & sự kiện */
  app.get('/events', async (request) => {
    const query = rangeQuery.parse(request.query);
    return service.eventsReport(request.user.sub, query);
  });
}
