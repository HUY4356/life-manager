import { prisma } from '../../db.js';
import { AppError, notFound } from '../../errors.js';
import { assertAccount, findExistingById } from '../../lib/ownership.js';

export async function list(userId) {
  return prisma.savingsGoal.findMany({
    where: { userId, deletedAt: null },
    orderBy: { createdAt: 'asc' },
  });
}

export async function get(userId, id) {
  const goal = await prisma.savingsGoal.findFirst({ where: { id, userId, deletedAt: null } });
  if (!goal) throw notFound('Mục tiêu tiết kiệm');
  return goal;
}

export async function create(userId, input) {
  const existing = await findExistingById('savingsGoal', userId, input.id);
  if (existing) return existing;

  const currentAmount = BigInt(input.currentAmount ?? 0);
  const targetAmount = BigInt(input.targetAmount);

  return prisma.savingsGoal.create({
    data: {
      ...(input.id && { id: input.id }),
      userId,
      name: input.name,
      targetAmount,
      currentAmount,
      startDate: input.startDate,
      targetDate: input.targetDate ?? null,
      icon: input.icon ?? null,
      color: input.color ?? null,
      note: input.note ?? null,
      isCompleted: currentAmount >= targetAmount,
    },
  });
}

export async function update(userId, id, input) {
  const existing = await get(userId, id);

  // currentAmount/targetAmount thay đổi thì phải tính lại trạng thái hoàn thành
  // (trừ khi client chủ động truyền isCompleted).
  const currentAmount =
    input.currentAmount !== undefined ? BigInt(input.currentAmount) : existing.currentAmount;
  const targetAmount =
    input.targetAmount !== undefined ? BigInt(input.targetAmount) : existing.targetAmount;
  const statusChanged = input.currentAmount !== undefined || input.targetAmount !== undefined;
  const isCompleted =
    input.isCompleted !== undefined
      ? input.isCompleted
      : statusChanged
        ? currentAmount >= targetAmount
        : existing.isCompleted;

  return prisma.savingsGoal.update({
    where: { id },
    data: {
      ...(input.name !== undefined && { name: input.name }),
      ...(input.targetAmount !== undefined && { targetAmount }),
      ...(input.currentAmount !== undefined && { currentAmount }),
      ...(input.startDate !== undefined && { startDate: input.startDate }),
      ...(input.targetDate !== undefined && { targetDate: input.targetDate }),
      ...(input.icon !== undefined && { icon: input.icon }),
      ...(input.color !== undefined && { color: input.color }),
      ...(input.note !== undefined && { note: input.note }),
      ...((statusChanged || input.isCompleted !== undefined) && { isCompleted }),
    },
  });
}

/**
 * Nạp tiền vào mục tiêu tiết kiệm (+nopTien).
 * Nếu có accountId -> trừ tiền ví (tạo giao dịch EXPENSE) & cộng vào quỹ tiết kiệm trong 1 transaction.
 */
export async function deposit(userId, id, { transactionId, amount, accountId, note }) {
  const goal = await get(userId, id);

  // Retry từ hàng đợi offline: giao dịch cùng id đã được tạo thì không cộng tiền lần nữa.
  if (transactionId) {
    const existingTransaction = await prisma.transaction.findFirst({
      where: { id: transactionId, userId, savingsGoalId: id },
    });
    if (existingTransaction) return goal;
  }

  if (goal.isCompleted) throw new AppError(400, 'Mục tiêu đã hoàn thành', 'GOAL_COMPLETED');

  if (accountId) {
    await assertAccount(userId, accountId, { requireActive: true });
  }

  const depositBig = BigInt(amount);
  const newAmount = goal.currentAmount + depositBig;
  const isCompleted = newAmount >= goal.targetAmount;

  return prisma.$transaction(async (tx) => {
    if (accountId) {
      await tx.transaction.create({
        data: {
          ...(transactionId && { id: transactionId }),
          userId,
          accountId,
          type: 'EXPENSE',
          amount: depositBig,
          note: note ?? `Trích tiền vào mục tiêu: ${goal.name}`,
          occurredAt: new Date(),
          savingsGoalId: id,
        },
      });
    }

    const updated = await tx.savingsGoal.update({
      where: { id },
      data: { currentAmount: newAmount, isCompleted },
    });

    if (isCompleted) {
      await tx.notification.create({
        data: {
          userId,
          type: 'SAVINGS',
          title: 'Hoàn thành mục tiêu tiết kiệm!',
          content: `Chúc mừng! Mục tiêu "${goal.name}" đã đạt ${newAmount} / ${goal.targetAmount}.`,
          refId: goal.id,
          refModel: 'SavingsGoal',
        },
      });
    }

    return updated;
  });
}

/**
 * Rút tiền khỏi mục tiêu tiết kiệm.
 * Nếu có accountId -> hoàn tiền vào ví (tạo giao dịch INCOME).
 */
export async function withdraw(userId, id, { transactionId, amount, accountId, note }) {
  const goal = await get(userId, id);

  // Retry từ hàng đợi offline: giao dịch cùng id đã được tạo thì không trừ tiền lần nữa.
  if (transactionId) {
    const existingTransaction = await prisma.transaction.findFirst({
      where: { id: transactionId, userId, savingsGoalId: id },
    });
    if (existingTransaction) return goal;
  }

  const withdrawBig = BigInt(amount);
  if (withdrawBig > goal.currentAmount) {
    throw new AppError(400, 'Số tiền rút vượt quá số dư hiện tại', 'INSUFFICIENT_SAVINGS');
  }

  if (accountId) {
    await assertAccount(userId, accountId, { requireActive: true });
  }

  return prisma.$transaction(async (tx) => {
    if (accountId) {
      await tx.transaction.create({
        data: {
          ...(transactionId && { id: transactionId }),
          userId,
          accountId,
          type: 'INCOME',
          amount: withdrawBig,
          note: note ?? `Rút tiền từ mục tiêu: ${goal.name}`,
          occurredAt: new Date(),
          savingsGoalId: id,
        },
      });
    }

    const newAmount = goal.currentAmount - withdrawBig;
    return tx.savingsGoal.update({
      where: { id },
      data: {
        currentAmount: newAmount,
        // Rút bớt có thể làm mục tiêu không còn hoàn thành
        isCompleted: newAmount >= goal.targetAmount,
      },
    });
  });
}

export async function remove(userId, id) {
  await get(userId, id);
  await prisma.savingsGoal.update({ where: { id }, data: { deletedAt: new Date() } });
}

/** Tính phần trăm hoàn thành và số tiền còn lại (+tinhPhanTramHoanThanh). */
export function withProgress(goal) {
  const percent =
    goal.targetAmount > 0n
      ? Math.min(100, Math.round(Number((goal.currentAmount * 10000n) / goal.targetAmount)) / 100)
      : 0;
  return {
    ...goal,
    remaining: goal.targetAmount - goal.currentAmount,
    percentCompleted: percent,
  };
}
