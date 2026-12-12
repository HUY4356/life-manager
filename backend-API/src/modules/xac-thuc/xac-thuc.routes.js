import { z } from 'zod';
import { AppError } from '../../errors.js';
import { paginationQuery } from '../../lib/schemas.js';
import * as service from './xac-thuc.service.js';

// ─── Schemas ──────────────────────────────────────────────────────────────────

const registerSchema = z.object({
  email:    z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(8, 'Mật khẩu tối thiểu 8 ký tự').max(128),
  name:     z.string().trim().min(1).max(100).optional(),
  username: z
    .string()
    .trim()
    .normalize('NFC')
    .min(3, 'Tên đăng nhập tối thiểu 3 ký tự')
    .max(50, 'Tên đăng nhập tối đa 50 ký tự')
    .regex(
      /^[\p{L}\p{N}_.-]+$/u,
      'Tên đăng nhập chỉ gồm chữ cái (kể cả tiếng Việt), số, dấu _, ., -',
    )
    .optional(),
  phone:    z.string().trim().min(8).max(20).optional(),
});

const loginSchema = z
  .object({
    email:    z.string().trim().toLowerCase().pipe(z.email()).optional(),
    username: z.string().trim().normalize('NFC').min(1).max(50).optional(),
    password: z.string().min(1).max(128),
  })
  .refine((v) => v.email || v.username, {
    message: 'Cần cung cấp email hoặc tên đăng nhập',
    path: ['email'],
  });

const refreshSchema         = z.object({ refreshToken: z.string().min(1) });
const confirmPasswordSchema = z.object({ password: z.string().min(1).max(128) });
const forgotPasswordSchema  = z.object({ email: z.string().trim().toLowerCase().pipe(z.email()) });
const resetPasswordSchema   = z.object({
  token:       z.string().min(1),
  newPassword: z.string().min(8, 'Mật khẩu mới tối thiểu 8 ký tự').max(128),
});

const profileImageUrlRule = (label) => z.string().trim().max(2000).refine(
  (v) => v.startsWith('http://') || v.startsWith('https://') || v.startsWith('data:image/') || v.startsWith('/'),
  `URL ${label} không hợp lệ`,
);
const avatarUrlRule = profileImageUrlRule('ảnh đại diện');
const coverImageUrlRule = profileImageUrlRule('ảnh bìa');

const updateProfileSchema = z.object({
  name:      z.string().trim().min(1).max(100).optional(),
  username:  z
    .string()
    .trim()
    .normalize('NFC')
    .min(3, 'Tên đăng nhập tối thiểu 3 ký tự')
    .max(50, 'Tên đăng nhập tối đa 50 ký tự')
    .regex(
      /^[\p{L}\p{N}_.-]+$/u,
      'Tên đăng nhập chỉ gồm chữ cái (kể cả tiếng Việt), số, dấu _, ., -',
    )
    .nullish(),
  phone:     z.string().trim().min(8).max(20).nullish(),
  avatarUrl: avatarUrlRule.nullish(),
  coverImageUrl: coverImageUrlRule.nullish(),
  birthDate: z.coerce.date().nullish(),
});

const updateAvatarSchema = z.object({
  avatarUrl: avatarUrlRule.nullable(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword:     z.string().min(8, 'Mật khẩu mới tối thiểu 8 ký tự').max(128),
});

const limit = (max) => ({ config: { rateLimit: { max, timeWindow: '1 minute' } } });

// ─── Route plugin ─────────────────────────────────────────────────────────────

export default async function authRoutes(app) {
  async function tokensFor(user) {
    return {
      user:         service.publicUser(user),
      accessToken:  app.jwt.sign({ sub: user.id, role: user.role }),
      refreshToken: await service.issueRefreshToken(user.id),
    };
  }

  // ── Công khai ───────────────────────────────────────────────────────────────

  app.post('/register', limit(10), async (request, reply) => {
    const input = registerSchema.parse(request.body);
    const user  = await service.register(input, request.ip);
    return reply.code(201).send(await tokensFor(user));
  });

  app.post('/login', limit(10), async (request) => {
    const input = loginSchema.parse(request.body);
    const user  = await service.verifyCredentials(input, request.ip);
    return tokensFor(user);
  });

  /** POST /auth/forgot-password — Yêu cầu cấp mã đặt lại mật khẩu */
  app.post('/forgot-password', limit(5), async (request) => {
    const { email } = forgotPasswordSchema.parse(request.body);
    const result = await service.requestPasswordReset(email, request.ip);
    return {
      message: 'Nếu email tồn tại, hướng dẫn đặt lại mật khẩu đã được tạo',
      ...result,
    };
  });

  /** POST /auth/reset-password — Đặt lại mật khẩu mới bằng token */
  app.post('/reset-password', limit(10), async (request) => {
    const input = resetPasswordSchema.parse(request.body);
    await service.resetPassword(input, request.ip);
    return { message: 'Đặt lại mật khẩu thành công, vui lòng đăng nhập lại' };
  });

  app.post('/refresh', limit(30), async (request) => {
    const { refreshToken } = refreshSchema.parse(request.body);
    const userId = await service.consumeRefreshToken(refreshToken);
    const user   = await service.getUser(userId);
    if (!user || user.isLocked) {
      throw new AppError(401, 'Người dùng không tồn tại hoặc đã bị khóa', 'UNAUTHORIZED');
    }
    return tokensFor(user);
  });

  app.post('/logout', async (request, reply) => {
    const { refreshToken } = refreshSchema.parse(request.body);
    await service.revokeRefreshToken(refreshToken);
    return reply.code(204).send();
  });

  // ── Yêu cầu đăng nhập ───────────────────────────────────────────────────────

  app.get('/me', { onRequest: [app.authenticate] }, async (request) => {
    const user = await service.getUser(request.user.sub);
    if (!user) throw new AppError(401, 'Người dùng không tồn tại', 'UNAUTHORIZED');
    return service.publicUser(user);
  });

  app.patch('/me', { onRequest: [app.authenticate] }, async (request) => {
    const input = updateProfileSchema.parse(request.body);
    const user  = await service.updateProfile(request.user.sub, input, request.ip);
    return service.publicUser(user);
  });

  /** PATCH /auth/me/avatar — Thay đổi ảnh đại diện */
  app.patch('/me/avatar', { onRequest: [app.authenticate] }, async (request) => {
    const { avatarUrl } = updateAvatarSchema.parse(request.body);
    const user = await service.updateProfile(request.user.sub, { avatarUrl }, request.ip);
    return service.publicUser(user);
  });

  app.get('/me/summary', { onRequest: [app.authenticate] }, async (request) => {
    return service.getAccountSummary(request.user.sub);
  });

  app.get('/me/activity', { onRequest: [app.authenticate] }, async (request) => {
    const query = paginationQuery.parse(request.query);
    return service.getActivityLogs(request.user.sub, query);
  });

  app.post('/me/change-password', { onRequest: [app.authenticate] }, async (request, reply) => {
    const input = changePasswordSchema.parse(request.body);
    await service.changePassword(request.user.sub, input, request.ip);
    return reply.code(204).send();
  });

  app.get('/me/sessions', { onRequest: [app.authenticate] }, async (request) => {
    return service.listSessions(request.user.sub);
  });

  app.delete('/me/sessions', { onRequest: [app.authenticate] }, async (request, reply) => {
    const result = await service.revokeAllRefreshTokens(request.user.sub);
    return reply.code(200).send({ message: `Đã đăng xuất ${result.count} thiết bị` });
  });

  app.delete('/me', { onRequest: [app.authenticate] }, async (request, reply) => {
    const { password } = confirmPasswordSchema.parse(request.body);
    await service.deleteAccount(request.user.sub, password);
    return reply.code(204).send();
  });
}
