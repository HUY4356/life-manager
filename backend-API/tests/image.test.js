import test from 'node:test';
import assert from 'node:assert/strict';
import { detectImageType, extensionFor } from '../src/lib/image.js';

const pad = (bytes, length = 12) => Buffer.concat([Buffer.from(bytes), Buffer.alloc(length)]);

test('nhận dạng JPEG bằng magic bytes', () => {
  assert.equal(detectImageType(pad([0xff, 0xd8, 0xff, 0xe0])), 'image/jpeg');
});

test('nhận dạng PNG bằng signature', () => {
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.alloc(8),
  ]);
  assert.equal(detectImageType(png), 'image/png');
});

test('nhận dạng GIF', () => {
  assert.equal(detectImageType(Buffer.from('GIF89a000000', 'latin1')), 'image/gif');
  assert.equal(detectImageType(Buffer.from('GIF87a000000', 'latin1')), 'image/gif');
});

test('nhận dạng WebP', () => {
  const webp = Buffer.concat([
    Buffer.from('RIFF', 'latin1'),
    Buffer.from([0, 0, 0, 0]),
    Buffer.from('WEBP', 'latin1'),
    Buffer.alloc(4),
  ]);
  assert.equal(detectImageType(webp), 'image/webp');
});

test('nhận dạng AVIF', () => {
  const avif = Buffer.concat([
    Buffer.from([0, 0, 0, 0x1c]),
    Buffer.from('ftypavif', 'latin1'),
    Buffer.alloc(4),
  ]);
  assert.equal(detectImageType(avif), 'image/avif');
});

test('loại SVG và dữ liệu lạ', () => {
  assert.equal(detectImageType(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>')), null);
  assert.equal(detectImageType(Buffer.alloc(16)), null);
  assert.equal(detectImageType(Buffer.alloc(0)), null);
  assert.equal(detectImageType(null), null);
});

test('extensionFor trả phần mở rộng phù hợp', () => {
  assert.equal(extensionFor('image/jpeg'), 'jpg');
  assert.equal(extensionFor('image/png'), 'png');
  assert.equal(extensionFor('image/webp'), 'webp');
  assert.equal(extensionFor('image/avif'), 'avif');
  assert.equal(extensionFor('application/pdf'), 'bin');
});
