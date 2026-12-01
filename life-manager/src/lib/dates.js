import { config } from '../config.js';

const MINUTE = 60_000;

/**
 * Trả về khoảng [start, end) theo UTC của một tháng "YYYY-MM",
 * tính theo múi giờ cấu hình (mặc định UTC+7).
 */
export function monthRange(month) {
  const [y, m] = month.split('-').map(Number);
  const offset = config.tzOffsetMinutes * MINUTE;
  const start = new Date(Date.UTC(y, m - 1, 1) - offset);
  const end = new Date(Date.UTC(y, m, 1) - offset);
  return { start, end };
}

/** Đổi thời điểm thật sang "giờ địa phương giả làm UTC" (dùng cho rrule) và ngược lại. */
export const toLocalWall = (date) => new Date(date.getTime() + config.tzOffsetMinutes * MINUTE);
export const fromLocalWall = (date) => new Date(date.getTime() - config.tzOffsetMinutes * MINUTE);
