import { z } from 'zod';

/** Kiểm tra IANA time zone bằng Intl (không cần thêm thư viện). */
export function isValidTimeZone(value) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const currencyCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, 'Mã tiền tệ phải gồm 3 chữ cái (ví dụ VND)');

/**
 * PATCH /settings — tất cả trường đều tùy chọn, nhưng phải có ít nhất một trường.
 * Dùng .partial() thay vì khai báo .optional() từng trường để tránh sót.
 */
export const updateSettingsSchema = z
  .object({
    language:         z.enum(['vi', 'en']),
    currency:         currencyCode,
    timeZone:         z.string().trim().min(1).max(64).refine(isValidTimeZone, 'Múi giờ không hợp lệ'),
    weekStart:        z.number().int().min(0).max(6),
    theme:            z.enum(['system', 'light', 'dark']),
    defaultAccountId: z.string().uuid('ID ví phải là UUID hợp lệ').nullable(),
    notifyPush:       z.boolean(),
    notifyEmail:      z.boolean(),
    notifyBill:       z.boolean(),
    notifyBudget:     z.boolean(),
    notifyDebt:       z.boolean(),
    monthlyStartDay:  z.number().int().min(1).max(28),
    extra:            z.record(z.string(), z.any()).nullable(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Cần ít nhất một trường để cập nhật',
  });
