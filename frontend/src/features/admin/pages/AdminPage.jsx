import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Activity,
  Coins,
  FolderTree,
  KeyRound,
  Lock,
  Megaphone,
  Play,
  Plus,
  Search,
  Smile,
  Trash2,
  Unlock,
  UserCog,
  Users,
} from 'lucide-react';
import { adminApi } from '../../../api/lifeApi.js';
import { useQueryClient } from '../../../app/providers.jsx';
import { getCurrentUserId } from '../../../store/useAuthStore.js';
import { formatDateTime } from '../../../lib/format.js';
import { Button } from '../../../components/ui/Button.jsx';
import { Input } from '../../../components/ui/Input.jsx';
import { Select } from '../../../components/ui/Select.jsx';
import { Modal } from '../../../components/ui/Modal.jsx';
import { Badge } from '../../../components/ui/Badge.jsx';
import { useToast } from '../../../components/ui/Toast.jsx';

const TABS = [
  { id: 'users', label: 'Người dùng', icon: Users },
  { id: 'broadcast', label: 'Thông báo HT', icon: Megaphone },
  { id: 'data', label: 'Dữ liệu chuẩn', icon: FolderTree },
  { id: 'logs', label: 'Nhật ký HĐ', icon: Activity },
];

export default function AdminPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const currentUserId = getCurrentUserId();
  const [tab, setTab] = useState('users');
  const [search, setSearch] = useState('');
  const [userLogsTarget, setUserLogsTarget] = useState(null);
  const [tempPassInfo, setTempPassInfo] = useState(null);

  // Broadcast form
  const [broadcast, setBroadcast] = useState({ title: '', content: '', type: 'SYSTEM' });

  // Standard data forms
  const [catForm, setCatForm] = useState({ name: '', type: 'EXPENSE', icon: '📦', color: '#4ECDC4' });
  const [iconForm, setIconForm] = useState({ code: '', name: '', category: 'EXPENSE' });
  const [curForm, setCurForm] = useState({ code: '', name: '', symbol: '', exchangeRate: '1' });

  const { data: usersData, isLoading: loadingUsers } = useQuery({
    queryKey: ['admin', 'users', search],
    queryFn: () => adminApi.listUsers({ search, limit: 50 }),
    enabled: tab === 'users',
  });

  const { data: userLogsData, isLoading: loadingUserLogs } = useQuery({
    queryKey: ['admin', 'user-logs', userLogsTarget?.id],
    queryFn: () => adminApi.userLogs(userLogsTarget.id, { limit: 30 }),
    enabled: Boolean(userLogsTarget),
  });

  const { data: auditLogsData, isLoading: loadingAuditLogs } = useQuery({
    queryKey: ['admin', 'audit-logs'],
    queryFn: () => adminApi.auditLogs({ limit: 50 }),
    enabled: tab === 'logs',
  });

  const { data: stdCats = [] } = useQuery({
    queryKey: ['admin', 'standard-categories'],
    queryFn: () => adminApi.listStandardCategories(),
    enabled: tab === 'data',
  });
  const { data: icons = [] } = useQuery({
    queryKey: ['admin', 'icons'],
    queryFn: () => adminApi.listIcons(),
    enabled: tab === 'data',
  });
  const { data: currencies = [] } = useQuery({
    queryKey: ['admin', 'currencies'],
    queryFn: () => adminApi.listCurrencies(),
    enabled: tab === 'data',
  });

  const invalidateAdmin = () => queryClient.invalidateQueries({ queryKey: ['admin'] });

  const lockMut = useMutation({
    mutationFn: ({ id, lock }) =>
      lock ? adminApi.lockUser(id, 'Khóa bởi Admin') : adminApi.unlockUser(id),
    onSuccess: (_, v) => {
      invalidateAdmin();
      toast.success(v.lock ? 'Đã khóa tài khoản' : 'Đã mở khóa tài khoản');
    },
    onError: (err) => toast.error(err.message),
  });

  const resetPassMut = useMutation({
    mutationFn: (id) => adminApi.resetUserPassword(id),
    onSuccess: (res) => {
      invalidateAdmin();
      setTempPassInfo(res);
      toast.success(`Đã cấp lại mật khẩu cho ${res.email}`);
    },
    onError: (err) => toast.error(err.message),
  });

  const updateRoleMut = useMutation({
    mutationFn: ({ id, role }) => adminApi.updateUserRole(id, role),
    onSuccess: (res) => {
      invalidateAdmin();
      toast.success(`Đã đổi quyền ${res.email} thành ${res.role}`);
    },
    onError: (err) => toast.error(err.message),
  });

  const broadcastMut = useMutation({
    mutationFn: (payload) => adminApi.broadcast(payload),
    onSuccess: (res) => {
      setBroadcast({ title: '', content: '', type: 'SYSTEM' });
      toast.success(`Đã gửi thông báo tới ${res.sentCount} người dùng`);
    },
    onError: (err) => toast.error(err.message),
  });

  const schedulerMut = useMutation({
    mutationFn: adminApi.runScheduler,
    onSuccess: (res) => {
      toast.success(
        `Đã chạy tự động: ${res.reminders} nhắc nhở, ${res.bills} hóa đơn, ${res.debts} nợ, ${res.budgetsRenewed} ngân sách`,
      );
    },
    onError: (err) => toast.error(err.message),
  });

  const createCatMut = useMutation({
    mutationFn: adminApi.createStandardCategory,
    onSuccess: () => {
      invalidateAdmin();
      setCatForm({ name: '', type: 'EXPENSE', icon: '📦', color: '#4ECDC4' });
      toast.success('Đã thêm danh mục chuẩn');
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteCatMut = useMutation({
    mutationFn: adminApi.deleteStandardCategory,
    onSuccess: () => {
      invalidateAdmin();
      toast.success('Đã xóa danh mục chuẩn');
    },
    onError: (err) => toast.error(err.message),
  });

  const createIconMut = useMutation({
    mutationFn: adminApi.createIcon,
    onSuccess: () => {
      invalidateAdmin();
      setIconForm({ code: '', name: '', category: 'EXPENSE' });
      toast.success('Đã thêm biểu tượng');
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteIconMut = useMutation({
    mutationFn: adminApi.deleteIcon,
    onSuccess: () => {
      invalidateAdmin();
      toast.success('Đã xóa biểu tượng');
    },
    onError: (err) => toast.error(err.message),
  });

  const createCurMut = useMutation({
    mutationFn: (p) => adminApi.createCurrency({ ...p, exchangeRate: Number(p.exchangeRate) }),
    onSuccess: () => {
      invalidateAdmin();
      setCurForm({ code: '', name: '', symbol: '', exchangeRate: '1' });
      toast.success('Đã thêm đơn vị tiền tệ');
    },
    onError: (err) => toast.error(err.message),
  });

  const updateRateMut = useMutation({
    mutationFn: ({ id, exchangeRate }) => adminApi.updateCurrency(id, { exchangeRate }),
    onSuccess: () => {
      invalidateAdmin();
      toast.success('Đã cập nhật tỷ giá tham chiếu');
    },
  });

  const deleteCurMut = useMutation({
    mutationFn: adminApi.deleteCurrency,
    onSuccess: () => {
      invalidateAdmin();
      toast.success('Đã xóa đơn vị tiền tệ');
    },
    onError: (err) => toast.error(err.message),
  });

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-slate-100">
            Quản trị hệ thống (Admin)
          </h1>
          <p className="text-sm text-gray-500 dark:text-slate-400">
            Quản lý người dùng, gửi thông báo toàn hệ thống và cấu hình dữ liệu chuẩn
          </p>
        </div>
        <Button variant="secondary" onClick={() => schedulerMut.mutate()} disabled={schedulerMut.isPending}>
          <Play className="w-4 h-4" />
          Chạy tác vụ tự động
        </Button>
      </header>

      <div className="flex gap-1.5 overflow-x-auto pb-1 border-b border-gray-200 dark:border-slate-800">
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`shrink-0 inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-t-lg border-b-2 ${
                tab === t.id
                  ? 'border-primary-600 text-primary-700 bg-primary-50/50 dark:text-blue-400 dark:bg-slate-900'
                  : 'border-transparent text-gray-500 hover:text-gray-800'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Quản lý người dùng */}
      {tab === 'users' && (
        <div className="space-y-4">
          <div className="card flex items-center gap-2">
            <Search className="w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Tìm kiếm theo email, tên, username, số điện thoại..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="flex-1 bg-transparent text-sm focus:outline-none"
            />
          </div>

          <div className="card p-0 overflow-hidden">
            {loadingUsers ? (
              <p className="py-10 text-center text-sm text-gray-500">Đang tải danh sách...</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-gray-50 dark:bg-slate-800/60 text-xs uppercase text-gray-500">
                    <tr>
                      <th className="px-4 py-3">Người dùng</th>
                      <th className="px-4 py-3">Quyền & Trạng thái</th>
                      <th className="px-4 py-3">Dữ liệu</th>
                      <th className="px-4 py-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                    {(usersData?.items ?? []).map((u) => (
                      <tr key={u.id}>
                        <td className="px-4 py-3">
                          <p className="font-medium">{u.name || '(Chưa đặt tên)'}</p>
                          <p className="text-xs text-gray-400">{u.email}</p>
                        </td>
                        <td className="px-4 py-3 space-x-1">
                          <Badge tone={u.role === 'ADMIN' ? 'purple' : 'blue'}>{u.role}</Badge>
                          <Badge tone={u.isLocked ? 'red' : 'green'}>
                            {u.isLocked ? 'Đã khóa' : 'Hoạt động'}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-xs text-gray-500">
                          {u.counts?.accounts ?? 0} ví · {u.counts?.transactions ?? 0} GD
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                          <Button
                            variant="ghost"
                            className="text-xs px-2 py-1"
                            onClick={() => {
                              const msg = u.isLocked
                                ? `Mở khóa tài khoản ${u.email}?`
                                : `Khóa tài khoản ${u.email}? Người dùng sẽ bị đăng xuất ngay.`;
                              if (window.confirm(msg)) lockMut.mutate({ id: u.id, lock: !u.isLocked });
                            }}
                            title={u.isLocked ? 'Mở khóa' : 'Khóa tài khoản'}
                          >
                            {u.isLocked ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                          </Button>
                          <Button
                            variant="ghost"
                            className="text-xs px-2 py-1"
                            onClick={() => {
                              if (window.confirm(`Cấp lại mật khẩu cho ${u.email}? Mọi phiên đăng nhập hiện tại sẽ bị thu hồi.`)) {
                                resetPassMut.mutate(u.id);
                              }
                            }}
                            title="Cấp lại mật khẩu"
                          >
                            <KeyRound className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            className="text-xs px-2 py-1"
                            onClick={() => setUserLogsTarget(u)}
                            title="Xem nhật ký"
                          >
                            <Activity className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            className="text-xs px-2 py-1"
                            disabled={u.id === currentUserId || updateRoleMut.isPending}
                            onClick={() => {
                              const nextRole = u.role === 'ADMIN' ? 'USER' : 'ADMIN';
                              const msg = nextRole === 'ADMIN'
                                ? `Cấp quyền ADMIN cho ${u.email}?`
                                : `Thu hồi quyền ADMIN của ${u.email}?`;
                              if (window.confirm(msg)) updateRoleMut.mutate({ id: u.id, role: nextRole });
                            }}
                            title={
                              u.id === currentUserId
                                ? 'Không thể tự đổi quyền của chính mình'
                                : u.role === 'ADMIN'
                                  ? 'Thu hồi quyền ADMIN'
                                  : 'Cấp quyền ADMIN'
                            }
                          >
                            <UserCog className="w-4 h-4" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                    {(usersData?.items ?? []).length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-4 py-10 text-center text-sm text-gray-500">
                          Không tìm thấy người dùng phù hợp.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Thông báo toàn hệ thống */}
      {tab === 'broadcast' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            broadcastMut.mutate(broadcast);
          }}
          className="card max-w-2xl space-y-4"
        >
          <h2 className="font-semibold text-base">Gửi thông báo tới toàn bộ người dùng</h2>
          <Input
            label="Tiêu đề thông báo *"
            required
            containerClassName="mb-0"
            value={broadcast.title}
            onChange={(e) => setBroadcast((b) => ({ ...b, title: e.target.value }))}
          />
          <div>
            <label className="label-text">Nội dung *</label>
            <textarea
              required
              rows={4}
              className="input-field"
              value={broadcast.content}
              onChange={(e) => setBroadcast((b) => ({ ...b, content: e.target.value }))}
            />
          </div>
          <Button type="submit" disabled={broadcastMut.isPending}>
            <Megaphone className="w-4 h-4" />
            {broadcastMut.isPending ? 'Đang gửi...' : 'Phát thông báo toàn hệ thống'}
          </Button>
        </form>
      )}

      {/* Tab 3: Dữ liệu hệ thống */}
      {tab === 'data' && (
        <div className="space-y-6">
          {/* Danh mục chuẩn */}
          <div className="card space-y-4">
            <h2 className="font-semibold text-base flex items-center gap-2">
              <FolderTree className="w-4 h-4" /> Danh mục chuẩn ({stdCats.length})
            </h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createCatMut.mutate(catForm);
              }}
              className="grid grid-cols-1 sm:grid-cols-4 gap-2"
            >
              <Input
                placeholder="Tên danh mục chuẩn"
                required
                containerClassName="mb-0"
                value={catForm.name}
                onChange={(e) => setCatForm((f) => ({ ...f, name: e.target.value }))}
              />
              <Select
                containerClassName="mb-0"
                value={catForm.type}
                onChange={(e) => setCatForm((f) => ({ ...f, type: e.target.value }))}
              >
                <option value="EXPENSE">Chi tiêu</option>
                <option value="INCOME">Thu nhập</option>
              </Select>
              <Input
                placeholder="Icon (emoji)"
                containerClassName="mb-0"
                value={catForm.icon}
                onChange={(e) => setCatForm((f) => ({ ...f, icon: e.target.value }))}
              />
              <Button type="submit" disabled={createCatMut.isPending}>
                <Plus className="w-4 h-4" /> Thêm
              </Button>
            </form>
            <div className="flex flex-wrap gap-2">
              {stdCats.map((c) => (
                <span
                  key={c.id}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 dark:border-slate-700 px-3 py-1.5 text-xs"
                >
                  <span>{c.icon || '📦'}</span>
                  <span>{c.name}</span>
                  <Badge tone={c.type === 'INCOME' ? 'green' : 'red'}>{c.type}</Badge>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`Xóa danh mục chuẩn "${c.name}"?`)) deleteCatMut.mutate(c.id);
                    }}
                    className="text-gray-400 hover:text-red-600 ml-1"
                    title="Xóa danh mục"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </span>
              ))}
            </div>
          </div>

          {/* Thư viện biểu tượng */}
          <div className="card space-y-4">
            <h2 className="font-semibold text-base flex items-center gap-2">
              <Smile className="w-4 h-4" /> Thư viện biểu tượng ({icons.length})
            </h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createIconMut.mutate(iconForm);
              }}
              className="grid grid-cols-1 sm:grid-cols-4 gap-2"
            >
              <Input
                placeholder="Mã (vd: coffee)"
                required
                containerClassName="mb-0"
                value={iconForm.code}
                onChange={(e) => setIconForm((f) => ({ ...f, code: e.target.value }))}
              />
              <Input
                placeholder="Biểu tượng (vd: ☕)"
                required
                containerClassName="mb-0"
                value={iconForm.name}
                onChange={(e) => setIconForm((f) => ({ ...f, name: e.target.value }))}
              />
              <Input
                placeholder="Nhóm (EXPENSE/WALLET...)"
                containerClassName="mb-0"
                value={iconForm.category}
                onChange={(e) => setIconForm((f) => ({ ...f, category: e.target.value }))}
              />
              <Button type="submit" disabled={createIconMut.isPending}>
                <Plus className="w-4 h-4" /> Thêm
              </Button>
            </form>
            <div className="flex flex-wrap gap-2">
              {icons.map((ic) => (
                <span
                  key={ic.id}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 dark:border-slate-700 px-2.5 py-1 text-xs"
                >
                  <span className="text-base">{ic.name}</span>
                  <span className="text-gray-500">{ic.code}</span>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`Xóa biểu tượng "${ic.code}"?`)) deleteIconMut.mutate(ic.id);
                    }}
                    className="text-gray-400 hover:text-red-600"
                    title="Xóa biểu tượng"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </span>
              ))}
            </div>
          </div>

          {/* Cấu hình đơn vị tiền tệ */}
          <div className="card space-y-4">
            <h2 className="font-semibold text-base flex items-center gap-2">
              <Coins className="w-4 h-4" /> Cấu hình đơn vị tiền tệ ({currencies.length})
            </h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createCurMut.mutate(curForm);
              }}
              className="grid grid-cols-1 sm:grid-cols-5 gap-2"
            >
              <Input
                placeholder="Mã (USD)"
                required
                maxLength={3}
                containerClassName="mb-0"
                value={curForm.code}
                onChange={(e) => setCurForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
              />
              <Input
                placeholder="Tên tiền tệ"
                required
                containerClassName="mb-0"
                value={curForm.name}
                onChange={(e) => setCurForm((f) => ({ ...f, name: e.target.value }))}
              />
              <Input
                placeholder="Ký hiệu ($)"
                required
                containerClassName="mb-0"
                value={curForm.symbol}
                onChange={(e) => setCurForm((f) => ({ ...f, symbol: e.target.value }))}
              />
              <Input
                placeholder="Tỷ giá (VND)"
                type="number"
                step="any"
                required
                containerClassName="mb-0"
                value={curForm.exchangeRate}
                onChange={(e) => setCurForm((f) => ({ ...f, exchangeRate: e.target.value }))}
              />
              <Button type="submit" disabled={createCurMut.isPending}>
                <Plus className="w-4 h-4" /> Thêm
              </Button>
            </form>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs uppercase text-gray-400">
                  <tr>
                    <th className="py-2">Mã</th>
                    <th className="py-2">Tên</th>
                    <th className="py-2">Ký hiệu</th>
                    <th className="py-2">Tỷ giá tham chiếu (VND)</th>
                    <th className="py-2 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                  {currencies.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2 font-semibold">{c.code}</td>
                      <td className="py-2">{c.name}</td>
                      <td className="py-2">{c.symbol}</td>
                      <td className="py-2">
                        <input
                          type="number"
                          step="any"
                          defaultValue={c.exchangeRate}
                          onBlur={(e) => {
                            const val = Number(e.target.value);
                            if (val > 0 && val !== c.exchangeRate) {
                              updateRateMut.mutate({ id: c.id, exchangeRate: val });
                            }
                          }}
                          className="input-field w-32 py-1 text-xs"
                        />
                      </td>
                      <td className="py-2 text-right">
                        {c.isDefault ? (
                          <span className="inline-block px-2 py-1 text-[11px] text-gray-400">Mặc định</span>
                        ) : (
                          <Button
                            variant="ghost"
                            className="text-xs px-2 py-1"
                            title="Xóa đơn vị tiền tệ"
                            disabled={deleteCurMut.isPending}
                            onClick={() => {
                              if (window.confirm(`Xóa đơn vị tiền tệ ${c.code} (${c.name})?`)) {
                                deleteCurMut.mutate(c.id);
                              }
                            }}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Nhật ký hoạt động */}
      {tab === 'logs' && (
        <div className="card">
          <h2 className="font-semibold text-base mb-3">Nhật ký hoạt động toàn hệ thống</h2>
          {loadingAuditLogs ? (
            <p className="py-8 text-center text-sm text-gray-500">Đang tải nhật ký...</p>
          ) : (
            <ul className="divide-y divide-gray-100 dark:divide-slate-800 text-sm">
              {(auditLogsData?.items ?? []).map((l) => (
                <li key={l.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <div>
                    <Badge tone="blue" className="mr-2">{l.action}</Badge>
                    <span className="font-medium">{l.user?.email || 'Hệ thống'}: </span>
                    <span className="text-gray-600 dark:text-slate-300">{l.detail}</span>
                  </div>
                  <span className="text-xs text-gray-400">{formatDateTime(l.createdAt)}</span>
                </li>
              ))}
              {!(auditLogsData?.items?.length) && (
                <li className="py-8 text-center text-sm text-gray-500">Chưa có hoạt động nào.</li>
              )}
            </ul>
          )}
        </div>
      )}

      {/* Modal mật khẩu tạm */}
      <Modal
        open={Boolean(tempPassInfo)}
        onClose={() => setTempPassInfo(null)}
        title="Đã cấp lại mật khẩu"
      >
        <div className="space-y-3 text-sm">
          <p>
            Tài khoản: <strong>{tempPassInfo?.email}</strong>
          </p>
          <div className="p-3 rounded-lg bg-gray-100 dark:bg-slate-800 font-mono text-center text-base font-bold select-all">
            {tempPassInfo?.temporaryPassword}
          </div>
          <p className="text-xs text-gray-500">
            Vui lòng gửi mật khẩu tạm này cho người dùng để đăng nhập lại.
          </p>
        </div>
      </Modal>

      {/* Modal nhật ký của 1 user */}
      <Modal
        open={Boolean(userLogsTarget)}
        onClose={() => setUserLogsTarget(null)}
        title={`Nhật ký: ${userLogsTarget?.email}`}
        size="lg"
      >
        <ul className="divide-y divide-gray-100 dark:divide-slate-800 text-sm max-h-96 overflow-y-auto">
          {loadingUserLogs && (
            <li className="py-6 text-center text-xs text-gray-400">Đang tải nhật ký...</li>
          )}
          {!loadingUserLogs && (userLogsData?.items ?? []).map((l) => (
            <li key={l.id} className="py-2 flex justify-between gap-2">
              <div>
                <Badge tone="blue" className="mr-2">{l.action}</Badge>
                <span>{l.detail}</span>
              </div>
              <span className="text-xs text-gray-400 shrink-0">{formatDateTime(l.createdAt)}</span>
            </li>
          ))}
          {!loadingUserLogs && !(userLogsData?.items?.length) && (
            <li className="py-6 text-center text-xs text-gray-400">Chưa có hoạt động nào.</li>
          )}
        </ul>
      </Modal>
    </div>
  );
}
