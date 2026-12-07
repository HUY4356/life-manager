-- Lưu mốc bắt đầu chuỗi lặp của hóa đơn định kỳ.
-- Trước đây chỉ lưu nextDueDate nên mỗi lần tính kỳ kế tiếp lại đặt dtstart =
-- nextDueDate, khiến rrule có COUNT lặp vô hạn. Cột này giữ dtstart gốc.
ALTER TABLE "hoa_don_dinh_ky" ADD COLUMN "startDate" DATE;

-- Bản ghi cũ: dùng nextDueDate làm mốc bắt đầu gần đúng (COUNT sẽ được tính lại
-- từ mốc này, không thể khôi phục chính xác mốc gốc đã mất).
UPDATE "hoa_don_dinh_ky" SET "startDate" = "nextDueDate" WHERE "startDate" IS NULL;
