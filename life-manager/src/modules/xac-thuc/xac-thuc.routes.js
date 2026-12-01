import { z } from 'zod';
import { AppError } from '../../errors.js';
import * as service from './xac-thuc.service.js';

// ─── Schemas ──────────────────────────────────────────────────────────────────

const registerSchema = z.object({
  email:    z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(8, 'Mật khẩu tối thiểu 8 ký tự').max(128),
  name:     z.string().trim().min(1).max(100).optional(),
});

const loginSchema = z.object({
  email:    z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(1).max(128),
});

const refreshSchema       = z.object({ refreshToken: z.string().min(1) });
const confirmPasswordSchema = z.object({ password: z.string().min(1).max(128) });

const updateProfileSchema = z.object({
  name:      z.string().trim().min(1).max(100).optional(),
  avatarUrl: z.string().trim().url('URL ảnh đại diện không hợp lệ').max(500).nullish(),
  birthDate: z.coerce.date().nullish(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword:     z.string().min(8, 'Mật khẩu mới tối thiểu 8 ký tự').max(128),
});

// Rate limit helper
const limit = (max) => ({ config: { rateLimit: { max, timeWindow: '1 minute' } } });

// ─── Route plugin ─────────────────────────────────────────────────────────────

export default async function authRoutes(app) {

  /** Tạo access + refresh token cho user và trả về. */
  async function tokensFor(user) {
    return {
      user:         service.publicUser(user),
      accessToken:  app.jwt.sign({ sub: user.id }),
      refreshToken: await service.issueRefreshToken(user.id),
    };
  }

  // ── Công khai (không cần đăng nhập) ─────────────────────────────────────────

  /**
   * POST /auth/register
   * Tạo tài khoản mới, trả về tokens ngay sau khi đăng ký.
   */
  app.post('/register', limit(10), async (request, reply) => {
    const input = registerSchema.parse(request.body);
    const user  = await service.register(input);
    return reply.code(201).send(await tokensFor(user));
  });

  /**
   * POST /auth/login
   * Đăng nhập bằng email + mật khẩu, trả về tokens.
   */
  app.post('/login', limit(10), async (request) => {
    const input = loginSchema.parse(request.body);
    const user  = await service.verifyCredentials(input);
    return tokensFor(user);
  });

  /**
   * POST /auth/refresh
   * Đổi refresh token cũ lấy cặp token mới (xoay vòng token).
   * Body: { refreshToken: string }
   */
  app.post('/refresh', limit(30), async (request) => {
    const { refreshToken } = refreshSchema.parse(request.body);
    const userId = await service.consumeRefreshToken(refreshToken);
    const user   = await service.getUser(userId);
    if (!user) throw new AppError(401, 'Người dùng không tồn tại', 'UNAUTHORIZED');
    return tokensFor(user);
  });

  /**
   * POST /auth/logout
   * Đăng xuất thiết bị hiện tại — thu hồi refresh token gửi lên.
   * Body: { refreshToken: string }
   */
  app.post('/logout', async (request, reply) => {
    const { refreshToken } = refreshSchema.parse(request.body);
    await service.revokeRefreshToken(refreshToken);
    return reply.code(204).send();
  });

  // ── Yêu cầu đăng nhập (Bearer JWT) ──────────────────────────────────────────

  /**
   * GET /auth/me
   * Lấy thông tin người dùng hiện tại.
   */
  app.get('/me', { onRequest: [app.authenticate] }, async (request) => {
    const user = await service.getUser(request.user.sub);
    if (!user) throw new AppError(401, 'Người dùng không tồn tại', 'UNAUTHORIZED');
    return service.publicUser(user);
  });

  /**
   * PATCH /auth/me
   * Cập nhật hồ sơ: name, avatarUrl, birthDate.
   */
  app.patch('/me', { onRequest: [app.authenticate] }, async (request) => {
    const input = updateProfileSchema.parse(request.body);
    const user  = await service.updateProfile(request.user.sub, input);
    return service.publicUser(user);
  });

  /**
   * GET /auth/me/summary
   * Tóm tắt tài sản: ví, số dư tổng, nợ, mục tiêu tiết kiệm, thông báo chưa đọc.
   * Dùng cho màn hình trang chủ / dashboard.
   */
  app.get('/me/summary', { onRequest: [app.authenticate] }, async (request) => {
    return service.getAccountSummary(request.user.sub);
  });

  /**
   * POST /auth/me/change-password
   * Đổi mật khẩu — yêu cầu mật khẩu hiện tại, thu hồi mọi phiên cũ.
   * Body: { currentPassword, newPassword }
   */
  app.post('/me/change-password', { onRequest: [app.authenticate] }, async (request, reply) => {
    const input = changePasswordSchema.parse(request.body);
    await service.changePassword(request.user.sub, input);
    return reply.code(204).send();
  });

  /**
   * GET /auth/me/sessions
   * Danh sách phiên đăng nhập đang hoạt động (refresh token còn hạn).
   */
  app.get('/me/sessions', { onRequest: [app.authenticate] }, async (request) => {
    return service.listSessions(request.user.sub);
  });

  /**
   * DELETE /auth/me/sessions
   * Đăng xuất khỏi tất cả thiết bị (thu hồi mọi refresh token).
   */
  app.delete('/me/sessions', { onRequest: [app.authenticate] }, async (request, reply) => {
    const result = await service.revokeAllRefreshTokens(request.user.sub);
    return reply.code(200).send({ message: `Đã đăng xuất ${result.count} thiết bị` });
  });

  /**
   * DELETE /auth/me
   * Xoá tài khoản vĩnh viễn — cần xác nhận mật khẩu.
   * Body: { password: string }
   * ⚠️  Hành động không thể hoàn tác, cascade xoá toàn bộ dữ liệu.
   */
  app.delete('/me', { onRequest: [app.authenticate] }, async (request, reply) => {
    const { password } = confirmPasswordSchema.parse(request.body);
    await service.deleteAccount(request.user.sub, password);
    return reply.code(204).send();
  });
}
