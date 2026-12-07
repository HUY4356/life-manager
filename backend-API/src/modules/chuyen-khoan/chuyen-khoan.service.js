import { prisma } from '../../db.js';
import { AppError, notFound } from '../../errors.js';
import { assertAccount, findExistingById } from '../../lib/ownership.js';
import { attachAccountBalance, movementsByAccount } from '../../lib/balances.js';

export async function list(userId, { from, to, accountId, page = 1, limit = 50 } = {}) {
  const where = {
    userId,
    deletedAt: null,
    ...(accountId && { OR: [{ sourceId: accountId }, { destId: accountId }] }),
    ...((from || to) && {
      occurredAt: {
        ...(from && { gte: from }),
        ...(to && { lt: to }),
      },
    }),
  };

  const [items, total] = await Promise.all([
    prisma.transfer.findMany({
      where,
      orderBy: { occurredAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        source: { select: { id: true, name: true, type: true, currency: true } },
        dest:   { select: { id: true, name: true, type: true, currency: true } },
      },
    }),
    prisma.transfer.count({ where }),
  ]);

  return { items, total, page, limit };
}

export async function get(userId, id) {
  const transfer = await prisma.transfer.findFirst({
    where: { id, userId, deletedAt: null },
    include: {
      source: { select: { id: true, name: true, type: true } },
      dest:   { select: { id: true, name: true, type: true } },
    },
  });
  if (!transfer) throw notFound('Chuyển khoản');
  return transfer;
}

export async function create(userId, input) {
  const existing = await findExistingById('transfer', userId, input.id);
  if (existing) return get(userId, existing.id);

  if (input.sourceId === input.destId) {
    throw new AppError(400, 'Tài khoản nguồn và đích không được trùng nhau', 'SAME_ACCOUNT');
  }

  const sourceAcc = await assertAccount(userId, input.sourceId, { requireActive: true });
  const destAcc = await assertAccount(userId, input.destId, { requireActive: true });

  const amount = BigInt(input.amount);
  const fee = BigInt(input.fee ?? 0);

  const transfer = await prisma.transfer.create({
    data: {
      ...(input.id && { id: input.id }),
      userId,
      sourceId: input.sourceId,
      destId: input.destId,
      amount,
      fee,
      note: input.note ?? null,
      occurredAt: input.occurredAt ?? new Date(),
    },
    include: {
      source: { select: { id: true, name: true, type: true } },
      dest:   { select: { id: true, name: true, type: true } },
    },
  });

  const movements = await movementsByAccount(userId);
  return {
    ...transfer,
    totalDeducted: amount + fee,
    sourceBalance: attachAccountBalance(sourceAcc, movements.get(sourceAcc.id)).balance,
    destBalance: attachAccountBalance(destAcc, movements.get(destAcc.id)).balance,
  };
}

export async function update(userId, id, input) {
  const existing = await get(userId, id);
  const sourceId = input.sourceId ?? existing.sourceId;
  const destId = input.destId ?? existing.destId;

  if (sourceId === destId) {
    throw new AppError(400, 'Tài khoản nguồn và đích không được trùng nhau', 'SAME_ACCOUNT');
  }

  if (input.sourceId) await assertAccount(userId, input.sourceId, { requireActive: true });
  if (input.destId) await assertAccount(userId, input.destId, { requireActive: true });

  return prisma.transfer.update({
    where: { id },
    data: {
      ...(input.sourceId !== undefined && { sourceId: input.sourceId }),
      ...(input.destId !== undefined && { destId: input.destId }),
      ...(input.amount !== undefined && { amount: BigInt(input.amount) }),
      ...(input.fee !== undefined && { fee: BigInt(input.fee) }),
      ...(input.note !== undefined && { note: input.note }),
      ...(input.occurredAt !== undefined && { occurredAt: input.occurredAt }),
    },
    include: {
      source: { select: { id: true, name: true, type: true } },
      dest:   { select: { id: true, name: true, type: true } },
    },
  });
}

export async function remove(userId, id) {
  await get(userId, id);
  await prisma.transfer.update({ where: { id }, data: { deletedAt: new Date() } });
}
