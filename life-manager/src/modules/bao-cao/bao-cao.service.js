import { prisma } from '../../db.js';
import { attachAccountBalance, movementsByAccount } from '../../lib/balances.js';
import { monthRange, toLocalWall, toMonthString } from '../../lib/dates.js';
import { statsByGroup } from '../nhom-su-kien/nhom-su-kien.service.js';
import { listOccurrences } from '../su-kien/su-kien.service.js';

function bucketKey(date, groupBy) {
  const w = toLocalWall(new Date(date));
  const y = w.getUTCFullYear();
  const m = String(w.getUTCMonth() + 1).padStart(2, '0');
  const d = String(w.getUTCDate()).padStart(2, '0');

  if (groupBy === 'month') return `${y}-${m}`;
  if (groupBy === 'week') {
    const day = w.getUTCDay();
    const diff = day === 0 ? 6 : day - 1;
    const monday = new Date(Date.UTC(y, w.getUTCMonth(), w.getUTCDate() - diff));
    return `${monday.getUTCFullYear()}-${String(monday.getUTCMonth() + 1).padStart(2, '0')}-${String(monday.getUTCDate()).padStart(2, '0')}`;
  }
  return `${y}-${m}-${d}`;
}

/** Tổng quan tài chính + lịch trình trong khoảng [from, to). */
export async function overview(userId, { from, to }) {
  const currentMonth = toMonthString(from);
  const { start: monthStart, end: monthEnd } = monthRange(currentMonth);

  const [accounts, mvMap, txAgg, budgets, monthSpentRows, debts, goals, upcomingEvents] =
    await Promise.all([
      prisma.account.findMany({ where: { userId, deletedAt: null } }),
      movementsByAccount(userId),
      prisma.transaction.groupBy({
        by: ['type'],
        where: { userId, deletedAt: null, isInitialBalance: false, occurredAt: { gte: from, lt: to } },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      prisma.budget.findMany({
        where: { userId, month: currentMonth, deletedAt: null },
        include: { category: { select: { name: true } } },
      }),
      prisma.transaction.groupBy({
        by: ['categoryId'],
        where: {
          userId,
          deletedAt: null,
          type: 'EXPENSE',
          occurredAt: { gte: monthStart, lt: monthEnd },
        },
        _sum: { amount: true },
      }),
      prisma.debt.findMany({
        where: { userId, deletedAt: null, status: { not: 'SETTLED' } },
      }),
      prisma.savingsGoal.findMany({
        where: { userId, deletedAt: null },
      }),
      listOccurrences(userId, { from, to }),
    ]);

  let totalIncome = 0n;
  let totalExpense = 0n;
  let incomeCount = 0;
  let expenseCount = 0;
  for (const r of txAgg) {
    if (r.type === 'INCOME') {
      totalIncome = r._sum.amount ?? 0n;
      incomeCount = r._count._all;
    } else {
      totalExpense = r._sum.amount ?? 0n;
      expenseCount = r._count._all;
    }
  }

  const totalBalance = accounts.reduce(
    (s, a) => s + attachAccountBalance(a, mvMap.get(a.id)).balance,
    0n,
  );
  const netCashflow = totalIncome - totalExpense;
  const savingsRate =
    totalIncome > 0n
      ? Math.round(Number((netCashflow * 10000n) / totalIncome)) / 100
      : 0;

  const spentMap = new Map(monthSpentRows.map((r) => [r.categoryId, r._sum.amount ?? 0n]));
  const totalBudgetLimit = budgets.reduce((s, b) => s + b.limitAmount, 0n);
  const totalBudgetSpent = budgets.reduce((s, b) => s + (spentMap.get(b.categoryId) ?? 0n), 0n);
  const exceededBudgets = budgets.filter(
    (b) => (spentMap.get(b.categoryId) ?? 0n) > b.limitAmount,
  ).length;

  const totalBorrow = debts
    .filter((d) => d.type === 'BORROW')
    .reduce((s, d) => s + (d.totalAmount - d.paidAmount), 0n);
  const totalLend = debts
    .filter((d) => d.type === 'LEND')
    .reduce((s, d) => s + (d.totalAmount - d.paidAmount), 0n);

  const totalSaved = goals.reduce((s, g) => s + g.currentAmount, 0n);
  const totalSavingsTarget = goals.reduce((s, g) => s + g.targetAmount, 0n);

  return {
    period: { from, to },
    totalBalance,
    cashflow: {
      income: totalIncome,
      expense: totalExpense,
      net: netCashflow,
      savingsRate,
      incomeCount,
      expenseCount,
    },
    budgets: {
      month: currentMonth,
      count: budgets.length,
      exceededCount: exceededBudgets,
      totalLimit: totalBudgetLimit,
      totalSpent: totalBudgetSpent,
    },
    debts: {
      totalBorrow,
      totalLend,
      netDebt: totalBorrow - totalLend,
      openCount: debts.length,
    },
    savings: {
      goalCount: goals.length,
      completedCount: goals.filter((g) => g.isCompleted).length,
      totalSaved,
      totalTarget: totalSavingsTarget,
    },
    events: {
      totalOccurrences: upcomingEvents.length,
      completedCount: upcomingEvents.filter((e) => e.trangThai === 'COMPLETED').length,
    },
  };
}

/** Dòng tiền thu/chi theo chuỗi thời gian (day | week | month). */
export async function cashflow(userId, { from, to, groupBy = 'day', accountId } = {}) {
  const transactions = await prisma.transaction.findMany({
    where: {
      userId,
      deletedAt: null,
      isInitialBalance: false,
      occurredAt: { gte: from, lt: to },
      ...(accountId && { accountId }),
    },
    select: { type: true, amount: true, occurredAt: true },
    orderBy: { occurredAt: 'asc' },
  });

  const buckets = new Map();
  for (const tx of transactions) {
    const key = bucketKey(tx.occurredAt, groupBy);
    if (!buckets.has(key)) {
      buckets.set(key, { period: key, income: 0n, expense: 0n, net: 0n });
    }
    const b = buckets.get(key);
    if (tx.type === 'INCOME') b.income += tx.amount;
    else b.expense += tx.amount;
    b.net = b.income - b.expense;
  }

  return { from, to, groupBy, series: [...buckets.values()] };
}

/** Thống kê theo danh mục kèm % tỷ trọng. */
export async function byCategory(userId, { from, to, type, accountId } = {}) {
  const rows = await prisma.transaction.groupBy({
    by: ['type', 'categoryId'],
    where: {
      userId,
      deletedAt: null,
      isInitialBalance: false,
      occurredAt: { gte: from, lt: to },
      ...(type && { type }),
      ...(accountId && { accountId }),
    },
    _sum: { amount: true },
    _count: { _all: true },
  });

  const categoryIds = [...new Set(rows.map((r) => r.categoryId).filter(Boolean))];
  const categories = await prisma.category.findMany({
    where: { id: { in: categoryIds }, userId },
    select: { id: true, name: true, color: true, icon: true },
  });
  const catMap = new Map(categories.map((c) => [c.id, c]));

  const totalByType = { INCOME: 0n, EXPENSE: 0n };
  for (const r of rows) {
    totalByType[r.type] += r._sum.amount ?? 0n;
  }

  const items = rows.map((row) => {
    const total = row._sum.amount ?? 0n;
    const cat = row.categoryId ? catMap.get(row.categoryId) : null;
    const base = totalByType[row.type];
    const percent = base > 0n ? Math.round(Number((total * 10000n) / base)) / 100 : 0;

    return {
      type: row.type,
      categoryId: row.categoryId,
      categoryName: cat?.name ?? 'Chưa phân loại',
      icon: cat?.icon ?? null,
      color: cat?.color ?? null,
      total,
      percent,
      count: row._count._all,
    };
  });

  items.sort((a, b) => (b.total > a.total ? 1 : b.total < a.total ? -1 : 0));
  return { from, to, totalIncome: totalByType.INCOME, totalExpense: totalByType.EXPENSE, items };
}

/** Thống kê dòng tiền theo từng ví trong khoảng [from, to). */
export async function byAccount(userId, { from, to }) {
  const [accounts, mvMap, txRows, outTransfers, inTransfers] = await Promise.all([
    prisma.account.findMany({ where: { userId, deletedAt: null }, orderBy: { createdAt: 'asc' } }),
    movementsByAccount(userId),
    prisma.transaction.groupBy({
      by: ['accountId', 'type'],
      where: { userId, deletedAt: null, isInitialBalance: false, occurredAt: { gte: from, lt: to } },
      _sum: { amount: true },
    }),
    prisma.transfer.groupBy({
      by: ['sourceId'],
      where: { userId, deletedAt: null, occurredAt: { gte: from, lt: to } },
      _sum: { amount: true, fee: true },
    }),
    prisma.transfer.groupBy({
      by: ['destId'],
      where: { userId, deletedAt: null, occurredAt: { gte: from, lt: to } },
      _sum: { amount: true },
    }),
  ]);

  const map = new Map(
    accounts.map((a) => [
      a.id,
      {
        accountId: a.id,
        name: a.name,
        type: a.type,
        currency: a.currency,
        currentBalance: attachAccountBalance(a, mvMap.get(a.id)).balance,
        income: 0n,
        expense: 0n,
        transferIn: 0n,
        transferOut: 0n,
      },
    ]),
  );

  for (const r of txRows) {
    const item = map.get(r.accountId);
    if (!item) continue;
    if (r.type === 'INCOME') item.income = r._sum.amount ?? 0n;
    else item.expense = r._sum.amount ?? 0n;
  }
  for (const r of outTransfers) {
    const item = map.get(r.sourceId);
    if (item) item.transferOut = (r._sum.amount ?? 0n) + (r._sum.fee ?? 0n);
  }
  for (const r of inTransfers) {
    const item = map.get(r.destId);
    if (item) item.transferIn = r._sum.amount ?? 0n;
  }

  return {
    from,
    to,
    accounts: [...map.values()].map((a) => ({
      ...a,
      netFlow: a.income - a.expense + a.transferIn - a.transferOut,
    })),
  };
}

/** Thống kê sự kiện & thời gian theo nhóm sự kiện. */
export async function eventsReport(userId, { from, to }) {
  const [groupStats, occurrences] = await Promise.all([
    statsByGroup(userId, { from, to }),
    listOccurrences(userId, { from, to }),
  ]);

  const byStatus = { PENDING: 0, CONFIRMED: 0, COMPLETED: 0, CANCELLED: 0 };
  for (const occ of occurrences) {
    const key = occ.trangThai ?? 'CONFIRMED';
    byStatus[key] = (byStatus[key] ?? 0) + 1;
  }

  return {
    ...groupStats,
    totalEvents: occurrences.length,
    byStatus,
  };
}
