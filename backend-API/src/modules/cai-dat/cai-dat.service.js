import { Prisma } from '@prisma/client';
import { prisma } from '../../db.js';
import { AppError } from '../../errors.js';

/**
 * Lấy cài đặt của người dùng, tạo mặc định ở lần đọc đầu tiên.
 * Dùng upsert để hai request đồng thời không tạo trùng (userId là unique).
 */
export async function getOrCreate(userId) {
  const existing = await prisma.userSetting.findUnique({ where: { userId } });
  if (existing) return existing;

  return prisma.userSetting.upsert({
    where: { userId },
    create: { userId },
    update: {},
  });
}

/** Cập nhật một phần cài đặt. Chỉ nhận các trường đã được Zod kiểm tra. */
export async function update(userId, input) {
  if (input.defaultAccountId) {
    const account = await prisma.account.findFirst({
      where: { id: input.defaultAccountId, userId, deletedAt: null },
      select: { id: true },
    });
    if (!account) {
      throw new AppError(
        400,
        'Ví mặc định không tồn tại hoặc đã bị xóa',
        'INVALID_DEFAULT_ACCOUNT',
      );
    }
  }

  // Với cột Json?, Prisma phân biệt JSON null và NULL trong DB nên không nhận
  // giá trị `null` thông thường. `extra: null` từ client được hiểu là xóa cài đặt mở rộng.
  const data = { ...input };
  if (data.extra === null) data.extra = Prisma.DbNull;

  return prisma.userSetting.upsert({
    where: { userId },
    create: { userId, ...data },
    update: data,
  });
}
