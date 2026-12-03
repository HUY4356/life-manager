import crypto from 'node:crypto';
import { prisma } from '../../db.js';
import { config } from '../../config.js';
import { fromLocalWall, toLocalWall, toMonthString } from '../../lib/dates.js';
import { computeNextDueDate } from '../hoa-don-dinh-ky/hoa-don-dinh-ky.service.js';

// ─── Khóa phân tán ────────────────────────────────────────────────────────────
// Bảng khoa_tac_vu chỉ có một dòng cho mỗi tác vụ. Instance nào chèn/cập nhật
// được dòng đó (khi khóa cũ đã hết hạn) thì được chạy; các instance khác bỏ qua.
// Nhờ vậy nhiều bản API dùng chung PostgreSQL không chạy trùng scheduler.

const SCHEDULER_LOCK_NAME = 'system-jobs';
// ID duy nhất theo process: instance khác không thể nhả khóa của mình.
const INSTANCE_ID = `${process.pid}:${crypto.randomUUID()}`;

/** Giành khóa scheduler. Trả true nếu instance này được chạy tác vụ. */
async function acquireSchedulerLock() {
  const rows = await prisma.$queryRaw`
    INSERT INTO "khoa_tac_vu" ("name", "lockedUntil", "lockedBy", "updatedAt")
    VALUES (
      ${SCHEDULER_LOCK_NAME},
      (NOW() AT TIME ZONE 'UTC') + (${config.schedulerLockTtlSeconds}::double precision * INTERVAL '1 second'),
      ${INSTANCE_ID},
      (NOW() AT TIME ZONE 'UTC')
    )
    ON CONFLICT ("name") DO UPDATE
    SET "lockedUntil" = EXCLUDED."lockedUntil",
        "lockedBy" = EXCLUDED."lockedBy",
        "updatedAt" = EXCLUDED."updatedAt"
    WHERE "khoa_tac_vu"."lockedUntil" IS NULL
       OR "khoa_tac_vu"."lockedUntil" < (NOW() AT TIME ZONE 'UTC')
    RETURNING "name"
  `;
  return rows.length > 0;
}

/** Gia hạn khóa khi tác vụ chạy lâu hơn TTL. */
async function renewSchedulerLock() {
  const count = await prisma.$executeRaw`
    UPDATE "khoa_tac_vu"
    SET "lockedUntil" = (NOW() AT TIME ZONE 'UTC') + (${config.schedulerLockTtlSeconds}::double precision * INTERVAL '1 second'),
        "updatedAt" = (NOW() AT TIME ZONE 'UTC')
    WHERE "name" = ${SCHEDULER_LOCK_NAME}
      AND "lockedBy" = ${INSTANCE_ID}
  `;
  return count > 0;
}

/** Nhả khóa để instance khác chạy ngay, không phải chờ hết TTL. */
async function releaseSchedulerLock() {
  await prisma.$executeRaw`
    UPDATE "khoa_tac_vu"
    SET "lockedUntil" = NULL,
        "lockedBy" = NULL,
        "updatedAt" = (NOW() AT TIME ZONE 'UTC')
    WHERE "name" = ${SCHEDULER_LOCK_NAME}
      AND "lockedBy" = ${INSTANCE_ID}
  `;
}

/** Đầu ngày theo múi giờ cấu hình (không phụ thuộc múi giờ của máy chủ). */
function startOfLocalDay(date) {
  const wall = toLocalWall(date);
  return fromLocalWall(
    new Date(Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate())),
  );
}

/** 1. Xử lý các Reminder đến hạn -> tạo Notification & đánh dấu đã gửi. */
async function processDueReminders(now) {
  const due = await prisma.reminder.findMany({
    where: { isSent: false, scheduledAt: { lte: now } },
    include: {
      event: { select: { id: true, title: true, startAt: true, deletedAt: true, trangThai: true } },
      recurringBill: { select: { id: true, name: true, amount: true, nextDueDate: true, deletedAt: true, isActive: true } },
      debt: { select: { id: true, counterparty: true, totalAmount: true, paidAmount: true, dueDate: true, deletedAt: true, status: true } },
    },
  });

  let processed = 0;
  for (const r of due) {
    let type = 'REMINDER';
    let title = 'Nhắc nhở';
    let content = 'Bạn có một nhắc nhở sắp tới.';
    let refId = null;
    let refModel = null;
    let validRef = false;

    if (
      r.event &&
      !r.event.deletedAt &&
      r.event.trangThai !== 'CANCELLED' &&
      r.event.trangThai !== 'COMPLETED'
    ) {
      title = `Sắp diễn ra: ${r.event.title}`;
      content = `Sự kiện "${r.event.title}" sẽ bắt đầu lúc ${r.event.startAt.toISOString()}.`;
      refId = r.event.id;
      refModel = 'Event';
      validRef = true;
    } else if (r.recurringBill && !r.recurringBill.deletedAt && r.recurringBill.isActive) {
      type = 'BILL';
      title = `Nhắc hóa đơn: ${r.recurringBill.name}`;
      content = `Hóa đơn "${r.recurringBill.name}" (${r.recurringBill.amount}) sắp đến hạn thanh toán.`;
      refId = r.recurringBill.id;
      refModel = 'RecurringBill';
      validRef = true;
    } else if (r.debt && !r.debt.deletedAt && r.debt.status !== 'SETTLED') {
      type = 'DEBT';
      const remaining = r.debt.totalAmount - r.debt.paidAmount;
      title = `Nhắc hạn trả nợ: ${r.debt.counterparty}`;
      content = `Khoản nợ với ${r.debt.counterparty} còn lại ${remaining} sắp đến hạn.`;
      refId = r.debt.id;
      refModel = 'Debt';
      validRef = true;
    }

    // Nhắc nhở trỏ tới dữ liệu đã bị hủy/xóa/tất toán thì bỏ qua, không sinh thông báo rác.
    const hasRef = Boolean(r.eventId || r.recurringBillId || r.debtId);
    if (hasRef && !validRef) {
      await prisma.reminder.updateMany({
        where: { id: r.id, isSent: false },
        data: { isSent: true },
      });
      continue;
    }

    // "Giành" nhắc nhở bằng updateMany có điều kiện isSent=false để hai lượt chạy
    // chồng nhau không tạo trùng thông báo.
    const created = await prisma.$transaction(async (tx) => {
      const claim = await tx.reminder.updateMany({
        where: { id: r.id, isSent: false },
        data: { isSent: true },
      });
      if (claim.count === 0) return false;

      await tx.notification.create({
        data: { userId: r.userId, type, title, content, refId, refModel },
      });
      return true;
    });
    if (created) processed++;
  }
  return processed;
}

/** 2. Xử lý hóa đơn định kỳ đến hạn (autoPay tự trừ tiền ví hoặc sinh thông báo). */
async function processDueBills(now) {
  const bills = await prisma.recurringBill.findMany({
    where: { isActive: true, deletedAt: null, nextDueDate: { lte: now } },
    include: { account: { select: { id: true, isActive: true, deletedAt: true } } },
  });

  let processed = 0;
  const startOfDay = startOfLocalDay(now);

  for (const bill of bills) {
    // Mốc tính kỳ kế tiếp là nextDueDate (không phải "now") để lịch không bị trôi khi job chạy trễ.
    const nextDueDate = computeNextDueDate(
      bill.rrule,
      bill.nextDueDate,
      bill.startDate ?? bill.nextDueDate,
    );

    if (bill.autoPay && bill.account?.isActive && !bill.account.deletedAt) {
      await prisma.$transaction(async (tx) => {
        await tx.transaction.create({
          data: {
            userId: bill.userId,
            accountId: bill.accountId,
            categoryId: bill.categoryId,
            type: 'EXPENSE',
            amount: bill.amount,
            note: `Tự động thanh toán: ${bill.name}`,
            occurredAt: now,
            recurringBillId: bill.id,
          },
        });
        await tx.recurringBill.update({
          where: { id: bill.id },
          data: nextDueDate ? { nextDueDate } : { isActive: false },
        });
        await tx.notification.create({
          data: {
            userId: bill.userId,
            type: 'BILL',
            title: `Đã tự động thanh toán: ${bill.name}`,
            content: `Hóa đơn "${bill.name}" (${bill.amount}) đã được trừ tiền tự động.`,
            refId: bill.id,
            refModel: 'RecurringBill',
          },
        });

        // Dời nhắc nhở sang kỳ mới (hoặc đánh dấu đã gửi nếu chuỗi lặp kết thúc),
        // nếu không lần sau scheduler sẽ bắn nhắc theo ngày cũ rồi im lặng mãi.
        const reminders = await tx.reminder.findMany({ where: { recurringBillId: bill.id } });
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
      });
      processed++;
      continue;
    }

    // Nếu không autoPay -> tạo thông báo nhắc thanh toán (tối đa 1 lần/ngày cho mỗi bill)
    const alreadyNotified = await prisma.notification.findFirst({
      where: {
        userId: bill.userId,
        type: 'BILL',
        refId: bill.id,
        createdAt: { gte: startOfDay },
      },
    });
    if (!alreadyNotified) {
      await prisma.notification.create({
        data: {
          userId: bill.userId,
          type: 'BILL',
          title: `Hóa đơn đến hạn: ${bill.name}`,
          content: `Hóa đơn "${bill.name}" (${bill.amount}) đã đến hạn thanh toán.`,
          refId: bill.id,
          refModel: 'RecurringBill',
        },
      });
      processed++;
    }

    // Chuỗi lặp đã kết thúc mà chưa thanh toán -> ngừng nhắc lại mãi.
    if (!nextDueDate) {
      await prisma.recurringBill.update({ where: { id: bill.id }, data: { isActive: false } });
    }
  }
  return processed;
}

/** 3. Nhắc các khoản nợ sắp đến hạn trong 24h tới hoặc đã quá hạn. */
async function processDueDebts(now) {
  const tomorrow = new Date(now.getTime() + 86_400_000);
  const startOfDay = startOfLocalDay(now);

  const debts = await prisma.debt.findMany({
    where: {
      deletedAt: null,
      status: { not: 'SETTLED' },
      dueDate: { lte: tomorrow },
    },
  });

  let processed = 0;
  for (const debt of debts) {
    const alreadyNotified = await prisma.notification.findFirst({
      where: {
        userId: debt.userId,
        type: 'DEBT',
        refId: debt.id,
        createdAt: { gte: startOfDay },
      },
    });
    if (alreadyNotified) continue;

    const remaining = debt.totalAmount - debt.paidAmount;
    const isOverdue = debt.dueDate < startOfDay;
    const actionText = debt.type === 'BORROW' ? 'trả nợ cho' : 'thu nợ từ';

    await prisma.notification.create({
      data: {
        userId: debt.userId,
        type: 'DEBT',
        title: isOverdue
          ? `Quá hạn ${actionText} ${debt.counterparty}`
          : `Sắp đến hạn ${actionText} ${debt.counterparty}`,
        content: `Khoản nợ ${actionText} ${debt.counterparty} còn lại ${remaining}.`,
        refId: debt.id,
        refModel: 'Debt',
      },
    });
    processed++;
  }
  return processed;
}

/** 4. Tự động gia hạn ngân sách có autoRenew = true cho tháng hiện tại nếu chưa có. */
async function processBudgetAutoRenew(now) {
  const currentMonth = toMonthString(now);
  const [y, m] = currentMonth.split('-').map(Number);
  const prevY = m === 1 ? y - 1 : y;
  const prevM = m === 1 ? 12 : m - 1;
  const prevMonth = `${prevY}-${String(prevM).padStart(2, '0')}`;

  const renewable = await prisma.budget.findMany({
    // Chỉ ngân sách tháng mới gia hạn sang tháng kế tiếp (xem ngan-sach.service.js).
    where: { month: prevMonth, autoRenew: true, deletedAt: null, period: 'MONTHLY' },
  });

  let created = 0;
  for (const b of renewable) {
    const exists = await prisma.budget.findUnique({
      where: {
        userId_categoryId_month: { userId: b.userId, categoryId: b.categoryId, month: currentMonth },
      },
    });
    if (!exists) {
      await prisma.budget.create({
        data: {
          userId: b.userId,
          categoryId: b.categoryId,
          name: b.name,
          month: currentMonth,
          period: b.period,
          limitAmount: b.limitAmount,
          alertThreshold: b.alertThreshold,
          autoAlert: b.autoAlert,
          autoRenew: true,
        },
      });
      created++;
    } else if (exists.deletedAt) {
      // Ngân sách cùng danh mục/tháng đã bị xóa mềm -> khôi phục thay vì bỏ qua
      await prisma.budget.update({
        where: { id: exists.id },
        data: {
          name: b.name,
          period: b.period,
          limitAmount: b.limitAmount,
          alertThreshold: b.alertThreshold,
          autoAlert: b.autoAlert,
          autoRenew: true,
          deletedAt: null,
        },
      });
      created++;
    }
  }
  return created;
}

/** 5. Dọn kết quả thao tác đồng bộ cũ để bảng không phình vô hạn. */
async function cleanupSyncMutations(now) {
  const cutoff = new Date(now.getTime() - 30 * 86_400_000);
  const { count } = await prisma.syncMutation.deleteMany({
    where: { createdAt: { lt: cutoff } },
  });
  return count;
}

/** Chạy toàn bộ tác vụ tự động của hệ thống. */
async function executeSystemJobs(now) {
  // Hóa đơn chạy trước để việc dời nhắc nhở của kỳ mới kịp có hiệu lực
  // trước khi lượt xử lý nhắc nhở trong cùng tick đọc dữ liệu.
  const bills = await processDueBills(now);
  const [reminders, debts, budgetsRenewed, syncMutationsCleaned] = await Promise.all([
    processDueReminders(now),
    processDueDebts(now),
    processBudgetAutoRenew(now),
    cleanupSyncMutations(now),
  ]);
  return { ranAt: now, reminders, bills, debts, budgetsRenewed, syncMutationsCleaned };
}

// Chỉ cho một lượt chạy tại một thời điểm trong mỗi process: tránh scheduler nền
// và endpoint /admin/scheduler/run chạy chồng nhau. Khóa trong DB xử lý trường
// hợp nhiều instance API cùng chạy.
let currentRun = null;

async function executeSystemJobsWithLock(now) {
  const acquired = await acquireSchedulerLock();
  if (!acquired) {
    return { skipped: true, reason: 'SCHEDULER_LOCKED', ranAt: now };
  }

  // Tác vụ bình thường rất ngắn; heartbeat chỉ để an toàn nếu DB chậm bất thường.
  const ttlMs = config.schedulerLockTtlSeconds * 1000;
  const heartbeat = setInterval(
    () => {
      renewSchedulerLock().catch(() => {
        // Mất kết nối DB: cứ để khóa hết hạn, lượt chạy hiện tại vẫn hoàn tất.
      });
    },
    Math.max(10_000, Math.floor(ttlMs / 3)),
  );
  heartbeat.unref?.();

  try {
    return await executeSystemJobs(now);
  } finally {
    clearInterval(heartbeat);
    try {
      await releaseSchedulerLock();
    } catch {
      // Không nhả được khóa cũng không sao: khóa sẽ tự hết hạn theo TTL.
    }
  }
}

export function runSystemJobs(now = new Date()) {
  if (currentRun) return currentRun;
  currentRun = executeSystemJobsWithLock(now).finally(() => {
    currentRun = null;
  });
  return currentRun;
}

/** Ghi log lỗi scheduler an toàn: lỗi log không được làm chết tiến trình. */
function logSchedulerError(logger, err) {
  try {
    logger?.error(
      {
        err: {
          name: err?.name,
          code: err?.code,
          message: err?.message ?? String(err),
          stack: err?.stack,
        },
      },
      'Lỗi trong tác vụ tự động',
    );
  } catch {
    // Bỏ qua: không để lỗi log biến thành unhandled rejection.
  }
}

/** Khởi chạy bộ lập lịch nền định kỳ (mặc định mỗi 60 giây). */
export function startScheduler(logger, intervalMs = 60_000) {
  // Không truyền thẳng hàm async vào setTimeout/setInterval: promise trả về không
  // được await, nếu reject sẽ thành unhandledRejection và có thể kill process.
  const tick = () => {
    try {
      runSystemJobs()
        .then((res) => {
          if (res.reminders || res.bills || res.debts || res.budgetsRenewed) {
            try {
              logger?.info({ scheduler: res }, 'Hệ thống tự động đã xử lý thông báo/gia hạn');
            } catch {
              // Bỏ qua lỗi log.
            }
          }
        })
        .catch((err) => logSchedulerError(logger, err));
    } catch (err) {
      // Phòng trường hợp runSystemJobs ném lỗi đồng bộ trước khi trả Promise.
      logSchedulerError(logger, err);
    }
  };

  // Chạy nhẹ sau khi server lên 5 giây, sau đó lặp theo chu kỳ
  const initialTimeout = setTimeout(tick, 5_000);
  initialTimeout.unref?.();

  const timer = setInterval(tick, intervalMs);
  timer.unref?.();

  return () => {
    clearTimeout(initialTimeout);
    clearInterval(timer);
  };
}
