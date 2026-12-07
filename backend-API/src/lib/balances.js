import { prisma } from '../db.js';

/**
 * Tính biến động số dư theo từng ví (chưa cộng initialBalance):
 * + tổng thu - tổng chi (bỏ qua isInitialBalance để không cộng trùng với Account.initialBalance)
 * + tiền chuyển đến - (tiền chuyển đi + phí chuyển khoản)
 */
export async function movementsByAccount(userId) {
  const [txRows, outgoingRows, incomingRows] = await Promise.all([
    prisma.transaction.groupBy({
      by: ['accountId', 'type'],
      where: { userId, deletedAt: null, isInitialBalance: false },
      _sum: { amount: true },
    }),
    prisma.transfer.groupBy({
      by: ['sourceId'],
      where: { userId, deletedAt: null },
      _sum: { amount: true, fee: true },
    }),
    prisma.transfer.groupBy({
      by: ['destId'],
      where: { userId, deletedAt: null },
      _sum: { amount: true },
    }),
  ]);

  const map = new Map();
  const add = (accountId, delta) => map.set(accountId, (map.get(accountId) ?? 0n) + delta);

  for (const row of txRows) {
    const amount = row._sum.amount ?? 0n;
    add(row.accountId, row.type === 'INCOME' ? amount : -amount);
  }
  for (const row of outgoingRows) {
    const amount = row._sum.amount ?? 0n;
    const fee = row._sum.fee ?? 0n;
    add(row.sourceId, -(amount + fee));
  }
  for (const row of incomingRows) {
    const amount = row._sum.amount ?? 0n;
    add(row.destId, amount);
  }

  return map;
}

export const attachAccountBalance = (account, movement = 0n) => ({
  ...account,
  balance: account.initialBalance + movement,
});
