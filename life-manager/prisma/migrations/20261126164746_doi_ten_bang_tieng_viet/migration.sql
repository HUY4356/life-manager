/*
  Warnings:

  - You are about to drop the `Account` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `Budget` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `Category` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `Debt` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `DebtPayment` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `Event` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `EventGroup` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `Notification` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `RecurrenceRule` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `RecurringBill` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `RefreshToken` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `Reminder` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `SavingsGoal` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `Transaction` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `Transfer` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `User` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "Account" DROP CONSTRAINT "Account_userId_fkey";

-- DropForeignKey
ALTER TABLE "Budget" DROP CONSTRAINT "Budget_categoryId_fkey";

-- DropForeignKey
ALTER TABLE "Budget" DROP CONSTRAINT "Budget_userId_fkey";

-- DropForeignKey
ALTER TABLE "Category" DROP CONSTRAINT "Category_parentId_fkey";

-- DropForeignKey
ALTER TABLE "Category" DROP CONSTRAINT "Category_userId_fkey";

-- DropForeignKey
ALTER TABLE "Debt" DROP CONSTRAINT "Debt_userId_fkey";

-- DropForeignKey
ALTER TABLE "DebtPayment" DROP CONSTRAINT "DebtPayment_debtId_fkey";

-- DropForeignKey
ALTER TABLE "Event" DROP CONSTRAINT "Event_groupId_fkey";

-- DropForeignKey
ALTER TABLE "Event" DROP CONSTRAINT "Event_recurrenceRuleId_fkey";

-- DropForeignKey
ALTER TABLE "Event" DROP CONSTRAINT "Event_userId_fkey";

-- DropForeignKey
ALTER TABLE "EventGroup" DROP CONSTRAINT "EventGroup_userId_fkey";

-- DropForeignKey
ALTER TABLE "Notification" DROP CONSTRAINT "Notification_userId_fkey";

-- DropForeignKey
ALTER TABLE "RecurrenceRule" DROP CONSTRAINT "RecurrenceRule_userId_fkey";

-- DropForeignKey
ALTER TABLE "RecurringBill" DROP CONSTRAINT "RecurringBill_categoryId_fkey";

-- DropForeignKey
ALTER TABLE "RecurringBill" DROP CONSTRAINT "RecurringBill_userId_fkey";

-- DropForeignKey
ALTER TABLE "RefreshToken" DROP CONSTRAINT "RefreshToken_userId_fkey";

-- DropForeignKey
ALTER TABLE "Reminder" DROP CONSTRAINT "Reminder_eventId_fkey";

-- DropForeignKey
ALTER TABLE "Reminder" DROP CONSTRAINT "Reminder_recurringBillId_fkey";

-- DropForeignKey
ALTER TABLE "Reminder" DROP CONSTRAINT "Reminder_userId_fkey";

-- DropForeignKey
ALTER TABLE "SavingsGoal" DROP CONSTRAINT "SavingsGoal_userId_fkey";

-- DropForeignKey
ALTER TABLE "Transaction" DROP CONSTRAINT "Transaction_accountId_fkey";

-- DropForeignKey
ALTER TABLE "Transaction" DROP CONSTRAINT "Transaction_categoryId_fkey";

-- DropForeignKey
ALTER TABLE "Transaction" DROP CONSTRAINT "Transaction_recurringBillId_fkey";

-- DropForeignKey
ALTER TABLE "Transaction" DROP CONSTRAINT "Transaction_userId_fkey";

-- DropForeignKey
ALTER TABLE "Transfer" DROP CONSTRAINT "Transfer_destId_fkey";

-- DropForeignKey
ALTER TABLE "Transfer" DROP CONSTRAINT "Transfer_sourceId_fkey";

-- DropTable
DROP TABLE "Account";

-- DropTable
DROP TABLE "Budget";

-- DropTable
DROP TABLE "Category";

-- DropTable
DROP TABLE "Debt";

-- DropTable
DROP TABLE "DebtPayment";

-- DropTable
DROP TABLE "Event";

-- DropTable
DROP TABLE "EventGroup";

-- DropTable
DROP TABLE "Notification";

-- DropTable
DROP TABLE "RecurrenceRule";

-- DropTable
DROP TABLE "RecurringBill";

-- DropTable
DROP TABLE "RefreshToken";

-- DropTable
DROP TABLE "Reminder";

-- DropTable
DROP TABLE "SavingsGoal";

-- DropTable
DROP TABLE "Transaction";

-- DropTable
DROP TABLE "Transfer";

-- DropTable
DROP TABLE "User";

-- CreateTable
CREATE TABLE "nguoi_dung" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "name" TEXT,
    "avatarUrl" TEXT,
    "birthDate" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "nguoi_dung_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_token" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_token_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vi_tien" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "type" "AccountType" NOT NULL DEFAULT 'CASH',
    "currency" TEXT NOT NULL DEFAULT 'VND',
    "initialBalance" BIGINT NOT NULL DEFAULT 0,
    "icon" TEXT,
    "color" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "vi_tien_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "danh_muc" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "type" "TransactionType" NOT NULL,
    "color" TEXT,
    "icon" TEXT,
    "parentId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "danh_muc_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "giao_dich" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "categoryId" UUID,
    "type" "TransactionType" NOT NULL,
    "amount" BIGINT NOT NULL,
    "note" TEXT,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "recurringBillId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "giao_dich_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chuyen_khoan" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "sourceId" UUID NOT NULL,
    "destId" UUID NOT NULL,
    "amount" BIGINT NOT NULL,
    "fee" BIGINT NOT NULL DEFAULT 0,
    "note" TEXT,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "chuyen_khoan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ngan_sach" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "categoryId" UUID NOT NULL,
    "month" TEXT NOT NULL,
    "limitAmount" BIGINT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "ngan_sach_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "muc_tieu_tiet_kiem" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "targetAmount" BIGINT NOT NULL,
    "currentAmount" BIGINT NOT NULL DEFAULT 0,
    "startDate" DATE NOT NULL,
    "targetDate" DATE,
    "icon" TEXT,
    "color" TEXT,
    "note" TEXT,
    "isCompleted" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "muc_tieu_tiet_kiem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hoa_don_dinh_ky" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "amount" BIGINT NOT NULL,
    "rrule" TEXT NOT NULL,
    "categoryId" UUID,
    "nextDueDate" DATE NOT NULL,
    "note" TEXT,
    "autoPay" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "hoa_don_dinh_ky_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "so_no" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "type" "DebtType" NOT NULL,
    "counterparty" TEXT NOT NULL,
    "totalAmount" BIGINT NOT NULL,
    "paidAmount" BIGINT NOT NULL DEFAULT 0,
    "interestRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "startDate" DATE NOT NULL,
    "dueDate" DATE,
    "note" TEXT,
    "status" "DebtStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "so_no_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "thanh_toan_no" (
    "id" UUID NOT NULL,
    "debtId" UUID NOT NULL,
    "amount" BIGINT NOT NULL,
    "paidAt" TIMESTAMP(3) NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "thanh_toan_no_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "nhom_su_kien" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "nhom_su_kien_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lich_lap_lai" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "loaiLap" TEXT NOT NULL,
    "ngayKet" DATE,
    "khoangCach" INTEGER NOT NULL DEFAULT 1,
    "soLanLap" INTEGER,
    "ngayKetThuc" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lich_lap_lai_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "su_kien" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "groupId" UUID,
    "recurrenceRuleId" UUID,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "location" TEXT,
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3) NOT NULL,
    "allDay" BOOLEAN NOT NULL DEFAULT false,
    "rrule" TEXT,
    "remindMinutes" INTEGER,
    "color" TEXT,
    "trangThai" TEXT,
    "trangThaiBan" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "su_kien_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "nhac_nho" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "eventId" UUID,
    "recurringBillId" UUID,
    "thoiGianTruoc" INTEGER NOT NULL,
    "phuongThuc" "ReminderMethod" NOT NULL DEFAULT 'IN_APP',
    "isSent" BOOLEAN NOT NULL DEFAULT false,
    "scheduledAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "nhac_nho_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "thong_bao" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "refId" TEXT,
    "refModel" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readAt" TIMESTAMP(3),

    CONSTRAINT "thong_bao_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "nguoi_dung_email_key" ON "nguoi_dung"("email");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_token_tokenHash_key" ON "refresh_token"("tokenHash");

-- CreateIndex
CREATE INDEX "refresh_token_userId_idx" ON "refresh_token"("userId");

-- CreateIndex
CREATE INDEX "vi_tien_userId_deletedAt_idx" ON "vi_tien"("userId", "deletedAt");

-- CreateIndex
CREATE INDEX "danh_muc_userId_deletedAt_idx" ON "danh_muc"("userId", "deletedAt");

-- CreateIndex
CREATE INDEX "giao_dich_userId_occurredAt_idx" ON "giao_dich"("userId", "occurredAt");

-- CreateIndex
CREATE INDEX "giao_dich_userId_accountId_idx" ON "giao_dich"("userId", "accountId");

-- CreateIndex
CREATE INDEX "giao_dich_userId_categoryId_idx" ON "giao_dich"("userId", "categoryId");

-- CreateIndex
CREATE INDEX "giao_dich_userId_updatedAt_idx" ON "giao_dich"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "giao_dich_userId_recurringBillId_idx" ON "giao_dich"("userId", "recurringBillId");

-- CreateIndex
CREATE INDEX "chuyen_khoan_userId_occurredAt_idx" ON "chuyen_khoan"("userId", "occurredAt");

-- CreateIndex
CREATE INDEX "ngan_sach_userId_month_idx" ON "ngan_sach"("userId", "month");

-- CreateIndex
CREATE UNIQUE INDEX "ngan_sach_userId_categoryId_month_key" ON "ngan_sach"("userId", "categoryId", "month");

-- CreateIndex
CREATE INDEX "muc_tieu_tiet_kiem_userId_deletedAt_idx" ON "muc_tieu_tiet_kiem"("userId", "deletedAt");

-- CreateIndex
CREATE INDEX "hoa_don_dinh_ky_userId_nextDueDate_idx" ON "hoa_don_dinh_ky"("userId", "nextDueDate");

-- CreateIndex
CREATE INDEX "hoa_don_dinh_ky_userId_deletedAt_idx" ON "hoa_don_dinh_ky"("userId", "deletedAt");

-- CreateIndex
CREATE INDEX "so_no_userId_status_idx" ON "so_no"("userId", "status");

-- CreateIndex
CREATE INDEX "so_no_userId_dueDate_idx" ON "so_no"("userId", "dueDate");

-- CreateIndex
CREATE INDEX "thanh_toan_no_debtId_idx" ON "thanh_toan_no"("debtId");

-- CreateIndex
CREATE INDEX "nhom_su_kien_userId_deletedAt_idx" ON "nhom_su_kien"("userId", "deletedAt");

-- CreateIndex
CREATE INDEX "lich_lap_lai_userId_idx" ON "lich_lap_lai"("userId");

-- CreateIndex
CREATE INDEX "su_kien_userId_startAt_idx" ON "su_kien"("userId", "startAt");

-- CreateIndex
CREATE INDEX "su_kien_userId_updatedAt_idx" ON "su_kien"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "su_kien_userId_groupId_idx" ON "su_kien"("userId", "groupId");

-- CreateIndex
CREATE INDEX "nhac_nho_userId_scheduledAt_idx" ON "nhac_nho"("userId", "scheduledAt");

-- CreateIndex
CREATE INDEX "nhac_nho_isSent_scheduledAt_idx" ON "nhac_nho"("isSent", "scheduledAt");

-- CreateIndex
CREATE INDEX "thong_bao_userId_isRead_idx" ON "thong_bao"("userId", "isRead");

-- CreateIndex
CREATE INDEX "thong_bao_userId_createdAt_idx" ON "thong_bao"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "refresh_token" ADD CONSTRAINT "refresh_token_userId_fkey" FOREIGN KEY ("userId") REFERENCES "nguoi_dung"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vi_tien" ADD CONSTRAINT "vi_tien_userId_fkey" FOREIGN KEY ("userId") REFERENCES "nguoi_dung"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "danh_muc" ADD CONSTRAINT "danh_muc_userId_fkey" FOREIGN KEY ("userId") REFERENCES "nguoi_dung"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "danh_muc" ADD CONSTRAINT "danh_muc_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "danh_muc"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "giao_dich" ADD CONSTRAINT "giao_dich_userId_fkey" FOREIGN KEY ("userId") REFERENCES "nguoi_dung"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "giao_dich" ADD CONSTRAINT "giao_dich_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "vi_tien"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "giao_dich" ADD CONSTRAINT "giao_dich_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "danh_muc"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "giao_dich" ADD CONSTRAINT "giao_dich_recurringBillId_fkey" FOREIGN KEY ("recurringBillId") REFERENCES "hoa_don_dinh_ky"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chuyen_khoan" ADD CONSTRAINT "chuyen_khoan_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "vi_tien"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chuyen_khoan" ADD CONSTRAINT "chuyen_khoan_destId_fkey" FOREIGN KEY ("destId") REFERENCES "vi_tien"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ngan_sach" ADD CONSTRAINT "ngan_sach_userId_fkey" FOREIGN KEY ("userId") REFERENCES "nguoi_dung"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ngan_sach" ADD CONSTRAINT "ngan_sach_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "danh_muc"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "muc_tieu_tiet_kiem" ADD CONSTRAINT "muc_tieu_tiet_kiem_userId_fkey" FOREIGN KEY ("userId") REFERENCES "nguoi_dung"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hoa_don_dinh_ky" ADD CONSTRAINT "hoa_don_dinh_ky_userId_fkey" FOREIGN KEY ("userId") REFERENCES "nguoi_dung"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hoa_don_dinh_ky" ADD CONSTRAINT "hoa_don_dinh_ky_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "danh_muc"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "so_no" ADD CONSTRAINT "so_no_userId_fkey" FOREIGN KEY ("userId") REFERENCES "nguoi_dung"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "thanh_toan_no" ADD CONSTRAINT "thanh_toan_no_debtId_fkey" FOREIGN KEY ("debtId") REFERENCES "so_no"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nhom_su_kien" ADD CONSTRAINT "nhom_su_kien_userId_fkey" FOREIGN KEY ("userId") REFERENCES "nguoi_dung"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lich_lap_lai" ADD CONSTRAINT "lich_lap_lai_userId_fkey" FOREIGN KEY ("userId") REFERENCES "nguoi_dung"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "su_kien" ADD CONSTRAINT "su_kien_userId_fkey" FOREIGN KEY ("userId") REFERENCES "nguoi_dung"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "su_kien" ADD CONSTRAINT "su_kien_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "nhom_su_kien"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "su_kien" ADD CONSTRAINT "su_kien_recurrenceRuleId_fkey" FOREIGN KEY ("recurrenceRuleId") REFERENCES "lich_lap_lai"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nhac_nho" ADD CONSTRAINT "nhac_nho_userId_fkey" FOREIGN KEY ("userId") REFERENCES "nguoi_dung"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nhac_nho" ADD CONSTRAINT "nhac_nho_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "su_kien"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nhac_nho" ADD CONSTRAINT "nhac_nho_recurringBillId_fkey" FOREIGN KEY ("recurringBillId") REFERENCES "hoa_don_dinh_ky"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "thong_bao" ADD CONSTRAINT "thong_bao_userId_fkey" FOREIGN KEY ("userId") REFERENCES "nguoi_dung"("id") ON DELETE CASCADE ON UPDATE CASCADE;
