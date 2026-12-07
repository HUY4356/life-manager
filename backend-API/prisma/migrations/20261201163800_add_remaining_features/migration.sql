-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('USER', 'ADMIN');

-- CreateEnum
CREATE TYPE "BudgetPeriod" AS ENUM ('WEEKLY', 'MONTHLY', 'YEARLY', 'CUSTOM');

-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'BUDGET';

-- DropForeignKey
ALTER TABLE "nhac_nho" DROP CONSTRAINT "nhac_nho_recurringBillId_fkey";

-- AlterTable
ALTER TABLE "giao_dich" ADD COLUMN     "debtId" UUID,
ADD COLUMN     "eventId" UUID,
ADD COLUMN     "isInitialBalance" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "receiptImageUrl" TEXT,
ADD COLUMN     "savingsGoalId" UUID;

-- AlterTable
ALTER TABLE "hoa_don_dinh_ky" ADD COLUMN     "accountId" UUID;

-- AlterTable
ALTER TABLE "lich_lap_lai" ADD COLUMN     "ngayTrongTuan" TEXT;

-- AlterTable
ALTER TABLE "ngan_sach" ADD COLUMN     "alertThreshold" INTEGER NOT NULL DEFAULT 80,
ADD COLUMN     "autoAlert" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "autoRenew" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "endDate" DATE,
ADD COLUMN     "name" TEXT,
ADD COLUMN     "period" "BudgetPeriod" NOT NULL DEFAULT 'MONTHLY',
ADD COLUMN     "startDate" DATE;

-- AlterTable
ALTER TABLE "nguoi_dung" ADD COLUMN     "isLocked" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "lastLoginAt" TIMESTAMP(3),
ADD COLUMN     "lockedReason" TEXT,
ADD COLUMN     "phone" TEXT,
ADD COLUMN     "role" "UserRole" NOT NULL DEFAULT 'USER',
ADD COLUMN     "username" TEXT;

-- AlterTable
ALTER TABLE "nhac_nho" ADD COLUMN     "debtId" UUID;

-- AlterTable
ALTER TABLE "thanh_toan_no" ADD COLUMN     "accountId" UUID,
ADD COLUMN     "transactionId" UUID;

-- AlterTable
ALTER TABLE "vi_tien" ADD COLUMN     "isActive" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "isHidden" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "dat_lai_mat_khau" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dat_lai_mat_khau_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "danh_muc_chuan" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "type" "TransactionType" NOT NULL,
    "icon" TEXT,
    "color" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "danh_muc_chuan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bieu_tuong" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT,
    "url" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bieu_tuong_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "don_vi_tien_te" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "exchangeRate" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "don_vi_tien_te_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "nhat_ky_hoat_dong" (
    "id" UUID NOT NULL,
    "userId" UUID,
    "action" TEXT NOT NULL,
    "targetModel" TEXT,
    "targetId" TEXT,
    "detail" TEXT,
    "ipAddress" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "nhat_ky_hoat_dong_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "dat_lai_mat_khau_tokenHash_key" ON "dat_lai_mat_khau"("tokenHash");

-- CreateIndex
CREATE INDEX "dat_lai_mat_khau_userId_idx" ON "dat_lai_mat_khau"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "danh_muc_chuan_name_type_key" ON "danh_muc_chuan"("name", "type");

-- CreateIndex
CREATE UNIQUE INDEX "bieu_tuong_code_key" ON "bieu_tuong"("code");

-- CreateIndex
CREATE UNIQUE INDEX "don_vi_tien_te_code_key" ON "don_vi_tien_te"("code");

-- CreateIndex
CREATE INDEX "nhat_ky_hoat_dong_userId_createdAt_idx" ON "nhat_ky_hoat_dong"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "nhat_ky_hoat_dong_action_createdAt_idx" ON "nhat_ky_hoat_dong"("action", "createdAt");

-- CreateIndex
CREATE INDEX "danh_muc_userId_parentId_idx" ON "danh_muc"("userId", "parentId");

-- CreateIndex
CREATE INDEX "giao_dich_userId_eventId_idx" ON "giao_dich"("userId", "eventId");

-- CreateIndex
CREATE INDEX "giao_dich_userId_debtId_idx" ON "giao_dich"("userId", "debtId");

-- CreateIndex
CREATE INDEX "giao_dich_userId_savingsGoalId_idx" ON "giao_dich"("userId", "savingsGoalId");

-- CreateIndex
CREATE UNIQUE INDEX "nguoi_dung_username_key" ON "nguoi_dung"("username");

-- CreateIndex
CREATE UNIQUE INDEX "thanh_toan_no_transactionId_key" ON "thanh_toan_no"("transactionId");

-- AddForeignKey
ALTER TABLE "dat_lai_mat_khau" ADD CONSTRAINT "dat_lai_mat_khau_userId_fkey" FOREIGN KEY ("userId") REFERENCES "nguoi_dung"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "giao_dich" ADD CONSTRAINT "giao_dich_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "su_kien"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "giao_dich" ADD CONSTRAINT "giao_dich_debtId_fkey" FOREIGN KEY ("debtId") REFERENCES "so_no"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "giao_dich" ADD CONSTRAINT "giao_dich_savingsGoalId_fkey" FOREIGN KEY ("savingsGoalId") REFERENCES "muc_tieu_tiet_kiem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hoa_don_dinh_ky" ADD CONSTRAINT "hoa_don_dinh_ky_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "vi_tien"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "thanh_toan_no" ADD CONSTRAINT "thanh_toan_no_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "giao_dich"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nhac_nho" ADD CONSTRAINT "nhac_nho_recurringBillId_fkey" FOREIGN KEY ("recurringBillId") REFERENCES "hoa_don_dinh_ky"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nhac_nho" ADD CONSTRAINT "nhac_nho_debtId_fkey" FOREIGN KEY ("debtId") REFERENCES "so_no"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nhat_ky_hoat_dong" ADD CONSTRAINT "nhat_ky_hoat_dong_userId_fkey" FOREIGN KEY ("userId") REFERENCES "nguoi_dung"("id") ON DELETE SET NULL ON UPDATE CASCADE;
