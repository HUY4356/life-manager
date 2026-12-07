# syntax=docker/dockerfile:1

# ─── Build: cài dependency + sinh Prisma Client ───────────────────────────────
FROM node:22-alpine AS build
WORKDIR /app

# Prisma cần OpenSSL trong image Alpine.
RUN apk add --no-cache openssl

COPY package.json package-lock.json ./
RUN npm ci

COPY prisma ./prisma
RUN npx prisma generate

# ─── Runtime ──────────────────────────────────────────────────────────────────
FROM node:22-alpine AS runtime
WORKDIR /app

RUN apk add --no-cache openssl

ENV NODE_ENV=production
ENV PORT=3000
ENV HOST=0.0.0.0

COPY --from=build /app/package.json /app/package-lock.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/prisma ./prisma
COPY src ./src

EXPOSE 3000

# Readiness kiểm tra luôn kết nối PostgreSQL, không chỉ tiến trình còn sống.
# Dùng đúng cổng mà nền tảng cấp qua PORT (Render inject PORT=10000) thay vì hard-code 3000.
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD node -e "const p=process.env.PORT||3000; fetch('http://127.0.0.1:'+p+'/health/ready').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

USER node

# Chạy migration trước khi khởi động API để Render/Docker thuần cũng có schema.
# `migrate deploy` idempotent và an toàn khi nhiều instance khởi động cùng lúc.
CMD ["sh", "-c", "npx prisma migrate deploy && node src/server.js"]
