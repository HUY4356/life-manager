import { prisma } from '../../db.js';
import { AppError, notFound } from '../../errors.js';
import { assertAccount } from '../../lib/ownership.js';

export async function list(userId, { from, to, page = 1, limit = 50 } = {}) {
  const where = {
    userId,
    deletedAt: null,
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
  if (input.sourceId === input.destId) {
    throw new AppError(400, 'Tài khoản nguồn và đích không được trùng nhau', 'SAME_ACCOUNT');
  }

  await assertAccount(userId, input.sourceId);
  await assertAccount(userId, input.destId);

  return prisma.transfer.create({
    data: {
      userId,
      sourceId: input.sourceId,
      destId: input.destId,
      amount: BigInt(input.amount),
      fee: BigInt(input.fee ?? 0),
      note: input.note ?? null,
      occurredAt: input.occurredAt ?? new Date(),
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
