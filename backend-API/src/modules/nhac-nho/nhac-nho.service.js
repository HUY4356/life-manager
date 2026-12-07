import { prisma } from '../../db.js';
import { AppError, notFound } from '../../errors.js';
import { findExistingById } from '../../lib/ownership.js';

const REMINDER_INCLUDE = {
  event:         { select: { id: true, title: true, startAt: true } },
  recurringBill: { select: { id: true, name: true, nextDueDate: true, amount: true } },
  debt:          { select: { id: true, counterparty: true, dueDate: true, totalAmount: true, paidAmount: true } },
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
export async function createForEvent(userId, eventId, { id, thoiGianTruoc, phuongThuc }) {
  const existing = await findExistingById('reminder', userId, id);
  if (existing) return get(userId, existing.id);

  const event = await prisma.event.findFirst({ where: { id: eventId, userId, deletedAt: null } });
  if (!event) throw notFound('Sự kiện');

  const scheduledAt = new Date(event.startAt.getTime() - thoiGianTruoc * 60_000);

  return prisma.reminder.create({
    data: {
      ...(id && { id }),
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
export async function createForBill(userId, recurringBillId, { id, thoiGianTruoc, phuongThuc }) {
  const existing = await findExistingById('reminder', userId, id);
  if (existing) return get(userId, existing.id);

  const bill = await prisma.recurringBill.findFirst({
    where: { id: recurringBillId, userId, deletedAt: null },
  });
  if (!bill) throw notFound('Hóa đơn định kỳ');

  const scheduledAt = new Date(new Date(bill.nextDueDate).getTime() - thoiGianTruoc * 60_000);

  return prisma.reminder.create({
    data: {
      ...(id && { id }),
      userId,
      recurringBillId,
      thoiGianTruoc,
      phuongThuc: phuongThuc ?? 'IN_APP',
      scheduledAt,
    },
    include: REMINDER_INCLUDE,
  });
}

/** Tạo nhắc nhở hạn chót trả nợ / thu nợ (Use Case 8). */
export async function createForDebt(userId, debtId, { id, thoiGianTruoc, phuongThuc }) {
  const existing = await findExistingById('reminder', userId, id);
  if (existing) return get(userId, existing.id);

  const debt = await prisma.debt.findFirst({ where: { id: debtId, userId, deletedAt: null } });
  if (!debt) throw notFound('Sổ nợ');
  if (!debt.dueDate) {
    throw new AppError(400, 'Khoản nợ chưa có hạn trả (dueDate)', 'MISSING_DUE_DATE');
  }

  const scheduledAt = new Date(new Date(debt.dueDate).getTime() - thoiGianTruoc * 60_000);

  return prisma.reminder.create({
    data: {
      ...(id && { id }),
      userId,
      debtId,
      thoiGianTruoc,
      phuongThuc: phuongThuc ?? 'IN_APP',
      scheduledAt,
    },
    include: REMINDER_INCLUDE,
  });
}

export async function update(userId, id, { thoiGianTruoc, phuongThuc }) {
  const existing = await get(userId, id);
  const mins = thoiGianTruoc ?? existing.thoiGianTruoc;

  let baseDate = null;
  if (existing.event) baseDate = existing.event.startAt;
  else if (existing.recurringBill) baseDate = new Date(existing.recurringBill.nextDueDate);
  else if (existing.debt?.dueDate) baseDate = new Date(existing.debt.dueDate);

  const scheduledAt = baseDate ? new Date(baseDate.getTime() - mins * 60_000) : existing.scheduledAt;

  return prisma.reminder.update({
    where: { id },
    data: {
      ...(thoiGianTruoc !== undefined && { thoiGianTruoc: mins, scheduledAt, isSent: false }),
      ...(phuongThuc !== undefined && { phuongThuc }),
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

/** Lấy danh sách nhắc nhở chưa gửi và đến hạn (dùng cho scheduler). */
export async function getPending(before = new Date()) {
  return prisma.reminder.findMany({
    where: { isSent: false, scheduledAt: { lte: before } },
    include: { user: { select: { id: true, email: true, name: true } }, ...REMINDER_INCLUDE },
  });
}
