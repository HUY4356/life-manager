import { prisma } from '../../db.js';
import { AppError, notFound } from '../../errors.js';
import { findExistingById } from '../../lib/ownership.js';

const DEBT_INCLUDE = {
  payments: { orderBy: { paidAt: 'asc' } },
};

export async function list(userId, { status, type } = {}) {
  return prisma.debt.findMany({
    where: {
      userId,
      deletedAt: null,
      ...(status && { status }),
      ...(type && { type }),
    },
    orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
    include: DEBT_INCLUDE,
  });
}

export async function get(userId, id) {
  const debt = await prisma.debt.findFirst({
    where: { id, userId, deletedAt: null },
    include: DEBT_INCLUDE,
  });
  if (!debt) throw notFound('Sổ nợ');
  return debt;
}

export async function create(userId, input) {
  const existing = await findExistingById('debt', userId, input.id);
  if (existing) return existing;

  return prisma.debt.create({
    data: {
      ...(input.id && { id: input.id }),
      userId,
      type: input.type,
      counterparty: input.counterparty,
      totalAmount: BigInt(input.totalAmount),
      paidAmount: 0n,
      interestRate: input.interestRate ?? 0,
      startDate: input.startDate,
      dueDate: input.dueDate ?? null,
      note: input.note ?? null,
      status: 'OPEN',
    },
    include: DEBT_INCLUDE,
  });
}

export async function update(userId, id, input) {
  await get(userId, id);

  return prisma.debt.update({
    where: { id },
    data: {
      ...(input.counterparty !== undefined && { counterparty: input.counterparty }),
      ...(input.totalAmount !== undefined && { totalAmount: BigInt(input.totalAmount) }),
      ...(input.interestRate !== undefined && { interestRate: input.interestRate }),
      ...(input.startDate !== undefined && { startDate: input.startDate }),
      ...(input.dueDate !== undefined && { dueDate: input.dueDate }),
      ...(input.note !== undefined && { note: input.note }),
      ...(input.status !== undefined && { status: input.status }),
    },
    include: DEBT_INCLUDE,
  });
}

/** Ghi nhận một lần thanh toán / trả nợ. */
export async function addPayment(userId, debtId, { amount, paidAt, note }) {
  const debt = await get(userId, debtId);
  if (debt.status === 'SETTLED') {
    throw new AppError(400, 'Khoản nợ đã tất toán', 'DEBT_SETTLED');
  }

  const payAmount = BigInt(amount);
  const newPaid = debt.paidAmount + payAmount;
  if (newPaid > debt.totalAmount) {
    throw new AppError(400, 'Số tiền thanh toán vượt quá tổng nợ', 'OVERPAYMENT');
  }

  const newStatus = newPaid >= debt.totalAmount ? 'SETTLED' : 'PARTIAL';

  const [payment] = await prisma.$transaction([
    prisma.debtPayment.create({
      data: { debtId, amount: payAmount, paidAt: paidAt ?? new Date(), note: note ?? null },
    }),
    prisma.debt.update({
      where: { id: debtId },
      data: { paidAmount: newPaid, status: newStatus },
    }),
  ]);

  return payment;
}

export async function removePayment(userId, debtId, paymentId) {
  const debt = await get(userId, debtId);
  const payment = await prisma.debtPayment.findFirst({ where: { id: paymentId, debtId } });
  if (!payment) throw notFound('Khoản thanh toán');

  const newPaid = debt.paidAmount - payment.amount;
  const newStatus = newPaid <= 0n ? 'OPEN' : 'PARTIAL';

  await prisma.$transaction([
    prisma.debtPayment.delete({ where: { id: paymentId } }),
    prisma.debt.update({
      where: { id: debtId },
      data: { paidAmount: newPaid < 0n ? 0n : newPaid, status: newStatus },
    }),
  ]);
}

export async function remove(userId, id) {
  await get(userId, id);
  await prisma.debt.update({ where: { id }, data: { deletedAt: new Date() } });
}

/** Tính lãi đơn giản: lãi = vốn × lãi_suất/100/365 × số_ngày */
export function withInterest(debt) {
  if (!debt.interestRate || debt.interestRate === 0) return { ...debt, interestAmount: 0n };
  const days = Math.floor((Date.now() - new Date(debt.startDate).getTime()) / 86_400_000);
  const principal = debt.totalAmount - debt.paidAmount;
  const interest = BigInt(Math.floor(Number(principal) * (debt.interestRate / 100 / 365) * days));
  return { ...debt, interestAmount: interest };
}
