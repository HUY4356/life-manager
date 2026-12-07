const CURRENCY_SYMBOLS = {
  VND: '₫',
  USD: '$',
  EUR: '€',
  JPY: '¥',
  KRW: '₩',
};

/** Định dạng tiền VND (số nguyên) -> "45.000 ₫" */
export function formatVND(amount, currency = 'VND') {
  if (amount == null) return `0 ${CURRENCY_SYMBOLS[currency] ?? currency}`;
  const num = Number(amount);
  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);
  const symbol = CURRENCY_SYMBOLS[currency] ?? currency;
  return `${sign}${abs.toLocaleString('vi-VN')} ${symbol}`;
}

/** Định dạng số tiền thu/chi (có dấu + / -) */
export function formatSignedVND(amount, currency = 'VND') {
  if (amount == null) return `0 ${CURRENCY_SYMBOLS[currency] ?? currency}`;
  const num = Number(amount);
  const sign = num > 0 ? '+' : num < 0 ? '-' : '';
  const abs = Math.abs(num);
  const symbol = CURRENCY_SYMBOLS[currency] ?? currency;
  return `${sign}${abs.toLocaleString('vi-VN')} ${symbol}`;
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

/** Chuẩn hoá ngày YYYY-MM-DD (theo giờ địa phương) */
export function toDateString(date = new Date()) {
  if (!date) return '';
  const d = new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Chuẩn hoá datetime-local input: "YYYY-MM-DDTHH:mm" */
export function toDateTimeLocalString(date = new Date()) {
  if (!date) return '';
  const d = new Date(date);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${toDateString(d)}T${hh}:${mm}`;
}

/** Lấy tháng YYYY-MM từ ngày */
export function toMonthString(date = new Date()) {
  const d = new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

/** Định dạng thời lượng phút -> "1h 30p" */
export function formatDuration(minutes) {
  if (!minutes) return '0 phút';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h && m) return `${h}g ${m}p`;
  if (h) return `${h} giờ`;
  return `${m} phút`;
}
