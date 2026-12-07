-- Đồng bộ offline: bổ sung mốc cập nhật/xóa mềm cho các bảng còn thiếu,
-- thêm index theo (userId, updatedAt) để pull gia tăng nhanh, và bảng lưu
-- kết quả thao tác client gửi qua /sync/push.

-- AlterTable
ALTER TABLE "thanh_toan_no" ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "deletedAt" TIMESTAMP(3);

-- Bỏ default sau khi đã điền cho bản ghi cũ; Prisma @updatedAt tự ghi khi update.
ALTER TABLE "thanh_toan_no" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- AlterTable
ALTER TABLE "lich_lap_lai" ADD COLUMN     "deletedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "dong_bo_thao_tac" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "deviceId" TEXT NOT NULL,
    "clientMutationId" TEXT NOT NULL,
    "statusCode" INTEGER NOT NULL,
    "responseText" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dong_bo_thao_tac_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "vi_tien_userId_updatedAt_idx" ON "vi_tien"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "danh_muc_userId_updatedAt_idx" ON "danh_muc"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "chuyen_khoan_userId_updatedAt_idx" ON "chuyen_khoan"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "ngan_sach_userId_updatedAt_idx" ON "ngan_sach"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "muc_tieu_tiet_kiem_userId_updatedAt_idx" ON "muc_tieu_tiet_kiem"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "hoa_don_dinh_ky_userId_updatedAt_idx" ON "hoa_don_dinh_ky"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "so_no_userId_updatedAt_idx" ON "so_no"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "nhom_su_kien_userId_updatedAt_idx" ON "nhom_su_kien"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "lich_lap_lai_userId_deletedAt_idx" ON "lich_lap_lai"("userId", "deletedAt");

-- CreateIndex
CREATE INDEX "lich_lap_lai_userId_updatedAt_idx" ON "lich_lap_lai"("userId", "updatedAt");

-- CreateIndex
DROP INDEX "thanh_toan_no_debtId_idx";

-- CreateIndex
CREATE INDEX "thanh_toan_no_debtId_deletedAt_idx" ON "thanh_toan_no"("debtId", "deletedAt");

-- CreateIndex
CREATE INDEX "thanh_toan_no_debtId_updatedAt_idx" ON "thanh_toan_no"("debtId", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "dong_bo_thao_tac_userId_deviceId_clientMutationId_key" ON "dong_bo_thao_tac"("userId", "deviceId", "clientMutationId");

-- CreateIndex
CREATE INDEX "dong_bo_thao_tac_userId_createdAt_idx" ON "dong_bo_thao_tac"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "dong_bo_thao_tac" ADD CONSTRAINT "dong_bo_thao_tac_userId_fkey" FOREIGN KEY ("userId") REFERENCES "nguoi_dung"("id") ON DELETE CASCADE ON UPDATE CASCADE;
