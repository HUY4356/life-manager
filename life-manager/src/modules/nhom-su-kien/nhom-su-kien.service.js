import { prisma } from '../../db.js';
import { notFound } from '../../errors.js';
import { findExistingById } from '../../lib/ownership.js';

export async function list(userId) {
  return prisma.eventGroup.findMany({
    where: { userId, deletedAt: null },
    orderBy: { createdAt: 'asc' },
    include: { _count: { select: { events: true } } },
  });
}

export async function get(userId, id) {
  const group = await prisma.eventGroup.findFirst({ where: { id, userId, deletedAt: null } });
  if (!group) throw notFound('Nhóm sự kiện');
  return group;
}

export async function create(userId, input) {
  const existing = await findExistingById('eventGroup', userId, input.id);
  if (existing) return existing;

  return prisma.eventGroup.create({
    data: {
      ...(input.id && { id: input.id }),
      userId,
      name: input.name,
      color: input.color ?? null,
    },
  });
}

export async function update(userId, id, input) {
  const existing = await prisma.eventGroup.findFirst({ where: { id, userId, deletedAt: null } });
  if (!existing) throw notFound('Nhóm sự kiện');

  return prisma.eventGroup.update({
    where: { id },
    data: {
      ...(input.name !== undefined && { name: input.name }),
      ...(input.color !== undefined && { color: input.color }),
    },
  });
}

export async function remove(userId, id) {
  const existing = await prisma.eventGroup.findFirst({ where: { id, userId, deletedAt: null } });
  if (!existing) throw notFound('Nhóm sự kiện');

  const now = new Date();
  await prisma.$transaction([
    // Bỏ nhóm khỏi các sự kiện thuộc nhóm (không xóa sự kiện)
    prisma.event.updateMany({
      where: { groupId: id, userId, deletedAt: null },
      data: { groupId: null },
    }),
    prisma.eventGroup.update({ where: { id }, data: { deletedAt: now } }),
  ]);
}
