import rrulePkg from 'rrule';
import { prisma } from '../../db.js';
import { AppError, notFound } from '../../errors.js';
import { assertEventGroup, findExistingById } from '../../lib/ownership.js';
import { fromLocalWall, toLocalWall, viewRange } from '../../lib/dates.js';
import { toRruleString } from '../lich-lap-lai/lich-lap-lai.service.js';

const { RRule } = rrulePkg;

const MAX_OCCURRENCES_PER_EVENT = 500;
const ALLOWED_FREQUENCIES = [RRule.YEARLY, RRule.MONTHLY, RRule.WEEKLY, RRule.DAILY];

const EVENT_INCLUDE = {
  group: { select: { id: true, name: true, color: true } },
  recurrenceRule: true,
  reminders: { orderBy: { thoiGianTruoc: 'asc' } },
  transactions: {
    where: { deletedAt: null },
    select: { id: true, type: true, amount: true, note: true, occurredAt: true, accountId: true },
  },
};

/** Tính thời lượng sự kiện theo phút (+tinhThoiLuong). */
export function computeDurationMinutes(startAt, endAt) {
  return Math.max(0, Math.round((new Date(endAt).getTime() - new Date(startAt).getTime()) / 60_000));
}

/**
 * Kiểm tra chuỗi lặp có hợp lệ không (ví dụ FREQ=WEEKLY;BYDAY=MO,WE).
 */
export function assertValidRule(rrule) {
  if (!rrule) return;
  const invalid = () => new AppError(400, 'Chuỗi lặp (rrule) không hợp lệ', 'INVALID_RRULE');

  let options;
  try {
    options = RRule.parseString(rrule);
    const rule = new RRule({ ...options, dtstart: new Date('2026-01-01T00:00:00Z') });
    rule.after(new Date('2026-01-01T00:00:00Z'), true);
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

/** Các lần xuất hiện của một sự kiện lặp trong [from, to). */
function expandOccurrences(event, from, to) {
  const duration = event.endAt.getTime() - event.startAt.getTime();
  const rule = new RRule({
    ...RRule.parseString(event.rrule),
    dtstart: toLocalWall(event.startAt),
  });

  const searchFrom = toLocalWall(new Date(from.getTime() - duration));
  const searchTo = toLocalWall(to);

  return rule
    .between(searchFrom, searchTo, true)
    .slice(0, MAX_OCCURRENCES_PER_EVENT)
    .map((wall) => {
      const startAt = fromLocalWall(wall);
      return { startAt, endAt: new Date(startAt.getTime() + duration) };
    })
    .filter((o) => o.startAt < to && o.endAt > from);
}

/** Kiểm tra xung đột / trùng lịch trong khoảng [startAt, endAt) (+kiemTraXungDot). */
export async function checkConflicts(userId, { startAt, endAt, excludeEventId } = {}) {
  assertTimeRange(startAt, endAt);

  const candidates = await prisma.event.findMany({
    where: {
      userId,
      deletedAt: null,
      ...(excludeEventId && { id: { not: excludeEventId } }),
      // Phải xét cả sự kiện chưa có trạng thái (null), vì NOT trên cột nullable
      // sẽ loại luôn các bản ghi NULL.
      OR: [{ trangThai: null }, { trangThai: { not: 'CANCELLED' } }],
      startAt: { lt: endAt },
      AND: [{ OR: [{ rrule: { not: null } }, { endAt: { gt: startAt } }] }],
    },
    select: {
      id: true,
      title: true,
      startAt: true,
      endAt: true,
      rrule: true,
      allDay: true,
      trangThai: true,
    },
  });

  const conflicts = [];
  for (const ev of candidates) {
    if (!ev.rrule) {
      if (ev.startAt < endAt && ev.endAt > startAt) {
        conflicts.push({
          eventId: ev.id,
          title: ev.title,
          startAt: ev.startAt,
          endAt: ev.endAt,
        });
      }
      continue;
    }
    const overlaps = expandOccurrences(ev, startAt, endAt);
    for (const o of overlaps) {
      conflicts.push({
        eventId: ev.id,
        title: ev.title,
        startAt: o.startAt,
        endAt: o.endAt,
      });
    }
  }

  return { hasConflict: conflicts.length > 0, conflicts };
}

export async function create(userId, input) {
  const existing = await findExistingById('event', userId, input.id);
  if (existing) return get(userId, existing.id);

  assertTimeRange(input.startAt, input.endAt);
  if (input.groupId) await assertEventGroup(userId, input.groupId);

  let rrule = input.rrule ?? null;
  let recurrenceRuleId = input.recurrenceRuleId ?? null;

  if (input.recurrence) {
    rrule = toRruleString(input.recurrence);
  } else if (recurrenceRuleId) {
    const ruleRow = await prisma.recurrenceRule.findFirst({
      where: { id: recurrenceRuleId, userId, deletedAt: null },
    });
    if (!ruleRow) throw notFound('Lịch lặp lại');
    rrule = rrule ?? toRruleString(ruleRow);
  }
  assertValidRule(rrule);

  const conflictReport = await checkConflicts(userId, { startAt: input.startAt, endAt: input.endAt });
  if (input.rejectOnConflict && conflictReport.hasConflict) {
    throw new AppError(409, 'Thời gian sự kiện bị trùng với lịch khác', 'EVENT_CONFLICT');
  }

  const created = await prisma.$transaction(async (tx) => {
    if (input.recurrence && !recurrenceRuleId) {
      const ruleRow = await tx.recurrenceRule.create({
        data: {
          userId,
          loaiLap: input.recurrence.loaiLap,
          khoangCach: input.recurrence.khoangCach ?? 1,
          ngayTrongTuan: input.recurrence.ngayTrongTuan ?? null,
          soLanLap: input.recurrence.soLanLap ?? null,
          ngayKet: input.recurrence.ngayKet ?? null,
          ngayKetThuc: input.recurrence.ngayKetThuc ?? null,
        },
      });
      recurrenceRuleId = ruleRow.id;
    }

    const event = await tx.event.create({
      data: {
        ...(input.id && { id: input.id }),
        userId,
        groupId: input.groupId ?? null,
        recurrenceRuleId,
        title: input.title,
        description: input.description ?? null,
        location: input.location ?? null,
        startAt: input.startAt,
        endAt: input.endAt,
        allDay: input.allDay,
        rrule,
        remindMinutes: input.remindMinutes ?? null,
        color: input.color ?? null,
        trangThai: input.trangThai ?? 'CONFIRMED',
        trangThaiBan: input.trangThaiBan ?? conflictReport.hasConflict,
      },
    });

    if (input.remindMinutes !== undefined && input.remindMinutes !== null) {
      await tx.reminder.create({
        data: {
          userId,
          eventId: event.id,
          thoiGianTruoc: input.remindMinutes,
          phuongThuc: input.reminderMethod ?? 'IN_APP',
          scheduledAt: new Date(input.startAt.getTime() - input.remindMinutes * 60_000),
        },
      });
    }

    if (input.transactionIds?.length) {
      await tx.transaction.updateMany({
        where: { id: { in: input.transactionIds }, userId, deletedAt: null },
        data: { eventId: event.id },
      });
    }

    return tx.event.findUnique({ where: { id: event.id }, include: EVENT_INCLUDE });
  });

  return {
    ...created,
    durationMinutes: computeDurationMinutes(created.startAt, created.endAt),
    ...conflictReport,
  };
}
export async function get(userId, id) {
  const event = await prisma.event.findFirst({
    where: { id, userId, deletedAt: null },
    include: EVENT_INCLUDE,
  });
  if (!event) throw notFound('Sự kiện');
  return {
    ...event,
    durationMinutes: computeDurationMinutes(event.startAt, event.endAt),
  };
}

export async function update(userId, id, input) {
  const existing = await get(userId, id);

  const nextStart = input.startAt ?? existing.startAt;
  const nextEnd = input.endAt ?? existing.endAt;
  assertTimeRange(nextStart, nextEnd);

  if (input.groupId) await assertEventGroup(userId, input.groupId);

  let linkedRule = null;
  if (input.recurrenceRuleId) {
    linkedRule = await prisma.recurrenceRule.findFirst({
      where: { id: input.recurrenceRuleId, userId, deletedAt: null },
    });
    if (!linkedRule) throw notFound('Lịch lặp lại');
  }

  let nextRrule = input.rrule;
  if (input.recurrence) {
    nextRrule = toRruleString(input.recurrence);
  } else if (linkedRule && nextRrule === undefined) {
    // Gắn sang lịch lặp khác thì lấy luôn chuỗi rrule của lịch đó.
    nextRrule = toRruleString(linkedRule);
  }
  if (nextRrule !== undefined) assertValidRule(nextRrule);

  const timeChanged = input.startAt !== undefined || input.endAt !== undefined;
  const conflictReport = timeChanged
    ? await checkConflicts(userId, { startAt: nextStart, endAt: nextEnd, excludeEventId: id })
    : { hasConflict: false, conflicts: [] };

  if (input.rejectOnConflict && conflictReport.hasConflict) {
    throw new AppError(409, 'Thời gian sự kiện bị trùng với lịch khác', 'EVENT_CONFLICT');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const data = {};
    for (const key of [
      'groupId', 'recurrenceRuleId', 'title', 'description', 'location',
      'startAt', 'endAt', 'allDay', 'remindMinutes', 'color', 'trangThai', 'trangThaiBan',
    ]) {
      if (input[key] !== undefined) data[key] = input[key];
    }
    if (nextRrule !== undefined) data.rrule = nextRrule;
    // Khi client gửi lịch lặp dạng inline thì bỏ liên kết tới rule cũ
    // để lịch inline không bị ghi đè ở lần cập nhật rule sau.
    if (input.recurrence) data.recurrenceRuleId = null;
    // Xóa hẳn chuỗi lặp thì cũng gỡ liên kết tới lịch lặp cũ.
    if (input.rrule === null && input.recurrenceRuleId === undefined) {
      data.recurrenceRuleId = null;
    }
    // Dời lịch làm thay đổi việc trùng lịch -> cập nhật cờ báo trùng nếu client không tự đặt.
    if (timeChanged && input.trangThaiBan === undefined) {
      data.trangThaiBan = conflictReport.hasConflict;
    }

    await tx.event.update({ where: { id }, data });

    // Dời giờ bắt đầu: mọi nhắc nhở chưa gửi phải chạy theo giờ mới, kể cả
    // nhắc được tạo riêng qua /reminders (không nằm trong remindMinutes của sự kiện).
    if (input.startAt !== undefined) {
      const unsent = await tx.reminder.findMany({
        where: { eventId: id, isSent: false },
      });
      for (const r of unsent) {
        await tx.reminder.update({
          where: { id: r.id },
          data: {
            scheduledAt: new Date(nextStart.getTime() - r.thoiGianTruoc * 60_000),
          },
        });
      }

      // Sự kiện có remindMinutes mặc định nhưng nhắc nhở đã bắn/đã bị xóa:
      // dời lịch sang tương lai thì tạo lại để vẫn nhắc đúng giờ mới.
      if (
        input.remindMinutes === undefined &&
        existing.remindMinutes !== null &&
        existing.remindMinutes !== undefined
      ) {
        const matching = await tx.reminder.findFirst({
          where: { eventId: id, isSent: false, thoiGianTruoc: existing.remindMinutes },
        });
        if (!matching) {
          await tx.reminder.create({
            data: {
              userId,
              eventId: id,
              thoiGianTruoc: existing.remindMinutes,
              phuongThuc: input.reminderMethod ?? 'IN_APP',
              scheduledAt: new Date(nextStart.getTime() - existing.remindMinutes * 60_000),
            },
          });
        }
      }
    }

    // Đổi kênh nhắc nhở áp dụng cho toàn bộ nhắc chưa gửi của sự kiện.
    if (input.reminderMethod !== undefined) {
      await tx.reminder.updateMany({
        where: { eventId: id, isSent: false },
        data: { phuongThuc: input.reminderMethod },
      });
    }

    if (input.remindMinutes !== undefined) {
      if (input.remindMinutes === null) {
        // Bỏ nhắc nhở: xóa các nhắc chưa gửi để scheduler không bắn nữa
        await tx.reminder.deleteMany({ where: { eventId: id, isSent: false } });
      } else {
        const scheduledAt = new Date(nextStart.getTime() - input.remindMinutes * 60_000);
        const existingReminder = await tx.reminder.findFirst({
          where: { eventId: id, isSent: false },
        });
        if (existingReminder) {
          await tx.reminder.update({
            where: { id: existingReminder.id },
            data: {
              thoiGianTruoc: input.remindMinutes,
              scheduledAt,
              ...(input.reminderMethod !== undefined && { phuongThuc: input.reminderMethod }),
            },
          });
        } else {
          await tx.reminder.create({
            data: {
              userId,
              eventId: id,
              thoiGianTruoc: input.remindMinutes,
              phuongThuc: input.reminderMethod ?? 'IN_APP',
              scheduledAt,
            },
          });
        }
      }
    }

    // Đồng bộ danh sách giao dịch liên kết nếu client gửi kèm.
    if (input.transactionIds !== undefined) {
      await tx.transaction.updateMany({
        where: {
          eventId: id,
          userId,
          ...(input.transactionIds.length > 0 && { id: { notIn: input.transactionIds } }),
        },
        data: { eventId: null },
      });
      if (input.transactionIds.length > 0) {
        await tx.transaction.updateMany({
          where: { id: { in: input.transactionIds }, userId, deletedAt: null },
          data: { eventId: id },
        });
      }
    }

    return tx.event.findUnique({ where: { id }, include: EVENT_INCLUDE });
  });

  return {
    ...updated,
    durationMinutes: computeDurationMinutes(updated.startAt, updated.endAt),
    ...conflictReport,
  };
}

/** Đánh dấu trạng thái sự kiện (+capNhatTrangThai / Đánh dấu hoàn thành). */
export async function updateStatus(userId, id, { trangThai, trangThaiBan }) {
  await get(userId, id);
  const updated = await prisma.event.update({
    where: { id },
    data: {
      trangThai,
      ...(trangThaiBan !== undefined && { trangThaiBan }),
      ...(trangThai === 'COMPLETED' && trangThaiBan === undefined && { trangThaiBan: false }),
    },
    include: EVENT_INCLUDE,
  });
  return { ...updated, durationMinutes: computeDurationMinutes(updated.startAt, updated.endAt) };
}

/** Dời lịch sự kiện (+doiLich) và cập nhật lại nhắc nhở chưa gửi. */
export async function reschedule(userId, id, { startAt, endAt, rejectOnConflict = false }) {
  return update(userId, id, { startAt, endAt, rejectOnConflict });
}

/** Gắn hoặc gỡ giao dịch thu/chi vào sự kiện. */
export async function linkTransaction(userId, eventId, txId) {
  await get(userId, eventId);
  const tx = await prisma.transaction.findFirst({ where: { id: txId, userId, deletedAt: null } });
  if (!tx) throw notFound('Giao dịch');
  return prisma.transaction.update({ where: { id: txId }, data: { eventId } });
}

export async function unlinkTransaction(userId, eventId, txId) {
  await get(userId, eventId);
  const tx = await prisma.transaction.findFirst({ where: { id: txId, userId, eventId, deletedAt: null } });
  if (!tx) throw notFound('Giao dịch liên kết');
  return prisma.transaction.update({ where: { id: txId }, data: { eventId: null } });
}

/** Xóa mềm sự kiện đồng thời gỡ liên kết khỏi các giao dịch (<<extend>> Gỡ bỏ giao dịch liên kết). */
export async function remove(userId, id) {
  await get(userId, id);
  const now = new Date();
  await prisma.$transaction([
    prisma.transaction.updateMany({
      where: { eventId: id, userId, deletedAt: null },
      data: { eventId: null },
    }),
    prisma.reminder.deleteMany({ where: { eventId: id, userId, isSent: false } }),
    prisma.event.update({ where: { id }, data: { deletedAt: now } }),
  ]);
}

/**
 * Lịch trong khoảng [from, to) hoặc theo chế độ xem day/week/month.
 */
export async function listOccurrences(userId, { from, to, view, date, groupId, trangThai }) {
  let rangeStart = from;
  let rangeEnd = to;
  if (view) {
    const r = viewRange(view, date ?? new Date());
    rangeStart = r.start;
    rangeEnd = r.end;
  }

  const events = await prisma.event.findMany({
    where: {
      userId,
      deletedAt: null,
      ...(groupId && { groupId }),
      ...(trangThai && { trangThai }),
      startAt: { lt: rangeEnd },
      OR: [{ rrule: { not: null } }, { endAt: { gte: rangeStart } }],
    },
    include: {
      group: { select: { id: true, name: true, color: true } },
      _count: { select: { transactions: { where: { deletedAt: null } } } },
    },
  });

  const occurrences = [];
  for (const event of events) {
    const { rrule, ...rest } = event;
    const durationMinutes = computeDurationMinutes(event.startAt, event.endAt);
    const base = { ...rest, rrule, eventId: event.id, durationMinutes };

    if (!rrule) {
      occurrences.push({ ...base, occurrenceStart: event.startAt, occurrenceEnd: event.endAt });
      continue;
    }
    for (const o of expandOccurrences(event, rangeStart, rangeEnd)) {
      occurrences.push({ ...base, occurrenceStart: o.startAt, occurrenceEnd: o.endAt });
    }
  }

  occurrences.sort((a, b) => a.occurrenceStart - b.occurrenceStart);
  return occurrences;
}
