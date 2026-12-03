import { prisma } from '../../db.js';
import { notFound } from '../../errors.js';

export async function list(userId, { isRead, type, page = 1, limit = 20 } = {}) {
  const where = {
    userId,
    ...(isRead !== undefined && { isRead }),
    ...(type && { type }),
  };

  const [items, total, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { userId, isRead: false } }),
  ]);

  return { items, total, unreadCount, page, limit };
}

/** Lấy danh sách thông báo chưa đọc (+layDanhSachThongBaoChuaDoc). */
export async function listUnread(userId) {
  return list(userId, { isRead: false, page: 1, limit: 50 });
}

export async function get(userId, id) {
  const notification = await prisma.notification.findFirst({ where: { id, userId } });
  if (!notification) throw notFound('Thông báo');
  return notification;
}

/** Tạo thông báo nội bộ. */
export async function create(userId, { type, title, content, refId, refModel }) {
  return prisma.notification.create({
    data: { userId, type, title, content, refId: refId ?? null, refModel: refModel ?? null },
  });
}

/** Đánh dấu đã đọc một thông báo (+danhDauDaDoc). */
export async function markRead(userId, id) {
  await get(userId, id);
  return prisma.notification.update({
    where: { id },
    data: { isRead: true, readAt: new Date() },
  });
}

/** Đánh dấu chưa đọc một thông báo (+danhDauChuaDoc). */
export async function markUnread(userId, id) {
  await get(userId, id);
  return prisma.notification.update({
    where: { id },
    data: { isRead: false, readAt: null },
  });
}

/** Đánh dấu tất cả thông báo của user đã đọc. */
export async function markAllRead(userId) {
  const now = new Date();
  const { count } = await prisma.notification.updateMany({
    where: { userId, isRead: false },
    data: { isRead: true, readAt: now },
  });
  return { count };
}

/** Xóa thông báo đã đọc. */
export async function deleteRead(userId) {
  const { count } = await prisma.notification.deleteMany({
    where: { userId, isRead: true },
  });
  return { count };
}

export async function remove(userId, id) {
  await get(userId, id);
  await prisma.notification.delete({ where: { id } });
}
