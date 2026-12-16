import { prisma } from '../../db.js';
import { config } from '../../config.js';
import { AppError, notFound } from '../../errors.js';
import { detectImageType, extensionFor, IMAGE_EXTENSIONS } from '../../lib/image.js';

export { extensionFor };

/** Thông tin giới hạn để client hiển thị hướng dẫn trước khi chọn ảnh. */
export function limits() {
  return {
    maxBytes: config.uploadMaxBytes,
    mimeTypes: Object.keys(IMAGE_EXTENSIONS),
  };
}

function toPublic(file) {
  return {
    id: file.id,
    url: `/uploads/${file.id}`,
    mimeType: file.mimeType,
    size: file.size,
    kind: file.kind,
    createdAt: file.createdAt,
  };
}

/** Lưu ảnh vào PostgreSQL. `buffer` đã được Fastify đọc theo Content-Type image/*. */
export async function create(userId, buffer, { kind = 'other' } = {}) {
  if (!buffer || buffer.length === 0) {
    throw new AppError(400, 'Thiếu dữ liệu ảnh', 'EMPTY_UPLOAD');
  }
  if (buffer.length > config.uploadMaxBytes) {
    const maxMb = config.uploadMaxBytes / (1024 * 1024);
    const limitText =
      maxMb >= 1
        ? `${Number(maxMb.toFixed(1))}MB`
        : `${Math.round(config.uploadMaxBytes / 1024)}KB`;
    throw new AppError(413, `Ảnh vượt quá giới hạn ${limitText}`, 'FILE_TOO_LARGE');
  }

  const mimeType = detectImageType(buffer);
  if (!mimeType) {
    throw new AppError(
      415,
      'Chỉ hỗ trợ ảnh JPEG, PNG, WebP, GIF hoặc AVIF',
      'UNSUPPORTED_IMAGE_TYPE',
    );
  }

  const file = await prisma.uploadedFile.create({
    data: {
      userId,
      kind,
      mimeType,
      size: buffer.length,
      data: buffer,
    },
  });

  return toPublic(file);
}

/** Đọc tệp để phục vụ GET /uploads/:id (công khai theo UUID khó đoán). */
export async function get(id) {
  const file = await prisma.uploadedFile.findUnique({ where: { id } });
  if (!file) throw notFound('Tệp');
  return file;
}

/** Xóa tệp của chính người dùng. */
export async function remove(userId, id) {
  const { count } = await prisma.uploadedFile.deleteMany({ where: { id, userId } });
  if (count === 0) throw notFound('Tệp');
}
