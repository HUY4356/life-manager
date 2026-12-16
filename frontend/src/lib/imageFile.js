/** Giới hạn ảnh tải lên phía client (khớp trần UPLOAD_MAX_BYTES của backend). */
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
]);

/**
 * Kiểm tra ảnh trước khi tải lên để báo lỗi ngay trên trình duyệt (đặc biệt hữu ích
 * trên mobile, tránh tải ảnh quá lớn qua mạng di động rồi mới bị server từ chối).
 * Trả về chuỗi lỗi (tiếng Việt) hoặc null nếu hợp lệ.
 */
export function validateImageFile(file, { label = 'Ảnh' } = {}) {
  if (!file) return `Chưa chọn ${label.toLowerCase()}`;
  if (!file.size) return `${label} rỗng hoặc không đọc được`;
  if (file.size > MAX_IMAGE_BYTES) {
    // Làm tròn lên 0,1MB để ảnh vừa vượt 10MB (ví dụ 10MB + 1 byte) không hiển thị nhầm là 10MB.
    const sizeMb = Math.ceil((file.size / (1024 * 1024)) * 10) / 10;
    return `${label} tối đa 10MB (ảnh đang chọn ${sizeMb}MB)`;
  }
  const type = String(file.type || '').toLowerCase();
  const name = String(file.name || '').toLowerCase();
  // Một số trình duyệt mobile không điền MIME type cho ảnh HEIC/HEIF -> nhận diện thêm theo đuôi tệp.
  if (type === 'image/heic' || type === 'image/heif' || /\.(heic|heif)$/.test(name)) {
    return `${label}: định dạng HEIC/HEIF chưa được hỗ trợ, hãy chuyển sang JPEG/PNG hoặc chọn ảnh khác`;
  }
  if (type && !ALLOWED_IMAGE_TYPES.has(type)) {
    return `${label}: chỉ hỗ trợ ảnh JPEG, PNG, WebP, GIF hoặc AVIF`;
  }
  return null;
}
