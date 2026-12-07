import test from 'node:test';
import assert from 'node:assert/strict';

// Đặt biến môi trường trước khi import config/dates để test không phụ thuộc .env.
process.env.JWT_SECRET ??= 'test-secret';
process.env.TZ_OFFSET_MINUTES = '420';

const { dayRange, monthRange, nextMonthString, toMonthString, viewRange } = await import(
  '../src/lib/dates.js'
);

test('monthRange trả đúng mốc UTC cho múi giờ +07:00', () => {
  const { start, end } = monthRange('2026-12');
  assert.equal(start.toISOString(), '2026-11-30T17:00:00.000Z');
  assert.equal(end.toISOString(), '2026-12-31T17:00:00.000Z');
});

test('dayRange tính ngày theo giờ địa phương', () => {
  const { start, end } = dayRange(new Date('2026-12-07T10:00:00Z'));
  assert.equal(start.toISOString(), '2026-12-06T17:00:00.000Z');
  assert.equal(end.toISOString(), '2026-12-07T17:00:00.000Z');
});

test('toMonthString quy đổi đúng quanh nửa đêm', () => {
  assert.equal(toMonthString(new Date('2026-11-30T18:00:00Z')), '2026-12');
  assert.equal(toMonthString(new Date('2026-11-30T16:59:00Z')), '2026-11');
});

test('nextMonthString xử lý qua năm', () => {
  assert.equal(nextMonthString('2026-12'), '2027-01');
  assert.equal(nextMonthString('2026-01'), '2026-02');
});

test('viewRange week bắt đầu từ thứ Hai', () => {
  // 2026-12-07 là thứ Hai.
  const { start, end } = viewRange('week', new Date('2026-12-07T10:00:00Z'));
  assert.equal(start.toISOString(), '2026-12-06T17:00:00.000Z');
  assert.equal(end.toISOString(), '2026-12-13T17:00:00.000Z');
});

test('viewRange month trả đúng khoảng tháng địa phương', () => {
  const { start, end } = viewRange('month', new Date('2026-12-07T10:00:00Z'));
  assert.equal(start.toISOString(), '2026-11-30T17:00:00.000Z');
  assert.equal(end.toISOString(), '2026-12-31T17:00:00.000Z');
});
