import { z } from 'zod';
import { booleanQuery, idParams } from '../../lib/schemas.js';
import * as service from './thong-bao.service.js';

const listQuery = z.object({
  isRead: booleanQuery.optional(),
  type:   z.enum(['REMINDER', 'BILL', 'DEBT', 'SAVINGS', 'BUDGET', 'SYSTEM']).optional(),
  page:   z.coerce.number().int().min(1).default(1),
  limit:  z.coerce.number().int().min(1).max(100).default(20),
});

export default async function notificationRoutes(app) {
  app.addHook('onRequest', app.authenticate);

  // GET /notifications?isRead=false&page=1&limit=20
  app.get('/', async (request) => {
    const query = listQuery.parse(request.query);
    return service.list(request.user.sub, query);
  });

  // GET /notifications/unread — danh sách thông báo chưa đọc
  app.get('/unread', async (request) => service.listUnread(request.user.sub));

  app.get('/:id', async (request) => {
    const { id } = idParams.parse(request.params);
    return service.get(request.user.sub, id);
  });

  // PATCH /notifications/:id/read — đánh dấu đã đọc
  app.patch('/:id/read', async (request) => {
    const { id } = idParams.parse(request.params);
    return service.markRead(request.user.sub, id);
  });

  // PATCH /notifications/:id/unread — đánh dấu chưa đọc
  app.patch('/:id/unread', async (request) => {
    const { id } = idParams.parse(request.params);
    return service.markUnread(request.user.sub, id);
  });

  // POST /notifications/read-all — đánh dấu tất cả đã đọc
  app.post('/read-all', async (request) => service.markAllRead(request.user.sub));

  // DELETE /notifications/read — xóa thông báo đã đọc
  app.delete('/read', async (request) => service.deleteRead(request.user.sub));

  app.delete('/:id', async (request, reply) => {
    const { id } = idParams.parse(request.params);
    await service.remove(request.user.sub, id);
    return reply.code(204).send();
  });
}
