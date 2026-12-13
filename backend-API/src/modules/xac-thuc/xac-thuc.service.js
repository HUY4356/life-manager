import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { prisma } from '../../db.js';
import { config } from '../../config.js';
import { AppError } from '../../errors.js';
import { logActivity } from '../../lib/audit.js';
import { sendPasswordResetEmail } from '../../lib/email.js';
import { attachAccountBalance, movementsByAccount } from '../../lib/balances.js';

// ─── Tiện ích nội bộ ──────────────────────────────────────────────────────────

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

const DEFAULT_EXPENSE_CATEGORIES = [
  { name: 'Ăn uống',   icon: '🍜', color: '#FF6B6B' },
  { name: 'Di chuyển', icon: '🚗', color: '#4ECDC4' },
  { name: 'Nhà ở',     icon: '🏠', color: '#45B7D1' },
  { name: 'Mua sắm',   icon: '🛍️', color: '#96CEB4' },
  { name: 'Giải trí',  icon: '🎮', color: '#FFEAA7' },
  { name: 'Sức khoẻ',  icon: '💊', color: '#DDA0DD' },
  { name: 'Học tập',   icon: '📚', color: '#98D8C8' },
  { name: 'Khác',      icon: '📦', color: '#B0B0B0' },
];
const DEFAULT_INCOME_CATEGORIES = [
  { name: 'Lương',  icon: '💰', color: '#55EFC4' },
  { name: 'Thưởng', icon: '🎁', color: '#FDCB6E' },
  { name: 'Đầu tư', icon: '📈', color: '#6C5CE7' },
  { name: 'Khác',   icon: '📥', color: '#B0B0B0' },
];

// ─── Formatter dữ liệu trả về client ─────────────────────────────────────────

/** Lọc các trường nhạy cảm, chỉ trả dữ liệu public của người dùng. */
export const publicUser = (user) => ({
  id:          user.id,
  email:       user.email,
  username:    user.username,
  name:        user.name,
  phone:       user.phone,
  avatarUrl:   user.avatarUrl,
  coverImageUrl: user.coverImageUrl,
  birthDate:   user.birthDate,
  role:        user.role,
  isLocked:    user.isLocked,
  lastLoginAt: user.lastLoginAt,
  createdAt:   user.createdAt,
  updatedAt:   user.updatedAt,
});

// ─── Seed dữ liệu mặc định ────────────────────────────────────────────────────

/** Tạo sẵn ví mặc định và bộ danh mục (ưu tiên lấy từ danh_muc_chuan) cho người dùng mới. */
async function seedDefaults(tx, userId) {
  await tx.account.create({
    data: { userId, name: 'Tiền mặt', type: 'CASH', icon: '💵', color: '#55EFC4' },
  });
  await tx.account.create({
    data: { userId, name: 'Ngân hàng', type: 'BANK', icon: '🏦', color: '#74B9FF' },
  });

  const standardCategories = await tx.standardCategory.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: 'asc' },
  });

  const categoriesToSeed =
    standardCategories.length > 0
      ? standardCategories.map((c) => ({
          userId,
          name: c.name,
          type: c.type,
          icon: c.icon,
          color: c.color,
        }))
      : [
          ...DEFAULT_EXPENSE_CATEGORIES.map((c) => ({ userId, ...c, type: 'EXPENSE' })),
          ...DEFAULT_INCOME_CATEGORIES.map((c) => ({ userId, ...c, type: 'INCOME' })),
        ];

  await tx.category.createMany({ data: categoriesToSeed });
}

// ─── Đăng ký / Đăng nhập ──────────────────────────────────────────────────────

/** Đăng ký tài khoản mới, seed dữ liệu mặc định trong cùng transaction. */
export async function register({ email, password, name, username, phone }, ipAddress = null) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw new AppError(409, 'Email đã được đăng ký', 'EMAIL_TAKEN');

  if (username) {
    const existingUsername = await prisma.user.findUnique({ where: { username } });
    if (existingUsername) throw new AppError(409, 'Tên đăng nhập đã được sử dụng', 'USERNAME_TAKEN');
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        email,
        username: username ?? null,
        passwordHash,
        name: name ?? null,
        phone: phone ?? null,
        lastLoginAt: new Date(),
      },
    });
    await seedDefaults(tx, created.id);
    return created;
  });

  await logActivity({
    userId: user.id,
    action: 'REGISTER',
    targetModel: 'User',
    targetId: user.id,
    detail: `Đăng ký tài khoản ${user.email}`,
    ipAddress,
  });

  return user;
}

let dummyHash;

/**
 * Xác minh email (hoặc username) + mật khẩu.
 * So sánh hash kể cả khi không có user để tránh lộ thông tin qua thời gian phản hồi.
 */
export async function verifyCredentials({ email, username, password }, ipAddress = null) {
  const identifier = email ?? username;
  const user = email
    ? await prisma.user.findUnique({ where: { email } })
    : await prisma.user.findUnique({ where: { username } });

  dummyHash ??= await bcrypt.hash('khong-ton-tai', 12);
  const ok = await bcrypt.compare(password, user?.passwordHash ?? dummyHash);
  if (!user || !ok) {
    await logActivity({
      userId: user?.id ?? null,
      action: 'LOGIN_FAILED',
      targetModel: 'User',
      targetId: user?.id ?? null,
      detail: `Đăng nhập thất bại (${identifier})`,
      ipAddress,
    });
    throw new AppError(401, 'Email/tên đăng nhập hoặc mật khẩu không đúng', 'INVALID_CREDENTIALS');
  }

  if (user.isLocked) {
    throw new AppError(
      403,
      user.lockedReason ? `Tài khoản đã bị khóa: ${user.lockedReason}` : 'Tài khoản đã bị khóa',
      'ACCOUNT_LOCKED',
    );
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  await logActivity({
    userId: user.id,
    action: 'LOGIN',
    targetModel: 'User',
    targetId: user.id,
    detail: 'Đăng nhập thành công',
    ipAddress,
  });

  return updated;
}

// ─── Quên mật khẩu ────────────────────────────────────────────────────────────

/** Tạo mã đặt lại mật khẩu có thời hạn 15 phút. */
export async function requestPasswordReset(email, ipAddress = null) {
  const user = await prisma.user.findUnique({ where: { email } });
  // Trả về thông điệp chung nếu email không tồn tại để tránh dò tài khoản.
  // Ở production, hình dạng response phải giống hệt trường hợp email tồn tại.
  if (!user) {
    return { sent: true };
  }
  if (user.isLocked) {
    throw new AppError(403, 'Tài khoản đang bị khóa, vui lòng liên hệ quản trị viên', 'ACCOUNT_LOCKED');
  }

  const rawToken = crypto.randomBytes(24).toString('hex');
  const expiresAt = new Date(Date.now() + 15 * 60_000);

  await prisma.$transaction([
    prisma.passwordResetToken.deleteMany({ where: { userId: user.id, usedAt: null } }),
    prisma.passwordResetToken.create({
      data: { userId: user.id, tokenHash: sha256(rawToken), expiresAt },
    }),
  ]);

  await logActivity({
    userId: user.id,
    action: 'FORGOT_PASSWORD',
    targetModel: 'User',
    targetId: user.id,
    detail: 'Yêu cầu đặt lại mật khẩu',
    ipAddress,
  });

  // Gửi email nếu đã cấu hình Resend. Không để lỗi gửi mail làm hỏng response
  // (tránh lộ việc email có tồn tại hay không).
  const resetUrl = `${config.appPublicUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;
  await sendPasswordResetEmail({ to: user.email, resetUrl, expiresAt });

  // Production: response giống hệt trường hợp email không tồn tại, không lộ token.
  // Development: trả token để test nhanh khi chưa cấu hình gửi mail.
  if (config.nodeEnv === 'production') {
    return { sent: true };
  }
  return { sent: true, expiresAt, resetToken: rawToken };
}

/** Đặt lại mật khẩu mới bằng resetToken. */
export async function resetPassword({ token, newPassword }, ipAddress = null) {
  const row = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: sha256(token) },
  });
  if (!row || row.usedAt || row.expiresAt < new Date()) {
    throw new AppError(400, 'Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn', 'INVALID_RESET_TOKEN');
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);
  const now = new Date();

  await prisma.$transaction([
    prisma.user.update({ where: { id: row.userId }, data: { passwordHash } }),
    prisma.passwordResetToken.update({ where: { id: row.id }, data: { usedAt: now } }),
    prisma.refreshToken.deleteMany({ where: { userId: row.userId } }),
  ]);

  await logActivity({
    userId: row.userId,
    action: 'RESET_PASSWORD',
    targetModel: 'User',
    targetId: row.userId,
    detail: 'Đặt lại mật khẩu thành công',
    ipAddress,
  });
}

// ─── Refresh token ────────────────────────────────────────────────────────────

/** Phát hành refresh token mới cho user. */
export async function issueRefreshToken(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  await prisma.refreshToken.create({
    data: {
      userId,
      tokenHash: sha256(token),
      expiresAt: new Date(Date.now() + config.refreshTtlDays * 24 * 60 * 60 * 1000),
    },
  });
  return token;
}

/**
 * Dùng refresh token một lần: xóa token cũ và trả về userId (xoay vòng token).
 */
export async function consumeRefreshToken(token) {
  const row = await prisma.refreshToken.findUnique({ where: { tokenHash: sha256(token) } });
  if (!row || row.expiresAt < new Date()) {
    throw new AppError(401, 'Refresh token không hợp lệ hoặc đã hết hạn', 'INVALID_REFRESH_TOKEN');
  }
  const { count } = await prisma.refreshToken.deleteMany({ where: { id: row.id } });
  if (count === 0) {
    throw new AppError(401, 'Refresh token không hợp lệ hoặc đã hết hạn', 'INVALID_REFRESH_TOKEN');
  }
  return row.userId;
}

/** Thu hồi một refresh token (đăng xuất thiết bị hiện tại). */
export async function revokeRefreshToken(token) {
  await prisma.refreshToken.deleteMany({ where: { tokenHash: sha256(token) } });
}

/** Thu hồi tất cả refresh token của user (đăng xuất mọi thiết bị). */
export async function revokeAllRefreshTokens(userId) {
  const { count } = await prisma.refreshToken.deleteMany({ where: { userId } });
  return { count };
}

/** Danh sách phiên đăng nhập hiện tại của user (không lộ tokenHash). */
export async function listSessions(userId) {
  return prisma.refreshToken.findMany({
    where: { userId, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' },
    select: { id: true, createdAt: true, expiresAt: true },
  });
}

// ─── Hồ sơ người dùng ────────────────────────────────────────────────────────

export async function getUser(userId) {
  return prisma.user.findUnique({ where: { id: userId } });
}

/** Cập nhật thông tin hồ sơ (name, phone, username, avatarUrl, coverImageUrl, birthDate). */
export async function updateProfile(userId, input, ipAddress = null) {
  if (input.username) {
    const taken = await prisma.user.findFirst({
      where: { username: input.username, id: { not: userId } },
    });
    if (taken) throw new AppError(409, 'Tên đăng nhập đã được sử dụng', 'USERNAME_TAKEN');
  }

  const user = await prisma.user.update({
    where: { id: userId },
    data: {
      ...(input.name      !== undefined && { name:      input.name }),
      ...(input.phone     !== undefined && { phone:     input.phone }),
      ...(input.username  !== undefined && { username:  input.username }),
      ...(input.avatarUrl !== undefined && { avatarUrl: input.avatarUrl }),
      ...(input.coverImageUrl !== undefined && { coverImageUrl: input.coverImageUrl }),
      ...(input.birthDate !== undefined && { birthDate: input.birthDate }),
    },
  });

  await logActivity({
    userId,
    action: 'UPDATE_PROFILE',
    targetModel: 'User',
    targetId: userId,
    detail: 'Cập nhật hồ sơ cá nhân',
    ipAddress,
  });

  return user;
}

/** Đổi mật khẩu — yêu cầu xác nhận mật khẩu hiện tại. */
export async function changePassword(userId, { currentPassword, newPassword }, ipAddress = null) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError(401, 'Người dùng không tồn tại', 'UNAUTHORIZED');

  const ok = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!ok) throw new AppError(400, 'Mật khẩu hiện tại không đúng', 'WRONG_CURRENT_PASSWORD');

  if (currentPassword === newPassword) {
    throw new AppError(400, 'Mật khẩu mới phải khác mật khẩu cũ', 'SAME_PASSWORD');
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);

  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { passwordHash } }),
    prisma.refreshToken.deleteMany({ where: { userId } }),
  ]);

  await logActivity({
    userId,
    action: 'CHANGE_PASSWORD',
    targetModel: 'User',
    targetId: userId,
    detail: 'Đổi mật khẩu tài khoản',
    ipAddress,
  });
}

/**
 * Xoá tài khoản vĩnh viễn — cần xác nhận bằng mật khẩu.
 * Cascade sẽ xoá tất cả dữ liệu liên quan.
 */
export async function deleteAccount(userId, password) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError(401, 'Người dùng không tồn tại', 'UNAUTHORIZED');

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) throw new AppError(400, 'Mật khẩu xác nhận không đúng', 'WRONG_PASSWORD');

  await prisma.$transaction([
    prisma.reminder.deleteMany({ where: { userId } }),
    prisma.notification.deleteMany({ where: { userId } }),
    prisma.debtPayment.deleteMany({ where: { debt: { userId } } }),
    prisma.transfer.deleteMany({ where: { userId } }),
    prisma.transaction.deleteMany({ where: { userId } }),
    prisma.budget.deleteMany({ where: { userId } }),
    prisma.recurringBill.deleteMany({ where: { userId } }),
    prisma.debt.deleteMany({ where: { userId } }),
    prisma.savingsGoal.deleteMany({ where: { userId } }),
    prisma.event.deleteMany({ where: { userId } }),
    prisma.eventGroup.deleteMany({ where: { userId } }),
    prisma.recurrenceRule.deleteMany({ where: { userId } }),
    prisma.category.deleteMany({ where: { userId } }),
    prisma.account.deleteMany({ where: { userId } }),
    prisma.user.delete({ where: { id: userId } }),
  ]);
}

/** Nhật ký hoạt động của chính người dùng. */
export async function getActivityLogs(userId, { page = 1, limit = 20 } = {}) {
  const where = { userId };
  const [items, total] = await Promise.all([
    prisma.activityLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.activityLog.count({ where }),
  ]);
  return { items, total, page, limit };
}

// ─── Thống kê tổng quan tài khoản ────────────────────────────────────────────

/**
 * Tóm tắt tài sản: danh sách ví (đã trừ/cộng chuyển khoản), tổng số dư,
 * số nợ, mục tiêu tiết kiệm, thông báo chưa đọc.
 */
export async function getAccountSummary(userId) {
  const [accounts, mvMap, debts, savingsGoals, unreadNotifications] = await Promise.all([
    prisma.account.findMany({
      where: { userId, deletedAt: null },
      orderBy: { createdAt: 'asc' },
    }),
    movementsByAccount(userId),
    prisma.debt.findMany({
      where: { userId, deletedAt: null, status: { not: 'SETTLED' } },
      select: { id: true, type: true, counterparty: true, totalAmount: true, paidAmount: true, dueDate: true, status: true },
    }),
    prisma.savingsGoal.findMany({
      where: { userId, deletedAt: null, isCompleted: false },
      select: { id: true, name: true, targetAmount: true, currentAmount: true, targetDate: true },
    }),
    prisma.notification.count({ where: { userId, isRead: false } }),
  ]);

  const accountsWithBalance = accounts.map((a) => {
    const full = attachAccountBalance(a, mvMap.get(a.id));
    return {
      id:       full.id,
      name:     full.name,
      type:     full.type,
      icon:     full.icon,
      color:    full.color,
      currency: full.currency,
      isActive: full.isActive,
      isHidden: full.isHidden,
      balance:  full.balance,
    };
  });

  const totalBalance = accountsWithBalance.reduce((s, a) => s + a.balance, 0n);

  const totalDebt = debts
    .filter((d) => d.type === 'BORROW')
    .reduce((s, d) => s + (d.totalAmount - d.paidAmount), 0n);
  const totalLend = debts
    .filter((d) => d.type === 'LEND')
    .reduce((s, d) => s + (d.totalAmount - d.paidAmount), 0n);

  return {
    accounts: accountsWithBalance,
    totalBalance,
    debts: {
      items: debts,
      totalDebt,
      totalLend,
      netDebt: totalDebt - totalLend,
    },
    savingsGoals: savingsGoals.map((g) => ({
      ...g,
      percentCompleted:
        g.targetAmount > 0n
          ? Math.min(100, Math.round(Number((g.currentAmount * 10000n) / g.targetAmount)) / 100)
          : 0,
    })),
    unreadNotifications,
  };
}
