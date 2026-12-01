import { prisma } from '../../db.js';
import { AppError, notFound } from '../../errors.js';

const REMINDER_INCLUDE = {
  event: { select: { id: true, title: true, startAt: true } },
  recurringBill: { select: { id: true, name: true, nextDueDate: true } },
};

export async function list(userId, { isSent } = {}) {
  return prisma.reminder.findMany({
    where: {
      userId,
      ...(isSent !== undefined && { isSent }),
    },
    orderBy: { scheduledAt: 'asc' },
    include: REMINDER_INCLUDE,
  });
}

export async function get(userId, id) {
  const reminder = await prisma.reminder.findFirst({
    where: { id, userId },
    include: REMINDER_INCLUDE,
  });
  if (!reminder) throw notFound('Nhắc nhở');
  return reminder;
}

/** Tạo nhắc nhở cho một sự kiện. */
export async function createForEvent(userId, eventId, { thoiGianTruoc, phuongThuc }) {
  // Kiểm tra event tồn tại và thuộc user
  const event = await prisma.event.findFirst({ where: { id: eventId, userId, deletedAt: null } });
  if (!event) throw notFound('Sự kiện');

  // Tính thời điểm gửi nhắc
  const scheduledAt = new Date(event.startAt.getTime() - thoiGianTruoc * 60_000);

  return prisma.reminder.create({
    data: {
      userId,
      eventId,
      thoiGianTruoc,
      phuongThuc: phuongThuc ?? 'IN_APP',
      scheduledAt,
    },
    include: REMINDER_INCLUDE,
  });
}

/** Tạo nhắc nhở cho một hóa đơn định kỳ. */
export async function createForBill(userId, recurringBillId, { thoiGianTruoc, phuongThuc }) {
  const bill = await prisma.recurringBill.findFirst({
    where: { id: recurringBillId, userId, deletedAt: null },
  });
  if (!bill) throw notFound('Hóa đơn định kỳ');

  const scheduledAt = new Date(new Date(bill.nextDueDate).getTime() - thoiGianTruoc * 60_000);

  return prisma.reminder.create({
    data: {
      userId,
      recurringBillId,
      thoiGianTruoc,
      phuongThuc: phuongThuc ?? 'IN_APP',
      scheduledAt,
    },
    include: REMINDER_INCLUDE,
  });
}

/** Đánh dấu đã gửi nhắc nhở. */
export async function markSent(id) {
  return prisma.reminder.update({ where: { id }, data: { isSent: true } });
}

export async function remove(userId, id) {
  await get(userId, id);
  await prisma.reminder.delete({ where: { id } });
}

/** Lấy danh sách nhắc nhở chưa gửi và đến hạn (dùng cho cron / worker). */
export async function getPending(before = new Date()) {
  return prisma.reminder.findMany({
    where: { isSent: false, scheduledAt: { lte: before } },
    include: { user: { select: { id: true, email: true, name: true } }, ...REMINDER_INCLUDE },
  });
}
