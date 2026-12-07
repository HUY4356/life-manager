import test from 'node:test';
import assert from 'node:assert/strict';
import { updateSettingsSchema } from '../src/modules/cai-dat/cai-dat.schema.js';

test('chấp nhận cập nhật một phần và chuẩn hóa mã tiền tệ', () => {
  const parsed = updateSettingsSchema.parse({
    theme: 'dark',
    currency: 'vnd',
    notifyEmail: true,
  });
  assert.deepEqual(parsed, { theme: 'dark', currency: 'VND', notifyEmail: true });
});

test('từ chối body rỗng', () => {
  assert.equal(updateSettingsSchema.safeParse({}).success, false);
});

test('từ chối múi giờ không hợp lệ', () => {
  assert.equal(updateSettingsSchema.safeParse({ timeZone: 'Mars/Olympus' }).success, false);
  assert.equal(updateSettingsSchema.safeParse({ timeZone: 'Asia/Ho_Chi_Minh' }).success, true);
});

test('cho phép xóa ví mặc định bằng null', () => {
  const parsed = updateSettingsSchema.parse({ defaultAccountId: null });
  assert.equal(parsed.defaultAccountId, null);
});

test('kiểm tra giới hạn weekStart và monthlyStartDay', () => {
  assert.equal(updateSettingsSchema.safeParse({ weekStart: 6 }).success, true);
  assert.equal(updateSettingsSchema.safeParse({ weekStart: 7 }).success, false);
  assert.equal(updateSettingsSchema.safeParse({ monthlyStartDay: 1 }).success, true);
  assert.equal(updateSettingsSchema.safeParse({ monthlyStartDay: 0 }).success, false);
  assert.equal(updateSettingsSchema.safeParse({ monthlyStartDay: 29 }).success, false);
});

test('chấp nhận extra dạng object', () => {
  const parsed = updateSettingsSchema.parse({ extra: { homeLayout: ['balance', 'budget'] } });
  assert.deepEqual(parsed.extra, { homeLayout: ['balance', 'budget'] });
});
