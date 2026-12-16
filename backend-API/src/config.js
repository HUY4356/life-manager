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
  nodeEnv: (process.env.NODE_ENV ?? 'development').toLowerCase(),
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
  // Giới hạn request toàn cục mỗi IP mỗi phút (auth có giới hạn riêng thấp hơn).
  rateLimitMax: Math.max(30, Number(process.env.RATE_LIMIT_MAX ?? 300) || 300),
  // Bật Swagger UI + /openapi.json. Tắt bằng API_DOCS_ENABLED=false.
  apiDocsEnabled: (process.env.API_DOCS_ENABLED ?? 'true').toLowerCase() !== 'false',
  // URL công khai của frontend, dùng để tạo link đặt lại mật khẩu.
  appPublicUrl: (process.env.APP_PUBLIC_URL ?? 'http://localhost:5173').replace(/\/+$/, ''),
  // Gửi email đặt lại mật khẩu qua Resend (https://resend.com).
  resendApiKey: process.env.RESEND_API_KEY ?? '',
  emailFrom: process.env.EMAIL_FROM ?? 'Life Manager <onboarding@resend.dev>',
  // Kích thước tối đa cho một ảnh tải lên (byte). Mặc định 10MB (trần cứng 10MB).
  uploadMaxBytes: Math.min(
    10 * 1024 * 1024,
    Math.max(64 * 1024, Number(process.env.UPLOAD_MAX_BYTES ?? 10 * 1024 * 1024) || 10 * 1024 * 1024),
  ),
};
