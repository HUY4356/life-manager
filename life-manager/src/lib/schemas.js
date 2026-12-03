/**
 * src/lib/schemas.js
 * Các Zod schema dùng chung cho toàn bộ modules.
 * Import thay vì định nghĩa lại trong từng file routes.
 */

import { z } from 'zod';

// ─── Params ───────────────────────────────────────────────────────────────────

/** Tham số :id trên URL — phải là UUID hợp lệ. */
export const idParams = z.object({
  id: z.string().uuid('ID phải là UUID hợp lệ'),
});

/** Hai tham số :id và :subId (vd /debts/:id/payments/:paymentId). */
export const idSubIdParams = z.object({
  id:    z.string().uuid('ID phải là UUID hợp lệ'),
  subId: z.string().uuid('Sub-ID phải là UUID hợp lệ'),
});

// ─── Phân trang ───────────────────────────────────────────────────────────────

/** Query phân trang chuẩn: page, limit. */
export const paginationQuery = z.object({
  page:  z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(20),
});

/** Áp dụng phân trang vào kết quả truy vấn Prisma. */
export function paginate(query) {
  return {
    skip: (query.page - 1) * query.limit,
    take: query.limit,
  };
}

/** Bọc danh sách kết quả kèm metadata phân trang. */
export function paginatedResult(items, total, query) {
  return {
    items,
    total,
    page:       query.page,
    limit:      query.limit,
    totalPages: Math.ceil(total / query.limit),
    hasNext:    query.page * query.limit < total,
  };
}

// ─── Khoảng thời gian ─────────────────────────────────────────────────────────

/** Query từ–đến ngày: from, to (coerce string → Date). */
export const dateRangeQuery = z.object({
  from: z.coerce.date(),
  to:   z.coerce.date(),
});

/** Query từ–đến ngày tùy chọn (optional). */
export const optionalDateRangeQuery = z.object({
  from: z.coerce.date().optional(),
  to:   z.coerce.date().optional(),
});

/** Tháng định dạng YYYY-MM. */
export const monthParam = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Tháng phải có dạng YYYY-MM');

/**
 * Boolean đọc từ query string.
 * Không dùng z.coerce.boolean() vì Boolean("false") === true khiến ?flag=false
 * lại bị hiểu thành true.
 */
export const booleanQuery = z.preprocess((value) => {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (['true', '1', 'yes'].includes(normalized)) return true;
    if (['false', '0', 'no'].includes(normalized)) return false;
  }
  return value;
}, z.boolean());

// ─── Trường chung ─────────────────────────────────────────────────────────────

/** UUID tùy chọn — dùng cho idempotent create (client tự sinh ID). */
export const optionalUuid = z.string().uuid('ID phải là UUID hợp lệ').optional();

/** Số tiền VND: số nguyên dương, không vượt MAX_SAFE_INTEGER. */
export const moneyAmount = z
  .number()
  .int('Số tiền phải là số nguyên')
  .positive('Số tiền phải lớn hơn 0')
  .max(Number.MAX_SAFE_INTEGER);

/** Màu hex hoặc tên màu CSS, tối đa 20 ký tự. */
export const colorField = z.string().trim().max(20).nullish();

/** Icon (emoji hoặc tên icon), tối đa 50 ký tự. */
export const iconField = z.string().trim().max(50).nullish();

/** Ghi chú ngắn, tối đa 500 ký tự. */
export const noteField = z.string().trim().max(500).nullish();
