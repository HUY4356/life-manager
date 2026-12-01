import fp from 'fastify-plugin';
import jwt from '@fastify/jwt';
import { config } from '../config.js';

export default fp(async function authPlugin(app) {
  await app.register(jwt, {
    secret: config.jwtSecret,
    sign: { expiresIn: config.accessTtl },
  });

  // Dùng: app.addHook('onRequest', app.authenticate) trong các module cần đăng nhập.
  app.decorate('authenticate', async function authenticate(request, reply) {
    try {
      await request.jwtVerify();
    } catch {
      return reply.code(401).send({
        error: 'UNAUTHORIZED',
        message: 'Chưa đăng nhập hoặc phiên đã hết hạn',
      });
    }
  });
});
