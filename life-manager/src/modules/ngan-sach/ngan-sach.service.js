import { prisma } from '../../db.js';
import { notFound } from '../../errors.js';
import { monthRange } from '../../lib/dates.js';
import { assertCategory } from '../../lib/ownership.js';

/** Tạo hoặc cập nhật ngân sách của một danh mục chi tiêu trong một tháng. */
export async function upsert(userId, { categoryId, month, limitAmount }) {
  await assertCategory(userId, categoryId, 'EXPENSE');
  const limit = BigInt(limitAmount);

  return prisma.budget.upsert({
    where: { userId_categoryId_month: { userId, categoryId, month } },
    create: { userId, categoryId, month, limitAmount: limit },
    update: { limitAmount: limit, deletedAt: null },
  });
}

/** Danh sách ngân sách của tháng kèm số đã chi, còn lại và phần trăm sử dụng. */
export async function listWithUsage(userId, month) {
  const budgets = await prisma.budget.findMany({
    where: { userId, month, deletedAt: null },
    include: { category: { select: { name: true, color: true, icon: true } } },
    orderBy: { createdAt: 'asc' },
  });
  if (budgets.length === 0) return [];

  const { start, end } = monthRange(month);
  const spentRows = await prisma.transaction.groupBy({
    by: ['categoryId'],
    where: {
      userId,
      deletedAt: null,
      type: 'EXPENSE',
      categoryId: { in: budgets.map((b) => b.categoryId) },
      occurredAt: { gte: start, lt: end },
    },
    _sum: { amount: true },
  });
  const spentBy = new Map(spentRows.map((r) => [r.categoryId, r._sum.amount ?? 0n]));

  return budgets.map(({ category, ...budget }) => {
    const spent = spentBy.get(budget.categoryId) ?? 0n;
    const remaining = budget.limitAmount - spent;
    const percentUsed =
      budget.limitAmount > 0n ? Math.round(Number((spent * 10000n) / budget.limitAmount)) / 100 : 0;
    return {
      ...budget,
      categoryName: category.name,
      color: category.color,
      icon: category.icon,
      spent,
      remaining,
      percentUsed,
      overBudget: remaining < 0n,
    };
  });
}

export async function remove(userId, id) {
  const existing = await prisma.budget.findFirst({ where: { id, userId, deletedAt: null } });
  if (!existing) throw notFound('Ngân sách');
  await prisma.budget.update({ where: { id }, data: { deletedAt: new Date() } });
}
