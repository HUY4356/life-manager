import { prisma } from '../../db.js';
import { AppError, notFound } from '../../errors.js';
import { findExistingById } from '../../lib/ownership.js';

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

  return prisma.savingsGoal.create({
    data: {
      ...(input.id && { id: input.id }),
      userId,
      name: input.name,
      targetAmount: BigInt(input.targetAmount),
      currentAmount: BigInt(input.currentAmount ?? 0),
      startDate: input.startDate,
      targetDate: input.targetDate ?? null,
      icon: input.icon ?? null,
      color: input.color ?? null,
      note: input.note ?? null,
    },
  });
}

export async function update(userId, id, input) {
  const existing = await get(userId, id);

  return prisma.savingsGoal.update({
    where: { id },
    data: {
      ...(input.name !== undefined && { name: input.name }),
      ...(input.targetAmount !== undefined && { targetAmount: BigInt(input.targetAmount) }),
      ...(input.currentAmount !== undefined && { currentAmount: BigInt(input.currentAmount) }),
      ...(input.startDate !== undefined && { startDate: input.startDate }),
      ...(input.targetDate !== undefined && { targetDate: input.targetDate }),
      ...(input.icon !== undefined && { icon: input.icon }),
      ...(input.color !== undefined && { color: input.color }),
      ...(input.note !== undefined && { note: input.note }),
      ...(input.isCompleted !== undefined && { isCompleted: input.isCompleted }),
    },
  });
}

/** Nạp tiền vào mục tiêu tiết kiệm. */
export async function deposit(userId, id, amount) {
  const goal = await get(userId, id);
  if (goal.isCompleted) throw new AppError(400, 'Mục tiêu đã hoàn thành', 'GOAL_COMPLETED');

  const newAmount = goal.currentAmount + BigInt(amount);
  const isCompleted = newAmount >= goal.targetAmount;

  return prisma.savingsGoal.update({
    where: { id },
    data: { currentAmount: newAmount, isCompleted },
  });
}

/** Rút tiền khỏi mục tiêu tiết kiệm. */
export async function withdraw(userId, id, amount) {
  const goal = await get(userId, id);
  const withdrawBig = BigInt(amount);
  if (withdrawBig > goal.currentAmount) {
    throw new AppError(400, 'Số tiền rút vượt quá số dư hiện tại', 'INSUFFICIENT_SAVINGS');
  }

  return prisma.savingsGoal.update({
    where: { id },
    data: {
      currentAmount: goal.currentAmount - withdrawBig,
      isCompleted: false,
    },
  });
}

export async function remove(userId, id) {
  await get(userId, id);
  await prisma.savingsGoal.update({ where: { id }, data: { deletedAt: new Date() } });
}

/** Tính phần trăm hoàn thành và số tiền còn lại. */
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
