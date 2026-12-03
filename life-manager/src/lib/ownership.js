import { prisma } from '../db.js';
import { AppError, notFound } from '../errors.js';

/** Đảm bảo tài khoản thuộc về user và chưa bị xóa (và còn hoạt động nếu yêu cầu). */
export async function assertAccount(userId, accountId, { requireActive = false } = {}) {
  const account = await prisma.account.findFirst({
    where: { id: accountId, userId, deletedAt: null },
  });
  if (!account) throw notFound('Ví tiền');
  if (requireActive && !account.isActive) {
    throw new AppError(400, 'Ví tiền đang bị khóa hoặc lưu trữ', 'ACCOUNT_LOCKED');
  }
  return account;
}

/** Đảm bảo danh mục thuộc về user, chưa bị xóa và (nếu có) đúng loại thu/chi. */
export async function assertCategory(userId, categoryId, expectedType) {
  const category = await prisma.category.findFirst({
    where: { id: categoryId, userId, deletedAt: null },
  });
  if (!category) throw notFound('Danh mục');
  if (expectedType && category.type !== expectedType) {
    throw new AppError(
      400,
      'Loại danh mục không khớp với loại giao dịch',
      'CATEGORY_TYPE_MISMATCH',
    );
  }
  return category;
}

/** Đảm bảo nhóm sự kiện thuộc về user và chưa bị xóa. */
export async function assertEventGroup(userId, groupId) {
  const group = await prisma.eventGroup.findFirst({
    where: { id: groupId, userId, deletedAt: null },
  });
  if (!group) throw notFound('Nhóm sự kiện');
  return group;
}

/** Đảm bảo sự kiện thuộc về user và chưa bị xóa. */
export async function assertEvent(userId, eventId) {
  const event = await prisma.event.findFirst({
    where: { id: eventId, userId, deletedAt: null },
  });
  if (!event) throw notFound('Sự kiện');
  return event;
}

/** Đảm bảo mục tiêu tiết kiệm thuộc về user và chưa bị xóa. */
export async function assertSavingsGoal(userId, goalId) {
  const goal = await prisma.savingsGoal.findFirst({
    where: { id: goalId, userId, deletedAt: null },
  });
  if (!goal) throw notFound('Mục tiêu tiết kiệm');
  return goal;
}

/** Đảm bảo hóa đơn định kỳ thuộc về user và chưa bị xóa. */
export async function assertRecurringBill(userId, billId) {
  const bill = await prisma.recurringBill.findFirst({
    where: { id: billId, userId, deletedAt: null },
  });
  if (!bill) throw notFound('Hóa đơn định kỳ');
  return bill;
}

/** Đảm bảo khoản nợ thuộc về user và chưa bị xóa. */
export async function assertDebt(userId, debtId) {
  const debt = await prisma.debt.findFirst({
    where: { id: debtId, userId, deletedAt: null },
  });
  if (!debt) throw notFound('Sổ nợ');
  return debt;
}

/**
 * Hỗ trợ tạo bản ghi idempotent: client tự sinh UUID, gửi lại cùng ID thì trả về
 * bản ghi đã có thay vì tạo trùng. Trả về null nếu ID chưa tồn tại.
 */
export async function findExistingById(model, userId, id) {
  if (!id) return null;
  const existing = await prisma[model].findUnique({ where: { id } });
  if (!existing) return null;
  if (existing.userId !== userId) {
    throw new AppError(409, 'ID đã được sử dụng', 'ID_CONFLICT');
  }
  // Bản ghi đã xóa mềm vẫn chiếm ID trong DB; không thể tạo lại cùng ID.
  if (existing.deletedAt) {
    throw new AppError(
      409,
      'ID đã thuộc về một bản ghi đã xóa, hãy dùng ID khác',
      'ID_CONFLICT',
    );
  }
  return existing;
}
