import { z } from 'zod';
import { config } from '../../config.js';
import { AppError } from '../../errors.js';
import { idParams } from '../../lib/schemas.js';
import * as service from './tep-tin.service.js';

const uploadQuery = z.object({
  kind: z.enum(['avatar', 'receipt', 'other']).default('other'),
});

export default async function uploadRoutes(app) {
  // Nhận ảnh dạng nhị phân thô (Content-Type: image/*) — không cần multipart,
  // nên không phải thêm dependency @fastify/multipart.
  app.addContentTypeParser(/^image\//, { parseAs: 'buffer' }, (request, body, done) =>
    done(null, body),
  );

  /** POST /uploads?kind=avatar|receipt|other — body là bytes của ảnh. */
  app.post(
    '/',
    {
      onRequest: [app.authenticate],
      bodyLimit: config.uploadMaxBytes,
      config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      const contentType = String(request.headers['content-type'] ?? '');
      if (!contentType.startsWith('image/')) {
        throw new AppError(
          415,
          'Gửi ảnh với Content-Type image/jpeg, image/png, image/webp, image/gif hoặc image/avif',
          'UNSUPPORTED_MEDIA_TYPE',
        );
      }

      const { kind } = uploadQuery.parse(request.query);
      const file = await service.create(request.user.sub, request.body, { kind });
      const base = `${request.protocol}://${request.host}`;
      return reply.code(201).send({ ...file, absoluteUrl: `${base}${file.url}` });
    },
  );

  /** GET /uploads/:id — phục vụ ảnh công khai (UUID khó đoán, cache vĩnh viễn). */
  app.get(
    '/:id',
    { config: { rateLimit: { max: 600, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const { id } = idParams.parse(request.params);
      const file = await service.get(id);

      const etag = `"${file.id}-${file.size}"`;
      reply.header('etag', etag);
      reply.header('cache-control', 'public, max-age=31536000, immutable');
      if (request.headers['if-none-match'] === etag) return reply.code(304).send();

      reply.header(
        'content-disposition',
        `inline; filename="${file.id}.${service.extensionFor(file.mimeType)}"`,
      );
      return reply.type(file.mimeType).send(Buffer.from(file.data));
    },
  );

  /** DELETE /uploads/:id — chỉ chủ sở hữu được xóa. */
  app.delete('/:id', { onRequest: [app.authenticate] }, async (request, reply) => {
    const { id } = idParams.parse(request.params);
    await service.remove(request.user.sub, id);
    return reply.code(204).send();
  });
}
