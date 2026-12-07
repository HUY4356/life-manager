/**
 * Nhận dạng ảnh bằng magic bytes thay vì tin vào Content-Type do client gửi.
 * Chỉ cho phép các định dạng ảnh bitmap phổ biến; SVG bị loại vì có thể chứa
 * JavaScript (XSS) khi được phục vụ trực tiếp.
 */

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export const IMAGE_EXTENSIONS = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
};

/** Trả về MIME type nhận dạng được, hoặc null nếu không phải ảnh hỗ trợ. */
export function detectImageType(buffer) {
  if (!buffer || typeof buffer.length !== 'number' || buffer.length < 12) return null;

  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';

  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(PNG_SIGNATURE)) return 'image/png';

  const head6 = buffer.subarray(0, 6).toString('latin1');
  if (head6 === 'GIF87a' || head6 === 'GIF89a') return 'image/gif';

  const head4 = buffer.subarray(0, 4).toString('latin1');
  const webpBrand = buffer.subarray(8, 12).toString('latin1');
  if (head4 === 'RIFF' && webpBrand === 'WEBP') return 'image/webp';

  // AVIF/AVIS: hộp 'ftyp' nằm ở offset 4.
  const ftypBrand = buffer.subarray(4, 12).toString('latin1');
  if (ftypBrand === 'ftypavif' || ftypBrand === 'ftypavis') return 'image/avif';

  return null;
}

export function extensionFor(mimeType) {
  return IMAGE_EXTENSIONS[mimeType] ?? 'bin';
}
