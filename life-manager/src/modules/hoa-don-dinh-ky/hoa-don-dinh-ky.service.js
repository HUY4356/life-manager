import rrulePkg from 'rrule';
import { prisma } from '../../db.js';
import { notFound } from '../../errors.js';
import { findExistingById } from '../../lib/ownership.js';
import { assertValidRule } from '../su-kien/su-kien.service.js';

const { RRule } = rrulePkg;

/** Tính ngày đến hạn tiếp theo từ rrule string. */
function computeNextDueDate(rruleStr, from = new Date()) {
  const rule = new RRule({ ...RRule.parseString(rruleStr), dtstart: from });
  return rule.after(from, true) ?? from;
}

export async function list(userId, { isActive } = {}) {
  return prisma.recurringBill.findMany({
    where: {
      userId,
      deletedAt: null,
      ...(isActive !== undefined && { isActive }),
    },
    orderBy: { nextDueDate: 'asc' },
    include: { category: { select: { name: true, color: true, icon: true } } },
  });
}

export async function get(userId, id) {
  const bill = await prisma.recurringBill.findFirst({
    where: { id, userId, deletedAt: null },
    include: { category: { select: { name: true, color: true, icon: true } } },
  });
  if (!bill) throw notFound('Hóa đơn định kỳ');
  return bill;
}

export async function create(userId, input) {
  const existing = await findExistingById('recurringBill', userId, input.id);
  if (existing) return existing;

  assertValidRule(input.rrule);

  const nextDueDate = computeNextDueDate(input.rrule, input.startDate ?? new Date());

  return prisma.recurringBill.create({
    data: {
      ...(input.id && { id: input.id }),
      userId,
      name: input.name,
      amount: BigInt(input.amount),
      rrule: input.rrule,
      categoryId: input.categoryId ?? null,
      nextDueDate,
      note: input.note ?? null,
      autoPay: input.autoPay ?? false,
    },
  });
}

export async function update(userId, id, input) {
  const existing = await get(userId, id);

  if (input.rrule) assertValidRule(input.rrule);

  const rrule = input.rrule ?? existing.rrule;
  const nextDueDate = input.rrule ? computeNextDueDate(rrule) : undefined;

  return prisma.recurringBill.update({
    where: { id },
    data: {
      ...(input.name !== undefined && { name: input.name }),
      ...(input.amount !== undefined && { amount: BigInt(input.amount) }),
      ...(input.rrule !== undefined && { rrule: input.rrule }),
      ...(input.categoryId !== undefined && { categoryId: input.categoryId }),
      ...(nextDueDate && { nextDueDate }),
      ...(input.note !== undefined && { note: input.note }),
      ...(input.autoPay !== undefined && { autoPay: input.autoPay }),
      ...(input.isActive !== undefined && { isActive: input.isActive }),
    },
  });
}

/** Đánh dấu hóa đơn đã thanh toán và tính ngày đến hạn kế tiếp. */
export async function markPaid(userId, id, { accountId, occurredAt, note } = {}) {
  const bill = await get(userId, id);

  const paidAt = occurredAt ?? new Date();
  const nextDueDate = computeNextDueDate(bill.rrule, paidAt);

  return prisma.$transaction(async (tx) => {
    // Tạo giao dịch tương ứng nếu có tài khoản
    let transaction = null;
    if (accountId) {
      transaction = await tx.transaction.create({
        data: {
          userId,
          accountId,
          categoryId: bill.categoryId,
          type: 'EXPENSE',
          amount: bill.amount,
          note: note ?? `Thanh toán: ${bill.name}`,
          occurredAt: paidAt,
          recurringBillId: id,
        },
      });
    }

    // Cập nhật ngày đến hạn tiếp theo
    await tx.recurringBill.update({ where: { id }, data: { nextDueDate } });

    return { nextDueDate, transaction };
  });
}

export async function remove(userId, id) {
  await get(userId, id);
  await prisma.recurringBill.update({ where: { id }, data: { deletedAt: new Date() } });
}
