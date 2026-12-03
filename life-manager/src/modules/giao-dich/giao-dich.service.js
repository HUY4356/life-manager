import { prisma } from '../../db.js';
import { AppError, notFound } from '../../errors.js';
import { monthRange, toMonthString } from '../../lib/dates.js';
import {
  assertAccount,
  assertCategory,
  assertDebt,
  assertEvent,
  assertSavingsGoal,
  findExistingById,
} from '../../lib/ownership.js';

/** Kiểm tra ngân sách của danh mục trong tháng chứa occurredAt và tự tạo thông báo nếu vượt ngưỡng. */
async function evaluateBudgetAlert(userId, categoryId, occurredAt) {
  if (!categoryId) return null;
  const month = toMonthString(occurredAt);
  const budget = await prisma.budget.findFirst({
    where: { userId, categoryId, month, deletedAt: null },
    include: { category: { select: { name: true } } },
  });
  if (!budget || budget.limitAmount <= 0n) return null;

  const { start, end } = monthRange(month);
  const agg = await prisma.transaction.aggregate({
    where: {
      userId,
      categoryId,
      type: 'EXPENSE',
      deletedAt: null,
      occurredAt: { gte: start, lt: end },
    },
    _sum: { amount: true },
  });

  const spent = agg._sum.amount ?? 0n;
  const remaining = budget.limitAmount - spent;
  const percentUsed = Math.round(Number((spent * 10000n) / budget.limitAmount)) / 100;
  const overBudget = remaining < 0n;
  const warningReached = percentUsed >= budget.alertThreshold;

  if (!warningReached && !overBudget) return null;

  const level = overBudget ? 'EXCEEDED' : 'WARNING';

  if (budget.autoAlert) {
    const title = overBudget
      ? `Vượt ngân sách: ${budget.category.name}`
      : `Sắp chạm ngưỡng ngân sách: ${budget.category.name}`;
    const content = overBudget
      ? `Chi tiêu danh mục "${budget.category.name}" tháng ${month} đã đạt ${percentUsed}% (${spent} / ${budget.limitAmount}).`
      : `Chi tiêu danh mục "${budget.category.name}" tháng ${month} đã đạt ${percentUsed}% ngưỡng cảnh báo (${budget.alertThreshold}%).`;

    // Mỗi ngân sách chỉ cảnh báo 1 lần cho mỗi mức trong tháng, tránh spam mỗi giao dịch.
    const alreadyNotified = await prisma.notification.findFirst({
      where: {
        userId,
        type: 'BUDGET',
        refId: budget.id,
        title,
        createdAt: { gte: start },
      },
    });

    if (!alreadyNotified) {
      await prisma.notification.create({
        data: {
          userId,
          type: 'BUDGET',
          title,
          content,
          refId: budget.id,
          refModel: 'Budget',
        },
      });
    }
  }

  return {
    budgetId: budget.id,
    month,
    categoryName: budget.category.name,
    limitAmount: budget.limitAmount,
    spent,
    remaining,
    percentUsed,
    overBudget,
    level,
  };
}

export async function create(userId, input) {
  const existing = await findExistingById('transaction', userId, input.id);
  if (existing) return existing;

  await assertAccount(userId, input.accountId, { requireActive: true });
  if (input.categoryId) await assertCategory(userId, input.categoryId, input.type);
  if (input.eventId) await assertEvent(userId, input.eventId);
  if (input.debtId) await assertDebt(userId, input.debtId);
  if (input.savingsGoalId) await assertSavingsGoal(userId, input.savingsGoalId);

  const tx = await prisma.transaction.create({
    data: {
      ...(input.id && { id: input.id }),
      userId,
      accountId: input.accountId,
      categoryId: input.categoryId ?? null,
      type: input.type,
      amount: BigInt(input.amount),
      note: input.note ?? null,
      receiptImageUrl: input.receiptImageUrl ?? null,
      eventId: input.eventId ?? null,
      debtId: input.debtId ?? null,
      savingsGoalId: input.savingsGoalId ?? null,
      occurredAt: input.occurredAt,
    },
  });

  const budgetAlert =
    tx.type === 'EXPENSE'
      ? await evaluateBudgetAlert(userId, tx.categoryId, tx.occurredAt)
      : null;

  return { ...tx, ...(budgetAlert && { budgetAlert }) };
}

/**
 * Danh sách giao dịch có lọc và phân trang.
 * Nếu truyền updatedSince, trả cả bản ghi đã xóa mềm để client đồng bộ.
 */
export async function list(userId, query) {
  const where = {
    userId,
    ...(!query.updatedSince && { deletedAt: null }),
    ...(query.type && { type: query.type }),
    ...(query.accountId && { accountId: query.accountId }),
    ...(query.categoryId && { categoryId: query.categoryId }),
    ...(query.eventId && { eventId: query.eventId }),
    ...(query.debtId && { debtId: query.debtId }),
    ...((query.from || query.to) && {
      occurredAt: {
        ...(query.from && { gte: query.from }),
        ...(query.to && { lt: query.to }),
      },
    }),
    ...(query.updatedSince && { updatedAt: { gt: query.updatedSince } }),
  };

  const [items, total] = await Promise.all([
    prisma.transaction.findMany({
      where,
      orderBy: query.updatedSince
        ? { updatedAt: 'asc' }
        : [{ occurredAt: 'desc' }, { createdAt: 'desc' }],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
      include: {
        account: { select: { id: true, name: true, icon: true, color: true } },
        category: { select: { id: true, name: true, icon: true, color: true } },
        event: { select: { id: true, title: true, startAt: true } },
      },
    }),
    prisma.transaction.count({ where }),
  ]);

  return { items, total, page: query.page, limit: query.limit };
}

export async function get(userId, id) {
  const tx = await prisma.transaction.findFirst({
    where: { id, userId, deletedAt: null },
    include: {
      account: { select: { id: true, name: true, icon: true, color: true } },
      category: { select: { id: true, name: true, icon: true, color: true } },
      event: { select: { id: true, title: true, startAt: true } },
    },
  });
  if (!tx) throw notFound('Giao dịch');
  return tx;
}

export async function update(userId, id, input) {
  const existing = await get(userId, id);

  const type = input.type ?? existing.type;
  const categoryId = input.categoryId === undefined ? existing.categoryId : input.categoryId;

  if (input.accountId) await assertAccount(userId, input.accountId, { requireActive: true });
  if (
    existing.isInitialBalance &&
    input.accountId !== undefined &&
    input.accountId !== existing.accountId
  ) {
    throw new AppError(
      400,
      'Không thể chuyển giao dịch số dư ban đầu sang ví khác',
      'INITIAL_BALANCE_ACCOUNT_LOCKED',
    );
  }
  if (categoryId) await assertCategory(userId, categoryId, type);
  if (input.eventId) await assertEvent(userId, input.eventId);
  if (input.debtId) await assertDebt(userId, input.debtId);
  if (input.savingsGoalId) await assertSavingsGoal(userId, input.savingsGoalId);

  const updated = await prisma.$transaction(async (db) => {
    const res = await db.transaction.update({
      where: { id },
      data: {
        ...(input.accountId !== undefined && { accountId: input.accountId }),
        ...(input.categoryId !== undefined && { categoryId: input.categoryId }),
        ...(input.type !== undefined && { type: input.type }),
        ...(input.amount !== undefined && { amount: BigInt(input.amount) }),
        ...(input.note !== undefined && { note: input.note }),
        ...(input.receiptImageUrl !== undefined && { receiptImageUrl: input.receiptImageUrl }),
        ...(input.eventId !== undefined && { eventId: input.eventId }),
        ...(input.debtId !== undefined && { debtId: input.debtId }),
        ...(input.savingsGoalId !== undefined && { savingsGoalId: input.savingsGoalId }),
        ...(input.occurredAt !== undefined && { occurredAt: input.occurredAt }),
      },
    });

    if (existing.isInitialBalance && (input.amount !== undefined || input.type !== undefined)) {
      const signed = res.type === 'INCOME' ? res.amount : -res.amount;
      await db.account.update({
        where: { id: res.accountId },
        data: { initialBalance: signed },
      });
    }
    return res;
  });

  const budgetAlert =
    updated.type === 'EXPENSE'
      ? await evaluateBudgetAlert(userId, updated.categoryId, updated.occurredAt)
      : null;

  return { ...updated, ...(budgetAlert && { budgetAlert }) };
}

export async function remove(userId, id) {
  const existing = await get(userId, id);
  await prisma.$transaction(async (db) => {
    await db.transaction.update({ where: { id }, data: { deletedAt: new Date() } });
    if (existing.isInitialBalance) {
      await db.account.update({
        where: { id: existing.accountId },
        data: { initialBalance: 0n },
      });
    }
  });
}

/** Tổng thu, tổng chi và chi tiết theo danh mục trong một khoảng thời gian. */
export async function summary(userId, { from, to, accountId }) {
  const where = {
    userId,
    deletedAt: null,
    isInitialBalance: false,
    occurredAt: { gte: from, lt: to },
    ...(accountId && { accountId }),
  };

  const rows = await prisma.transaction.groupBy({
    by: ['type', 'categoryId'],
    where,
    _sum: { amount: true },
    _count: { _all: true },
  });

  const categoryIds = [...new Set(rows.map((r) => r.categoryId).filter(Boolean))];
  const categories = await prisma.category.findMany({
    where: { id: { in: categoryIds }, userId },
    select: { id: true, name: true, color: true, icon: true },
  });
  const byId = new Map(categories.map((c) => [c.id, c]));

  let income = 0n;
  let expense = 0n;
  const byCategory = rows.map((row) => {
    const total = row._sum.amount ?? 0n;
    if (row.type === 'INCOME') income += total;
    else expense += total;
    const category = row.categoryId ? byId.get(row.categoryId) : null;
    return {
      type: row.type,
      categoryId: row.categoryId,
      categoryName: category?.name ?? 'Chưa phân loại',
      color: category?.color ?? null,
      icon: category?.icon ?? null,
      total,
      count: row._count._all,
    };
  });
  byCategory.sort((a, b) => (b.total > a.total ? 1 : b.total < a.total ? -1 : 0));

  return { from, to, income, expense, net: income - expense, byCategory };
}
