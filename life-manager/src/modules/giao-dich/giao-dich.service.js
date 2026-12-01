import { prisma } from '../../db.js';
import { notFound } from '../../errors.js';
import { assertAccount, assertCategory, findExistingById } from '../../lib/ownership.js';

export async function create(userId, input) {
  const existing = await findExistingById('transaction', userId, input.id);
  if (existing) return existing;

  await assertAccount(userId, input.accountId);
  if (input.categoryId) await assertCategory(userId, input.categoryId, input.type);

  return prisma.transaction.create({
    data: {
      ...(input.id && { id: input.id }),
      userId,
      accountId: input.accountId,
      categoryId: input.categoryId ?? null,
      type: input.type,
      amount: BigInt(input.amount),
      note: input.note ?? null,
      occurredAt: input.occurredAt,
    },
  });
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
    }),
    prisma.transaction.count({ where }),
  ]);

  return { items, total, page: query.page, limit: query.limit };
}

export async function get(userId, id) {
  const tx = await prisma.transaction.findFirst({ where: { id, userId, deletedAt: null } });
  if (!tx) throw notFound('Giao dịch');
  return tx;
}

export async function update(userId, id, input) {
  const existing = await get(userId, id);

  const type = input.type ?? existing.type;
  const categoryId = input.categoryId === undefined ? existing.categoryId : input.categoryId;

  if (input.accountId) await assertAccount(userId, input.accountId);
  if (categoryId) await assertCategory(userId, categoryId, type);

  return prisma.transaction.update({
    where: { id },
    data: {
      ...(input.accountId !== undefined && { accountId: input.accountId }),
      ...(input.categoryId !== undefined && { categoryId: input.categoryId }),
      ...(input.type !== undefined && { type: input.type }),
      ...(input.amount !== undefined && { amount: BigInt(input.amount) }),
      ...(input.note !== undefined && { note: input.note }),
      ...(input.occurredAt !== undefined && { occurredAt: input.occurredAt }),
    },
  });
}

export async function remove(userId, id) {
  await get(userId, id);
  await prisma.transaction.update({ where: { id }, data: { deletedAt: new Date() } });
}

/** Tổng thu, tổng chi và chi tiết theo danh mục trong một khoảng thời gian. */
export async function summary(userId, { from, to, accountId }) {
  const where = {
    userId,
    deletedAt: null,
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
