import { prisma } from '../../db.js';
import { AppError, notFound } from '../../errors.js';
import { assertCategory, findExistingById } from '../../lib/ownership.js';

export async function list(userId, { type, tree = false } = {}) {
  const categories = await prisma.category.findMany({
    where: { userId, deletedAt: null, ...(type && { type }) },
    orderBy: [{ type: 'asc' }, { name: 'asc' }],
  });

  if (!tree) return categories;

  const byId = new Map(categories.map((c) => [c.id, { ...c, children: [] }]));
  const roots = [];
  for (const item of byId.values()) {
    if (item.parentId && byId.has(item.parentId)) {
      byId.get(item.parentId).children.push(item);
    } else {
      roots.push(item);
    }
  }
  return roots;
}

export async function create(userId, input) {
  const existing = await findExistingById('category', userId, input.id);
  if (existing) return existing;

  if (input.parentId) {
    await assertCategory(userId, input.parentId, input.type);
  }

  return prisma.category.create({
    data: {
      ...(input.id && { id: input.id }),
      userId,
      name: input.name,
      type: input.type,
      color: input.color ?? null,
      icon: input.icon ?? null,
      parentId: input.parentId ?? null,
    },
  });
}

export async function createChild(userId, parentId, input) {
  const parent = await assertCategory(userId, parentId);
  return create(userId, { ...input, type: parent.type, parentId: parent.id });
}

export async function update(userId, id, input) {
  const existing = await prisma.category.findFirst({ where: { id, userId, deletedAt: null } });
  if (!existing) throw notFound('Danh mục');

  if (input.parentId !== undefined && input.parentId !== null) {
    if (input.parentId === id) {
      throw new AppError(400, 'Danh mục không thể là danh mục cha của chính nó', 'INVALID_PARENT');
    }
    await assertCategory(userId, input.parentId, existing.type);

    // Chặn tạo vòng lặp: không được đặt cha là chính con/cháu của danh mục này.
    const seen = new Set([id]);
    let cursor = input.parentId;
    while (cursor) {
      if (seen.has(cursor)) {
        throw new AppError(400, 'Danh mục cha tạo thành vòng lặp', 'INVALID_PARENT');
      }
      seen.add(cursor);
      const parent = await prisma.category.findFirst({
        where: { id: cursor, userId },
        select: { parentId: true },
      });
      if (!parent) break;
      cursor = parent.parentId;
    }
  }

  return prisma.category.update({
    where: { id },
    data: {
      ...(input.name !== undefined && { name: input.name }),
      ...(input.color !== undefined && { color: input.color }),
      ...(input.icon !== undefined && { icon: input.icon }),
      ...(input.parentId !== undefined && { parentId: input.parentId }),
    },
  });
}

/** Xóa mềm: giao dịch cũ vẫn giữ nguyên liên kết để báo cáo lịch sử không bị mất. */
export async function remove(userId, id) {
  const existing = await prisma.category.findFirst({ where: { id, userId, deletedAt: null } });
  if (!existing) throw notFound('Danh mục');

  const now = new Date();
  await prisma.$transaction([
    // Tách danh mục con lên cấp gốc thay vì làm mất liên kết
    prisma.category.updateMany({
      where: { parentId: id, userId, deletedAt: null },
      data: { parentId: existing.parentId ?? null },
    }),
    prisma.budget.updateMany({
      where: { categoryId: id, userId, deletedAt: null },
      data: { deletedAt: now },
    }),
    prisma.category.update({ where: { id }, data: { deletedAt: now } }),
  ]);
}
