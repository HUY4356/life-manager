import fp from 'fastify-plugin';
import jwt from '@fastify/jwt';
import { config } from '../config.js';
import { prisma } from '../db.js';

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

    const user = await prisma.user.findUnique({
      where: { id: request.user.sub },
      select: { id: true, role: true, isLocked: true, lockedReason: true },
    });
    if (!user) {
      return reply.code(401).send({
        error: 'UNAUTHORIZED',
        message: 'Tài khoản không tồn tại',
      });
    }
    if (user.isLocked) {
      return reply.code(403).send({
        error: 'ACCOUNT_LOCKED',
        message: user.lockedReason
          ? `Tài khoản đã bị khóa: ${user.lockedReason}`
          : 'Tài khoản đã bị khóa bởi quản trị viên',
      });
    }

    request.userRole = user.role;
  });

  // Dùng cho các route chỉ dành cho Admin.
  app.decorate('requireAdmin', async function requireAdmin(request, reply) {
    await app.authenticate(request, reply);
    if (reply.sent) return;
    if (request.userRole !== 'ADMIN') {
      return reply.code(403).send({
        error: 'FORBIDDEN',
        message: 'Chỉ quản trị viên mới có quyền thực hiện thao tác này',
      });
    }
  });
});
