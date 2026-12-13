/**
 * Đặc tả OpenAPI 3.0.3 viết tay cho toàn bộ API.
 * Được phục vụ tại GET /openapi.json và hiển thị qua Swagger UI ở GET /docs.
 *
 * Quy ước:
 * - Tiền: số nguyên (VND), không dùng số thực.
 * - Thời gian: ISO 8601 UTC.
 * - Mọi route (trừ /health, /health/ready, /auth công khai, /docs, /openapi.json)
 *   cần header Authorization: Bearer <accessToken>.
 */

const uuid = { type: 'string', format: 'uuid' };
const dt = { type: 'string', format: 'date-time' };
const dateOnly = { type: 'string', format: 'date' };
const money = { type: 'integer', format: 'int64', minimum: 1, description: 'Số tiền VND (số nguyên dương)' };
const money0 = { type: 'integer', format: 'int64', minimum: 0, description: 'Số tiền VND (số nguyên không âm)' };
const bool = { type: 'boolean' };
const int = (extra = {}) => ({ type: 'integer', ...extra });
const str = (extra = {}) => ({ type: 'string', ...extra });
const nullable = (schema) => ({ ...schema, nullable: true });
const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const arr = (items) => ({ type: 'array', items });
const obj = (properties, required = []) => ({
  type: 'object',
  properties,
  ...(required.length ? { required } : {}),
});

const json = (schema, description = 'Thành công') => ({
  description,
  content: { 'application/json': { schema } },
});
const body = (schema) => ({ required: true, content: { 'application/json': { schema } } });
const noContent = { description: 'Thành công, không có nội dung' };

const paginated = (name) =>
  obj({
    items: arr(ref(name)),
    total: int(),
    page: int(),
    limit: int(),
    totalPages: int(),
    hasNext: bool,
  });

const E = {
  400: json(ref('Error'), 'Dữ liệu không hợp lệ'),
  401: json(ref('Error'), 'Chưa đăng nhập hoặc token hết hạn'),
  404: json(ref('Error'), 'Không tìm thấy dữ liệu'),
  409: json(ref('Error'), 'Xung đột dữ liệu'),
  429: json(ref('Error'), 'Quá nhiều yêu cầu'),
};
const EP = { 400: E[400], 429: E[429] };

const idParam = { name: 'id', in: 'path', required: true, schema: uuid };
const pageParam = { name: 'page', in: 'query', schema: int({ minimum: 1, default: 1 }) };
const limitParam = (max = 200) => ({
  name: 'limit',
  in: 'query',
  schema: int({ minimum: 1, maximum: max, default: 50 }),
});
const fromParam = { name: 'from', in: 'query', schema: dt };
const toParam = { name: 'to', in: 'query', schema: dt };

export const openapiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'Life Manager API',
    version: '1.0.0',
    description:
      'API quản lý tài chính cá nhân và thời biểu. Hỗ trợ đồng bộ offline qua /sync/pull và /sync/push.',
  },
  servers: [{ url: '/', description: 'Máy chủ hiện tại' }],
  tags: [
    { name: 'Auth', description: 'Đăng ký, đăng nhập, hồ sơ và phiên' },
    { name: 'Accounts', description: 'Ví tiền' },
    { name: 'Categories', description: 'Danh mục thu/chi' },
    { name: 'Transactions', description: 'Giao dịch' },
    { name: 'Transfers', description: 'Chuyển khoản giữa các ví' },
    { name: 'Budgets', description: 'Ngân sách' },
    { name: 'Savings', description: 'Mục tiêu tiết kiệm' },
    { name: 'Events', description: 'Sự kiện và lịch lặp' },
    { name: 'RecurringBills', description: 'Hóa đơn định kỳ' },
    { name: 'Debts', description: 'Sổ nợ' },
    { name: 'Reminders', description: 'Nhắc nhở' },
    { name: 'Notifications', description: 'Thông báo' },
    { name: 'Reports', description: 'Báo cáo' },
    { name: 'Dashboard', description: 'Dữ liệu tổng hợp cho màn hình Home' },
    { name: 'Settings', description: 'Cài đặt người dùng' },
    { name: 'Uploads', description: 'Tải lên ảnh đại diện / ảnh hóa đơn' },
    { name: 'System', description: 'Dữ liệu dùng chung' },
    { name: 'Admin', description: 'Quản trị (role ADMIN)' },
    { name: 'Sync', description: 'Đồng bộ offline' },
    { name: 'Health', description: 'Kiểm tra tình trạng' },
  ],
  security: [{ bearerAuth: [] }],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
    schemas: {
      Error: obj(
        {
          error: str({ example: 'VALIDATION_ERROR' }),
          message: str(),
          requestId: str({ description: 'Mã đối chiếu log (header x-request-id)' }),
          details: arr({ type: 'object', additionalProperties: true }),
          server: { type: 'object', additionalProperties: true, description: 'Bản ghi hiện tại khi 409 SYNC_CONFLICT' },
        },
        ['error', 'message'],
      ),
      User: obj({
        id: uuid,
        email: str({ format: 'email' }),
        username: nullable(str()),
        name: nullable(str()),
        phone: nullable(str()),
        avatarUrl: nullable(str()),
        coverImageUrl: nullable(str()),
        birthDate: nullable(dateOnly),
        role: str({ enum: ['USER', 'ADMIN'] }),
        isLocked: bool,
        createdAt: dt,
        updatedAt: dt,
      }),
      AuthTokens: obj(
        {
          user: ref('User'),
          accessToken: str(),
          refreshToken: str(),
        },
        ['user', 'accessToken', 'refreshToken'],
      ),
      Account: obj({
        id: uuid,
        name: str(),
        type: str({ enum: ['CASH', 'BANK', 'EWALLET', 'CREDIT', 'SAVINGS'] }),
        currency: str({ example: 'VND' }),
        initialBalance: money0,
        balance: money0,
        icon: nullable(str()),
        color: nullable(str()),
        isActive: bool,
        isHidden: bool,
        createdAt: dt,
        updatedAt: dt,
      }),
      Category: obj({
        id: uuid,
        name: str(),
        type: str({ enum: ['INCOME', 'EXPENSE'] }),
        color: nullable(str()),
        icon: nullable(str()),
        parentId: nullable(uuid),
        children: arr(ref('Category')),
        createdAt: dt,
        updatedAt: dt,
      }),
      Transaction: obj({
        id: uuid,
        accountId: uuid,
        categoryId: nullable(uuid),
        type: str({ enum: ['INCOME', 'EXPENSE'] }),
        amount: money,
        note: nullable(str()),
        receiptImageUrl: nullable(str()),
        isInitialBalance: bool,
        occurredAt: dt,
        eventId: nullable(uuid),
        debtId: nullable(uuid),
        savingsGoalId: nullable(uuid),
        recurringBillId: nullable(uuid),
        createdAt: dt,
        updatedAt: dt,
      }),
      Transfer: obj({
        id: uuid,
        sourceId: uuid,
        destId: uuid,
        amount: money,
        fee: money0,
        note: nullable(str()),
        occurredAt: dt,
        createdAt: dt,
        updatedAt: dt,
      }),
      Budget: obj({
        id: uuid,
        categoryId: uuid,
        month: str({ example: '2026-12' }),
        name: nullable(str()),
        period: str({ enum: ['WEEKLY', 'MONTHLY', 'YEARLY', 'CUSTOM'] }),
        startDate: nullable(dt),
        endDate: nullable(dt),
        limitAmount: money,
        spent: money0,
        remaining: { type: 'integer', format: 'int64' },
        percentUsed: { type: 'number', format: 'float' },
        alertThreshold: int({ minimum: 1, maximum: 100 }),
        autoAlert: bool,
        autoRenew: bool,
        createdAt: dt,
        updatedAt: dt,
      }),
      SavingsGoal: obj({
        id: uuid,
        name: str(),
        targetAmount: money,
        currentAmount: money0,
        progressPercent: { type: 'number', format: 'float' },
        isCompleted: bool,
        startDate: dt,
        targetDate: nullable(dt),
        icon: nullable(str()),
        color: nullable(str()),
        note: nullable(str()),
        createdAt: dt,
        updatedAt: dt,
      }),
      EventGroup: obj({
        id: uuid,
        name: str(),
        color: nullable(str()),
        createdAt: dt,
        updatedAt: dt,
      }),
      RecurrenceRule: obj({
        id: uuid,
        loaiLap: str({ enum: ['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'] }),
        khoangCach: int({ minimum: 1 }),
        ngayTrongTuan: nullable(str({ example: 'MO,WE' })),
        soLanLap: nullable(int({ minimum: 1 })),
        ngayKet: nullable(dt),
        ngayKetThuc: nullable(dt),
        createdAt: dt,
        updatedAt: dt,
      }),
      Event: obj({
        id: uuid,
        groupId: nullable(uuid),
        recurrenceRuleId: nullable(uuid),
        title: str(),
        description: nullable(str()),
        location: nullable(str()),
        startAt: dt,
        endAt: dt,
        allDay: bool,
        rrule: nullable(str()),
        remindMinutes: nullable(int()),
        reminderMethod: str({ enum: ['PUSH', 'EMAIL', 'IN_APP'] }),
        color: nullable(str()),
        trangThai: str({ enum: ['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED'] }),
        trangThaiBan: bool,
        createdAt: dt,
        updatedAt: dt,
      }),
      RecurringBill: obj({
        id: uuid,
        name: str(),
        amount: money,
        rrule: str(),
        categoryId: nullable(uuid),
        accountId: nullable(uuid),
        startDate: nullable(dt),
        nextDueDate: nullable(dt),
        note: nullable(str()),
        autoPay: bool,
        isActive: bool,
        createdAt: dt,
        updatedAt: dt,
      }),
      Debt: obj({
        id: uuid,
        type: str({ enum: ['LEND', 'BORROW'] }),
        counterparty: str(),
        totalAmount: money,
        paidAmount: money0,
        remainingAmount: { type: 'integer', format: 'int64' },
        interestRate: { type: 'number', format: 'float' },
        interestAmount: { type: 'integer', format: 'int64' },
        startDate: dt,
        dueDate: nullable(dt),
        note: nullable(str()),
        status: str({ enum: ['OPEN', 'PARTIAL', 'SETTLED'] }),
        createdAt: dt,
        updatedAt: dt,
      }),
      DebtPayment: obj({
        id: uuid,
        debtId: uuid,
        accountId: nullable(uuid),
        transactionId: nullable(uuid),
        amount: money,
        paidAt: dt,
        note: nullable(str()),
        createdAt: dt,
        updatedAt: dt,
      }),
      Reminder: obj({
        id: uuid,
        eventId: nullable(uuid),
        recurringBillId: nullable(uuid),
        debtId: nullable(uuid),
        thoiGianTruoc: int({ minimum: 0 }),
        phuongThuc: str({ enum: ['PUSH', 'EMAIL', 'IN_APP'] }),
        scheduledAt: dt,
        isSent: bool,
        createdAt: dt,
        updatedAt: dt,
      }),
      Notification: obj({
        id: uuid,
        type: str({ enum: ['REMINDER', 'BILL', 'DEBT', 'SAVINGS', 'BUDGET', 'SYSTEM'] }),
        title: str(),
        content: str(),
        isRead: bool,
        refId: nullable(str()),
        refModel: nullable(str()),
        createdAt: dt,
        readAt: nullable(dt),
      }),
      SyncChange: obj({
        entity: str(),
        id: uuid,
        updatedAt: dt,
        deletedAt: nullable(dt),
        data: { type: 'object', additionalProperties: true },
      }),
      SyncPull: obj({
        changes: arr(ref('SyncChange')),
        nextCursor: str(),
        hasMore: bool,
        serverTime: dt,
      }),
      SyncPushResult: obj({
        clientMutationId: str(),
        statusCode: int(),
        replayed: bool,
        body: { type: 'object', additionalProperties: true },
      }),
      SyncState: obj({
        protocolVersion: int(),
        serverTime: dt,
        maxPushOperations: int(),
        entities: arr(str()),
      }),
      PaginationMeta: obj({
        total: int(),
        page: int(),
        limit: int(),
        totalPages: int(),
        hasNext: bool,
      }),

      RegisterInput: obj(
        {
          email: str({ format: 'email' }),
          password: str({ minLength: 8, maxLength: 128 }),
          name: str({ maxLength: 100 }),
          username: str({ minLength: 3, maxLength: 50 }),
          phone: str({ minLength: 8, maxLength: 20 }),
        },
        ['email', 'password'],
      ),
      LoginInput: obj(
        {
          email: str({ format: 'email' }),
          username: str(),
          password: str(),
        },
        ['password'],
      ),
      RefreshInput: obj({ refreshToken: str() }, ['refreshToken']),
      ForgotPasswordInput: obj({ email: str({ format: 'email' }) }, ['email']),
      ResetPasswordInput: obj(
        { token: str(), newPassword: str({ minLength: 8, maxLength: 128 }) },
        ['token', 'newPassword'],
      ),
      UpdateProfileInput: obj({
        name: str({ maxLength: 100 }),
        username: nullable(str({ minLength: 3, maxLength: 50 })),
        phone: nullable(str({ minLength: 8, maxLength: 20 })),
        avatarUrl: nullable(str({ maxLength: 2000 })),
        coverImageUrl: nullable(str({ maxLength: 2000 })),
        birthDate: nullable(dateOnly),
      }),
      ChangePasswordInput: obj(
        { currentPassword: str(), newPassword: str({ minLength: 8, maxLength: 128 }) },
        ['currentPassword', 'newPassword'],
      ),
      PasswordConfirmInput: obj({ password: str() }, ['password']),
      AccountInput: obj(
        {
          id: uuid,
          name: str({ maxLength: 100 }),
          type: str({ enum: ['CASH', 'BANK', 'EWALLET', 'CREDIT', 'SAVINGS'] }),
          currency: str({ minLength: 3, maxLength: 3, example: 'VND' }),
          initialBalance: money0,
          icon: nullable(str()),
          color: nullable(str()),
          isHidden: bool,
        },
        ['name'],
      ),
      AccountUpdate: obj({
        name: str({ maxLength: 100 }),
        type: str({ enum: ['CASH', 'BANK', 'EWALLET', 'CREDIT', 'SAVINGS'] }),
        currency: str({ minLength: 3, maxLength: 3 }),
        initialBalance: money0,
        icon: nullable(str()),
        color: nullable(str()),
        isHidden: bool,
        isActive: bool,
      }),
      CategoryInput: obj(
        {
          id: uuid,
          name: str({ maxLength: 100 }),
          type: str({ enum: ['INCOME', 'EXPENSE'] }),
          color: nullable(str()),
          icon: nullable(str()),
          parentId: nullable(uuid),
        },
        ['name', 'type'],
      ),
      CategoryUpdate: obj({
        name: str({ maxLength: 100 }),
        color: nullable(str()),
        icon: nullable(str()),
        parentId: nullable(uuid),
      }),
      TransactionInput: obj(
        {
          id: uuid,
          accountId: uuid,
          categoryId: nullable(uuid),
          type: str({ enum: ['INCOME', 'EXPENSE'] }),
          amount: money,
          note: nullable(str({ maxLength: 500 })),
          receiptImageUrl: nullable(str({ maxLength: 2000 })),
          eventId: nullable(uuid),
          debtId: nullable(uuid),
          savingsGoalId: nullable(uuid),
          occurredAt: dt,
        },
        ['accountId', 'type', 'amount'],
      ),
      TransactionUpdate: obj({
        accountId: uuid,
        categoryId: nullable(uuid),
        type: str({ enum: ['INCOME', 'EXPENSE'] }),
        amount: money,
        note: nullable(str({ maxLength: 500 })),
        receiptImageUrl: nullable(str({ maxLength: 2000 })),
        eventId: nullable(uuid),
        debtId: nullable(uuid),
        savingsGoalId: nullable(uuid),
        occurredAt: dt,
      }),
      TransferInput: obj(
        {
          id: uuid,
          sourceId: uuid,
          destId: uuid,
          amount: money,
          fee: money0,
          note: nullable(str({ maxLength: 500 })),
          occurredAt: dt,
        },
        ['sourceId', 'destId', 'amount'],
      ),
      TransferUpdate: obj({
        sourceId: uuid,
        destId: uuid,
        amount: money,
        fee: money0,
        note: nullable(str({ maxLength: 500 })),
        occurredAt: dt,
      }),
      BudgetInput: obj(
        {
          id: uuid,
          categoryId: uuid,
          month: str({ pattern: '^\\d{4}-(0[1-9]|1[0-2])$', example: '2026-12' }),
          name: nullable(str({ maxLength: 100 })),
          period: str({ enum: ['WEEKLY', 'MONTHLY', 'YEARLY', 'CUSTOM'] }),
          startDate: nullable(dt),
          endDate: nullable(dt),
          limitAmount: money,
          alertThreshold: int({ minimum: 1, maximum: 100 }),
          autoAlert: bool,
          autoRenew: bool,
        },
        ['categoryId', 'month', 'limitAmount'],
      ),
      BudgetUpdate: obj({
        name: nullable(str({ maxLength: 100 })),
        period: str({ enum: ['WEEKLY', 'MONTHLY', 'YEARLY', 'CUSTOM'] }),
        startDate: nullable(dt),
        endDate: nullable(dt),
        limitAmount: money,
        alertThreshold: int({ minimum: 1, maximum: 100 }),
        autoAlert: bool,
        autoRenew: bool,
      }),
      SavingsGoalInput: obj(
        {
          id: uuid,
          name: str({ maxLength: 200 }),
          targetAmount: money,
          currentAmount: money0,
          startDate: dt,
          targetDate: nullable(dt),
          icon: nullable(str()),
          color: nullable(str()),
          note: nullable(str({ maxLength: 500 })),
        },
        ['name', 'targetAmount', 'startDate'],
      ),
      SavingsGoalUpdate: obj({
        name: str({ maxLength: 200 }),
        targetAmount: money,
        currentAmount: money0,
        startDate: dt,
        targetDate: nullable(dt),
        icon: nullable(str()),
        color: nullable(str()),
        note: nullable(str({ maxLength: 500 })),
        isCompleted: bool,
      }),
      SavingsTransferInput: obj(
        { transactionId: uuid, amount: money, accountId: uuid, note: str({ maxLength: 500 }) },
        ['amount'],
      ),
      EventGroupInput: obj({ id: uuid, name: str({ maxLength: 100 }), color: nullable(str()) }, ['name']),
      EventGroupUpdate: obj({ name: str({ maxLength: 100 }), color: nullable(str()) }),
      RecurrenceRuleInput: obj(
        {
          loaiLap: str({ enum: ['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'] }),
          khoangCach: int({ minimum: 1 }),
          ngayTrongTuan: nullable(str({ example: 'MO,WE' })),
          soLanLap: nullable(int({ minimum: 1 })),
          ngayKet: nullable(dt),
          ngayKetThuc: nullable(dt),
        },
        ['loaiLap'],
      ),
      RecurrenceRuleUpdate: obj({
        loaiLap: str({ enum: ['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'] }),
        khoangCach: int({ minimum: 1 }),
        ngayTrongTuan: nullable(str()),
        soLanLap: nullable(int({ minimum: 1 })),
        ngayKet: nullable(dt),
        ngayKetThuc: nullable(dt),
      }),
      EventInput: obj(
        {
          id: uuid,
          groupId: nullable(uuid),
          recurrenceRuleId: nullable(uuid),
          recurrence: ref('RecurrenceRuleInput'),
          title: str({ maxLength: 200 }),
          description: nullable(str({ maxLength: 2000 })),
          location: nullable(str({ maxLength: 200 })),
          startAt: dt,
          endAt: dt,
          allDay: bool,
          rrule: nullable(str({ maxLength: 300 })),
          remindMinutes: nullable(int({ minimum: 0 })),
          reminderMethod: str({ enum: ['PUSH', 'EMAIL', 'IN_APP'] }),
          color: nullable(str()),
          trangThai: nullable(str({ enum: ['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED'] })),
          trangThaiBan: bool,
          transactionIds: arr(uuid),
          rejectOnConflict: bool,
        },
        ['title', 'startAt', 'endAt'],
      ),
      EventUpdate: obj({
        groupId: nullable(uuid),
        recurrenceRuleId: nullable(uuid),
        title: str({ maxLength: 200 }),
        description: nullable(str({ maxLength: 2000 })),
        location: nullable(str({ maxLength: 200 })),
        startAt: dt,
        endAt: dt,
        allDay: bool,
        rrule: nullable(str({ maxLength: 300 })),
        remindMinutes: nullable(int({ minimum: 0 })),
        reminderMethod: str({ enum: ['PUSH', 'EMAIL', 'IN_APP'] }),
        color: nullable(str()),
        trangThai: nullable(str({ enum: ['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED'] })),
        trangThaiBan: bool,
      }),
      EventStatusInput: obj(
        {
          trangThai: str({ enum: ['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED'] }),
          trangThaiBan: bool,
        },
        ['trangThai'],
      ),
      EventRescheduleInput: obj(
        { startAt: dt, endAt: dt, rejectOnConflict: bool },
        ['startAt', 'endAt'],
      ),
      ConflictCheckInput: obj(
        { startAt: dt, endAt: dt, excludeEventId: uuid },
        ['startAt', 'endAt'],
      ),
      RecurringBillInput: obj(
        {
          id: uuid,
          name: str({ maxLength: 200 }),
          amount: money,
          rrule: str({ maxLength: 300, example: 'FREQ=MONTHLY;COUNT=3' }),
          categoryId: nullable(uuid),
          accountId: nullable(uuid),
          startDate: dt,
          note: nullable(str({ maxLength: 500 })),
          autoPay: bool,
          remindMinutes: nullable(int({ minimum: 0 })),
          reminderMethod: str({ enum: ['PUSH', 'EMAIL', 'IN_APP'] }),
        },
        ['name', 'amount', 'rrule'],
      ),
      RecurringBillUpdate: obj({
        name: str({ maxLength: 200 }),
        amount: money,
        rrule: str({ maxLength: 300 }),
        categoryId: nullable(uuid),
        accountId: nullable(uuid),
        startDate: dt,
        note: nullable(str({ maxLength: 500 })),
        autoPay: bool,
        isActive: bool,
      }),
      BillPayInput: obj({
        transactionId: uuid,
        accountId: uuid,
        occurredAt: dt,
        note: str({ maxLength: 500 }),
      }),
      DebtInput: obj(
        {
          id: uuid,
          type: str({ enum: ['LEND', 'BORROW'] }),
          counterparty: str({ maxLength: 100 }),
          totalAmount: money,
          interestRate: { type: 'number', minimum: 0, maximum: 100 },
          startDate: dt,
          dueDate: nullable(dt),
          note: nullable(str({ maxLength: 500 })),
          accountId: uuid,
          remindMinutes: nullable(int({ minimum: 0 })),
          reminderMethod: str({ enum: ['PUSH', 'EMAIL', 'IN_APP'] }),
        },
        ['type', 'counterparty', 'totalAmount', 'startDate'],
      ),
      DebtUpdate: obj({
        counterparty: str({ maxLength: 100 }),
        totalAmount: money,
        interestRate: { type: 'number', minimum: 0, maximum: 100 },
        startDate: dt,
        dueDate: nullable(dt),
        note: nullable(str({ maxLength: 500 })),
        status: str({ enum: ['OPEN', 'PARTIAL', 'SETTLED'] }),
      }),
      DebtPaymentInput: obj(
        { id: uuid, amount: money, paidAt: dt, note: str({ maxLength: 500 }), accountId: uuid },
        ['amount'],
      ),
      ReminderEventInput: obj(
        {
          id: uuid,
          eventId: uuid,
          thoiGianTruoc: int({ minimum: 0 }),
          phuongThuc: str({ enum: ['PUSH', 'EMAIL', 'IN_APP'] }),
        },
        ['eventId', 'thoiGianTruoc'],
      ),
      ReminderBillInput: obj(
        {
          id: uuid,
          recurringBillId: uuid,
          thoiGianTruoc: int({ minimum: 0 }),
          phuongThuc: str({ enum: ['PUSH', 'EMAIL', 'IN_APP'] }),
        },
        ['recurringBillId', 'thoiGianTruoc'],
      ),
      ReminderDebtInput: obj(
        {
          id: uuid,
          debtId: uuid,
          thoiGianTruoc: int({ minimum: 0 }),
          phuongThuc: str({ enum: ['PUSH', 'EMAIL', 'IN_APP'] }),
        },
        ['debtId', 'thoiGianTruoc'],
      ),
      ReminderUpdate: obj({
        thoiGianTruoc: int({ minimum: 0 }),
        phuongThuc: str({ enum: ['PUSH', 'EMAIL', 'IN_APP'] }),
      }),
      BroadcastInput: obj(
        {
          title: str({ maxLength: 200 }),
          content: str({ maxLength: 2000 }),
          type: str({ enum: ['REMINDER', 'BILL', 'DEBT', 'SAVINGS', 'BUDGET', 'SYSTEM'] }),
          userIds: arr(uuid),
        },
        ['title', 'content'],
      ),
      StandardCategoryInput: obj(
        {
          name: str({ maxLength: 100 }),
          type: str({ enum: ['INCOME', 'EXPENSE'] }),
          icon: nullable(str()),
          color: nullable(str()),
          sortOrder: int({ minimum: 0 }),
          isActive: bool,
        },
        ['name', 'type'],
      ),
      IconInput: obj(
        { code: str({ maxLength: 50 }), name: str({ maxLength: 100 }), category: nullable(str()), url: nullable(str()) },
        ['code', 'name'],
      ),
      CurrencyInput: obj(
        {
          code: str({ minLength: 3, maxLength: 3 }),
          name: str({ maxLength: 100 }),
          symbol: str({ maxLength: 10 }),
          exchangeRate: { type: 'number', minimum: 0 },
          isDefault: bool,
          isActive: bool,
        },
        ['code', 'name', 'symbol'],
      ),
      UserSettings: obj({
        id: uuid,
        language: str({ enum: ['vi', 'en'] }),
        currency: str({ example: 'VND' }),
        timeZone: str({ example: 'Asia/Ho_Chi_Minh' }),
        weekStart: int({ minimum: 0, maximum: 6 }),
        theme: str({ enum: ['system', 'light', 'dark'] }),
        defaultAccountId: nullable(uuid),
        notifyPush: bool,
        notifyEmail: bool,
        notifyBill: bool,
        notifyBudget: bool,
        notifyDebt: bool,
        monthlyStartDay: int({ minimum: 1, maximum: 28 }),
        extra: nullable({ type: 'object', additionalProperties: true }),
        createdAt: dt,
        updatedAt: dt,
      }),
      SettingsUpdate: obj({
        language: str({ enum: ['vi', 'en'] }),
        currency: str({ minLength: 3, maxLength: 3, example: 'VND' }),
        timeZone: str({ example: 'Asia/Ho_Chi_Minh' }),
        weekStart: int({ minimum: 0, maximum: 6 }),
        theme: str({ enum: ['system', 'light', 'dark'] }),
        defaultAccountId: nullable(uuid),
        notifyPush: bool,
        notifyEmail: bool,
        notifyBill: bool,
        notifyBudget: bool,
        notifyDebt: bool,
        monthlyStartDay: int({ minimum: 1, maximum: 28 }),
        extra: nullable({ type: 'object', additionalProperties: true }),
      }),
      Dashboard: obj({
        generatedAt: dt,
        month: str({ example: '2026-12' }),
        settings: ref('UserSettings'),
        summary: obj({
          totalBalance: money0,
          month: obj({
            income: money0,
            expense: money0,
            net: { type: 'integer', format: 'int64' },
            incomeCount: int(),
            expenseCount: int(),
            savingsRate: { type: 'number', format: 'float' },
          }),
          today: obj({
            income: money0,
            expense: money0,
            net: { type: 'integer', format: 'int64' },
            incomeCount: int(),
            expenseCount: int(),
          }),
          unreadNotifications: int({ minimum: 0 }),
        }),
        accounts: arr(ref('Account')),
        budgets: obj({
          month: str(),
          count: int(),
          totalLimit: money0,
          totalSpent: money0,
          totalRemaining: { type: 'integer', format: 'int64' },
          percentUsed: { type: 'number', format: 'float' },
          exceededCount: int(),
          warningCount: int(),
          items: arr(ref('Budget')),
        }),
        upcoming: obj({
          days: int(),
          events: arr(obj({
            eventId: uuid,
            title: str(),
            startAt: dt,
            endAt: dt,
            allDay: bool,
            location: nullable(str()),
            color: nullable(str()),
            trangThai: nullable(str()),
            group: nullable(obj({ id: uuid, name: str(), color: nullable(str()) })),
          })),
          bills: arr(obj({
            id: uuid,
            name: str(),
            amount: money,
            nextDueDate: dt,
            autoPay: bool,
            isOverdue: bool,
            category: nullable(obj({
              id: uuid,
              name: str(),
              icon: nullable(str()),
              color: nullable(str()),
            })),
          })),
          debts: arr(obj({
            id: uuid,
            type: str({ enum: ['LEND', 'BORROW'] }),
            counterparty: str(),
            totalAmount: money,
            paidAmount: money0,
            remainingAmount: { type: 'integer', format: 'int64' },
            dueDate: nullable(dt),
            status: str({ enum: ['OPEN', 'PARTIAL', 'SETTLED'] }),
            isOverdue: bool,
          })),
        }),
        savingsGoals: arr(obj({
          id: uuid,
          name: str(),
          targetAmount: money,
          currentAmount: money0,
          percentCompleted: { type: 'number', format: 'float' },
          targetDate: nullable(dt),
          icon: nullable(str()),
          color: nullable(str()),
        })),
        recentTransactions: arr(ref('Transaction')),
        notifications: arr(ref('Notification')),
      }),
      UploadResult: obj(
        {
          id: uuid,
          url: str({ example: '/uploads/00000000-0000-0000-0000-000000000000' }),
          absoluteUrl: str(),
          mimeType: str({ enum: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'] }),
          size: int({ minimum: 1 }),
          kind: str({ enum: ['avatar', 'receipt', 'other'] }),
          createdAt: dt,
        },
        ['id', 'url', 'mimeType', 'size', 'kind'],
      ),
      SyncOperation: obj(
        {
          clientMutationId: str({ maxLength: 100 }),
          method: str({ enum: ['POST', 'PUT', 'PATCH', 'DELETE'] }),
          path: str({ maxLength: 1000, example: '/transactions' }),
          body: { type: 'object', additionalProperties: true },
          ifUnmodifiedSince: dt,
        },
        ['clientMutationId', 'method', 'path'],
      ),
      SyncPushInput: obj(
        {
          deviceId: str({ maxLength: 100, example: 'may-tinh-ba' }),
          operations: arr(ref('SyncOperation')),
        },
        ['operations'],
      ),
    },
  },
  paths: {
    // ─── Health & docs ───────────────────────────────────────────────────────
    '/health': {
      get: {
        tags: ['Health'],
        summary: 'Tiến trình còn sống',
        security: [],
        responses: { 200: json(obj({ ok: bool })) },
      },
    },
    '/health/ready': {
      get: {
        tags: ['Health'],
        summary: 'Sẵn sàng phục vụ (kiểm tra PostgreSQL)',
        security: [],
        responses: {
          200: json(obj({ ok: bool, db: str(), uptime: int() })),
          503: json(obj({ ok: bool, db: str(), uptime: int() }), 'DB không phản hồi'),
        },
      },
    },
    '/': {
      get: {
        tags: ['Health'],
        summary: 'Thông tin API và link tài liệu',
        security: [],
        responses: { 200: json(obj({ name: str(), ok: bool, docs: nullable(str()) })) },
      },
    },

    // ─── Auth ────────────────────────────────────────────────────────────────
    '/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Đăng ký tài khoản',
        security: [],
        requestBody: body(ref('RegisterInput')),
        responses: { 201: json(ref('AuthTokens'), 'Đăng ký thành công'), ...EP },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Đăng nhập bằng email hoặc username',
        security: [],
        requestBody: body(ref('LoginInput')),
        responses: { 200: json(ref('AuthTokens')), ...EP },
      },
    },
    '/auth/refresh': {
      post: {
        tags: ['Auth'],
        summary: 'Đổi refresh token lấy cặp token mới',
        security: [],
        requestBody: body(ref('RefreshInput')),
        responses: { 200: json(ref('AuthTokens')), ...EP },
      },
    },
    '/auth/logout': {
      post: {
        tags: ['Auth'],
        summary: 'Thu hồi refresh token hiện tại',
        security: [],
        requestBody: body(ref('RefreshInput')),
        responses: { 204: noContent, ...EP },
      },
    },
    '/auth/forgot-password': {
      post: {
        tags: ['Auth'],
        summary: 'Yêu cầu đặt lại mật khẩu (gửi email nếu cấu hình Resend)',
        security: [],
        requestBody: body(ref('ForgotPasswordInput')),
        responses: {
          200: json(obj({ message: str(), sent: bool, expiresAt: dt, resetToken: nullable(str()) })),
          ...EP,
        },
      },
    },
    '/auth/reset-password': {
      post: {
        tags: ['Auth'],
        summary: 'Đặt lại mật khẩu bằng token',
        security: [],
        requestBody: body(ref('ResetPasswordInput')),
        responses: { 200: json(obj({ message: str() })), ...EP },
      },
    },
    '/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Hồ sơ người dùng hiện tại',
        responses: { 200: json(ref('User')), ...E },
      },
      patch: {
        tags: ['Auth'],
        summary: 'Cập nhật hồ sơ',
        requestBody: body(ref('UpdateProfileInput')),
        responses: { 200: json(ref('User')), ...E },
      },
      delete: {
        tags: ['Auth'],
        summary: 'Xóa tài khoản (cần xác nhận mật khẩu)',
        requestBody: body(ref('PasswordConfirmInput')),
        responses: { 204: noContent, ...E },
      },
    },
    '/auth/me/avatar': {
      patch: {
        tags: ['Auth'],
        summary: 'Cập nhật ảnh đại diện (URL hoặc data URI)',
        requestBody: body(obj({ avatarUrl: nullable(str({ maxLength: 2000 })) }, ['avatarUrl'])),
        responses: { 200: json(ref('User')), ...E },
      },
    },
    '/auth/me/summary': {
      get: {
        tags: ['Auth'],
        summary: 'Tổng quan tài khoản người dùng',
        responses: { 200: json({ type: 'object', additionalProperties: true }), ...E },
      },
    },
    '/auth/me/activity': {
      get: {
        tags: ['Auth'],
        summary: 'Lịch sử hoạt động',
        parameters: [pageParam, limitParam(100)],
        responses: { 200: json({ type: 'object', additionalProperties: true }), ...E },
      },
    },
    '/auth/me/change-password': {
      post: {
        tags: ['Auth'],
        summary: 'Đổi mật khẩu',
        requestBody: body(ref('ChangePasswordInput')),
        responses: { 204: noContent, ...E },
      },
    },
    '/auth/me/sessions': {
      get: {
        tags: ['Auth'],
        summary: 'Danh sách phiên đăng nhập',
        responses: { 200: json(arr({ type: 'object', additionalProperties: true })), ...E },
      },
      delete: {
        tags: ['Auth'],
        summary: 'Đăng xuất khỏi tất cả thiết bị',
        responses: { 200: json(obj({ message: str() })), ...E },
      },
    },

    // ─── Accounts ────────────────────────────────────────────────────────────
    '/accounts': {
      get: {
        tags: ['Accounts'],
        summary: 'Danh sách ví kèm số dư',
        parameters: [
          { name: 'includeLocked', in: 'query', schema: bool, description: 'Mặc định true' },
          { name: 'includeHidden', in: 'query', schema: bool, description: 'Mặc định true' },
          { name: 'forTransaction', in: 'query', schema: bool, description: 'Chỉ ví dùng được khi tạo giao dịch' },
        ],
        responses: { 200: json(arr(ref('Account'))), ...E },
      },
      post: {
        tags: ['Accounts'],
        summary: 'Tạo ví',
        requestBody: body(ref('AccountInput')),
        responses: { 201: json(ref('Account')), ...E },
      },
    },
    '/accounts/summary': {
      get: {
        tags: ['Accounts'],
        summary: 'Tổng số dư và danh sách ví',
        responses: { 200: json({ type: 'object', additionalProperties: true }), ...E },
      },
    },
    '/accounts/{id}': {
      parameters: [idParam],
      get: {
        tags: ['Accounts'],
        summary: 'Chi tiết ví',
        responses: { 200: json(ref('Account')), ...E },
      },
      patch: {
        tags: ['Accounts'],
        summary: 'Cập nhật ví (hỗ trợ If-Unmodified-Since)',
        requestBody: body(ref('AccountUpdate')),
        responses: { 200: json(ref('Account')), ...E },
      },
      delete: {
        tags: ['Accounts'],
        summary: 'Xóa mềm ví',
        parameters: [{ name: 'transferToAccountId', in: 'query', schema: uuid, description: 'Chuyển dữ liệu sang ví khác trước khi xóa' }],
        responses: { 204: noContent, ...E },
      },
    },
    '/accounts/{id}/transactions': {
      parameters: [idParam],
      get: {
        tags: ['Accounts'],
        summary: 'Lịch sử giao dịch của ví',
        parameters: [pageParam, limitParam(200)],
        responses: { 200: json(paginated('Transaction')), ...E },
      },
    },
    '/accounts/{id}/stats': {
      parameters: [idParam],
      get: {
        tags: ['Accounts'],
        summary: 'Thống kê dòng tiền theo ví',
        parameters: [fromParam, toParam],
        responses: { 200: json({ type: 'object', additionalProperties: true }), ...E },
      },
    },
    '/accounts/{id}/lock': {
      parameters: [idParam],
      patch: {
        tags: ['Accounts'],
        summary: 'Khóa/lưu trữ ví',
        requestBody: body(obj({ hideFromTransactions: bool })),
        responses: { 200: json(ref('Account')), ...E },
      },
    },
    '/accounts/{id}/unlock': {
      parameters: [idParam],
      patch: {
        tags: ['Accounts'],
        summary: 'Mở khóa ví',
        responses: { 200: json(ref('Account')), ...E },
      },
    },

    // ─── Categories ──────────────────────────────────────────────────────────
    '/categories': {
      get: {
        tags: ['Categories'],
        summary: 'Danh sách danh mục',
        parameters: [
          { name: 'type', in: 'query', schema: str({ enum: ['INCOME', 'EXPENSE'] }) },
          { name: 'tree', in: 'query', schema: bool, description: 'Trả dạng cây cha-con' },
        ],
        responses: { 200: json(arr(ref('Category'))), ...E },
      },
      post: {
        tags: ['Categories'],
        summary: 'Tạo danh mục',
        requestBody: body(ref('CategoryInput')),
        responses: { 201: json(ref('Category')), ...E },
      },
    },
    '/categories/{id}': {
      parameters: [idParam],
      patch: {
        tags: ['Categories'],
        summary: 'Cập nhật danh mục',
        requestBody: body(ref('CategoryUpdate')),
        responses: { 200: json(ref('Category')), ...E },
      },
      delete: {
        tags: ['Categories'],
        summary: 'Xóa mềm danh mục',
        responses: { 204: noContent, ...E },
      },
    },
    '/categories/{id}/children': {
      parameters: [idParam],
      post: {
        tags: ['Categories'],
        summary: 'Tạo danh mục con',
        requestBody: body(obj({ id: uuid, name: str({ maxLength: 100 }), color: nullable(str()), icon: nullable(str()) }, ['name'])),
        responses: { 201: json(ref('Category')), ...E },
      },
    },

    // ─── Transactions ────────────────────────────────────────────────────────
    '/transactions': {
      get: {
        tags: ['Transactions'],
        summary: 'Danh sách giao dịch (phân trang)',
        parameters: [
          { name: 'type', in: 'query', schema: str({ enum: ['INCOME', 'EXPENSE'] }) },
          { name: 'accountId', in: 'query', schema: uuid },
          { name: 'categoryId', in: 'query', schema: uuid },
          { name: 'eventId', in: 'query', schema: uuid },
          { name: 'debtId', in: 'query', schema: uuid },
          fromParam,
          toParam,
          { name: 'updatedSince', in: 'query', schema: dt },
          pageParam,
          limitParam(200),
        ],
        responses: { 200: json(paginated('Transaction')), ...E },
      },
      post: {
        tags: ['Transactions'],
        summary: 'Tạo giao dịch',
        requestBody: body(ref('TransactionInput')),
        responses: { 201: json(ref('Transaction')), ...E },
      },
    },
    '/transactions/summary': {
      get: {
        tags: ['Transactions'],
        summary: 'Tổng thu/chi và chi tiết theo danh mục',
        parameters: [fromParam, toParam, { name: 'accountId', in: 'query', schema: uuid }],
        responses: { 200: json({ type: 'object', additionalProperties: true }), ...E },
      },
    },
    '/transactions/{id}': {
      parameters: [idParam],
      get: {
        tags: ['Transactions'],
        summary: 'Chi tiết giao dịch',
        responses: { 200: json(ref('Transaction')), ...E },
      },
      patch: {
        tags: ['Transactions'],
        summary: 'Cập nhật giao dịch',
        requestBody: body(ref('TransactionUpdate')),
        responses: { 200: json(ref('Transaction')), ...E },
      },
      delete: {
        tags: ['Transactions'],
        summary: 'Xóa mềm giao dịch',
        responses: { 204: noContent, ...E },
      },
    },

    // ─── Transfers ───────────────────────────────────────────────────────────
    '/transfers': {
      get: {
        tags: ['Transfers'],
        summary: 'Danh sách chuyển khoản',
        parameters: [fromParam, toParam, { name: 'accountId', in: 'query', schema: uuid }, pageParam, limitParam(200)],
        responses: { 200: json(paginated('Transfer')), ...E },
      },
      post: {
        tags: ['Transfers'],
        summary: 'Tạo chuyển khoản giữa hai ví',
        requestBody: body(ref('TransferInput')),
        responses: { 201: json(ref('Transfer')), ...E },
      },
    },
    '/transfers/{id}': {
      parameters: [idParam],
      get: {
        tags: ['Transfers'],
        summary: 'Chi tiết chuyển khoản',
        responses: { 200: json(ref('Transfer')), ...E },
      },
      patch: {
        tags: ['Transfers'],
        summary: 'Cập nhật chuyển khoản',
        requestBody: body(ref('TransferUpdate')),
        responses: { 200: json(ref('Transfer')), ...E },
      },
      delete: {
        tags: ['Transfers'],
        summary: 'Xóa mềm chuyển khoản',
        responses: { 204: noContent, ...E },
      },
    },

    // ─── Budgets ─────────────────────────────────────────────────────────────
    '/budgets': {
      get: {
        tags: ['Budgets'],
        summary: 'Ngân sách theo tháng kèm mức sử dụng',
        parameters: [{ name: 'month', in: 'query', required: true, schema: str({ example: '2026-12' }) }],
        responses: { 200: json(arr(ref('Budget'))), ...E },
      },
      put: {
        tags: ['Budgets'],
        summary: 'Tạo hoặc ghi đè ngân sách (categoryId + month)',
        requestBody: body(ref('BudgetInput')),
        responses: { 200: json(ref('Budget')), ...E },
      },
      post: {
        tags: ['Budgets'],
        summary: 'Tạo ngân sách (idempotent theo categoryId + month)',
        requestBody: body(ref('BudgetInput')),
        responses: { 201: json(ref('Budget')), ...E },
      },
    },
    '/budgets/renew': {
      post: {
        tags: ['Budgets'],
        summary: 'Gia hạn ngân sách sang tháng kế tiếp',
        requestBody: body(obj({ sourceMonth: str({ example: '2026-11' }) })),
        responses: { 200: json({ type: 'object', additionalProperties: true }), ...E },
      },
    },
    '/budgets/{id}': {
      parameters: [idParam],
      patch: {
        tags: ['Budgets'],
        summary: 'Cập nhật ngân sách',
        requestBody: body(ref('BudgetUpdate')),
        responses: { 200: json(ref('Budget')), ...E },
      },
      delete: {
        tags: ['Budgets'],
        summary: 'Xóa mềm ngân sách',
        responses: { 204: noContent, ...E },
      },
    },

    // ─── Savings goals ───────────────────────────────────────────────────────
    '/savings-goals': {
      get: {
        tags: ['Savings'],
        summary: 'Danh sách mục tiêu tiết kiệm',
        responses: { 200: json(arr(ref('SavingsGoal'))), ...E },
      },
      post: {
        tags: ['Savings'],
        summary: 'Tạo mục tiêu tiết kiệm',
        requestBody: body(ref('SavingsGoalInput')),
        responses: { 201: json(ref('SavingsGoal')), ...E },
      },
    },
    '/savings-goals/{id}': {
      parameters: [idParam],
      get: {
        tags: ['Savings'],
        summary: 'Chi tiết mục tiêu',
        responses: { 200: json(ref('SavingsGoal')), ...E },
      },
      patch: {
        tags: ['Savings'],
        summary: 'Cập nhật mục tiêu',
        requestBody: body(ref('SavingsGoalUpdate')),
        responses: { 200: json(ref('SavingsGoal')), ...E },
      },
      delete: {
        tags: ['Savings'],
        summary: 'Xóa mềm mục tiêu',
        responses: { 204: noContent, ...E },
      },
    },
    '/savings-goals/{id}/deposit': {
      parameters: [idParam],
      post: {
        tags: ['Savings'],
        summary: 'Nạp tiền vào mục tiêu (idempotent theo transactionId)',
        requestBody: body(ref('SavingsTransferInput')),
        responses: { 200: json(ref('SavingsGoal')), ...E },
      },
    },
    '/savings-goals/{id}/withdraw': {
      parameters: [idParam],
      post: {
        tags: ['Savings'],
        summary: 'Rút tiền khỏi mục tiêu (idempotent theo transactionId)',
        requestBody: body(ref('SavingsTransferInput')),
        responses: { 200: json(ref('SavingsGoal')), ...E },
      },
    },

    // ─── Event groups ────────────────────────────────────────────────────────
    '/event-groups': {
      get: {
        tags: ['Events'],
        summary: 'Danh sách nhóm sự kiện',
        responses: { 200: json(arr(ref('EventGroup'))), ...E },
      },
      post: {
        tags: ['Events'],
        summary: 'Tạo nhóm sự kiện',
        requestBody: body(ref('EventGroupInput')),
        responses: { 201: json(ref('EventGroup')), ...E },
      },
    },
    '/event-groups/stats': {
      get: {
        tags: ['Events'],
        summary: 'Thống kê thời gian theo nhóm',
        parameters: [fromParam, toParam],
        responses: { 200: json({ type: 'object', additionalProperties: true }), ...E },
      },
    },
    '/event-groups/{id}': {
      parameters: [idParam],
      get: {
        tags: ['Events'],
        summary: 'Chi tiết nhóm sự kiện',
        responses: { 200: json(ref('EventGroup')), ...E },
      },
      patch: {
        tags: ['Events'],
        summary: 'Cập nhật nhóm sự kiện',
        requestBody: body(ref('EventGroupUpdate')),
        responses: { 200: json(ref('EventGroup')), ...E },
      },
      delete: {
        tags: ['Events'],
        summary: 'Xóa mềm nhóm sự kiện',
        responses: { 204: noContent, ...E },
      },
    },
    '/event-groups/{id}/stats': {
      parameters: [idParam],
      get: {
        tags: ['Events'],
        summary: 'Thống kê thời gian của một nhóm',
        parameters: [fromParam, toParam],
        responses: { 200: json({ type: 'object', additionalProperties: true }), ...E },
      },
    },

    // ─── Recurrence rules ────────────────────────────────────────────────────
    '/recurrence-rules': {
      get: {
        tags: ['Events'],
        summary: 'Danh sách quy tắc lặp',
        responses: { 200: json(arr(ref('RecurrenceRule'))), ...E },
      },
      post: {
        tags: ['Events'],
        summary: 'Tạo quy tắc lặp',
        requestBody: body(ref('RecurrenceRuleInput')),
        responses: { 201: json(ref('RecurrenceRule')), ...E },
      },
    },
    '/recurrence-rules/{id}': {
      parameters: [idParam],
      get: {
        tags: ['Events'],
        summary: 'Chi tiết quy tắc lặp',
        responses: { 200: json(ref('RecurrenceRule')), ...E },
      },
      patch: {
        tags: ['Events'],
        summary: 'Cập nhật quy tắc lặp',
        requestBody: body(ref('RecurrenceRuleUpdate')),
        responses: { 200: json(ref('RecurrenceRule')), ...E },
      },
      delete: {
        tags: ['Events'],
        summary: 'Xóa mềm quy tắc lặp',
        responses: { 204: noContent, ...E },
      },
    },

    // ─── Events ──────────────────────────────────────────────────────────────
    '/events': {
      get: {
        tags: ['Events'],
        summary: 'Các lần diễn ra của sự kiện trong khoảng thời gian',
        parameters: [
          fromParam,
          toParam,
          { name: 'view', in: 'query', schema: str({ enum: ['day', 'week', 'month'] }) },
          { name: 'date', in: 'query', schema: dt },
          { name: 'groupId', in: 'query', schema: uuid },
          { name: 'trangThai', in: 'query', schema: str({ enum: ['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED'] }) },
        ],
        responses: { 200: json(arr(ref('Event'))), ...E },
      },
      post: {
        tags: ['Events'],
        summary: 'Tạo sự kiện (hỗ trợ lặp lịch)',
        requestBody: body(ref('EventInput')),
        responses: { 201: json(ref('Event')), ...E },
      },
    },
    '/events/check-conflict': {
      post: {
        tags: ['Events'],
        summary: 'Kiểm tra trùng lịch',
        requestBody: body(ref('ConflictCheckInput')),
        responses: { 200: json({ type: 'object', additionalProperties: true }), ...E },
      },
    },
    '/events/{id}': {
      parameters: [idParam],
      get: {
        tags: ['Events'],
        summary: 'Chi tiết sự kiện',
        responses: { 200: json(ref('Event')), ...E },
      },
      patch: {
        tags: ['Events'],
        summary: 'Cập nhật sự kiện',
        requestBody: body(ref('EventUpdate')),
        responses: { 200: json(ref('Event')), ...E },
      },
      delete: {
        tags: ['Events'],
        summary: 'Xóa mềm sự kiện',
        responses: { 204: noContent, ...E },
      },
    },
    '/events/{id}/status': {
      parameters: [idParam],
      patch: {
        tags: ['Events'],
        summary: 'Cập nhật trạng thái sự kiện',
        requestBody: body(ref('EventStatusInput')),
        responses: { 200: json(ref('Event')), ...E },
      },
    },
    '/events/{id}/complete': {
      parameters: [idParam],
      patch: {
        tags: ['Events'],
        summary: 'Đánh dấu hoàn thành',
        responses: { 200: json(ref('Event')), ...E },
      },
    },
    '/events/{id}/reschedule': {
      parameters: [idParam],
      patch: {
        tags: ['Events'],
        summary: 'Dời lịch sự kiện',
        requestBody: body(ref('EventRescheduleInput')),
        responses: { 200: json(ref('Event')), ...E },
      },
    },
    '/events/{id}/transactions/{txId}': {
      parameters: [idParam, { name: 'txId', in: 'path', required: true, schema: uuid }],
      post: {
        tags: ['Events'],
        summary: 'Gắn giao dịch vào sự kiện',
        responses: { 200: json({ type: 'object', additionalProperties: true }), ...E },
      },
      delete: {
        tags: ['Events'],
        summary: 'Gỡ giao dịch khỏi sự kiện',
        responses: { 200: json({ type: 'object', additionalProperties: true }), ...E },
      },
    },

    // ─── Recurring bills ─────────────────────────────────────────────────────
    '/recurring-bills': {
      get: {
        tags: ['RecurringBills'],
        summary: 'Danh sách hóa đơn định kỳ',
        parameters: [{ name: 'isActive', in: 'query', schema: bool }],
        responses: { 200: json(arr(ref('RecurringBill'))), ...E },
      },
      post: {
        tags: ['RecurringBills'],
        summary: 'Tạo hóa đơn định kỳ',
        requestBody: body(ref('RecurringBillInput')),
        responses: { 201: json(ref('RecurringBill')), ...E },
      },
    },
    '/recurring-bills/{id}': {
      parameters: [idParam],
      get: {
        tags: ['RecurringBills'],
        summary: 'Chi tiết hóa đơn',
        responses: { 200: json(ref('RecurringBill')), ...E },
      },
      patch: {
        tags: ['RecurringBills'],
        summary: 'Cập nhật hóa đơn',
        requestBody: body(ref('RecurringBillUpdate')),
        responses: { 200: json(ref('RecurringBill')), ...E },
      },
      delete: {
        tags: ['RecurringBills'],
        summary: 'Xóa mềm hóa đơn',
        responses: { 204: noContent, ...E },
      },
    },
    '/recurring-bills/{id}/pay': {
      parameters: [idParam],
      post: {
        tags: ['RecurringBills'],
        summary: 'Thanh toán hóa đơn (idempotent theo transactionId)',
        requestBody: body(ref('BillPayInput')),
        responses: { 200: json({ type: 'object', additionalProperties: true }), ...E },
      },
    },

    // ─── Debts ───────────────────────────────────────────────────────────────
    '/debts': {
      get: {
        tags: ['Debts'],
        summary: 'Danh sách khoản nợ',
        parameters: [
          { name: 'status', in: 'query', schema: str({ enum: ['OPEN', 'PARTIAL', 'SETTLED'] }) },
          { name: 'type', in: 'query', schema: str({ enum: ['LEND', 'BORROW'] }) },
        ],
        responses: { 200: json(arr(ref('Debt'))), ...E },
      },
      post: {
        tags: ['Debts'],
        summary: 'Tạo khoản nợ',
        requestBody: body(ref('DebtInput')),
        responses: { 201: json(ref('Debt')), ...E },
      },
    },
    '/debts/summary': {
      get: {
        tags: ['Debts'],
        summary: 'Tổng hợp vay/cho vay',
        responses: { 200: json({ type: 'object', additionalProperties: true }), ...E },
      },
    },
    '/debts/{id}': {
      parameters: [idParam],
      get: {
        tags: ['Debts'],
        summary: 'Chi tiết khoản nợ',
        responses: { 200: json(ref('Debt')), ...E },
      },
      patch: {
        tags: ['Debts'],
        summary: 'Cập nhật khoản nợ',
        requestBody: body(ref('DebtUpdate')),
        responses: { 200: json(ref('Debt')), ...E },
      },
      delete: {
        tags: ['Debts'],
        summary: 'Xóa mềm khoản nợ',
        responses: { 204: noContent, ...E },
      },
    },
    '/debts/{id}/payments': {
      parameters: [idParam],
      post: {
        tags: ['Debts'],
        summary: 'Ghi nhận thanh toán (idempotent theo id)',
        requestBody: body(ref('DebtPaymentInput')),
        responses: { 201: json(ref('DebtPayment')), ...E },
      },
    },
    '/debts/{id}/payments/{paymentId}': {
      parameters: [idParam, { name: 'paymentId', in: 'path', required: true, schema: uuid }],
      delete: {
        tags: ['Debts'],
        summary: 'Xóa mềm khoản thanh toán',
        responses: { 204: noContent, ...E },
      },
    },

    // ─── Reminders ───────────────────────────────────────────────────────────
    '/reminders': {
      get: {
        tags: ['Reminders'],
        summary: 'Danh sách nhắc nhở',
        parameters: [{ name: 'isSent', in: 'query', schema: bool }],
        responses: { 200: json(arr(ref('Reminder'))), ...E },
      },
    },
    '/reminders/event': {
      post: {
        tags: ['Reminders'],
        summary: 'Tạo nhắc nhở cho sự kiện',
        requestBody: body(ref('ReminderEventInput')),
        responses: { 201: json(ref('Reminder')), ...E },
      },
    },
    '/reminders/bill': {
      post: {
        tags: ['Reminders'],
        summary: 'Tạo nhắc nhở cho hóa đơn',
        requestBody: body(ref('ReminderBillInput')),
        responses: { 201: json(ref('Reminder')), ...E },
      },
    },
    '/reminders/debt': {
      post: {
        tags: ['Reminders'],
        summary: 'Tạo nhắc nhở cho khoản nợ',
        requestBody: body(ref('ReminderDebtInput')),
        responses: { 201: json(ref('Reminder')), ...E },
      },
    },
    '/reminders/{id}': {
      parameters: [idParam],
      get: {
        tags: ['Reminders'],
        summary: 'Chi tiết nhắc nhở',
        responses: { 200: json(ref('Reminder')), ...E },
      },
      patch: {
        tags: ['Reminders'],
        summary: 'Cập nhật nhắc nhở',
        requestBody: body(ref('ReminderUpdate')),
        responses: { 200: json(ref('Reminder')), ...E },
      },
      delete: {
        tags: ['Reminders'],
        summary: 'Xóa nhắc nhở',
        responses: { 204: noContent, ...E },
      },
    },

    // ─── Notifications ───────────────────────────────────────────────────────
    '/notifications': {
      get: {
        tags: ['Notifications'],
        summary: 'Danh sách thông báo (phân trang)',
        parameters: [
          { name: 'isRead', in: 'query', schema: bool },
          { name: 'type', in: 'query', schema: str({ enum: ['REMINDER', 'BILL', 'DEBT', 'SAVINGS', 'BUDGET', 'SYSTEM'] }) },
          pageParam,
          limitParam(100),
        ],
        responses: { 200: json(paginated('Notification')), ...E },
      },
    },
    '/notifications/unread': {
      get: {
        tags: ['Notifications'],
        summary: 'Danh sách thông báo chưa đọc',
        responses: { 200: json(arr(ref('Notification'))), ...E },
      },
    },
    '/notifications/read-all': {
      post: {
        tags: ['Notifications'],
        summary: 'Đánh dấu tất cả đã đọc',
        responses: { 200: json({ type: 'object', additionalProperties: true }), ...E },
      },
    },
    '/notifications/read': {
      delete: {
        tags: ['Notifications'],
        summary: 'Xóa các thông báo đã đọc',
        responses: { 200: json({ type: 'object', additionalProperties: true }), ...E },
      },
    },
    '/notifications/{id}': {
      parameters: [idParam],
      get: {
        tags: ['Notifications'],
        summary: 'Chi tiết thông báo',
        responses: { 200: json(ref('Notification')), ...E },
      },
      delete: {
        tags: ['Notifications'],
        summary: 'Xóa thông báo',
        responses: { 204: noContent, ...E },
      },
    },
    '/notifications/{id}/read': {
      parameters: [idParam],
      patch: {
        tags: ['Notifications'],
        summary: 'Đánh dấu đã đọc',
        responses: { 200: json(ref('Notification')), ...E },
      },
    },
    '/notifications/{id}/unread': {
      parameters: [idParam],
      patch: {
        tags: ['Notifications'],
        summary: 'Đánh dấu chưa đọc',
        responses: { 200: json(ref('Notification')), ...E },
      },
    },

    // ─── Reports ─────────────────────────────────────────────────────────────
    '/reports/overview': {
      get: {
        tags: ['Reports'],
        summary: 'Báo cáo tổng quan',
        parameters: [fromParam, toParam],
        responses: { 200: json({ type: 'object', additionalProperties: true }), ...E },
      },
    },
    '/reports/cashflow': {
      get: {
        tags: ['Reports'],
        summary: 'Dòng tiền theo ngày/tuần/tháng',
        parameters: [
          fromParam,
          toParam,
          { name: 'groupBy', in: 'query', schema: str({ enum: ['day', 'week', 'month'], default: 'day' }) },
          { name: 'accountId', in: 'query', schema: uuid },
        ],
        responses: { 200: json({ type: 'object', additionalProperties: true }), ...E },
      },
    },
    '/reports/by-category': {
      get: {
        tags: ['Reports'],
        summary: 'Tỷ trọng theo danh mục',
        parameters: [
          fromParam,
          toParam,
          { name: 'type', in: 'query', schema: str({ enum: ['INCOME', 'EXPENSE'] }) },
          { name: 'accountId', in: 'query', schema: uuid },
        ],
        responses: { 200: json({ type: 'object', additionalProperties: true }), ...E },
      },
    },
    '/reports/by-account': {
      get: {
        tags: ['Reports'],
        summary: 'Dòng tiền theo ví',
        parameters: [fromParam, toParam],
        responses: { 200: json({ type: 'object', additionalProperties: true }), ...E },
      },
    },
    '/reports/events': {
      get: {
        tags: ['Reports'],
        summary: 'Thống kê thời gian & sự kiện',
        parameters: [fromParam, toParam],
        responses: { 200: json({ type: 'object', additionalProperties: true }), ...E },
      },
    },

    // ─── Dashboard, Settings & Uploads ───────────────────────────────────────
    '/dashboard': {
      get: {
        tags: ['Dashboard'],
        summary: 'Dữ liệu tổng hợp cho màn hình Home',
        parameters: [
          { name: 'month', in: 'query', schema: str({ example: '2026-12' }) },
          { name: 'upcomingDays', in: 'query', schema: int({ minimum: 1, maximum: 90, default: 7 }) },
          { name: 'recent', in: 'query', schema: int({ minimum: 1, maximum: 50, default: 10 }) },
        ],
        responses: { 200: json(ref('Dashboard')), ...E },
      },
    },
    '/settings': {
      get: {
        tags: ['Settings'],
        summary: 'Cài đặt người dùng (tự tạo mặc định nếu chưa có)',
        responses: { 200: json(ref('UserSettings')), ...E },
      },
      patch: {
        tags: ['Settings'],
        summary: 'Cập nhật một phần cài đặt',
        requestBody: body(ref('SettingsUpdate')),
        responses: { 200: json(ref('UserSettings')), ...E },
      },
    },
    '/uploads': {
      post: {
        tags: ['Uploads'],
        summary: 'Tải ảnh lên (body nhị phân, Content-Type image/*)',
        requestBody: {
          required: true,
          content: {
            'image/jpeg': { schema: { type: 'string', format: 'binary' } },
            'image/png': { schema: { type: 'string', format: 'binary' } },
            'image/webp': { schema: { type: 'string', format: 'binary' } },
            'image/gif': { schema: { type: 'string', format: 'binary' } },
            'image/avif': { schema: { type: 'string', format: 'binary' } },
          },
        },
        responses: {
          201: json(ref('UploadResult'), 'Đã lưu ảnh'),
          413: json(ref('Error'), 'Ảnh vượt quá UPLOAD_MAX_BYTES'),
          415: json(ref('Error'), 'Định dạng ảnh không hỗ trợ'),
          ...E,
        },
      },
    },
    '/uploads/{id}': {
      parameters: [idParam],
      get: {
        tags: ['Uploads'],
        summary: 'Xem ảnh đã tải lên (công khai theo UUID)',
        security: [],
        responses: {
          200: {
            description: 'Nội dung ảnh',
            content: { 'image/*': { schema: { type: 'string', format: 'binary' } } },
          },
          304: { description: 'Không thay đổi (ETag khớp)' },
          ...E,
        },
      },
      delete: {
        tags: ['Uploads'],
        summary: 'Xóa ảnh của chính mình',
        responses: { 204: noContent, ...E },
      },
    },

    // ─── System ──────────────────────────────────────────────────────────────
    '/system/categories': {
      get: {
        tags: ['System'],
        summary: 'Danh mục chuẩn đang hoạt động',
        security: [],
        parameters: [{ name: 'type', in: 'query', schema: str({ enum: ['INCOME', 'EXPENSE'] }) }],
        responses: { 200: json(arr({ type: 'object', additionalProperties: true })), ...E },
      },
    },
    '/system/icons': {
      get: {
        tags: ['System'],
        summary: 'Thư viện biểu tượng',
        security: [],
        parameters: [{ name: 'category', in: 'query', schema: str() }],
        responses: { 200: json(arr({ type: 'object', additionalProperties: true })), ...E },
      },
    },
    '/system/currencies': {
      get: {
        tags: ['System'],
        summary: 'Đơn vị tiền tệ đang hoạt động',
        security: [],
        responses: { 200: json(arr({ type: 'object', additionalProperties: true })), ...E },
      },
    },

    // ─── Admin ───────────────────────────────────────────────────────────────
    '/admin/users': {
      get: {
        tags: ['Admin'],
        summary: 'Danh sách người dùng',
        parameters: [
          { name: 'search', in: 'query', schema: str() },
          { name: 'isLocked', in: 'query', schema: bool },
          { name: 'role', in: 'query', schema: str({ enum: ['USER', 'ADMIN'] }) },
          pageParam,
          limitParam(100),
        ],
        responses: { 200: json({ type: 'object', additionalProperties: true }), ...E },
      },
    },
    '/admin/users/{id}': {
      parameters: [idParam],
      get: {
        tags: ['Admin'],
        summary: 'Chi tiết người dùng',
        responses: { 200: json({ type: 'object', additionalProperties: true }), ...E },
      },
    },
    '/admin/users/{id}/lock': {
      parameters: [idParam],
      patch: {
        tags: ['Admin'],
        summary: 'Khóa người dùng',
        requestBody: body(obj({ reason: str({ maxLength: 300 }) })),
        responses: { 200: json({ type: 'object', additionalProperties: true }), ...E },
      },
    },
    '/admin/users/{id}/unlock': {
      parameters: [idParam],
      patch: {
        tags: ['Admin'],
        summary: 'Mở khóa người dùng',
        responses: { 200: json({ type: 'object', additionalProperties: true }), ...E },
      },
    },
    '/admin/users/{id}/reset-password': {
      parameters: [idParam],
      post: {
        tags: ['Admin'],
        summary: 'Đặt lại mật khẩu người dùng',
        requestBody: body(obj({ newPassword: str({ minLength: 8, maxLength: 128 }) })),
        responses: { 200: json({ type: 'object', additionalProperties: true }), ...E },
      },
    },
    '/admin/users/{id}/role': {
      parameters: [idParam],
      patch: {
        tags: ['Admin'],
        summary: 'Đổi vai trò người dùng',
        requestBody: body(obj({ role: str({ enum: ['USER', 'ADMIN'] }) }, ['role'])),
        responses: { 200: json({ type: 'object', additionalProperties: true }), ...E },
      },
    },
    '/admin/users/{id}/logs': {
      parameters: [idParam],
      get: {
        tags: ['Admin'],
        summary: 'Nhật ký hoạt động của người dùng',
        parameters: [pageParam, limitParam(100)],
        responses: { 200: json({ type: 'object', additionalProperties: true }), ...E },
      },
    },
    '/admin/audit-logs': {
      get: {
        tags: ['Admin'],
        summary: 'Nhật ký hoạt động toàn hệ thống',
        parameters: [
          { name: 'userId', in: 'query', schema: uuid },
          { name: 'action', in: 'query', schema: str() },
          pageParam,
          limitParam(100),
        ],
        responses: { 200: json({ type: 'object', additionalProperties: true }), ...E },
      },
    },
    '/admin/notifications/broadcast': {
      post: {
        tags: ['Admin'],
        summary: 'Gửi thông báo toàn hệ thống',
        requestBody: body(ref('BroadcastInput')),
        responses: { 200: json({ type: 'object', additionalProperties: true }), ...E },
      },
    },
    '/admin/standard-categories': {
      get: {
        tags: ['Admin'],
        summary: 'Danh mục chuẩn (kể cả đã tắt)',
        parameters: [{ name: 'type', in: 'query', schema: str({ enum: ['INCOME', 'EXPENSE'] }) }],
        responses: { 200: json(arr({ type: 'object', additionalProperties: true })), ...E },
      },
      post: {
        tags: ['Admin'],
        summary: 'Tạo danh mục chuẩn',
        requestBody: body(ref('StandardCategoryInput')),
        responses: { 201: json({ type: 'object', additionalProperties: true }), ...E },
      },
    },
    '/admin/standard-categories/{id}': {
      parameters: [idParam],
      patch: {
        tags: ['Admin'],
        summary: 'Cập nhật danh mục chuẩn',
        requestBody: body(ref('StandardCategoryInput')),
        responses: { 200: json({ type: 'object', additionalProperties: true }), ...E },
      },
      delete: {
        tags: ['Admin'],
        summary: 'Xóa danh mục chuẩn',
        responses: { 204: noContent, ...E },
      },
    },
    '/admin/icons': {
      get: {
        tags: ['Admin'],
        summary: 'Thư viện biểu tượng (admin)',
        parameters: [{ name: 'category', in: 'query', schema: str() }],
        responses: { 200: json(arr({ type: 'object', additionalProperties: true })), ...E },
      },
      post: {
        tags: ['Admin'],
        summary: 'Tạo biểu tượng',
        requestBody: body(ref('IconInput')),
        responses: { 201: json({ type: 'object', additionalProperties: true }), ...E },
      },
    },
    '/admin/icons/{id}': {
      parameters: [idParam],
      patch: {
        tags: ['Admin'],
        summary: 'Cập nhật biểu tượng',
        requestBody: body(ref('IconInput')),
        responses: { 200: json({ type: 'object', additionalProperties: true }), ...E },
      },
      delete: {
        tags: ['Admin'],
        summary: 'Xóa biểu tượng',
        responses: { 204: noContent, ...E },
      },
    },
    '/admin/currencies': {
      get: {
        tags: ['Admin'],
        summary: 'Đơn vị tiền tệ (admin)',
        responses: { 200: json(arr({ type: 'object', additionalProperties: true })), ...E },
      },
      post: {
        tags: ['Admin'],
        summary: 'Tạo đơn vị tiền tệ',
        requestBody: body(ref('CurrencyInput')),
        responses: { 201: json({ type: 'object', additionalProperties: true }), ...E },
      },
    },
    '/admin/currencies/{id}': {
      parameters: [idParam],
      patch: {
        tags: ['Admin'],
        summary: 'Cập nhật đơn vị tiền tệ',
        requestBody: body(ref('CurrencyInput')),
        responses: { 200: json({ type: 'object', additionalProperties: true }), ...E },
      },
      delete: {
        tags: ['Admin'],
        summary: 'Xóa đơn vị tiền tệ',
        responses: { 204: noContent, ...E },
      },
    },
    '/admin/scheduler/run': {
      post: {
        tags: ['Admin'],
        summary: 'Chạy ngay tác vụ scheduler',
        responses: { 200: json({ type: 'object', additionalProperties: true }), ...E },
      },
    },

    // ─── Sync ────────────────────────────────────────────────────────────────
    '/sync/state': {
      get: {
        tags: ['Sync'],
        summary: 'Thông tin giao thức đồng bộ',
        responses: { 200: json(ref('SyncState')), ...E },
      },
    },
    '/sync/pull': {
      get: {
        tags: ['Sync'],
        summary: 'Lấy thay đổi gia tăng (kể cả tombstone)',
        parameters: [
          { name: 'cursor', in: 'query', schema: str(), description: 'Opaque cursor từ lần pull trước' },
          { name: 'limit', in: 'query', schema: int({ minimum: 1, maximum: 500, default: 200 }) },
          { name: 'entities', in: 'query', schema: str(), description: 'Danh sách entity cách nhau dấu phẩy' },
        ],
        responses: { 200: json(ref('SyncPull')), ...E },
      },
    },
    '/sync/reference': {
      get: {
        tags: ['Sync'],
        summary: 'Dữ liệu tham chiếu để cache offline',
        responses: { 200: json({ type: 'object', additionalProperties: true }), ...E },
      },
    },
    '/sync/push': {
      post: {
        tags: ['Sync'],
        summary: 'Chạy lại hàng đợi thao tác offline (idempotent)',
        requestBody: body(ref('SyncPushInput')),
        responses: {
          200: json(obj({ results: arr(ref('SyncPushResult')) })),
          ...E,
        },
      },
    },
  },
};
