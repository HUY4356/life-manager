import rrulePkg from 'rrule';
import { prisma } from '../../db.js';
import { AppError, notFound } from '../../errors.js';
import { findExistingById, assertEventGroup } from '../../lib/ownership.js';
import { fromLocalWall, toLocalWall } from '../../lib/dates.js';

// rrule chỉ phát hành dạng CommonJS nên phải import mặc định rồi lấy RRule ra
const { RRule } = rrulePkg;

// Giới hạn để một chuỗi lặp "mỗi phút" không làm treo server
const MAX_OCCURRENCES_PER_EVENT = 500;

// Lịch cá nhân chỉ cần lặp theo ngày/tuần/tháng/năm; chặn lặp theo giờ/phút/giây
const ALLOWED_FREQUENCIES = [RRule.YEARLY, RRule.MONTHLY, RRule.WEEKLY, RRule.DAILY];

/**
 * Kiểm tra chuỗi lặp có hợp lệ không (ví dụ FREQ=WEEKLY;BYDAY=MO,WE).
 * RRule.parseString khá dễ dãi (bỏ qua COUNT=abc, INTERVAL=0...) nên phải tự siết thêm.
 */
export function assertValidRule(rrule) {
  if (!rrule) return;
  const invalid = () => new AppError(400, 'Chuỗi lặp (rrule) không hợp lệ', 'INVALID_RRULE');

  let options;
  try {
    options = RRule.parseString(rrule);
    const rule = new RRule({ ...options, dtstart: new Date('2026-01-01T00:00:00Z') });
    rule.after(new Date('2026-01-01T00:00:00Z'), true); // thử chạy một lần
  } catch {
    throw invalid();
  }

  if (!ALLOWED_FREQUENCIES.includes(options.freq)) throw invalid();
  if (options.interval !== undefined && !(Number.isInteger(options.interval) && options.interval >= 1)) {
    throw invalid();
  }
  if (options.count !== undefined && !(Number.isInteger(options.count) && options.count >= 1)) {
    throw invalid();
  }
}

function assertTimeRange(startAt, endAt) {
  if (endAt < startAt) {
    throw new AppError(400, 'Thời gian kết thúc phải sau thời gian bắt đầu', 'INVALID_TIME_RANGE');
  }
}

export async function create(userId, input) {
  const existing = await findExistingById('event', userId, input.id);
  if (existing) return existing;

  assertTimeRange(input.startAt, input.endAt);
  assertValidRule(input.rrule);

  if (input.groupId) await assertEventGroup(userId, input.groupId);

  return prisma.event.create({
    data: {
      ...(input.id && { id: input.id }),
      userId,
      groupId: input.groupId ?? null,
      recurrenceRuleId: input.recurrenceRuleId ?? null,
      title: input.title,
      description: input.description ?? null,
      location: input.location ?? null,
      startAt: input.startAt,
      endAt: input.endAt,
      allDay: input.allDay,
      rrule: input.rrule ?? null,
      remindMinutes: input.remindMinutes ?? null,
      color: input.color ?? null,
      trangThai: input.trangThai ?? null,
      trangThaiBan: input.trangThaiBan ?? false,
    },
  });
}

export async function get(userId, id) {
  const event = await prisma.event.findFirst({ where: { id, userId, deletedAt: null } });
  if (!event) throw notFound('Sự kiện');
  return event;
}

export async function update(userId, id, input) {
  const existing = await get(userId, id);

  assertTimeRange(input.startAt ?? existing.startAt, input.endAt ?? existing.endAt);
  if (input.rrule !== undefined) assertValidRule(input.rrule);

  return prisma.event.update({
    where: { id },
    data: Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)),
  });
}

export async function remove(userId, id) {
  await get(userId, id);
  await prisma.event.update({ where: { id }, data: { deletedAt: new Date() } });
}

/** Các lần xuất hiện của một sự kiện lặp trong [from, to). */
function expandOccurrences(event, from, to) {
  const duration = event.endAt.getTime() - event.startAt.getTime();

  // rrule làm việc theo "giờ treo tường" UTC, nên đổi sang giờ địa phương trước khi
  // tính (để BYDAY=MO đúng thứ Hai theo giờ Việt Nam) rồi đổi ngược lại.
  const rule = new RRule({
    ...RRule.parseString(event.rrule),
    dtstart: toLocalWall(event.startAt),
  });

  // Lùi `from` đi một khoảng bằng độ dài sự kiện để bắt cả lần đang diễn ra dở
  const searchFrom = toLocalWall(new Date(from.getTime() - duration));
  const searchTo = toLocalWall(to);

  return rule
    .between(searchFrom, searchTo, true)
    .slice(0, MAX_OCCURRENCES_PER_EVENT)
    .map((wall) => {
      const startAt = fromLocalWall(wall);
      return { startAt, endAt: new Date(startAt.getTime() + duration) };
    })
    .filter((o) => o.startAt < to && o.endAt >= from);
}

/**
 * Lịch trong khoảng [from, to): trả về từng lần xuất hiện (đã bung các sự kiện lặp),
 * sắp xếp theo thời gian bắt đầu.
 */
export async function listOccurrences(userId, { from, to }) {
  const events = await prisma.event.findMany({
    where: {
      userId,
      deletedAt: null,
      startAt: { lt: to },
      // Sự kiện thường phải còn diễn ra trong khoảng; sự kiện lặp thì lấy hết rồi bung
      OR: [{ rrule: { not: null } }, { endAt: { gte: from } }],
    },
  });

  const occurrences = [];
  for (const event of events) {
    const { rrule, ...rest } = event;
    const base = { ...rest, rrule, eventId: event.id };

    if (!rrule) {
      occurrences.push({ ...base, occurrenceStart: event.startAt, occurrenceEnd: event.endAt });
      continue;
    }
    for (const o of expandOccurrences(event, from, to)) {
      occurrences.push({ ...base, occurrenceStart: o.startAt, occurrenceEnd: o.endAt });
    }
  }

  occurrences.sort((a, b) => a.occurrenceStart - b.occurrenceStart);
  return occurrences;
}
