import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { prisma } from '../../db.js';
import { config } from '../../config.js';
import { AppError } from '../../errors.js';

// ─── Tiện ích nội bộ ──────────────────────────────────────────────────────────

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

// Danh mục mặc định tạo khi đăng ký tài khoản mới
const DEFAULT_EXPENSE_CATEGORIES = [
  { name: 'Ăn uống',    icon: '🍜', color: '#FF6B6B' },
  { name: 'Di chuyển',  icon: '🚗', color: '#4ECDC4' },
  { name: 'Nhà ở',      icon: '🏠', color: '#45B7D1' },
  { name: 'Mua sắm',    icon: '🛍️', color: '#96CEB4' },
  { name: 'Giải trí',   icon: '🎮', color: '#FFEAA7' },
  { name: 'Sức khoẻ',   icon: '💊', color: '#DDA0DD' },
  { name: 'Học tập',    icon: '📚', color: '#98D8C8' },
  { name: 'Khác',       icon: '📦', color: '#B0B0B0' },
];
const DEFAULT_INCOME_CATEGORIES = [
  { name: 'Lương',      icon: '💰', color: '#55EFC4' },
  { name: 'Thưởng',     icon: '🎁', color: '#FDCB6E' },
  { name: 'Đầu tư',     icon: '📈', color: '#6C5CE7' },
  { name: 'Khác',       icon: '📥', color: '#B0B0B0' },
];

// ─── Formatter dữ liệu trả về client ─────────────────────────────────────────

/** Lọc các trường nhạy cảm, chỉ trả dữ liệu public của người dùng. */
export const publicUser = (user) => ({
  id:        user.id,
  email:     user.email,
  name:      user.name,
  avatarUrl: user.avatarUrl,
  birthDate: user.birthDate,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

// ─── Seed dữ liệu mặc định ────────────────────────────────────────────────────

/** Tạo sẵn ví "Tiền mặt" và bộ danh mục mặc định cho người dùng mới. */
async function seedDefaults(tx, userId) {
  await tx.account.create({
    data: { userId, name: 'Tiền mặt', type: 'CASH', icon: '💵', color: '#55EFC4' },
  });
  await tx.account.create({
    data: { userId, name: 'Ngân hàng', type: 'BANK', icon: '🏦', color: '#74B9FF' },
  });
  await tx.category.createMany({
    data: [
      ...DEFAULT_EXPENSE_CATEGORIES.map((c) => ({ userId, ...c, type: 'EXPENSE' })),
      ...DEFAULT_INCOME_CATEGORIES.map((c) => ({ userId, ...c, type: 'INCOME' })),
    ],
  });
}

// ─── Đăng ký / Đăng nhập ──────────────────────────────────────────────────────

/** Đăng ký tài khoản mới, seed dữ liệu mặc định trong cùng transaction. */
export async function register({ email, password, name }) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw new AppError(409, 'Email đã được đăng ký', 'EMAIL_TAKEN');

  const passwordHash = await bcrypt.hash(password, 12);
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.create({ data: { email, passwordHash, name: name ?? null } });
    await seedDefaults(tx, user.id);
    return user;
  });
}

let dummyHash;

/**
 * Xác minh email + mật khẩu.
 * So sánh hash kể cả khi không có user để tránh lộ thông tin qua thời gian phản hồi.
 */
export async function verifyCredentials({ email, password }) {
  const user = await prisma.user.findUnique({ where: { email } });
  dummyHash ??= await bcrypt.hash('khong-ton-tai', 12);
  const ok = await bcrypt.compare(password, user?.passwordHash ?? dummyHash);
  if (!user || !ok) {
    throw new AppError(401, 'Email hoặc mật khẩu không đúng', 'INVALID_CREDENTIALS');
  }
  return user;
}

// ─── Refresh token ────────────────────────────────────────────────────────────

/** Phát hành refresh token mới cho user. */
export async function issueRefreshToken(userId, deviceName = null) {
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
 * Nếu token đã bị xóa (replay attack) → báo lỗi.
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
  const tokens = await prisma.refreshToken.findMany({
    where: { userId, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' },
    select: { id: true, createdAt: true, expiresAt: true },
  });
  return tokens;
}

// ─── Hồ sơ người dùng ────────────────────────────────────────────────────────

export async function getUser(userId) {
  return prisma.user.findUnique({ where: { id: userId } });
}

/** Cập nhật thông tin hồ sơ (name, avatarUrl, birthDate). */
export async function updateProfile(userId, input) {
  return prisma.user.update({
    where: { id: userId },
    data: {
      ...(input.name      !== undefined && { name:      input.name }),
      ...(input.avatarUrl !== undefined && { avatarUrl: input.avatarUrl }),
      ...(input.birthDate !== undefined && { birthDate: input.birthDate }),
    },
  });
}

/** Đổi mật khẩu — yêu cầu xác nhận mật khẩu hiện tại. */
export async function changePassword(userId, { currentPassword, newPassword }) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError(401, 'Người dùng không tồn tại', 'UNAUTHORIZED');

  const ok = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!ok) throw new AppError(400, 'Mật khẩu hiện tại không đúng', 'WRONG_CURRENT_PASSWORD');

  if (currentPassword === newPassword) {
    throw new AppError(400, 'Mật khẩu mới phải khác mật khẩu cũ', 'SAME_PASSWORD');
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);

  // Đổi mật khẩu và thu hồi tất cả phiên cũ (bắt đăng nhập lại)
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { passwordHash } }),
    prisma.refreshToken.deleteMany({ where: { userId } }),
  ]);
}

/**
 * Xoá tài khoản vĩnh viễn — cần xác nhận bằng mật khẩu.
 * Cascade sẽ xoá tất cả dữ liệu liên quan (Prisma onDelete: Cascade).
 */
export async function deleteAccount(userId, password) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError(401, 'Người dùng không tồn tại', 'UNAUTHORIZED');

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) throw new AppError(400, 'Mật khẩu xác nhận không đúng', 'WRONG_PASSWORD');

  await prisma.user.delete({ where: { id: userId } });
}

// ─── Thống kê tổng quan tài khoản ────────────────────────────────────────────

/**
 * Tóm tắt tài sản: danh sách ví, tổng số dư, số nợ, số mục tiêu tiết kiệm.
 * Dùng cho màn hình dashboard / hồ sơ người dùng.
 */
export async function getAccountSummary(userId) {
  const [accounts, debts, savingsGoals, unreadNotifications] = await Promise.all([
    prisma.account.findMany({
      where: { userId, deletedAt: null },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.debt.findMany({
      where: { userId, deletedAt: null, status: { not: 'SETTLED' } },
      select: { id: true, type: true, totalAmount: true, paidAmount: true, dueDate: true, status: true },
    }),
    prisma.savingsGoal.findMany({
      where: { userId, deletedAt: null, isCompleted: false },
      select: { id: true, name: true, targetAmount: true, currentAmount: true, targetDate: true },
    }),
    prisma.notification.count({ where: { userId, isRead: false } }),
  ]);

  // Tính số dư thực từng ví (initialBalance + tổng thu - tổng chi)
  const movements = await prisma.transaction.groupBy({
    by: ['accountId', 'type'],
    where: { userId, deletedAt: null },
    _sum: { amount: true },
  });
  const mvMap = new Map();
  for (const row of movements) {
    const cur = mvMap.get(row.accountId) ?? 0n;
    const amt = row._sum.amount ?? 0n;
    mvMap.set(row.accountId, row.type === 'INCOME' ? cur + amt : cur - amt);
  }

  const accountsWithBalance = accounts.map((a) => ({
    id:   a.id,
    name: a.name,
    type: a.type,
    icon: a.icon,
    color: a.color,
    currency: a.currency,
    balance: a.initialBalance + (mvMap.get(a.id) ?? 0n),
  }));

  const totalBalance = accountsWithBalance.reduce((s, a) => s + a.balance, 0n);

  // Tính nợ ròng: nợ vay - nợ cho vay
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
