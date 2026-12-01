import 'dotenv/config';

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Thiếu biến môi trường ${name} (xem .env.example)`);
  return value;
}

const corsOrigin = process.env.CORS_ORIGIN ?? '*';

export const config = {
  port: Number(process.env.PORT ?? 3000),
  host: process.env.HOST ?? '0.0.0.0',
  jwtSecret: required('JWT_SECRET'),
  accessTtl: process.env.ACCESS_TOKEN_TTL ?? '15m',
  refreshTtlDays: Number(process.env.REFRESH_TOKEN_TTL_DAYS ?? 30),
  // '*' => cho phép mọi origin; ngược lại là danh sách cách nhau bằng dấu phẩy
  corsOrigin: corsOrigin === '*' ? true : corsOrigin.split(',').map((s) => s.trim()),
  tzOffsetMinutes: Number(process.env.TZ_OFFSET_MINUTES ?? 420),
};
