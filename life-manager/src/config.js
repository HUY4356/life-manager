import 'dotenv/config';

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Thiếu biến môi trường ${name} (xem .env.example)`);
  return value;
}

const corsOrigin = process.env.CORS_ORIGIN ?? '*';

/**
 * Cấu hình tin cậy proxy cho Fastify.
 * - false/0: không tin X-Forwarded-* (mặc định, an toàn khi chạy trực tiếp)
 * - true: tin mọi proxy (chỉ dùng khi API nằm sau proxy nội bộ tin cậy)
 * - số nguyên: số hop proxy tin cậy (khuyến nghị 1 khi dùng Nginx/Caddy)
 * - chuỗi: 'loopback', '10.0.0.0/8', ... theo cú pháp proxy-addr
 */
function parseTrustProxy(value) {
  if (value === undefined || value === null || value === '') return false;
  const normalized = String(value).trim().toLowerCase();
  if (['false', '0', 'no', 'off'].includes(normalized)) return false;
  if (['true', 'yes', 'on'].includes(normalized)) return true;
  const hops = Number(value);
  if (Number.isInteger(hops) && hops >= 0) return hops;
  return String(value).trim();
}

export const config = {
  port: Number(process.env.PORT ?? 3000),
  host: process.env.HOST ?? '0.0.0.0',
  jwtSecret: required('JWT_SECRET'),
  accessTtl: process.env.ACCESS_TOKEN_TTL ?? '15m',
  refreshTtlDays: Number(process.env.REFRESH_TOKEN_TTL_DAYS ?? 30),
  // '*' => cho phép mọi origin; ngược lại là danh sách cách nhau bằng dấu phẩy
  corsOrigin: corsOrigin === '*' ? true : corsOrigin.split(',').map((s) => s.trim()),
  tzOffsetMinutes: Number(process.env.TZ_OFFSET_MINUTES ?? 420),
  trustProxy: parseTrustProxy(process.env.TRUST_PROXY),
  // Khóa scheduler tự hết hạn sau khoảng này nếu instance giữ khóa bị chết.
  schedulerLockTtlSeconds: Math.max(
    30,
    Number(process.env.SCHEDULER_LOCK_TTL_SECONDS ?? 300) || 300,
  ),
};
