import { api } from './client.js';

const qs = (params = {}) => {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') sp.set(k, String(v));
  });
  const str = sp.toString();
  return str ? `?${str}` : '';
};

export const dashboardApi = {
  get: (params) => api.get(`/dashboard${qs(params)}`),
};

export const accountsApi = {
  list: (params) => api.get(`/accounts${qs(params)}`),
  summary: () => api.get('/accounts/summary'),
  get: (id) => api.get(`/accounts/${id}`),
  transactions: (id, params) => api.get(`/accounts/${id}/transactions${qs(params)}`),
  stats: (id, params) => api.get(`/accounts/${id}/stats${qs(params)}`),
  create: (data) => api.post('/accounts', data),
  update: (id, data) => api.patch(`/accounts/${id}`, data),
  lock: (id, data) => api.patch(`/accounts/${id}/lock`, data ?? {}),
  unlock: (id) => api.patch(`/accounts/${id}/unlock`, {}),
  remove: (id, transferToAccountId) =>
    api.delete(`/accounts/${id}${qs({ transferToAccountId })}`),
};

export const categoriesApi = {
  list: (params) => api.get(`/categories${qs(params)}`),
  create: (data) => api.post('/categories', data),
  createChild: (parentId, data) => api.post(`/categories/${parentId}/children`, data),
  update: (id, data) => api.patch(`/categories/${id}`, data),
  remove: (id) => api.delete(`/categories/${id}`),
};

export const transactionsApi = {
  list: (params) => api.get(`/transactions${qs(params)}`),
  summary: (params) => api.get(`/transactions/summary${qs(params)}`),
  get: (id) => api.get(`/transactions/${id}`),
  create: (data) => api.post('/transactions', data),
  update: (id, data) => api.patch(`/transactions/${id}`, data),
  remove: (id) => api.delete(`/transactions/${id}`),
};

export const transfersApi = {
  list: (params) => api.get(`/transfers${qs(params)}`),
  create: (data) => api.post('/transfers', data),
  update: (id, data) => api.patch(`/transfers/${id}`, data),
  remove: (id) => api.delete(`/transfers/${id}`),
};

export const budgetsApi = {
  list: (month) => api.get(`/budgets${qs({ month })}`),
  upsert: (data) => api.put('/budgets', data),
  update: (id, data) => api.patch(`/budgets/${id}`, data),
  renew: (sourceMonth) => api.post('/budgets/renew', sourceMonth ? { sourceMonth } : {}),
  remove: (id) => api.delete(`/budgets/${id}`),
};

export const savingsApi = {
  list: () => api.get('/savings-goals'),
  get: (id) => api.get(`/savings-goals/${id}`),
  create: (data) => api.post('/savings-goals', data),
  update: (id, data) => api.patch(`/savings-goals/${id}`, data),
  deposit: (id, data) => api.post(`/savings-goals/${id}/deposit`, data),
  withdraw: (id, data) => api.post(`/savings-goals/${id}/withdraw`, data),
  remove: (id) => api.delete(`/savings-goals/${id}`),
};

export const debtsApi = {
  list: (params) => api.get(`/debts${qs(params)}`),
  summary: () => api.get('/debts/summary'),
  get: (id) => api.get(`/debts/${id}`),
  create: (data) => api.post('/debts', data),
  update: (id, data) => api.patch(`/debts/${id}`, data),
  addPayment: (id, data) => api.post(`/debts/${id}/payments`, data),
  removePayment: (id, paymentId) => api.delete(`/debts/${id}/payments/${paymentId}`),
  remove: (id) => api.delete(`/debts/${id}`),
};

export const billsApi = {
  list: (params) => api.get(`/recurring-bills${qs(params)}`),
  get: (id) => api.get(`/recurring-bills/${id}`),
  create: (data) => api.post('/recurring-bills', data),
  update: (id, data) => api.patch(`/recurring-bills/${id}`, data),
  pay: (id, data) => api.post(`/recurring-bills/${id}/pay`, data ?? {}),
  remove: (id) => api.delete(`/recurring-bills/${id}`),
};

export const eventGroupsApi = {
  list: () => api.get('/event-groups'),
  stats: (params) => api.get(`/event-groups/stats${qs(params)}`),
  create: (data) => api.post('/event-groups', data),
  update: (id, data) => api.patch(`/event-groups/${id}`, data),
  remove: (id) => api.delete(`/event-groups/${id}`),
};

export const eventsApi = {
  list: (params) => api.get(`/events${qs(params)}`),
  get: (id) => api.get(`/events/${id}`),
  checkConflict: (data) => api.post('/events/check-conflict', data),
  create: (data) => api.post('/events', data),
  update: (id, data) => api.patch(`/events/${id}`, data),
  updateStatus: (id, data) => api.patch(`/events/${id}/status`, data),
  complete: (id) => api.patch(`/events/${id}/complete`, {}),
  reschedule: (id, data) => api.patch(`/events/${id}/reschedule`, data),
  linkTransaction: (id, txId) => api.post(`/events/${id}/transactions/${txId}`, {}),
  unlinkTransaction: (id, txId) => api.delete(`/events/${id}/transactions/${txId}`),
  remove: (id) => api.delete(`/events/${id}`),
};

export const remindersApi = {
  list: (params) => api.get(`/reminders${qs(params)}`),
  createForEvent: (data) => api.post('/reminders/event', data),
  createForBill: (data) => api.post('/reminders/bill', data),
  createForDebt: (data) => api.post('/reminders/debt', data),
  update: (id, data) => api.patch(`/reminders/${id}`, data),
  remove: (id) => api.delete(`/reminders/${id}`),
};

export const notificationsApi = {
  list: (params) => api.get(`/notifications${qs(params)}`),
  unread: () => api.get('/notifications/unread'),
  markRead: (id) => api.patch(`/notifications/${id}/read`, {}),
  markUnread: (id) => api.patch(`/notifications/${id}/unread`, {}),
  readAll: () => api.post('/notifications/read-all', {}),
  deleteRead: () => api.delete('/notifications/read'),
  remove: (id) => api.delete(`/notifications/${id}`),
};

export const reportsApi = {
  overview: (params) => api.get(`/reports/overview${qs(params)}`),
  cashflow: (params) => api.get(`/reports/cashflow${qs(params)}`),
  byCategory: (params) => api.get(`/reports/by-category${qs(params)}`),
  byAccount: (params) => api.get(`/reports/by-account${qs(params)}`),
  events: (params) => api.get(`/reports/events${qs(params)}`),
};

export const systemApi = {
  categories: (params) => api.get(`/system/categories${qs(params)}`),
  icons: (params) => api.get(`/system/icons${qs(params)}`),
  currencies: () => api.get('/system/currencies'),
};

export const adminApi = {
  listUsers: (params) => api.get(`/admin/users${qs(params)}`),
  getUser: (id) => api.get(`/admin/users/${id}`),
  lockUser: (id, reason) => api.patch(`/admin/users/${id}/lock`, { reason }),
  unlockUser: (id) => api.patch(`/admin/users/${id}/unlock`, {}),
  resetUserPassword: (id, newPassword) =>
    api.post(`/admin/users/${id}/reset-password`, newPassword ? { newPassword } : {}),
  updateUserRole: (id, role) => api.patch(`/admin/users/${id}/role`, { role }),
  userLogs: (id, params) => api.get(`/admin/users/${id}/logs${qs(params)}`),
  auditLogs: (params) => api.get(`/admin/audit-logs${qs(params)}`),
  broadcast: (data) => api.post('/admin/notifications/broadcast', data),
  listStandardCategories: (params) => api.get(`/admin/standard-categories${qs(params)}`),
  createStandardCategory: (data) => api.post('/admin/standard-categories', data),
  updateStandardCategory: (id, data) => api.patch(`/admin/standard-categories/${id}`, data),
  deleteStandardCategory: (id) => api.delete(`/admin/standard-categories/${id}`),
  listIcons: (params) => api.get(`/admin/icons${qs(params)}`),
  createIcon: (data) => api.post('/admin/icons', data),
  updateIcon: (id, data) => api.patch(`/admin/icons/${id}`, data),
  deleteIcon: (id) => api.delete(`/admin/icons/${id}`),
  listCurrencies: () => api.get('/admin/currencies'),
  createCurrency: (data) => api.post('/admin/currencies', data),
  updateCurrency: (id, data) => api.patch(`/admin/currencies/${id}`, data),
  deleteCurrency: (id) => api.delete(`/admin/currencies/${id}`),
  runScheduler: () => api.post('/admin/scheduler/run', {}),
};
