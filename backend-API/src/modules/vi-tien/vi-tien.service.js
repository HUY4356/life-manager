import { prisma } from '../../db.js';
import { AppError, notFound } from '../../errors.js';
import { findExistingById } from '../../lib/ownership.js';
import { attachAccountBalance, movementsByAccount } from '../../lib/balances.js';

export async function list(userId, { includeLocked = true, includeHidden = true, forTransaction = false } = {}) {
  const where = {
    userId,
    deletedAt: null,
    ...(forTransaction ? { isActive: true, isHidden: false } : {
      ...(!includeLocked && { isActive: true }),
      ...(!includeHidden && { isHidden: false }),
    }),
  };

  const [accounts, movements] = await Promise.all([
    prisma.account.findMany({ where, orderBy: { createdAt: 'asc' } }),
    movementsByAccount(userId),
  ]);
  return accounts.map((a) => attachAccountBalance(a, movements.get(a.id)));
}

export async function summary(userId) {
  const accounts = await list(userId, { includeLocked: true, includeHidden: true });
  const totalBalance = accounts.reduce((sum, a) => sum + a.balance, 0n);
  return {
    totalBalance,
    activeCount: accounts.filter((a) => a.isActive).length,
    lockedCount: accounts.filter((a) => !a.isActive).length,
    accounts,
  };
}

export async function get(userId, id) {
  const account = await prisma.account.findFirst({ where: { id, userId, deletedAt: null } });
  if (!account) throw notFound('Ví tiền');
  const movements = await movementsByAccount(userId);
  return attachAccountBalance(account, movements.get(account.id));
}

/** Tạo ví mới kèm giao dịch số dư ban đầu (nếu initialBalance != 0). */
export async function create(userId, input) {
  const existing = await findExistingById('account', userId, input.id);
  if (existing) return get(userId, existing.id);

  const initial = BigInt(input.initialBalance ?? 0);

  const account = await prisma.$transaction(async (tx) => {
    const created = await tx.account.create({
      data: {
        ...(input.id && { id: input.id }),
        userId,
        name: input.name,
        type: input.type,
        currency: input.currency,
        initialBalance: initial,
        icon: input.icon ?? null,
        color: input.color ?? null,
        isHidden: input.isHidden ?? false,
      },
    });

    if (initial !== 0n) {
      await tx.transaction.create({
        data: {
          userId,
          accountId: created.id,
          type: initial > 0n ? 'INCOME' : 'EXPENSE',
          amount: initial > 0n ? initial : -initial,
          note: 'Số dư ban đầu',
          isInitialBalance: true,
          occurredAt: new Date(),
        },
      });
    }

    return created;
  });

  return attachAccountBalance(account);
}

export async function update(userId, id, input) {
  const existing = await prisma.account.findFirst({ where: { id, userId, deletedAt: null } });
  if (!existing) throw notFound('Ví tiền');

  await prisma.$transaction(async (tx) => {
    await tx.account.update({
      where: { id },
      data: {
        ...(input.name !== undefined && { name: input.name }),
        ...(input.type !== undefined && { type: input.type }),
        ...(input.currency !== undefined && { currency: input.currency }),
        ...(input.icon !== undefined && { icon: input.icon }),
        ...(input.color !== undefined && { color: input.color }),
        ...(input.isActive !== undefined && { isActive: input.isActive }),
        ...(input.isHidden !== undefined && { isHidden: input.isHidden }),
        ...(input.initialBalance !== undefined && {
          initialBalance: BigInt(input.initialBalance),
        }),
      },
    });

    if (input.initialBalance !== undefined) {
      const initial = BigInt(input.initialBalance);
      const initTx = await tx.transaction.findFirst({
        where: { accountId: id, userId, isInitialBalance: true, deletedAt: null },
      });
      if (initial === 0n && initTx) {
        await tx.transaction.update({ where: { id: initTx.id }, data: { deletedAt: new Date() } });
      } else if (initial !== 0n && initTx) {
        await tx.transaction.update({
          where: { id: initTx.id },
          data: {
            type: initial > 0n ? 'INCOME' : 'EXPENSE',
            amount: initial > 0n ? initial : -initial,
          },
        });
      } else if (initial !== 0n && !initTx) {
        await tx.transaction.create({
          data: {
            userId,
            accountId: id,
            type: initial > 0n ? 'INCOME' : 'EXPENSE',
            amount: initial > 0n ? initial : -initial,
            note: 'Số dư ban đầu',
            isInitialBalance: true,
            occurredAt: existing.createdAt,
          },
        });
      }
    }
  });

  return get(userId, id);
}

/** Khóa / lưu trữ ví (tùy chọn ẩn khỏi màn hình thu chi). */
export async function lock(userId, id, { hideFromTransactions = true } = {}) {
  const existing = await prisma.account.findFirst({ where: { id, userId, deletedAt: null } });
  if (!existing) throw notFound('Ví tiền');

  await prisma.account.update({
    where: { id },
    data: { isActive: false, isHidden: hideFromTransactions },
  });
  return get(userId, id);
}

/** Mở khóa ví. */
export async function unlock(userId, id) {
  const existing = await prisma.account.findFirst({ where: { id, userId, deletedAt: null } });
  if (!existing) throw notFound('Ví tiền');

  await prisma.account.update({
    where: { id },
    data: { isActive: true, isHidden: false },
  });
  return get(userId, id);
}

/**
 * Xóa mềm ví tiền.
 * Nếu có transferToAccountId: chuyển toàn bộ giao dịch & chuyển khoản sang ví đích trước khi xóa.
 */
export async function remove(userId, id, { transferToAccountId } = {}) {
  const existing = await prisma.account.findFirst({ where: { id, userId, deletedAt: null } });
  if (!existing) throw notFound('Ví tiền');

  const now = new Date();

  if (transferToAccountId) {
    if (transferToAccountId === id) {
      throw new AppError(400, 'Ví đích không được trùng với ví đang xóa', 'SAME_ACCOUNT');
    }
    const target = await prisma.account.findFirst({
      where: { id: transferToAccountId, userId, deletedAt: null },
    });
    if (!target) throw notFound('Ví tiền đích');

    await prisma.$transaction([
      // Chuyển khoản qua lại trực tiếp giữa ví xóa và ví đích sẽ thành chuyển khoản
      // tự thân sau khi đổi chủ -> xóa mềm thay vì để dữ liệu vô lý.
      prisma.transfer.updateMany({
        where: {
          userId,
          deletedAt: null,
          OR: [
            { sourceId: id, destId: transferToAccountId },
            { destId: id, sourceId: transferToAccountId },
          ],
        },
        data: { deletedAt: now },
      }),
      prisma.transaction.updateMany({
        where: { accountId: id, userId, deletedAt: null, isInitialBalance: false },
        data: { accountId: transferToAccountId },
      }),
      // Nếu ví cũ có số dư ban đầu, chuyển nó thành giao dịch thu/chi thường ở ví đích
      prisma.transaction.updateMany({
        where: { accountId: id, userId, deletedAt: null, isInitialBalance: true },
        data: {
          accountId: transferToAccountId,
          isInitialBalance: false,
          note: `Chuyển số dư từ ví ${existing.name}`,
        },
      }),
      prisma.transfer.updateMany({
        where: { sourceId: id, userId, deletedAt: null },
        data: { sourceId: transferToAccountId },
      }),
      prisma.transfer.updateMany({
        where: { destId: id, userId, deletedAt: null },
        data: { destId: transferToAccountId },
      }),
      prisma.recurringBill.updateMany({
        where: { accountId: id, userId, deletedAt: null },
        data: { accountId: transferToAccountId },
      }),
      // accountId trên thanh toán nợ chỉ là thông tin tham chiếu (không có FK),
      // nhưng vẫn nên trỏ sang ví đích để không còn ID của ví đã xóa.
      prisma.debtPayment.updateMany({
        where: { accountId: id, debt: { userId } },
        data: { accountId: transferToAccountId },
      }),
      // Cài đặt trỏ tới ví đang xóa cũng được chuyển sang ví đích.
      prisma.userSetting.updateMany({
        where: { userId, defaultAccountId: id },
        data: { defaultAccountId: transferToAccountId },
      }),
      prisma.account.update({ where: { id }, data: { deletedAt: now, isActive: false } }),
    ]);
    return;
  }

  await prisma.$transaction([
    prisma.transaction.updateMany({
      where: { accountId: id, userId, deletedAt: null },
      data: { deletedAt: now },
    }),
    // Ví bị xóa hẳn: gỡ liên kết hóa đơn định kỳ để scheduler không tự trừ
    // vào một ví đã bị xóa (trước đây hóa đơn vẫn active nhưng không auto-pay được).
    prisma.recurringBill.updateMany({
      where: { accountId: id, userId, deletedAt: null },
      data: { accountId: null },
    }),
    prisma.debtPayment.updateMany({
      where: { accountId: id, debt: { userId } },
      data: { accountId: null },
    }),
    prisma.userSetting.updateMany({
      where: { userId, defaultAccountId: id },
      data: { defaultAccountId: null },
    }),
    prisma.account.update({ where: { id }, data: { deletedAt: now, isActive: false } }),
  ]);
}

/** Lịch sử giao dịch thu/chi của một ví (chuyển khoản xem qua GET /transfers?accountId=...). */
export async function getTransactions(userId, id, { page = 1, limit = 50 } = {}) {
  await get(userId, id);
  const where = { userId, accountId: id, deletedAt: null };
  const [items, total] = await Promise.all([
    prisma.transaction.findMany({
      where,
      orderBy: [{ occurredAt: 'desc' }, { createdAt: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
      include: { category: { select: { id: true, name: true, icon: true, color: true } } },
    }),
    prisma.transaction.count({ where }),
  ]);
  return { items, total, page, limit };
}

/** Thống kê dòng tiền theo ví trong khoảng thời gian. */
export async function stats(userId, id, { from, to } = {}) {
  const account = await get(userId, id);
  const dateFilter =
    from || to
      ? {
          occurredAt: {
            ...(from && { gte: from }),
            ...(to && { lt: to }),
          },
        }
      : {};

  const [txRows, outAgg, inAgg] = await Promise.all([
    prisma.transaction.groupBy({
      by: ['type'],
      where: { userId, accountId: id, deletedAt: null, isInitialBalance: false, ...dateFilter },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.transfer.aggregate({
      where: { userId, sourceId: id, deletedAt: null, ...dateFilter },
      _sum: { amount: true, fee: true },
      _count: { _all: true },
    }),
    prisma.transfer.aggregate({
      where: { userId, destId: id, deletedAt: null, ...dateFilter },
      _sum: { amount: true },
      _count: { _all: true },
    }),
  ]);

  let totalIncome = 0n;
  let totalExpense = 0n;
  let incomeCount = 0;
  let expenseCount = 0;

  for (const row of txRows) {
    if (row.type === 'INCOME') {
      totalIncome = row._sum.amount ?? 0n;
      incomeCount = row._count._all;
    } else {
      totalExpense = row._sum.amount ?? 0n;
      expenseCount = row._count._all;
    }
  }

  const transferIn = inAgg._sum.amount ?? 0n;
  const transferOut = (outAgg._sum.amount ?? 0n) + (outAgg._sum.fee ?? 0n);
  const netFlow = totalIncome - totalExpense + transferIn - transferOut;

  return {
    accountId: account.id,
    accountName: account.name,
    currency: account.currency,
    currentBalance: account.balance,
    initialBalance: account.initialBalance,
    totalIncome,
    totalExpense,
    transferIn,
    transferOut,
    transferFeePaid: outAgg._sum.fee ?? 0n,
    netFlow,
    counts: {
      income: incomeCount,
      expense: expenseCount,
      transferIn: inAgg._count._all,
      transferOut: outAgg._count._all,
    },
  };
}
