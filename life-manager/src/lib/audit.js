import { prisma } from '../db.js';

/**
 * Ghi nhật ký hoạt động của người dùng / admin vào bảng nhat_ky_hoat_dong.
 * Không ném lỗi để không làm gián đoạn luồng chính nếu log gặp sự cố.
 */
export async function logActivity({
  userId = null,
  action,
  targetModel = null,
  targetId = null,
  detail = null,
  ipAddress = null,
}) {
  try {
    await prisma.activityLog.create({
      data: {
        userId,
        action,
        targetModel,
        targetId: targetId ? String(targetId) : null,
        detail,
        ipAddress,
      },
    });
  } catch {
    // Bỏ qua lỗi ghi log
  }
}
