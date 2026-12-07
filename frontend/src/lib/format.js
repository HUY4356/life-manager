/** Định dạng tiền VND (số nguyên) -> "45.000 ₫" */
export function formatVND(amount) {
  if (amount == null) return '0 ₫';
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  return `${sign}${abs.toLocaleString('vi-VN')} ₫`;
}

/** Định dạng số tiền thu/chi (có dấu + / -) */
export function formatSignedVND(amount) {
  if (amount == null) return '0 ₫';
  const sign = amount > 0 ? '+' : amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  return `${sign}${abs.toLocaleString('vi-VN')} ₫`;
}

/** Định dạng ngày tháng ngắn: "07/12/2026" */
export function formatDateShort(date) {
  if (!date) return '-';
  return new Date(date).toLocaleDateString('vi-VN');
}

/** Định dạng ngày giờ: "07/12/2026 08:30" */
export function formatDateTime(date) {
  if (!date) return '-';
  return new Date(date).toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Chuẩn hoá ngày YYYY-MM-DD từ ISO string */
export function toDateString(date) {
  if (!date) return '';
  return new Date(date).toISOString().slice(0, 10);
}

/** Lấy tháng YYYY-MM từ ngày */
export function toMonthString(date = new Date()) {
  const d = new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}