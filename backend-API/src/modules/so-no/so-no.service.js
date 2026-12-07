import { prisma } from '../../db.js';
import { AppError, notFound } from '../../errors.js';
import { assertAccount, findExistingById } from '../../lib/ownership.js';

const DEBT_INCLUDE = {
  payments: { where: { deletedAt: null }, orderBy: { paidAt: 'asc' } },
  reminders: { orderBy: { scheduledAt: 'asc' } },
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

export async function summary(userId) {
  const debts = await prisma.debt.findMany({
    where: { userId, deletedAt: null },
  });

  const now = new Date();
  const soon = new Date(now.getTime() + 7 * 86_400_000);

  let totalBorrow = 0n;
  let totalLend = 0n;
  let overdueCount = 0;
  let upcomingCount = 0;

  for (const d of debts) {
    if (d.status === 'SETTLED') continue;
    const remaining = d.totalAmount - d.paidAmount;
    if (d.type === 'BORROW') totalBorrow += remaining;
    else totalLend += remaining;

    if (d.dueDate) {
      if (d.dueDate < now) overdueCount++;
      else if (d.dueDate <= soon) upcomingCount++;
    }
  }

  return {
    totalBorrow,
    totalLend,
    netDebt: totalBorrow - totalLend,
    openCount: debts.filter((d) => d.status !== 'SETTLED').length,
    settledCount: debts.filter((d) => d.status === 'SETTLED').length,
    overdueCount,
    upcomingCount,
  };
}

export async function get(userId, id) {
  const debt = await prisma.debt.findFirst({
    where: { id, userId, deletedAt: null },
    include: DEBT_INCLUDE,
  });
  if (!debt) throw notFound('Sổ nợ');
  return debt;
}

/**
 * Tạo khoản vay / cho vay.
 * Nếu truyền accountId -> tự động tạo giao dịch thu/chi ban đầu (BORROW -> INCOME, LEND -> EXPENSE).
 * Nếu có dueDate và remindMinutes -> tự động tạo nhắc nhở hạn trả nợ.
 */
export async function create(userId, input) {
  const existing = await findExistingById('debt', userId, input.id);
  if (existing) return get(userId, existing.id);

  if (input.accountId) {
    await assertAccount(userId, input.accountId, { requireActive: true });
  }

  return prisma.$transaction(async (tx) => {
    const debt = await tx.debt.create({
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
    });

    if (input.accountId) {
      await tx.transaction.create({
        data: {
          userId,
          accountId: input.accountId,
          type: input.type === 'BORROW' ? 'INCOME' : 'EXPENSE',
          amount: BigInt(input.totalAmount),
          note:
            input.type === 'BORROW'
              ? `Vay tiền từ ${input.counterparty}`
              : `Cho ${input.counterparty} vay tiền`,
          occurredAt: input.startDate,
          debtId: debt.id,
        },
      });
    }

    if (input.dueDate && input.remindMinutes !== undefined && input.remindMinutes !== null) {
      await tx.reminder.create({
        data: {
          userId,
          debtId: debt.id,
          thoiGianTruoc: input.remindMinutes,
          phuongThuc: input.reminderMethod ?? 'IN_APP',
          scheduledAt: new Date(new Date(input.dueDate).getTime() - input.remindMinutes * 60_000),
        },
      });
    }

    return tx.debt.findUnique({ where: { id: debt.id }, include: DEBT_INCLUDE });
  });
}

export async function update(userId, id, input) {
  const existing = await get(userId, id);

  const totalAmount =
    input.totalAmount !== undefined ? BigInt(input.totalAmount) : existing.totalAmount;
  if (totalAmount < existing.paidAmount) {
    throw new AppError(
      400,
      'Tổng số tiền nợ không được nhỏ hơn số tiền đã trả',
      'INVALID_TOTAL_AMOUNT',
    );
  }

  // Nếu tổng nợ thay đổi mà không truyền status, tự suy ra trạng thái đúng.
  const derivedStatus =
    totalAmount === existing.paidAmount
      ? existing.paidAmount > 0n
        ? 'SETTLED'
        : 'OPEN'
      : existing.paidAmount > 0n
        ? 'PARTIAL'
        : 'OPEN';

  return prisma.$transaction(async (tx) => {
    const updated = await tx.debt.update({
      where: { id },
      data: {
        ...(input.counterparty !== undefined && { counterparty: input.counterparty }),
        ...(input.totalAmount !== undefined && { totalAmount }),
        ...(input.interestRate !== undefined && { interestRate: input.interestRate }),
        ...(input.startDate !== undefined && { startDate: input.startDate }),
        ...(input.dueDate !== undefined && { dueDate: input.dueDate }),
        ...(input.note !== undefined && { note: input.note }),
        ...(input.status !== undefined && { status: input.status }),
        ...(input.status === undefined && input.totalAmount !== undefined && { status: derivedStatus }),
      },
      include: DEBT_INCLUDE,
    });

    // Đổi hạn trả thì dời (hoặc bỏ) các nhắc nhở chưa gửi cho khớp hạn mới.
    if (input.dueDate !== undefined) {
      if (updated.dueDate) {
        const reminders = await tx.reminder.findMany({
          where: { debtId: id, userId, isSent: false },
        });
        for (const r of reminders) {
          await tx.reminder.update({
            where: { id: r.id },
            data: {
              scheduledAt: new Date(updated.dueDate.getTime() - r.thoiGianTruoc * 60_000),
            },
          });
        }
      } else {
        await tx.reminder.deleteMany({ where: { debtId: id, userId, isSent: false } });
      }
    }

    return updated;
  });
}

/**
 * Ghi nhận một lần trả nợ / thu nợ (+capNhatTienTra).
 * Nếu có accountId -> tạo giao dịch cập nhật số dư ví tiền tương ứng.
 */
export async function addPayment(userId, debtId, { id, amount, paidAt, note, accountId }) {
  const debt = await get(userId, debtId);

  // Retry từ hàng đợi offline: cùng id thanh toán thì trả lại bản ghi cũ,
  // không tạo thêm giao dịch/thanh toán trùng.
  if (id) {
    const existingPayment = await prisma.debtPayment.findFirst({
      where: { id, debtId, deletedAt: null },
    });
    if (existingPayment) return existingPayment;
  }

  if (debt.status === 'SETTLED') {
    throw new AppError(400, 'Khoản nợ đã tất toán', 'DEBT_SETTLED');
  }

  if (accountId) {
    await assertAccount(userId, accountId, { requireActive: true });
  }

  const payAmount = BigInt(amount);
  const newPaid = debt.paidAmount + payAmount;
  if (newPaid > debt.totalAmount) {
    throw new AppError(400, 'Số tiền thanh toán vượt quá tổng nợ', 'OVERPAYMENT');
  }

  const newStatus = newPaid >= debt.totalAmount ? 'SETTLED' : 'PARTIAL';
  const paidDate = paidAt ?? new Date();

  return prisma.$transaction(async (tx) => {
    let transactionId = null;
    if (accountId) {
      const createdTx = await tx.transaction.create({
        data: {
          userId,
          accountId,
          // Mình đi vay (BORROW) -> lúc trả là chi tiền (EXPENSE)
          // Mình cho vay (LEND) -> lúc thu nợ là thu tiền (INCOME)
          type: debt.type === 'BORROW' ? 'EXPENSE' : 'INCOME',
          amount: payAmount,
          note:
            note ??
            (debt.type === 'BORROW'
              ? `Trả nợ cho ${debt.counterparty}`
              : `Thu nợ từ ${debt.counterparty}`),
          occurredAt: paidDate,
          debtId,
        },
      });
      transactionId = createdTx.id;
    }

    const payment = await tx.debtPayment.create({
      data: {
        ...(id && { id }),
        debtId,
        accountId: accountId ?? null,
        transactionId,
        amount: payAmount,
        paidAt: paidDate,
        note: note ?? null,
      },
    });

    await tx.debt.update({
      where: { id: debtId },
      data: { paidAmount: newPaid, status: newStatus },
    });

    return payment;
  });
}

export async function removePayment(userId, debtId, paymentId) {
  const debt = await get(userId, debtId);
  const payment = await prisma.debtPayment.findFirst({
    where: { id: paymentId, debtId, deletedAt: null },
  });
  if (!payment) throw notFound('Khoản thanh toán');

  const newPaid = debt.paidAmount - payment.amount;
  const newStatus = newPaid <= 0n ? 'OPEN' : 'PARTIAL';

  await prisma.$transaction(async (tx) => {
    // Xóa mềm để client khác nhận được tombstone khi đồng bộ.
    await tx.debtPayment.update({
      where: { id: paymentId },
      data: { deletedAt: new Date() },
    });
    if (payment.transactionId) {
      await tx.transaction.updateMany({
        where: { id: payment.transactionId, userId, deletedAt: null },
        data: { deletedAt: new Date() },
      });
    }
    await tx.debt.update({
      where: { id: debtId },
      data: { paidAmount: newPaid < 0n ? 0n : newPaid, status: newStatus },
    });
  });
}

export async function remove(userId, id) {
  await get(userId, id);
  await prisma.$transaction([
    prisma.reminder.deleteMany({ where: { debtId: id, userId, isSent: false } }),
    prisma.debt.update({ where: { id }, data: { deletedAt: new Date() } }),
  ]);
}

/** Tính số tiền còn lại (+tinhTienConLai) và lãi đơn giản. */
export function withInterest(debt) {
  const remainingAmount = debt.totalAmount - debt.paidAmount;
  if (!debt.interestRate || debt.interestRate === 0) {
    return { ...debt, remainingAmount, interestAmount: 0n };
  }
  const days = Math.max(0, Math.floor((Date.now() - new Date(debt.startDate).getTime()) / 86_400_000));
  const interest = BigInt(Math.floor(Number(remainingAmount) * (debt.interestRate / 100 / 365) * days));
  return { ...debt, remainingAmount, interestAmount: interest };
}
