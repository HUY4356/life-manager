import rrulePkg from 'rrule';
import { prisma } from '../../db.js';
import { AppError, notFound } from '../../errors.js';
import { toLocalWall } from '../../lib/dates.js';
import { assertAccount, assertCategory, findExistingById } from '../../lib/ownership.js';
import { assertValidRule } from '../su-kien/su-kien.service.js';

const { RRule } = rrulePkg;

/**
 * Chuẩn hóa về đúng ngày theo múi giờ cấu hình và biểu diễn bằng UTC midnight
 * (khớp với cột @db.Date). Tránh việc ngày đến hạn/giờ nhắc bị lệch giờ khi
 * tạo bằng new Date() nhưng lần sau đọc từ DB lại là 00:00Z.
 */
function normalizeDateOnly(date) {
  const d = new Date(date);
  const isUtcMidnight =
    d.getUTCHours() === 0 &&
    d.getUTCMinutes() === 0 &&
    d.getUTCSeconds() === 0 &&
    d.getUTCMilliseconds() === 0;

  // Chuỗi ngày thuần (YYYY-MM-DD) và giá trị đọc từ cột @db.Date đều là 00:00Z:
  // giữ nguyên ngày lịch, không cộng/trừ múi giờ (tránh lệch ngày với UTC-).
  if (isUtcMidnight) {
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  }

  // Mốc thời gian thật (vd new Date() khi tạo hóa đơn): lấy ngày theo múi giờ cấu hình.
  const wall = toLocalWall(d);
  return new Date(Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate()));
}

const BILL_INCLUDE = {
  category: { select: { id: true, name: true, color: true, icon: true } },
  account:  { select: { id: true, name: true, type: true, icon: true } },
  reminders: { orderBy: { thoiGianTruoc: 'asc' } },
};

/**
 * Tính ngày đến hạn tiếp theo từ rrule string.
 * Trả về null khi chuỗi lặp đã kết thúc (COUNT/UNTIL) để nơi gọi có thể
 * ngừng hóa đơn thay vì lặp lại mãi.
 */
export function computeNextDueDate(rruleStr, from = new Date(), dtstart = null) {
  // dtstart phải là mốc gốc của chuỗi lặp, không phải kỳ hiện tại; nếu không
  // rrule có COUNT sẽ được đếm lại từ đầu và lặp vô hạn.
  const start = normalizeDateOnly(dtstart ?? from);
  const rule = new RRule({ ...RRule.parseString(rruleStr), dtstart: start });
  const next = rule.after(normalizeDateOnly(from), false);
  return next ? normalizeDateOnly(next) : null;
}

export async function list(userId, { isActive } = {}) {
  return prisma.recurringBill.findMany({
    where: {
      userId,
      deletedAt: null,
      ...(isActive !== undefined && { isActive }),
    },
    orderBy: { nextDueDate: 'asc' },
    include: BILL_INCLUDE,
  });
}

export async function get(userId, id) {
  const bill = await prisma.recurringBill.findFirst({
    where: { id, userId, deletedAt: null },
    include: BILL_INCLUDE,
  });
  if (!bill) throw notFound('Hóa đơn định kỳ');
  return bill;
}

export async function create(userId, input) {
  const existing = await findExistingById('recurringBill', userId, input.id);
  if (existing) return get(userId, existing.id);

  assertValidRule(input.rrule);
  if (input.categoryId) await assertCategory(userId, input.categoryId, 'EXPENSE');
  if (input.accountId) await assertAccount(userId, input.accountId);

  const startFrom = normalizeDateOnly(input.startDate ?? new Date());
  const rule = new RRule({ ...RRule.parseString(input.rrule), dtstart: startFrom });
  const firstDue = rule.after(startFrom, true);
  // Chuỗi lặp đã kết thúc trước ngày bắt đầu (UNTIL trong quá khứ) thì không có
  // kỳ nào để lên lịch; nếu vẫn tạo hóa đơn active nó sẽ đến hạn ngay lập tức.
  if (!firstDue) {
    throw new AppError(
      400,
      'Chuỗi lặp không có kỳ đến hạn nào kể từ ngày bắt đầu',
      'EMPTY_RECURRENCE',
    );
  }
  const nextDueDate = normalizeDateOnly(firstDue);

  return prisma.$transaction(async (tx) => {
    const bill = await tx.recurringBill.create({
      data: {
        ...(input.id && { id: input.id }),
        userId,
        name: input.name,
        amount: BigInt(input.amount),
        rrule: input.rrule,
        categoryId: input.categoryId ?? null,
        accountId: input.accountId ?? null,
        startDate: startFrom,
        nextDueDate,
        note: input.note ?? null,
        autoPay: input.autoPay ?? false,
      },
    });

    if (input.remindMinutes !== undefined && input.remindMinutes !== null) {
      await tx.reminder.create({
        data: {
          userId,
          recurringBillId: bill.id,
          thoiGianTruoc: input.remindMinutes,
          phuongThuc: input.reminderMethod ?? 'IN_APP',
          scheduledAt: new Date(nextDueDate.getTime() - input.remindMinutes * 60_000),
        },
      });
    }

    return tx.recurringBill.findUnique({ where: { id: bill.id }, include: BILL_INCLUDE });
  });
}

export async function update(userId, id, input) {
  const existing = await get(userId, id);

  if (input.rrule) assertValidRule(input.rrule);
  if (input.categoryId) await assertCategory(userId, input.categoryId, 'EXPENSE');
  if (input.accountId) await assertAccount(userId, input.accountId);

  const rrule = input.rrule ?? existing.rrule;
  // Mốc gốc của chuỗi lặp: ngày bắt đầu mới, mốc đã lưu, hoặc kỳ hiện tại (bản ghi cũ).
  const originalStart = input.startDate
    ? normalizeDateOnly(input.startDate)
    : (existing.startDate ?? existing.nextDueDate);

  let nextDueDate = null;
  if (input.startDate) {
    // Đổi ngày bắt đầu: tính lại kỳ đến hạn đầu tiên kể từ ngày mới (bao gồm chính ngày đó).
    const rule = new RRule({ ...RRule.parseString(rrule), dtstart: originalStart });
    const firstDue = rule.after(originalStart, true);
    nextDueDate = firstDue ? normalizeDateOnly(firstDue) : null;
  } else if (input.rrule) {
    nextDueDate = computeNextDueDate(rrule, new Date(), originalStart);
  }

  // Chuỗi lặp mới đã kết thúc (COUNT/UNTIL) mà không còn kỳ nào -> ngừng hóa đơn.
  const scheduleEnded =
    (input.startDate !== undefined || input.rrule !== undefined) && nextDueDate === null;

  return prisma.$transaction(async (tx) => {
    const updated = await tx.recurringBill.update({
      where: { id },
      data: {
        ...(input.name !== undefined && { name: input.name }),
        ...(input.amount !== undefined && { amount: BigInt(input.amount) }),
        ...(input.rrule !== undefined && { rrule: input.rrule }),
        ...(input.categoryId !== undefined && { categoryId: input.categoryId }),
        ...(input.accountId !== undefined && { accountId: input.accountId }),
        ...(input.startDate !== undefined && { startDate: originalStart }),
        ...(nextDueDate !== null && { nextDueDate }),
        ...(scheduleEnded && input.isActive === undefined && { isActive: false }),
        ...(input.note !== undefined && { note: input.note }),
        ...(input.autoPay !== undefined && { autoPay: input.autoPay }),
        ...(input.isActive !== undefined && { isActive: scheduleEnded ? false : input.isActive }),
      },
      include: BILL_INCLUDE,
    });

    // Lịch đến hạn đổi thì phải dời lại các nhắc nhở chưa gửi,
    // nếu không chúng vẫn bắn theo ngày cũ.
    if (nextDueDate !== null) {
      const reminders = await tx.reminder.findMany({ where: { recurringBillId: id } });
      for (const r of reminders) {
        await tx.reminder.update({
          where: { id: r.id },
          data: {
            isSent: false,
            scheduledAt: new Date(nextDueDate.getTime() - r.thoiGianTruoc * 60_000),
          },
        });
      }
    }

    return updated;
  });
}

/** Đánh dấu hóa đơn đã thanh toán, tạo giao dịch chi (nếu có ví) và tính ngày đến hạn kế tiếp. */
export async function markPaid(userId, id, { transactionId, accountId, occurredAt, note } = {}) {
  const bill = await get(userId, id);

  // Retry từ hàng đợi offline: giao dịch cùng id đã được tạo thì không trừ tiền lần nữa.
  if (transactionId) {
    const existingTransaction = await prisma.transaction.findFirst({
      where: { id: transactionId, userId, recurringBillId: id },
    });
    if (existingTransaction) {
      return { nextDueDate: bill.nextDueDate, transaction: existingTransaction, replayed: true };
    }
  }

  const payAccountId = accountId ?? bill.accountId;

  if (payAccountId) {
    await assertAccount(userId, payAccountId, { requireActive: true });
  }

  const paidAt = occurredAt ?? new Date();
  // Tính kỳ kế tiếp dựa trên ngày đến hạn đã lên lịch (không dựa vào ngày trả) để lịch không bị trôi.
  const ruleStart = bill.startDate ?? bill.nextDueDate;
  let nextDueDate = computeNextDueDate(bill.rrule, bill.nextDueDate, ruleStart);
  // Trả trễ nhiều kỳ thì bỏ qua các kỳ đã trôi qua, tránh hóa đơn vẫn còn "đến hạn" ngay sau khi trả.
  for (let i = 0; nextDueDate && nextDueDate <= paidAt && i < 500; i++) {
    const advanced = computeNextDueDate(bill.rrule, nextDueDate, ruleStart);
    if (!advanced || advanced <= nextDueDate) {
      nextDueDate = null;
      break;
    }
    nextDueDate = advanced;
  }

  return prisma.$transaction(async (tx) => {
    let transaction = null;
    if (payAccountId) {
      transaction = await tx.transaction.create({
        data: {
          ...(transactionId && { id: transactionId }),
          userId,
          accountId: payAccountId,
          categoryId: bill.categoryId,
          type: 'EXPENSE',
          amount: bill.amount,
          note: note ?? `Thanh toán hóa đơn: ${bill.name}`,
          occurredAt: paidAt,
          recurringBillId: id,
        },
      });
    }

    await tx.recurringBill.update({
      where: { id },
      data: nextDueDate ? { nextDueDate } : { isActive: false },
    });

    // Lên lịch lại nhắc nhở cho chu kỳ tiếp theo; nếu chuỗi lặp đã kết thúc thì đánh dấu đã gửi.
    const reminders = await tx.reminder.findMany({ where: { recurringBillId: id } });
    for (const r of reminders) {
      await tx.reminder.update({
        where: { id: r.id },
        data: {
          isSent: nextDueDate ? false : true,
          ...(nextDueDate && {
            scheduledAt: new Date(nextDueDate.getTime() - r.thoiGianTruoc * 60_000),
          }),
        },
      });
    }

    return { nextDueDate, transaction };
  });
}

export async function remove(userId, id) {
  await get(userId, id);
  await prisma.$transaction([
    prisma.reminder.deleteMany({ where: { recurringBillId: id, userId, isSent: false } }),
    prisma.recurringBill.update({ where: { id }, data: { deletedAt: new Date(), isActive: false } }),
  ]);
}
