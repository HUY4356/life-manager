-- Cài đặt người dùng (giao diện, tiền tệ, múi giờ, bật/tắt thông báo)
-- và tệp ảnh tải lên (ảnh đại diện, ảnh hóa đơn).

-- CreateTable
CREATE TABLE "cai_dat_nguoi_dung" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "language" TEXT NOT NULL DEFAULT 'vi',
    "currency" TEXT NOT NULL DEFAULT 'VND',
    "timeZone" TEXT NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
    "weekStart" INTEGER NOT NULL DEFAULT 1,
    "theme" TEXT NOT NULL DEFAULT 'system',
    "defaultAccountId" UUID,
    "notifyPush" BOOLEAN NOT NULL DEFAULT true,
    "notifyEmail" BOOLEAN NOT NULL DEFAULT false,
    "notifyBill" BOOLEAN NOT NULL DEFAULT true,
    "notifyBudget" BOOLEAN NOT NULL DEFAULT true,
    "notifyDebt" BOOLEAN NOT NULL DEFAULT true,
    "monthlyStartDay" INTEGER NOT NULL DEFAULT 1,
    "extra" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cai_dat_nguoi_dung_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tep_tin" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'other',
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tep_tin_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "cai_dat_nguoi_dung_userId_key" ON "cai_dat_nguoi_dung"("userId");

-- CreateIndex
CREATE INDEX "tep_tin_userId_createdAt_idx" ON "tep_tin"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "cai_dat_nguoi_dung" ADD CONSTRAINT "cai_dat_nguoi_dung_userId_fkey" FOREIGN KEY ("userId") REFERENCES "nguoi_dung"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tep_tin" ADD CONSTRAINT "tep_tin_userId_fkey" FOREIGN KEY ("userId") REFERENCES "nguoi_dung"("id") ON DELETE CASCADE ON UPDATE CASCADE;
