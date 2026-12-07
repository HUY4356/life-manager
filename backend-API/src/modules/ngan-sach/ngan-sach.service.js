import { prisma } from '../../db.js';
import { notFound } from '../../errors.js';
import { monthRange, nextMonthString, toMonthString } from '../../lib/dates.js';
import { assertCategory } from '../../lib/ownership.js';

/** Tính chi tiết sử dụng ngân sách cho một danh sách budget. */
async function attachUsage(userId, budgets) {
  if (budgets.length === 0) return [];

  // Nhóm các budget theo tháng để tính spent hiệu quả
  const byMonth = new Map();
  for (const b of budgets) {
    if (!byMonth.has(b.month)) byMonth.set(b.month, []);
    byMonth.get(b.month).push(b.categoryId);
  }

  const spentKeyMap = new Map();
  await Promise.all(
    [...byMonth.entries()].map(async ([month, categoryIds]) => {
      const { start, end } = monthRange(month);
      const rows = await prisma.transaction.groupBy({
        by: ['categoryId'],
        where: {
          userId,
          deletedAt: null,
          type: 'EXPENSE',
          categoryId: { in: categoryIds },
          occurredAt: { gte: start, lt: end },
        },
        _sum: { amount: true },
      });
      for (const r of rows) {
        spentKeyMap.set(`${month}:${r.categoryId}`, r._sum.amount ?? 0n);
      }
    }),
  );

  return budgets.map(({ category, ...budget }) => {
    const spent = spentKeyMap.get(`${budget.month}:${budget.categoryId}`) ?? 0n;
    const remaining = budget.limitAmount - spent;
    const percentUsed =
      budget.limitAmount > 0n ? Math.round(Number((spent * 10000n) / budget.limitAmount)) / 100 : 0;
    const overBudget = remaining < 0n;
    const warningReached = percentUsed >= budget.alertThreshold;
    const status = overBudget ? 'EXCEEDED' : warningReached ? 'WARNING' : 'NORMAL';

    return {
      ...budget,
      categoryName: category.name,
      color: category.color,
      icon: category.icon,
      spent,
      remaining,
      percentUsed,
      overBudget,
      warningReached,
      status,
    };
  });
}

/** Tạo hoặc cập nhật ngân sách của một danh mục chi tiêu và trả kèm % sử dụng hiện tại. */
export async function upsert(userId, input) {
  await assertCategory(userId, input.categoryId, 'EXPENSE');
  const limit = BigInt(input.limitAmount);
  const month = input.month ?? toMonthString();

  const budget = await prisma.budget.upsert({
    where: { userId_categoryId_month: { userId, categoryId: input.categoryId, month } },
    create: {
      ...(input.id && { id: input.id }),
      userId,
      categoryId: input.categoryId,
      month,
      name: input.name ?? null,
      period: input.period ?? 'MONTHLY',
      startDate: input.startDate ?? null,
      endDate: input.endDate ?? null,
      limitAmount: limit,
      alertThreshold: input.alertThreshold ?? 80,
      autoAlert: input.autoAlert ?? true,
      autoRenew: input.autoRenew ?? false,
    },
    update: {
      ...(input.name !== undefined && { name: input.name }),
      ...(input.period !== undefined && { period: input.period }),
      ...(input.startDate !== undefined && { startDate: input.startDate }),
      ...(input.endDate !== undefined && { endDate: input.endDate }),
      ...(input.alertThreshold !== undefined && { alertThreshold: input.alertThreshold }),
      ...(input.autoAlert !== undefined && { autoAlert: input.autoAlert }),
      ...(input.autoRenew !== undefined && { autoRenew: input.autoRenew }),
      limitAmount: limit,
      deletedAt: null,
    },
    include: { category: { select: { name: true, color: true, icon: true } } },
  });

  const [withUsage] = await attachUsage(userId, [budget]);
  return withUsage;
}

export async function update(userId, id, input) {
  const existing = await prisma.budget.findFirst({ where: { id, userId, deletedAt: null } });
  if (!existing) throw notFound('Ngân sách');

  const updated = await prisma.budget.update({
    where: { id },
    data: {
      ...(input.name !== undefined && { name: input.name }),
      ...(input.period !== undefined && { period: input.period }),
      ...(input.startDate !== undefined && { startDate: input.startDate }),
      ...(input.endDate !== undefined && { endDate: input.endDate }),
      ...(input.limitAmount !== undefined && { limitAmount: BigInt(input.limitAmount) }),
      ...(input.alertThreshold !== undefined && { alertThreshold: input.alertThreshold }),
      ...(input.autoAlert !== undefined && { autoAlert: input.autoAlert }),
      ...(input.autoRenew !== undefined && { autoRenew: input.autoRenew }),
    },
    include: { category: { select: { name: true, color: true, icon: true } } },
  });

  const [withUsage] = await attachUsage(userId, [updated]);
  return withUsage;
}

/** Danh sách ngân sách của tháng kèm số đã chi, còn lại, phần trăm sử dụng và trạng thái cảnh báo. */
export async function listWithUsage(userId, month) {
  const budgets = await prisma.budget.findMany({
    where: { userId, month, deletedAt: null },
    include: { category: { select: { name: true, color: true, icon: true } } },
    orderBy: { createdAt: 'asc' },
  });
  return attachUsage(userId, budgets);
}

/** Gia hạn các ngân sách có autoRenew = true từ tháng nguồn sang tháng kế tiếp. */
export async function renewForNextMonth(userId, sourceMonth = toMonthString()) {
  const targetMonth = nextMonthString(sourceMonth);
  const renewable = await prisma.budget.findMany({
    // Ngân sách được khóa theo tháng (month) nên chỉ gia hạn ngân sách tháng;
    // WEEKLY/YEARLY/CUSTOM không thể nhân bản sang tháng kế tiếp một cách đúng nghĩa.
    where: { userId, month: sourceMonth, autoRenew: true, deletedAt: null, period: 'MONTHLY' },
  });

  let createdCount = 0;
  for (const b of renewable) {
    const exists = await prisma.budget.findUnique({
      where: { userId_categoryId_month: { userId, categoryId: b.categoryId, month: targetMonth } },
    });
    if (!exists) {
      await prisma.budget.create({
        data: {
          userId,
          categoryId: b.categoryId,
          name: b.name,
          month: targetMonth,
          period: b.period,
          limitAmount: b.limitAmount,
          alertThreshold: b.alertThreshold,
          autoAlert: b.autoAlert,
          autoRenew: true,
        },
      });
      createdCount++;
    } else if (exists.deletedAt) {
      // Khôi phục ngân sách đã xóa mềm thay vì bỏ qua
      await prisma.budget.update({
        where: { id: exists.id },
        data: {
          name: b.name,
          period: b.period,
          limitAmount: b.limitAmount,
          alertThreshold: b.alertThreshold,
          autoAlert: b.autoAlert,
          autoRenew: true,
          deletedAt: null,
        },
      });
      createdCount++;
    }
  }
  return { sourceMonth, targetMonth, renewedCount: createdCount };
}

export async function remove(userId, id) {
  const existing = await prisma.budget.findFirst({ where: { id, userId, deletedAt: null } });
  if (!existing) throw notFound('Ngân sách');
  await prisma.budget.update({ where: { id }, data: { deletedAt: new Date() } });
}
