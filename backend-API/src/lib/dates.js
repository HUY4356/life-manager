import { config } from '../config.js';

const MINUTE = 60_000;
const DAY_MS = 86_400_000;

/** Đổi thời điểm thật sang "giờ địa phương giả làm UTC" (dùng cho rrule / tính lịch) và ngược lại. */
export const toLocalWall = (date) => new Date(date.getTime() + config.tzOffsetMinutes * MINUTE);
export const fromLocalWall = (date) => new Date(date.getTime() - config.tzOffsetMinutes * MINUTE);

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

/** Trả về khoảng [start, end) theo UTC của ngày chứa `dateInput` (giờ địa phương). */
export function dayRange(dateInput = new Date()) {
  const wall = toLocalWall(new Date(dateInput));
  const start = fromLocalWall(
    new Date(Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate())),
  );
  return { start, end: new Date(start.getTime() + DAY_MS) };
}

/** Chuyển Date UTC sang chuỗi "YYYY-MM" theo múi giờ địa phương. */
export function toMonthString(date = new Date()) {
  const wall = toLocalWall(new Date(date));
  const y = wall.getUTCFullYear();
  const m = String(wall.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

/** Tính tháng kế tiếp của "YYYY-MM". */
export function nextMonthString(month) {
  const [y, m] = month.split('-').map(Number);
  const nextY = m === 12 ? y + 1 : y;
  const nextM = m === 12 ? 1 : m + 1;
  return `${nextY}-${String(nextM).padStart(2, '0')}`;
}

/** Khoảng [start, end) cho chế độ xem lịch theo ngày / tuần / tháng (giờ địa phương). */
export function viewRange(view, dateInput = new Date()) {
  const wall = toLocalWall(new Date(dateInput));
  const y = wall.getUTCFullYear();
  const m = wall.getUTCMonth();
  const d = wall.getUTCDate();

  if (view === 'day') {
    const start = fromLocalWall(new Date(Date.UTC(y, m, d)));
    return { start, end: new Date(start.getTime() + DAY_MS) };
  }

  if (view === 'week') {
    // Tuần bắt đầu từ thứ Hai (getUTCDay: CN=0 -> lùi 6, T2=1 -> lùi 0)
    const dayOfWeek = wall.getUTCDay();
    const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    const start = fromLocalWall(new Date(Date.UTC(y, m, d - diffToMonday)));
    return { start, end: new Date(start.getTime() + 7 * DAY_MS) };
  }

  // Mặc định: month
  const start = fromLocalWall(new Date(Date.UTC(y, m, 1)));
  const end = fromLocalWall(new Date(Date.UTC(y, m + 1, 1)));
  return { start, end };
}
