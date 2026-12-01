import { prisma } from '../../db.js';
import { notFound } from '../../errors.js';

const ALLOWED_TYPES = ['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'];

export async function list(userId) {
  return prisma.recurrenceRule.findMany({
    where: { userId },
    orderBy: { createdAt: 'asc' },
  });
}

export async function get(userId, id) {
  const rule = await prisma.recurrenceRule.findFirst({ where: { id, userId } });
  if (!rule) throw notFound('Lịch lặp lại');
  return rule;
}

export async function create(userId, input) {
  return prisma.recurrenceRule.create({
    data: {
      userId,
      loaiLap: input.loaiLap,
      khoangCach: input.khoangCach ?? 1,
      soLanLap: input.soLanLap ?? null,
      ngayKetThuc: input.ngayKetThuc ?? null,
      ngayKet: input.ngayKet ?? null,
    },
  });
}

export async function update(userId, id, input) {
  await get(userId, id); // kiểm tra tồn tại

  return prisma.recurrenceRule.update({
    where: { id },
    data: {
      ...(input.loaiLap !== undefined && { loaiLap: input.loaiLap }),
      ...(input.khoangCach !== undefined && { khoangCach: input.khoangCach }),
      ...(input.soLanLap !== undefined && { soLanLap: input.soLanLap }),
      ...(input.ngayKetThuc !== undefined && { ngayKetThuc: input.ngayKetThuc }),
      ...(input.ngayKet !== undefined && { ngayKet: input.ngayKet }),
    },
  });
}

export async function remove(userId, id) {
  await get(userId, id);

  // Bỏ liên kết với các sự kiện
  await prisma.$transaction([
    prisma.event.updateMany({
      where: { recurrenceRuleId: id, userId },
      data: { recurrenceRuleId: null },
    }),
    prisma.recurrenceRule.delete({ where: { id } }),
  ]);
}
