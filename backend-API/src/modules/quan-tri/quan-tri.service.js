import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { prisma } from '../../db.js';
import { AppError, notFound } from '../../errors.js';
import { logActivity } from '../../lib/audit.js';
import { publicUser } from '../xac-thuc/xac-thuc.service.js';

// ─── Quản lý người dùng (Use Case 9) ──────────────────────────────────────────

export async function listUsers({ search, isLocked, role, page = 1, limit = 20 } = {}) {
  const where = {
    ...(isLocked !== undefined && { isLocked }),
    ...(role && { role }),
    ...(search && {
      OR: [
        { email:    { contains: search, mode: 'insensitive' } },
        { name:     { contains: search, mode: 'insensitive' } },
        { username: { contains: search, mode: 'insensitive' } },
        { phone:    { contains: search, mode: 'insensitive' } },
      ],
    }),
  };

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        _count: {
          select: {
            accounts: { where: { deletedAt: null } },
            transactions: { where: { deletedAt: null } },
            events: { where: { deletedAt: null } },
          },
        },
      },
    }),
    prisma.user.count({ where }),
  ]);

  return {
    items: users.map((u) => ({ ...publicUser(u), lockedReason: u.lockedReason, counts: u._count })),
    total,
    page,
    limit,
  };
}

export async function getUserDetail(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      _count: {
        select: {
          accounts: { where: { deletedAt: null } },
          transactions: { where: { deletedAt: null } },
          events: { where: { deletedAt: null } },
          budgets: { where: { deletedAt: null } },
          debts: { where: { deletedAt: null } },
          savingsGoals: { where: { deletedAt: null } },
        },
      },
    },
  });
  if (!user) throw notFound('Người dùng');
  return { ...publicUser(user), lockedReason: user.lockedReason, counts: user._count };
}

/** Khóa tài khoản người dùng & thu hồi toàn bộ phiên đăng nhập. */
export async function lockUser(adminId, targetUserId, reason, ipAddress = null) {
  if (adminId === targetUserId) {
    throw new AppError(400, 'Không thể tự khóa tài khoản của chính mình', 'CANNOT_LOCK_SELF');
  }
  const user = await prisma.user.findUnique({ where: { id: targetUserId } });
  if (!user) throw notFound('Người dùng');

  const updated = await prisma.$transaction(async (tx) => {
    await tx.refreshToken.deleteMany({ where: { userId: targetUserId } });
    return tx.user.update({
      where: { id: targetUserId },
      data: { isLocked: true, lockedReason: reason ?? 'Bị khóa bởi quản trị viên' },
    });
  });

  await logActivity({
    userId: adminId,
    action: 'LOCK_USER',
    targetModel: 'User',
    targetId: targetUserId,
    detail: `Khóa tài khoản ${user.email}${reason ? `: ${reason}` : ''}`,
    ipAddress,
  });

  return publicUser(updated);
}

/** Mở khóa tài khoản người dùng. */
export async function unlockUser(adminId, targetUserId, ipAddress = null) {
  const user = await prisma.user.findUnique({ where: { id: targetUserId } });
  if (!user) throw notFound('Người dùng');

  const updated = await prisma.user.update({
    where: { id: targetUserId },
    data: { isLocked: false, lockedReason: null },
  });

  await logActivity({
    userId: adminId,
    action: 'UNLOCK_USER',
    targetModel: 'User',
    targetId: targetUserId,
    detail: `Mở khóa tài khoản ${user.email}`,
    ipAddress,
  });

  return publicUser(updated);
}

/** Cấp lại mật khẩu cho người dùng (Use Case 9: Cấp lại mật khẩu). */
export async function adminResetPassword(adminId, targetUserId, newPassword, ipAddress = null) {
  const user = await prisma.user.findUnique({ where: { id: targetUserId } });
  if (!user) throw notFound('Người dùng');

  const plainPassword = newPassword ?? crypto.randomBytes(6).toString('base64url');
  const passwordHash = await bcrypt.hash(plainPassword, 12);

  await prisma.$transaction([
    prisma.user.update({ where: { id: targetUserId }, data: { passwordHash } }),
    prisma.refreshToken.deleteMany({ where: { userId: targetUserId } }),
  ]);

  await logActivity({
    userId: adminId,
    action: 'ADMIN_RESET_PASSWORD',
    targetModel: 'User',
    targetId: targetUserId,
    detail: `Cấp lại mật khẩu cho ${user.email}`,
    ipAddress,
  });

  return {
    userId: targetUserId,
    email: user.email,
    temporaryPassword: plainPassword,
  };
}

export async function updateUserRole(adminId, targetUserId, role, ipAddress = null) {
  if (adminId === targetUserId && role !== 'ADMIN') {
    throw new AppError(400, 'Không thể tự hạ quyền của chính mình', 'CANNOT_DEMOTE_SELF');
  }
  const user = await prisma.user.findUnique({ where: { id: targetUserId } });
  if (!user) throw notFound('Người dùng');

  const updated = await prisma.user.update({
    where: { id: targetUserId },
    data: { role },
  });

  await logActivity({
    userId: adminId,
    action: 'UPDATE_ROLE',
    targetModel: 'User',
    targetId: targetUserId,
    detail: `Đổi quyền ${user.email} thành ${role}`,
    ipAddress,
  });

  return publicUser(updated);
}

export async function listAuditLogs({ userId, action, page = 1, limit = 30 } = {}) {
  // Khi xem nhật ký của một user, gồm cả hành động do user thực hiện và hành động
  // của quản trị viên nhắm tới user đó (khóa/mở khóa, cấp lại mật khẩu, đổi quyền...).
  const where = {
    ...(userId && {
      OR: [
        { userId },
        { targetModel: 'User', targetId: userId },
      ],
    }),
    ...(action && { action }),
  };

  const [items, total] = await Promise.all([
    prisma.activityLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      include: { user: { select: { id: true, email: true, name: true } } },
    }),
    prisma.activityLog.count({ where }),
  ]);

  return { items, total, page, limit };
}

// ─── Gửi thông báo toàn hệ thống (Use Case 2) ─────────────────────────────────

export async function broadcastNotification(adminId, { title, content, type = 'SYSTEM', userIds }, ipAddress = null) {
  const users = await prisma.user.findMany({
    where: {
      isLocked: false,
      ...(userIds !== undefined && { id: { in: userIds } }),
    },
    select: { id: true },
  });

  if (users.length === 0) return { sentCount: 0 };

  const { count } = await prisma.notification.createMany({
    data: users.map((u) => ({
      userId: u.id,
      type,
      title,
      content,
      refModel: 'Broadcast',
    })),
  });

  await logActivity({
    userId: adminId,
    action: 'BROADCAST_NOTIFICATION',
    targetModel: 'Notification',
    detail: `Gửi thông báo "${title}" tới ${count} người dùng`,
    ipAddress,
  });

  return { sentCount: count };
}

// ─── Quản lý dữ liệu hệ thống (Use Case 10) ──────────────────────────────────

// 1. Danh mục chuẩn
export async function listStandardCategories({ activeOnly = false, type } = {}) {
  return prisma.standardCategory.findMany({
    where: {
      ...(activeOnly && { isActive: true }),
      ...(type && { type }),
    },
    orderBy: [{ type: 'asc' }, { sortOrder: 'asc' }, { name: 'asc' }],
  });
}

export async function createStandardCategory(input) {
  return prisma.standardCategory.create({
    data: {
      name: input.name,
      type: input.type,
      icon: input.icon ?? null,
      color: input.color ?? null,
      sortOrder: input.sortOrder ?? 0,
      isActive: input.isActive ?? true,
    },
  });
}

export async function updateStandardCategory(id, input) {
  const exists = await prisma.standardCategory.findUnique({ where: { id } });
  if (!exists) throw notFound('Danh mục chuẩn');

  return prisma.standardCategory.update({
    where: { id },
    data: Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)),
  });
}

export async function deleteStandardCategory(id) {
  const exists = await prisma.standardCategory.findUnique({ where: { id } });
  if (!exists) throw notFound('Danh mục chuẩn');
  await prisma.standardCategory.delete({ where: { id } });
}

// 2. Thư viện biểu tượng
export async function listIcons({ category } = {}) {
  return prisma.iconLibrary.findMany({
    where: { ...(category && { category }) },
    orderBy: [{ category: 'asc' }, { name: 'asc' }],
  });
}

export async function createIcon(input) {
  return prisma.iconLibrary.create({
    data: {
      code: input.code,
      name: input.name,
      category: input.category ?? null,
      url: input.url ?? null,
    },
  });
}

export async function updateIcon(id, input) {
  const exists = await prisma.iconLibrary.findUnique({ where: { id } });
  if (!exists) throw notFound('Biểu tượng');

  return prisma.iconLibrary.update({
    where: { id },
    data: Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)),
  });
}

export async function deleteIcon(id) {
  const exists = await prisma.iconLibrary.findUnique({ where: { id } });
  if (!exists) throw notFound('Biểu tượng');
  await prisma.iconLibrary.delete({ where: { id } });
}

// 3. Cấu hình đơn vị tiền tệ
export async function listCurrencies({ activeOnly = false } = {}) {
  return prisma.currency.findMany({
    where: { ...(activeOnly && { isActive: true }) },
    orderBy: [{ isDefault: 'desc' }, { code: 'asc' }],
  });
}

export async function createCurrency(input) {
  return prisma.$transaction(async (tx) => {
    if (input.isDefault) {
      await tx.currency.updateMany({ data: { isDefault: false } });
    }
    return tx.currency.create({
      data: {
        code: input.code.toUpperCase(),
        name: input.name,
        symbol: input.symbol,
        exchangeRate: input.exchangeRate ?? 1,
        isDefault: input.isDefault ?? false,
        isActive: input.isActive ?? true,
      },
    });
  });
}

export async function updateCurrency(id, input) {
  const exists = await prisma.currency.findUnique({ where: { id } });
  if (!exists) throw notFound('Đơn vị tiền tệ');

  return prisma.$transaction(async (tx) => {
    if (input.isDefault === true) {
      await tx.currency.updateMany({ data: { isDefault: false } });
    }
    return tx.currency.update({
      where: { id },
      data: {
        ...(input.name !== undefined && { name: input.name }),
        ...(input.symbol !== undefined && { symbol: input.symbol }),
        ...(input.exchangeRate !== undefined && { exchangeRate: input.exchangeRate }),
        ...(input.isDefault !== undefined && { isDefault: input.isDefault }),
        ...(input.isActive !== undefined && { isActive: input.isActive }),
      },
    });
  });
}

export async function deleteCurrency(id) {
  const exists = await prisma.currency.findUnique({ where: { id } });
  if (!exists) throw notFound('Đơn vị tiền tệ');
  if (exists.isDefault) {
    throw new AppError(400, 'Không thể xóa đơn vị tiền tệ mặc định', 'CANNOT_DELETE_DEFAULT_CURRENCY');
  }
  await prisma.currency.delete({ where: { id } });
}
