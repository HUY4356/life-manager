-- Khóa phân tán cho scheduler khi chạy nhiều instance API.
-- Mỗi tác vụ có một dòng; instance giành được khóa bằng INSERT ... ON CONFLICT.
CREATE TABLE "khoa_tac_vu" (
    "name" TEXT NOT NULL,
    "lockedUntil" TIMESTAMP(3),
    "lockedBy" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "khoa_tac_vu_pkey" PRIMARY KEY ("name")
);
