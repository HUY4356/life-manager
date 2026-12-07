import { prisma } from '../../db.js';
import { attachAccountBalance, movementsByAccount } from '../../lib/balances.js';
import { dayRange, monthRange, toMonthString } from '../../lib/dates.js';
import { getOrCreate as getSettings } from '../cai-dat/cai-dat.service.js';
import { listWithUsage } from '../ngan-sach/ngan-sach.service.js';
import { listOccurrences } from '../su-kien/su-kien.service.js';

const DAY_MS = 86_400_000;

function sumByType(rows) {
  let income = 0n;
  let expense = 0n;
  let incomeCount = 0;
  let expenseCount = 0;

  for (const row of rows) {
    const total = row._sum.amount ?? 0n;
    if (row.type === 'INCOME') {
      income = total;
      incomeCount = row._count._all;
    } else {
      expense = total;
      expenseCount = row._count._all;
    }
  }

  return { income, expense, net: income - expense, incomeCount, expenseCount };
}

function savingsRate(net, income) {
  if (income <= 0n) return 0;
  return Math.round(Number((net * 10000n) / income)) / 100;
}

function percent(part, total) {
  if (total <= 0n) return 0;
  return Math.round(Number((part * 10000n) / total)) / 100;
}

/**
 * Dữ liệu tổng hợp cho màn hình Home của client.
 *
 * Gộp nhiều truy vấn nhỏ trong một request để client không phải gọi 8–10 API
 * riêng khi mở app; mọi số liệu đều tính theo múi giờ cấu hình (TZ_OFFSET_MINUTES).
 */
export async function dashboard(userId, { month, upcomingDays = 7, recent = 10 } = {}) {
  const now = new Date();
  const currentMonth = month ?? toMonthString(now);
  const { start: monthStart, end: monthEnd } = monthRange(currentMonth);
  const { start: todayStart, end: todayEnd } = dayRange(now);
  const upcomingEnd = new Date(now.getTime() + upcomingDays * DAY_MS);
  const billEnd = new Date(now.getTime() + 30 * DAY_MS);

  const [
    settings,
    accounts,
    movements,
    monthTx,
    todayTx,
    budgets,
    recentTransactions,
    unreadCount,
    notifications,
    savingsGoals,
    debts,
    bills,
    occurrences,
  ] = await Promise.all([
    getSettings(userId),
    prisma.account.findMany({
      where: { userId, deletedAt: null },
      orderBy: { createdAt: 'asc' },
    }),
    movementsByAccount(userId),
    prisma.transaction.groupBy({
      by: ['type'],
      where: {
        userId,
        deletedAt: null,
        isInitialBalance: false,
        occurredAt: { gte: monthStart, lt: monthEnd },
      },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.transaction.groupBy({
      by: ['type'],
      where: {
        userId,
        deletedAt: null,
        isInitialBalance: false,
        occurredAt: { gte: todayStart, lt: todayEnd },
      },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    listWithUsage(userId, currentMonth),
    prisma.transaction.findMany({
      where: { userId, deletedAt: null, isInitialBalance: false },
      orderBy: { occurredAt: 'desc' },
      take: recent,
      select: {
        id: true,
        type: true,
        amount: true,
        note: true,
        receiptImageUrl: true,
        isInitialBalance: true,
        occurredAt: true,
        accountId: true,
        categoryId: true,
        eventId: true,
        debtId: true,
        savingsGoalId: true,
        recurringBillId: true,
        createdAt: true,
        updatedAt: true,
        account: { select: { id: true, name: true } },
        category: { select: { id: true, name: true, icon: true, color: true } },
      },
    }),
    prisma.notification.count({ where: { userId, isRead: false } }),
    prisma.notification.findMany({
      where: { userId, isRead: false },
      orderBy: { createdAt: 'desc' },
      take: 5,
      select: {
        id: true,
        type: true,
        title: true,
        content: true,
        isRead: true,
        refId: true,
        refModel: true,
        createdAt: true,
        readAt: true,
      },
    }),
    prisma.savingsGoal.findMany({
      where: { userId, deletedAt: null, isCompleted: false },
      orderBy: { createdAt: 'asc' },
      take: 10,
    }),
    prisma.debt.findMany({
      where: { userId, deletedAt: null, status: { not: 'SETTLED' } },
      orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }],
      take: 10,
    }),
    prisma.recurringBill.findMany({
      where: {
        userId,
        deletedAt: null,
        isActive: true,
        nextDueDate: { lte: billEnd },
      },
      orderBy: { nextDueDate: 'asc' },
      take: 10,
      include: { category: { select: { id: true, name: true, icon: true, color: true } } },
    }),
    listOccurrences(userId, { from: now, to: upcomingEnd }),
  ]);

  const accountsWithBalance = accounts.map((account) =>
    attachAccountBalance(account, movements.get(account.id)),
  );

  const totalBalance = accountsWithBalance.reduce((sum, account) => sum + account.balance, 0n);

  const monthCashflow = sumByType(monthTx);
  const todayCashflow = sumByType(todayTx);

  const totalLimit = budgets.reduce((sum, budget) => sum + budget.limitAmount, 0n);
  const totalSpent = budgets.reduce((sum, budget) => sum + budget.spent, 0n);
  const totalRemaining = totalLimit - totalSpent;

  const eventItems = occurrences.slice(0, 20).map((occurrence) => ({
    eventId: occurrence.eventId,
    title: occurrence.title,
    startAt: occurrence.occurrenceStart,
    endAt: occurrence.occurrenceEnd,
    allDay: occurrence.allDay,
    location: occurrence.location,
    color: occurrence.color,
    trangThai: occurrence.trangThai,
    group: occurrence.group
      ? { id: occurrence.group.id, name: occurrence.group.name, color: occurrence.group.color }
      : null,
  }));

  return {
    generatedAt: now,
    month: currentMonth,
    settings,
    summary: {
      totalBalance,
      month: {
        ...monthCashflow,
        savingsRate: savingsRate(monthCashflow.net, monthCashflow.income),
      },
      today: todayCashflow,
      unreadNotifications: unreadCount,
    },
    accounts: accountsWithBalance,
    budgets: {
      month: currentMonth,
      count: budgets.length,
      totalLimit,
      totalSpent,
      totalRemaining,
      percentUsed: percent(totalSpent, totalLimit),
      exceededCount: budgets.filter((budget) => budget.overBudget).length,
      warningCount: budgets.filter((budget) => budget.warningReached && !budget.overBudget).length,
      items: budgets,
    },
    upcoming: {
      days: upcomingDays,
      events: eventItems,
      bills: bills.map((bill) => ({
        id: bill.id,
        name: bill.name,
        amount: bill.amount,
        nextDueDate: bill.nextDueDate,
        autoPay: bill.autoPay,
        isOverdue: bill.nextDueDate < todayStart,
        category: bill.category,
      })),
      debts: debts.map((debt) => ({
        id: debt.id,
        type: debt.type,
        counterparty: debt.counterparty,
        totalAmount: debt.totalAmount,
        paidAmount: debt.paidAmount,
        remainingAmount: debt.totalAmount - debt.paidAmount,
        dueDate: debt.dueDate,
        status: debt.status,
        isOverdue: Boolean(debt.dueDate && debt.dueDate < todayStart),
      })),
    },
    savingsGoals: savingsGoals.map((goal) => ({
      id: goal.id,
      name: goal.name,
      targetAmount: goal.targetAmount,
      currentAmount: goal.currentAmount,
      percentCompleted: percent(goal.currentAmount, goal.targetAmount),
      targetDate: goal.targetDate,
      icon: goal.icon,
      color: goal.color,
    })),
    recentTransactions,
    notifications,
  };
}
