import test from 'node:test';
import assert from 'node:assert/strict';
import { openapiSpec } from '../src/docs/openapi.js';

const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete'];

test('mọi $ref trong OpenAPI đều trỏ tới schema tồn tại', () => {
  const schemas = openapiSpec.components.schemas;
  const missing = new Set();

  (function walk(value) {
    if (!value || typeof value !== 'object') return;
    if (Array.isArray(value)) {
      value.forEach(walk);
      return;
    }
    if (typeof value.$ref === 'string') {
      const match = value.$ref.match(/^#\/components\/schemas\/(.+)$/);
      if (!match || !schemas[match[1]]) missing.add(value.$ref);
    }
    for (const key of Object.keys(value)) walk(value[key]);
  })(openapiSpec);

  assert.deepEqual([...missing], []);
});

test('các endpoint P1 đã có trong đặc tả', () => {
  for (const path of ['/dashboard', '/settings', '/uploads', '/uploads/{id}']) {
    assert.ok(openapiSpec.paths[path], `thiếu path ${path}`);
  }
  for (const schema of ['UserSettings', 'SettingsUpdate', 'Dashboard', 'UploadResult']) {
    assert.ok(openapiSpec.components.schemas[schema], `thiếu schema ${schema}`);
  }
});

test('mọi operation đều khai báo response', () => {
  for (const [path, item] of Object.entries(openapiSpec.paths)) {
    for (const method of HTTP_METHODS) {
      const operation = item[method];
      if (!operation) continue;
      assert.ok(
        operation.responses && Object.keys(operation.responses).length > 0,
        `${method.toUpperCase()} ${path} thiếu responses`,
      );
    }
  }
});
