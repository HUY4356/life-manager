import { prisma } from '../../db.js';
import { notFound } from '../../errors.js';
import { findExistingById } from '../../lib/ownership.js';
import { listOccurrences } from '../su-kien/su-kien.service.js';

export async function list(userId) {
  return prisma.eventGroup.findMany({
    where: { userId, deletedAt: null },
    orderBy: { createdAt: 'asc' },
    include: { _count: { select: { events: { where: { deletedAt: null } } } } },
  });
}

export async function get(userId, id) {
  const group = await prisma.eventGroup.findFirst({
    where: { id, userId, deletedAt: null },
    include: { _count: { select: { events: { where: { deletedAt: null } } } } },
  });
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
    prisma.event.updateMany({
      where: { groupId: id, userId, deletedAt: null },
      data: { groupId: null },
    }),
    prisma.eventGroup.update({ where: { id }, data: { deletedAt: now } }),
  ]);
}

/** Thống kê thời gian dành cho từng nhóm sự kiện trong khoảng [from, to) (+thongKeThoiGian). */
export async function statsByGroup(userId, { from, to, groupId } = {}) {
  const [groups, occurrences] = await Promise.all([
    prisma.eventGroup.findMany({
      where: { userId, deletedAt: null, ...(groupId && { id: groupId }) },
      orderBy: { createdAt: 'asc' },
    }),
    listOccurrences(userId, { from, to, groupId }),
  ]);

  const accMap = new Map(
    groups.map((g) => [
      g.id,
      { groupId: g.id, groupName: g.name, color: g.color, eventCount: 0, totalMinutes: 0, totalHours: 0 },
    ]),
  );
  const ungrouped = {
    groupId: null,
    groupName: 'Chưa phân nhóm',
    color: null,
    eventCount: 0,
    totalMinutes: 0,
    totalHours: 0,
  };

  for (const occ of occurrences) {
    if (occ.trangThai === 'CANCELLED') continue;
    const mins = Math.max(0, Math.round((occ.occurrenceEnd - occ.occurrenceStart) / 60_000));
    const bucket = occ.groupId && accMap.has(occ.groupId) ? accMap.get(occ.groupId) : ungrouped;
    bucket.eventCount += 1;
    bucket.totalMinutes += mins;
    bucket.totalHours = Math.round((bucket.totalMinutes / 60) * 100) / 100;
  }

  const items = [...accMap.values()];
  if (!groupId && ungrouped.eventCount > 0) items.push(ungrouped);

  const grandTotalMinutes = items.reduce((s, x) => s + x.totalMinutes, 0);
  return {
    from,
    to,
    totalMinutes: grandTotalMinutes,
    totalHours: Math.round((grandTotalMinutes / 60) * 100) / 100,
    groups: items,
  };
}
