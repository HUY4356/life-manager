import { prisma } from '../../db.js';
import { notFound } from '../../errors.js';
import { findExistingById } from '../../lib/ownership.js';

export function list(userId, { type } = {}) {
  return prisma.category.findMany({
    where: { userId, deletedAt: null, ...(type && { type }) },
    orderBy: [{ type: 'asc' }, { name: 'asc' }],
  });
}

export async function create(userId, input) {
  const existing = await findExistingById('category', userId, input.id);
  if (existing) return existing;

  return prisma.category.create({ data: { ...input, userId } });
}

export async function update(userId, id, input) {
  const existing = await prisma.category.findFirst({ where: { id, userId, deletedAt: null } });
  if (!existing) throw notFound('Danh mục');
  return prisma.category.update({ where: { id }, data: input });
}

/** Xóa mềm: giao dịch cũ vẫn giữ nguyên liên kết để báo cáo lịch sử không bị mất. */
export async function remove(userId, id) {
  const existing = await prisma.category.findFirst({ where: { id, userId, deletedAt: null } });
  if (!existing) throw notFound('Danh mục');

  const now = new Date();
  await prisma.$transaction([
    prisma.budget.updateMany({
      where: { categoryId: id, userId, deletedAt: null },
      data: { deletedAt: now },
    }),
    prisma.category.update({ where: { id }, data: { deletedAt: now } }),
  ]);
}
