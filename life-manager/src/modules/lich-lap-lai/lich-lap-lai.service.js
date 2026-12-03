import { prisma } from '../../db.js';
import { notFound } from '../../errors.js';
import { findExistingById } from '../../lib/ownership.js';

/** Chuyển đối tượng RecurrenceRule sang chuỗi iCalendar RRULE để RRule có thể bung lịch. */
export function toRruleString({ loaiLap, khoangCach = 1, soLanLap, ngayKetThuc, ngayKet, ngayTrongTuan }) {
  const parts = [`FREQ=${loaiLap}`];
  if (khoangCach && khoangCach > 1) parts.push(`INTERVAL=${khoangCach}`);
  if (ngayTrongTuan) parts.push(`BYDAY=${ngayTrongTuan}`);
  if (soLanLap) parts.push(`COUNT=${soLanLap}`);
  const end = ngayKetThuc ?? ngayKet;
  if (end) {
    const d = new Date(end);
    const until = d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
    parts.push(`UNTIL=${until}`);
  }
  return parts.join(';');
}

export async function list(userId) {
  return prisma.recurrenceRule.findMany({
    where: { userId, deletedAt: null },
    orderBy: { createdAt: 'asc' },
  });
}

export async function get(userId, id) {
  const rule = await prisma.recurrenceRule.findFirst({
    where: { id, userId, deletedAt: null },
  });
  if (!rule) throw notFound('Lịch lặp lại');
  return rule;
}

export async function create(userId, input) {
  const existing = await findExistingById('recurrenceRule', userId, input.id);
  if (existing) return existing;

  return prisma.recurrenceRule.create({
    data: {
      ...(input.id && { id: input.id }),
      userId,
      loaiLap: input.loaiLap,
      khoangCach: input.khoangCach ?? 1,
      ngayTrongTuan: input.ngayTrongTuan ?? null,
      soLanLap: input.soLanLap ?? null,
      ngayKetThuc: input.ngayKetThuc ?? null,
      ngayKet: input.ngayKet ?? null,
    },
  });
}

export async function update(userId, id, input) {
  const existing = await get(userId, id);

  const updated = await prisma.recurrenceRule.update({
    where: { id },
    data: {
      ...(input.loaiLap !== undefined && { loaiLap: input.loaiLap }),
      ...(input.khoangCach !== undefined && { khoangCach: input.khoangCach }),
      ...(input.ngayTrongTuan !== undefined && { ngayTrongTuan: input.ngayTrongTuan }),
      ...(input.soLanLap !== undefined && { soLanLap: input.soLanLap }),
      ...(input.ngayKetThuc !== undefined && { ngayKetThuc: input.ngayKetThuc }),
      ...(input.ngayKet !== undefined && { ngayKet: input.ngayKet }),
    },
  });

  // Đồng bộ chuỗi rrule trên các sự kiện gắn với rule này
  const rrule = toRruleString({ ...existing, ...updated });
  await prisma.event.updateMany({
    where: { recurrenceRuleId: id, userId, deletedAt: null },
    data: { rrule },
  });

  return updated;
}

export async function remove(userId, id) {
  await get(userId, id);

  await prisma.$transaction([
    prisma.event.updateMany({
      where: { recurrenceRuleId: id, userId },
      data: { recurrenceRuleId: null },
    }),
    // Xóa mềm để client khác nhận tombstone qua /sync/pull.
    prisma.recurrenceRule.update({
      where: { id },
      data: { deletedAt: new Date() },
    }),
  ]);
}
