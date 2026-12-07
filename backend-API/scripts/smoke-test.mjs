#!/usr/bin/env node
/**
 * Smoke test end-to-end cho Life Manager API.
 *
 * Chạy sau khi server + PostgreSQL đã sẵn sàng:
 *   npm run smoke
 *   SMOKE_BASE_URL=http://localhost:3000 npm run smoke
 *
 * Script tự đăng ký một tài khoản tạm, kiểm tra các luồng chính (ví, giao dịch,
 * ngân sách, tiết kiệm, nợ, sự kiện, hóa đơn, đồng bộ offline) rồi xóa tài khoản.
 * Không cần thư viện ngoài; dùng fetch có sẵn của Node.js 20+.
 */

import crypto from 'node:crypto';

const BASE_URL = (process.env.SMOKE_BASE_URL ?? 'http://127.0.0.1:3000').replace(/\/+$/, '');
const TIME_ZONE = process.env.SMOKE_TIME_ZONE ?? 'Asia/Ho_Chi_Minh';
const PASSWORD = 'Smoke@123456';

let token = null;
let currentStep = 0;
let createdEmail = null;

function logStep(message) {
  currentStep += 1;
  console.log(`  ${String(currentStep).padStart(2, '0')}. ✓ ${message}`);
}

function fail(message, detail) {
  const suffix = detail === undefined ? '' : `\n${JSON.stringify(detail, null, 2)}`;
  throw new Error(`${message}${suffix}`);
}

function assert(condition, message, detail) {
  if (!condition) fail(message, detail);
}

function expectStatus(res, expected, label) {
  const allowed = Array.isArray(expected) ? expected : [expected];
  if (!allowed.includes(res.status)) {
    fail(`${label}: mong đợi HTTP ${allowed.join('/')} nhưng nhận ${res.status}`, res.body);
  }
}

async function api(method, path, { auth = true, body, headers = {} } = {}) {
  const requestHeaders = {
    accept: 'application/json',
    ...(auth && token ? { authorization: `Bearer ${token}` } : {}),
    ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
    ...headers,
  };

  let res;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers: requestHeaders,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
  } catch (err) {
    const cause = err?.cause;
    const causeText = cause
      ? ` (${cause.code ?? cause.message ?? String(cause)})`
      : '';
    throw new Error(
      `Không gọi được ${method} ${BASE_URL}${path}. Server đã chạy chưa?${causeText}\n${err.message}`,
    );
  }

  const text = await res.text();
  let parsed = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }
  }
  return { status: res.status, body: parsed };
}

/** Gửi ảnh nhị phân thô tới POST /uploads (không dùng JSON như api()). */
async function uploadImage(bytes, { kind = 'avatar', contentType = 'image/png' } = {}) {
  let res;
  try {
    res = await fetch(`${BASE_URL}/uploads?kind=${encodeURIComponent(kind)}`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': contentType,
      },
      body: bytes,
      signal: AbortSignal.timeout(30_000),
    });
  } catch (err) {
    const cause = err?.cause;
    const causeText = cause
      ? ` (${cause.code ?? cause.message ?? String(cause)})`
      : '';
    throw new Error(
      `Không gọi được POST ${BASE_URL}/uploads. Server đã chạy chưa?${causeText}\n${err.message}`,
    );
  }

  const text = await res.text();
  let parsed = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }
  }
  return { status: res.status, body: parsed };
}

function monthInTimeZone(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  if (!year || !month) throw new Error(`Không xác định được tháng theo múi giờ ${timeZone}`);
  return `${year}-${month}`;
}

function includesId(items, id) {
  return Array.isArray(items) && items.includes(id);
}

async function main() {
  console.log(`\nSmoke test Life Manager API`);
  console.log(`  Server : ${BASE_URL}`);
  console.log(`  Múi giờ: ${TIME_ZONE}\n`);

  // ── 1. Health & readiness ──────────────────────────────────────────────────
  const health = await api('GET', '/health', { auth: false });
  expectStatus(health, 200, 'GET /health');
  assert(health.body?.ok === true, 'GET /health phải trả { ok: true }', health.body);
  logStep('Health check');

  const ready = await api('GET', '/health/ready', { auth: false });
  expectStatus(ready, 200, 'GET /health/ready');
  assert(ready.body?.db === 'up', 'Readiness phải báo DB đang hoạt động', ready.body);
  logStep('Readiness check có kiểm tra PostgreSQL');

  // ── 2. Đăng ký & xác thực ──────────────────────────────────────────────────
  createdEmail = `smoke.${Date.now()}.${crypto.randomBytes(4).toString('hex')}@example.com`;
  const register = await api('POST', '/auth/register', {
    auth: false,
    body: { email: createdEmail, password: PASSWORD, name: 'Smoke Test' },
  });
  expectStatus(register, 201, 'POST /auth/register');
  assert(typeof register.body?.accessToken === 'string', 'Đăng ký phải trả accessToken');
  token = register.body.accessToken;
  const userId = register.body?.user?.id;
  assert(typeof userId === 'string', 'Đăng ký phải trả user.id');
  logStep('Đăng ký tài khoản tạm');

  const login = await api('POST', '/auth/login', {
    auth: false,
    body: { email: createdEmail, password: PASSWORD },
  });
  expectStatus(login, 200, 'POST /auth/login');
  assert(typeof login.body?.accessToken === 'string', 'Đăng nhập phải trả accessToken');
  assert(login.body?.user?.id === userId, 'Đăng nhập trả sai người dùng', login.body);
  token = login.body.accessToken;
  logStep('Đăng nhập bằng email/mật khẩu');

  const me = await api('GET', '/auth/me');
  expectStatus(me, 200, 'GET /auth/me');
  assert(me.body?.id === userId, 'GET /auth/me trả sai người dùng', me.body);
  assert(me.body?.email === createdEmail, 'GET /auth/me trả sai email', me.body);
  assert(typeof me.body?.updatedAt === 'string', 'Hồ sơ phải có updatedAt để kiểm tra xung đột');
  logStep('Lấy hồ sơ người dùng');

  // ── 2b. Cài đặt người dùng ─────────────────────────────────────────────────
  const settings = await api('GET', '/settings');
  expectStatus(settings, 200, 'GET /settings');
  assert(settings.body?.currency === 'VND', 'Cài đặt mặc định phải dùng VND', settings.body);
  assert(settings.body?.language === 'vi', 'Cài đặt mặc định phải là tiếng Việt', settings.body);

  const patchedSettings = await api('PATCH', '/settings', {
    body: { theme: 'dark', currency: 'vnd', notifyEmail: true },
  });
  expectStatus(patchedSettings, 200, 'PATCH /settings');
  assert(patchedSettings.body?.theme === 'dark', 'PATCH /settings không áp dụng theme', patchedSettings.body);
  assert(patchedSettings.body?.currency === 'VND', 'Mã tiền tệ phải được chuẩn hóa thành VND', patchedSettings.body);
  assert(patchedSettings.body?.notifyEmail === true, 'PATCH /settings không áp dụng notifyEmail', patchedSettings.body);

  const staleSettings = await api('PATCH', '/settings', {
    body: { theme: 'light' },
    headers: { 'if-unmodified-since': '2000-01-01T00:00:00.000Z' },
  });
  expectStatus(staleSettings, 409, 'PATCH /settings với bản cũ');
  assert(staleSettings.body?.error === 'SYNC_CONFLICT', 'Cài đặt cũ phải trả SYNC_CONFLICT', staleSettings.body);

  const freshSettings = await api('PATCH', '/settings', {
    body: { theme: 'system' },
    headers: { 'if-unmodified-since': patchedSettings.body.updatedAt },
  });
  expectStatus(freshSettings, 200, 'PATCH /settings với bản mới');
  assert(freshSettings.body?.theme === 'system', 'PATCH /settings với bản mới bị từ chối', freshSettings.body);
  logStep('Đọc và cập nhật cài đặt người dùng (có kiểm tra xung đột phiên bản)');

  // ── 2c. Tải ảnh lên (body nhị phân) ────────────────────────────────────────
  // Chỉ cần chữ ký PNG hợp lệ: API kiểm tra magic bytes, không giải mã ảnh.
  const pngBytes = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d,
  ]);
  const upload = await uploadImage(pngBytes);
  expectStatus(upload, 201, 'POST /uploads');
  assert(upload.body?.mimeType === 'image/png', 'Ảnh tải lên phải được nhận là PNG', upload.body);
  assert(typeof upload.body?.url === 'string', 'POST /uploads phải trả url', upload.body);
  assert(
    typeof upload.body?.absoluteUrl === 'string' && upload.body.absoluteUrl.endsWith(upload.body.url),
    'POST /uploads phải trả absoluteUrl đúng',
    upload.body,
  );

  const imageResponse = await fetch(`${BASE_URL}${upload.body.url}`);
  assert(imageResponse.status === 200, 'GET /uploads/:id phải trả ảnh', imageResponse.status);
  const servedType = String(imageResponse.headers.get('content-type') ?? '');
  assert(servedType.startsWith('image/png'), 'Content-Type của ảnh không đúng', servedType);
  const servedBytes = Buffer.from(await imageResponse.arrayBuffer());
  assert(servedBytes.equals(pngBytes), 'Nội dung ảnh trả về không khớp bytes đã tải lên');

  const removeUpload = await api('DELETE', `/uploads/${upload.body.id}`);
  expectStatus(removeUpload, 204, 'DELETE /uploads/:id');
  const missingImage = await fetch(`${BASE_URL}${upload.body.url}`);
  assert(missingImage.status === 404, 'Ảnh đã xóa phải trả 404', missingImage.status);
  logStep('Tải ảnh, xem ảnh công khai và xóa ảnh của mình');

  // ── 3. Giao thức đồng bộ ───────────────────────────────────────────────────
  const state = await api('GET', '/sync/state');
  expectStatus(state, 200, 'GET /sync/state');
  assert(state.body?.protocolVersion === 1, 'protocolVersion phải là 1', state.body);
  assert(
    Array.isArray(state.body?.entities) && state.body.entities.includes('transaction'),
    'Danh sách entity đồng bộ phải có transaction',
    state.body,
  );
  assert(
    Array.isArray(state.body?.entities) && state.body.entities.includes('setting'),
    'Danh sách entity đồng bộ phải có setting',
    state.body,
  );
  assert(
    Array.isArray(state.body?.push?.allowedExact) &&
      state.body.push.allowedExact.includes('PATCH /auth/me'),
    'Push allowlist phải cho phép PATCH /auth/me',
    state.body,
  );
  const serverTime = new Date(state.body.serverTime);
  assert(!Number.isNaN(serverTime.getTime()), 'serverTime của /sync/state không hợp lệ');
  const month = monthInTimeZone(serverTime, TIME_ZONE);
  logStep('Đọc trạng thái giao thức đồng bộ');

  const reference = await api('GET', '/sync/reference');
  expectStatus(reference, 200, 'GET /sync/reference');
  assert(Array.isArray(reference.body?.categories), 'Reference phải có categories');
  assert(Array.isArray(reference.body?.icons), 'Reference phải có icons');
  assert(Array.isArray(reference.body?.currencies), 'Reference phải có currencies');
  logStep('Tải dữ liệu tham chiếu');

  // ── 4. Chuẩn bị danh mục/ví có sẵn ────────────────────────────────────────
  const accountList = await api('GET', '/accounts');
  expectStatus(accountList, 200, 'GET /accounts');
  assert(Array.isArray(accountList.body) && accountList.body.length >= 2, 'Tài khoản mới phải có ví mặc định');

  const categoryList = await api('GET', '/categories?type=EXPENSE');
  expectStatus(categoryList, 200, 'GET /categories');
  assert(
    Array.isArray(categoryList.body) && categoryList.body.length > 0,
    'Tài khoản mới phải có danh mục chi tiêu mặc định',
  );
  const categoryId = categoryList.body[0].id;
  logStep('Lấy ví và danh mục mặc định');

  // ── 5. Push offline: tạo ví + ngân sách + giao dịch trong một batch ────────
  const accountId = crypto.randomUUID();
  const budgetId = crypto.randomUUID();
  const transactionId = crypto.randomUUID();
  const deviceId = `smoke-${crypto.randomBytes(4).toString('hex')}`;

  const operations = [
    {
      clientMutationId: `account-${crypto.randomUUID()}`,
      method: 'POST',
      path: '/accounts',
      body: {
        id: accountId,
        name: 'Ví smoke',
        type: 'CASH',
        initialBalance: 100_000,
      },
    },
    {
      clientMutationId: `budget-${crypto.randomUUID()}`,
      method: 'POST',
      path: '/budgets',
      body: {
        id: budgetId,
        categoryId,
        month,
        name: 'Ngân sách smoke',
        period: 'MONTHLY',
        limitAmount: 100_000,
        alertThreshold: 80,
      },
    },
    {
      clientMutationId: `transaction-${crypto.randomUUID()}`,
      method: 'POST',
      path: '/transactions',
      body: {
        id: transactionId,
        accountId,
        categoryId,
        type: 'EXPENSE',
        amount: 90_000,
        note: 'Giao dịch smoke',
        occurredAt: serverTime.toISOString(),
      },
    },
  ];

  const push = await api('POST', '/sync/push', {
    body: { deviceId, operations },
  });
  expectStatus(push, 200, 'POST /sync/push');
  assert(Array.isArray(push.body?.results) && push.body.results.length === operations.length, 'Push phải trả đủ kết quả', push.body);

  const byMutation = new Map(push.body.results.map((r) => [r.clientMutationId, r]));
  for (const op of operations) {
    const result = byMutation.get(op.clientMutationId);
    assert(result, `Thiếu kết quả cho ${op.clientMutationId}`);
    assert(
      result.statusCode >= 200 && result.statusCode < 300,
      `Thao tác ${op.method} ${op.path} thất bại`,
      result.body,
    );
    assert(result.replayed === false, `Lần push đầu không được đánh dấu replayed`, result);
  }

  const transactionResult = byMutation.get(operations[2].clientMutationId);
  assert(
    transactionResult.body?.budgetAlert?.level === 'WARNING',
    'Giao dịch vượt ngưỡng phải trả budgetAlert WARNING',
    transactionResult.body,
  );
  logStep('Push batch tạo ví + ngân sách + giao dịch (có cảnh báo ngân sách)');

  const accountAfterPush = await api('GET', `/accounts/${accountId}`);
  expectStatus(accountAfterPush, 200, 'GET /accounts/:id');
  assert(
    Number(accountAfterPush.body?.balance) === 10_000,
    'Số dư sau chi tiêu phải là 10.000',
    accountAfterPush.body,
  );
  logStep('Kiểm tra số dư ví sau giao dịch');

  // ── 6. Chống trùng khi retry push ──────────────────────────────────────────
  const replay = await api('POST', '/sync/push', {
    body: { deviceId, operations },
  });
  expectStatus(replay, 200, 'POST /sync/push (replay)');
  assert(
    replay.body.results.every((r) => r.replayed === true),
    'Push lại cùng clientMutationId phải trả replayed = true',
    replay.body,
  );

  const transactions = await api('GET', `/transactions?accountId=${accountId}&limit=200`);
  expectStatus(transactions, 200, 'GET /transactions');
  const matching = transactions.body.items.filter((tx) => tx.id === transactionId);
  assert(matching.length === 1, 'Retry push không được tạo giao dịch trùng', matching);
  logStep('Retry push idempotent, không tạo giao dịch trùng');

  // ── 7. Chống xung đột phiên bản ────────────────────────────────────────────
  const stalePatch = await api('PATCH', `/accounts/${accountId}`, {
    body: { name: 'Ví smoke bị ghi đè' },
    headers: { 'if-unmodified-since': '2000-01-01T00:00:00.000Z' },
  });
  expectStatus(stalePatch, 409, 'PATCH /accounts/:id với bản cũ');
  assert(stalePatch.body?.error === 'SYNC_CONFLICT', 'Phải trả SYNC_CONFLICT', stalePatch.body);

  const freshPatch = await api('PATCH', `/accounts/${accountId}`, {
    body: { name: 'Ví smoke' },
    headers: { 'if-unmodified-since': accountAfterPush.body.updatedAt },
  });
  expectStatus(freshPatch, 200, 'PATCH /accounts/:id với bản mới');
  assert(freshPatch.body?.name === 'Ví smoke', 'Cập nhật ví không được áp dụng', freshPatch.body);
  logStep('If-Unmodified-Since trả 409 khi xung đột và cho phép khi khớp');

  // ── 8. Tiết kiệm: nạp tiền + retry an toàn ────────────────────────────────
  const goalId = crypto.randomUUID();
  const goal = await api('POST', '/savings-goals', {
    body: {
      id: goalId,
      name: 'Mục tiêu smoke',
      targetAmount: 1_000_000,
      currentAmount: 0,
      startDate: serverTime.toISOString(),
    },
  });
  expectStatus(goal, 201, 'POST /savings-goals');

  const depositId = crypto.randomUUID();
  const depositPayload = { transactionId: depositId, amount: 5_000, accountId };
  const deposit1 = await api('POST', `/savings-goals/${goalId}/deposit`, { body: depositPayload });
  expectStatus(deposit1, 200, 'POST /savings-goals/:id/deposit');
  assert(Number(deposit1.body?.currentAmount) === 5_000, 'Nạp tiết kiệm sai số tiền', deposit1.body);

  const deposit2 = await api('POST', `/savings-goals/${goalId}/deposit`, { body: depositPayload });
  expectStatus(deposit2, 200, 'POST /savings-goals/:id/deposit (retry)');
  assert(Number(deposit2.body?.currentAmount) === 5_000, 'Retry nạp tiết kiệm bị cộng trùng', deposit2.body);
  logStep('Nạp tiết kiệm và retry không cộng tiền hai lần');

  // ── 9. Nợ: tạo + thanh toán + retry ───────────────────────────────────────
  const debtId = crypto.randomUUID();
  const debt = await api('POST', '/debts', {
    body: {
      id: debtId,
      type: 'BORROW',
      counterparty: 'Người smoke',
      totalAmount: 500_000,
      startDate: serverTime.toISOString(),
      dueDate: new Date(serverTime.getTime() + 7 * 86_400_000).toISOString(),
    },
  });
  expectStatus(debt, 201, 'POST /debts');

  const paymentId = crypto.randomUUID();
  const paymentPayload = { id: paymentId, amount: 100_000, note: 'Trả một phần' };
  const payment1 = await api('POST', `/debts/${debtId}/payments`, { body: paymentPayload });
  expectStatus(payment1, 201, 'POST /debts/:id/payments');
  const payment2 = await api('POST', `/debts/${debtId}/payments`, { body: paymentPayload });
  expectStatus(payment2, 201, 'POST /debts/:id/payments (retry)');

  const debtAfter = await api('GET', `/debts/${debtId}`);
  expectStatus(debtAfter, 200, 'GET /debts/:id');
  assert(Number(debtAfter.body?.paidAmount) === 100_000, 'Nợ bị cộng trùng khi retry', debtAfter.body);
  assert(debtAfter.body?.status === 'PARTIAL', 'Trạng thái nợ phải là PARTIAL', debtAfter.body);
  logStep('Tạo nợ, thanh toán và retry không cộng trùng');

  // ── 10. Sự kiện ───────────────────────────────────────────────────────────
  const groupId = crypto.randomUUID();
  const group = await api('POST', '/event-groups', {
    body: { id: groupId, name: 'Nhóm smoke' },
  });
  expectStatus(group, 201, 'POST /event-groups');

  const eventId = crypto.randomUUID();
  const eventStart = new Date(serverTime.getTime() + 86_400_000);
  const event = await api('POST', '/events', {
    body: {
      id: eventId,
      groupId,
      title: 'Sự kiện smoke',
      startAt: eventStart.toISOString(),
      endAt: new Date(eventStart.getTime() + 3_600_000).toISOString(),
      reminderMethod: 'IN_APP',
    },
  });
  expectStatus(event, 201, 'POST /events');
  logStep('Tạo nhóm sự kiện và sự kiện');

  // ── 11. Hóa đơn định kỳ: tạo + thanh toán + retry ─────────────────────────
  const billId = crypto.randomUUID();
  const bill = await api('POST', '/recurring-bills', {
    body: {
      id: billId,
      name: 'Hóa đơn smoke',
      amount: 1_000,
      rrule: 'FREQ=MONTHLY;COUNT=3',
      categoryId,
      accountId,
      startDate: serverTime.toISOString(),
      autoPay: false,
    },
  });
  expectStatus(bill, 201, 'POST /recurring-bills');
  assert(bill.body?.nextDueDate, 'Hóa đơn mới phải có nextDueDate', bill.body);

  // ── 11b. Dashboard tổng hợp ────────────────────────────────────────────────
  const dashboard = await api('GET', `/dashboard?month=${month}&upcomingDays=7&recent=20`);
  expectStatus(dashboard, 200, 'GET /dashboard');
  assert(dashboard.body?.month === month, 'Dashboard trả sai tháng', dashboard.body?.month);
  assert(dashboard.body?.settings?.currency === 'VND', 'Dashboard phải kèm cài đặt tiền tệ', dashboard.body);
  assert(
    Array.isArray(dashboard.body?.accounts) &&
      dashboard.body.accounts.some((account) => account.id === accountId),
    'Dashboard thiếu ví vừa tạo',
    dashboard.body?.accounts,
  );
  assert(
    Array.isArray(dashboard.body?.budgets?.items) &&
      dashboard.body.budgets.items.some((budget) => budget.id === budgetId),
    'Dashboard thiếu ngân sách vừa tạo',
    dashboard.body?.budgets,
  );
  assert(
    Array.isArray(dashboard.body?.upcoming?.events) &&
      dashboard.body.upcoming.events.some((event) => event.eventId === eventId),
    'Dashboard thiếu sự kiện sắp tới',
    dashboard.body?.upcoming,
  );
  assert(
    Array.isArray(dashboard.body?.upcoming?.bills) &&
      dashboard.body.upcoming.bills.some((item) => item.id === billId),
    'Dashboard thiếu hóa đơn sắp tới',
    dashboard.body?.upcoming,
  );
  assert(
    Array.isArray(dashboard.body?.recentTransactions) &&
      dashboard.body.recentTransactions.some((tx) => tx.id === transactionId),
    'Dashboard thiếu giao dịch gần đây',
    dashboard.body?.recentTransactions,
  );
  assert(
    Array.isArray(dashboard.body?.savingsGoals) &&
      dashboard.body.savingsGoals.some((goalItem) => goalItem.id === goalId),
    'Dashboard thiếu mục tiêu tiết kiệm',
    dashboard.body?.savingsGoals,
  );
  assert(Array.isArray(dashboard.body?.notifications), 'Dashboard phải có notifications');
  logStep('Dashboard tổng hợp ví, ngân sách, sự kiện, hóa đơn và giao dịch');

  const billTransactionId = crypto.randomUUID();
  const billPayPayload = {
    transactionId: billTransactionId,
    accountId,
    occurredAt: serverTime.toISOString(),
  };
  const billPay1 = await api('POST', `/recurring-bills/${billId}/pay`, { body: billPayPayload });
  expectStatus(billPay1, 200, 'POST /recurring-bills/:id/pay');
  assert(
    billPay1.body?.transaction?.id === billTransactionId,
    'Thanh toán hóa đơn phải tạo giao dịch đúng id',
    billPay1.body,
  );

  const billPay2 = await api('POST', `/recurring-bills/${billId}/pay`, { body: billPayPayload });
  expectStatus(billPay2, 200, 'POST /recurring-bills/:id/pay (retry)');
  assert(billPay2.body?.replayed === true, 'Retry thanh toán hóa đơn phải trả replayed = true', billPay2.body);
  logStep('Tạo hóa đơn định kỳ, thanh toán và retry không trừ tiền hai lần');

  // ── 12. Pull toàn bộ & kiểm tra dữ liệu ───────────────────────────────────
  const pull = await api('GET', '/sync/pull?limit=500');
  expectStatus(pull, 200, 'GET /sync/pull');
  assert(Array.isArray(pull.body?.changes), 'Pull phải trả changes');
  assert(typeof pull.body?.nextCursor === 'string', 'Pull phải trả nextCursor');
  assert(pull.body?.hasMore === false, 'Dữ liệu smoke phải nằm gọn trong một trang pull', {
    hasMore: pull.body?.hasMore,
    changes: pull.body?.changes?.length,
  });

  const idsByEntity = new Map();
  for (const change of pull.body.changes) {
    if (!idsByEntity.has(change.entity)) idsByEntity.set(change.entity, []);
    idsByEntity.get(change.entity).push(change.id);
  }
  assert(includesId(idsByEntity.get('account'), accountId), 'Pull thiếu ví vừa tạo');
  assert(includesId(idsByEntity.get('transaction'), transactionId), 'Pull thiếu giao dịch vừa tạo');
  assert(includesId(idsByEntity.get('budget'), budgetId), 'Pull thiếu ngân sách vừa tạo');
  assert(includesId(idsByEntity.get('savingsGoal'), goalId), 'Pull thiếu mục tiêu tiết kiệm');
  assert(includesId(idsByEntity.get('debt'), debtId), 'Pull thiếu khoản nợ');
  assert(includesId(idsByEntity.get('eventGroup'), groupId), 'Pull thiếu nhóm sự kiện');
  assert(includesId(idsByEntity.get('event'), eventId), 'Pull thiếu sự kiện');
  assert(includesId(idsByEntity.get('recurringBill'), billId), 'Pull thiếu hóa đơn định kỳ');
  assert(
    Array.isArray(idsByEntity.get('setting')) && idsByEntity.get('setting').length === 1,
    'Pull phải chứa đúng một bản ghi cài đặt',
    idsByEntity.get('setting'),
  );
  assert(!idsByEntity.has('notification'), 'Pull không được chứa notification (dữ liệu server sinh)');
  assert(!idsByEntity.has('reminder'), 'Pull không được chứa reminder (dữ liệu server sinh)');
  logStep('Pull toàn bộ trả đủ entity và bỏ qua dữ liệu server sinh');

  // ── 13. Pull gia tăng nhận tombstone ──────────────────────────────────────
  const cursor = pull.body.nextCursor;
  const noChanges = await api('GET', `/sync/pull?limit=500&cursor=${encodeURIComponent(cursor)}`);
  expectStatus(noChanges, 200, 'GET /sync/pull (không đổi)');
  assert(noChanges.body?.changes?.length === 0, 'Pull lại ngay sau đó không được có thay đổi', noChanges.body);

  const deleteGoal = await api('DELETE', `/savings-goals/${goalId}`);
  expectStatus(deleteGoal, 204, 'DELETE /savings-goals/:id');

  const tombstone = await api('GET', `/sync/pull?limit=500&cursor=${encodeURIComponent(cursor)}`);
  expectStatus(tombstone, 200, 'GET /sync/pull (tombstone)');
  const deletedGoal = tombstone.body.changes.find(
    (change) => change.entity === 'savingsGoal' && change.id === goalId,
  );
  assert(deletedGoal, 'Pull gia tăng phải trả mục tiêu vừa xóa', tombstone.body);
  assert(deletedGoal.deletedAt !== null, 'Bản ghi đã xóa phải có deletedAt', deletedGoal);
  logStep('Pull gia tăng trả tombstone của bản ghi xóa mềm');

  // ── 14. Xóa tài khoản tạm ─────────────────────────────────────────────────
  const deleted = await api('DELETE', '/auth/me', { body: { password: PASSWORD } });
  expectStatus(deleted, 204, 'DELETE /auth/me');
  token = null;
  logStep('Dọn dẹp tài khoản smoke');

  console.log(`\n✅ Smoke test PASSED (${currentStep} bước)\n`);
  console.log(`   Tài khoản đã xóa: ${createdEmail}`);
  console.log(`   Device ID dùng thử: ${deviceId}\n`);
}

try {
  await main();
} catch (err) {
  console.error('\n❌ Smoke test FAILED');
  console.error(err?.stack ?? err);

  // Cố gắng dọn tài khoản dù test lỗi giữa chừng.
  if (token) {
    try {
      const cleanup = await api('DELETE', '/auth/me', { body: { password: PASSWORD } });
      if (cleanup.status === 204) {
        console.error('   Đã xóa tài khoản smoke sau khi lỗi.');
      }
    } catch {
      // Bỏ qua: server có thể đã ngừng hoạt động.
    }
  }
  process.exitCode = 1;
}
