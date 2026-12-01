import { prisma } from '../../db.js';
import { notFound } from '../../errors.js';
import { findExistingById } from '../../lib/ownership.js';

/** Số dư = số dư ban đầu + tổng thu - tổng chi (không tính giao dịch đã xóa). */
async function balancesByAccount(userId) {
  const rows = await prisma.transaction.groupBy({
    by: ['accountId', 'type'],
    where: { userId, deletedAt: null },
    _sum: { amount: true },
  });
  const map = new Map();
  for (const row of rows) {
    const current = map.get(row.accountId) ?? 0n;
    const amount = row._sum.amount ?? 0n;
    map.set(row.accountId, row.type === 'INCOME' ? current + amount : current - amount);
  }
  return map;
}

const withBalance = (account, movement = 0n) => ({
  ...account,
  balance: account.initialBalance + movement,
});

export async function list(userId) {
  const [accounts, movements] = await Promise.all([
    prisma.account.findMany({
      where: { userId, deletedAt: null },
      orderBy: { createdAt: 'asc' },
    }),
    balancesByAccount(userId),
  ]);
  return accounts.map((a) => withBalance(a, movements.get(a.id)));
}

export async function get(userId, id) {
  const account = await prisma.account.findFirst({ where: { id, userId, deletedAt: null } });
  if (!account) throw notFound('Tài khoản');
  const movements = await balancesByAccount(userId);
  return withBalance(account, movements.get(account.id));
}

export async function create(userId, input) {
  const existing = await findExistingById('account', userId, input.id);
  if (existing) return get(userId, existing.id);

  const account = await prisma.account.create({
    data: {
      ...(input.id && { id: input.id }),
      userId,
      name: input.name,
      type: input.type,
      currency: input.currency,
      initialBalance: BigInt(input.initialBalance),
    },
  });
  return withBalance(account);
}

export async function update(userId, id, input) {
  const existing = await prisma.account.findFirst({ where: { id, userId, deletedAt: null } });
  if (!existing) throw notFound('Tài khoản');

  await prisma.account.update({
    where: { id },
    data: {
      ...(input.name !== undefined && { name: input.name }),
      ...(input.type !== undefined && { type: input.type }),
      ...(input.currency !== undefined && { currency: input.currency }),
      ...(input.initialBalance !== undefined && {
        initialBalance: BigInt(input.initialBalance),
      }),
    },
  });
  return get(userId, id);
}

/** Xóa mềm tài khoản cùng các giao dịch của nó. */
export async function remove(userId, id) {
  const existing = await prisma.account.findFirst({ where: { id, userId, deletedAt: null } });
  if (!existing) throw notFound('Tài khoản');

  const now = new Date();
  await prisma.$transaction([
    prisma.transaction.updateMany({
      where: { accountId: id, userId, deletedAt: null },
      data: { deletedAt: now },
    }),
    prisma.account.update({ where: { id }, data: { deletedAt: now } }),
  ]);
}
