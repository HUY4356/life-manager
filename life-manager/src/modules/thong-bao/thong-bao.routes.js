import { z } from 'zod';
import * as service from './thong-bao.service.js';

const idParams = z.object({ id: z.string().uuid() });

const listQuery = z.object({
  isRead: z.coerce.boolean().optional(),
  type: z.enum(['REMINDER', 'BILL', 'DEBT', 'SAVINGS', 'SYSTEM']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export default async function notificationRoutes(app) {
  app.addHook('onRequest', app.authenticate);

  // GET /notifications?isRead=false&page=1&limit=20
  app.get('/', async (request) => {
    const query = listQuery.parse(request.query);
    return service.list(request.user.sub, query);
  });

  app.get('/:id', async (request) => {
    const { id } = idParams.parse(request.params);
    return service.get(request.user.sub, id);
  });

  // PATCH /notifications/:id/read — đánh dấu đã đọc
  app.patch('/:id/read', async (request) => {
    const { id } = idParams.parse(request.params);
    return service.markRead(request.user.sub, id);
  });

  // POST /notifications/read-all — đánh dấu tất cả đã đọc
  app.post('/read-all', async (request) => {
    return service.markAllRead(request.user.sub);
  });

  // DELETE /notifications/read — xóa thông báo đã đọc
  app.delete('/read', async (request) => {
    return service.deleteRead(request.user.sub);
  });
}
