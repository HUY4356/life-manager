/**
 * src/lib/response.js
 * Các hàm format response chuẩn hoá trả về cho client.
 */

/** Response thành công với data. */
export const ok = (data) => ({ success: true, data });

/** Response thành công khi tạo mới (201). */
export const created = (data) => ({ success: true, data });

/** Response xóa thành công (204 — không có body). */
export const deleted = () => null;

/** Response thông báo đơn giản. */
export const message = (msg) => ({ success: true, message: msg });
