import test from 'node:test';
import assert from 'node:assert/strict';
import { booleanQuery, idParams, moneyAmount, paginationQuery } from '../src/lib/schemas.js';

test('booleanQuery hiểu đúng chuỗi true/false', () => {
  assert.equal(booleanQuery.parse('true'), true);
  assert.equal(booleanQuery.parse('false'), false);
  assert.equal(booleanQuery.parse('1'), true);
  assert.equal(booleanQuery.parse('0'), false);
  assert.equal(booleanQuery.parse('yes'), true);
  assert.equal(booleanQuery.parse('no'), false);
  assert.equal(booleanQuery.safeParse('maybe').success, false);
});

test('moneyAmount chỉ nhận số nguyên dương', () => {
  assert.equal(moneyAmount.parse(45_000), 45_000);
  assert.equal(moneyAmount.safeParse(0).success, false);
  assert.equal(moneyAmount.safeParse(-1).success, false);
  assert.equal(moneyAmount.safeParse(1.5).success, false);
});

test('idParams yêu cầu UUID hợp lệ', () => {
  const id = '3f1c2b9a-1d2e-4f5a-8b7c-9d0e1f2a3b4c';
  assert.equal(idParams.parse({ id }).id, id);
  assert.equal(idParams.safeParse({ id: 'abc' }).success, false);
});

test('paginationQuery có mặc định và giới hạn limit', () => {
  assert.deepEqual(paginationQuery.parse({}), { page: 1, limit: 20 });
  assert.deepEqual(paginationQuery.parse({ page: '2', limit: '50' }), { page: 2, limit: 50 });
  assert.equal(paginationQuery.safeParse({ limit: '201' }).success, false);
});
