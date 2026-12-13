import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  BarChart2,
  Edit2,
  EyeOff,
  Lock,
  Plus,
  Trash2,
  Unlock,
  Wallet,
} from 'lucide-react';
import { accountsApi, systemApi } from '../../../api/lifeApi.js';
import { useQueryClient } from '../../../app/providers.jsx';
import { formatDateTime, formatVND } from '../../../lib/format.js';
import { Button } from '../../../components/ui/Button.jsx';
import { Input } from '../../../components/ui/Input.jsx';
import { Select } from '../../../components/ui/Select.jsx';
import { Modal } from '../../../components/ui/Modal.jsx';
import { Badge } from '../../../components/ui/Badge.jsx';
import { EmptyState } from '../../../components/ui/EmptyState.jsx';
import { useToast } from '../../../components/ui/Toast.jsx';
import { WalletIcon } from '../../../lib/categoryIconRegistry.jsx';

const ACCOUNT_TYPES = [
  { value: 'CASH', label: 'Tiền mặt' },
  { value: 'BANK', label: 'Ngân hàng' },
  { value: 'EWALLET', label: 'Ví điện tử' },
  { value: 'CREDIT', label: 'Thẻ tín dụng' },
  { value: 'SAVINGS', label: 'Tiết kiệm' },
];

const ICON_PRESETS = ['💵', '🏦', '📱', '💳', '🐷', '💎', '🪙'];
const COLOR_PRESETS = ['#2563eb', '#16a34a', '#ca8a04', '#dc2626', '#9333ea', '#0d9488'];

const EMPTY_FORM = {
  name: '',
  type: 'CASH',
  currency: 'VND',
  initialBalance: '0',
  icon: '💵',
  color: '#2563eb',
  isHidden: false,
};

export default function AccountsPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [transferToId, setTransferToId] = useState('');
  const [detailTarget, setDetailTarget] = useState(null);
  const [detailTab, setDetailTab] = useState('stats');

  const { data: summaryData, isLoading } = useQuery({
    queryKey: ['accounts', 'summary'],
    queryFn: accountsApi.summary,
  });

  const { data: currencies = [] } = useQuery({
    queryKey: ['system', 'currencies'],
    queryFn: systemApi.currencies,
  });

  const { data: detailStats } = useQuery({
    queryKey: ['accounts', detailTarget?.id, 'stats'],
    queryFn: () => accountsApi.stats(detailTarget.id),
    enabled: Boolean(detailTarget?.id),
  });

  const { data: detailTxs } = useQuery({
    queryKey: ['accounts', detailTarget?.id, 'transactions'],
    queryFn: () => accountsApi.transactions(detailTarget.id, { page: 1, limit: 30 }),
    enabled: Boolean(detailTarget?.id && detailTab === 'txs'),
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['accounts'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const saveMut = useMutation({
    mutationFn: (payload) =>
      editing ? accountsApi.update(editing.id, payload) : accountsApi.create(payload),
    onSuccess: () => {
      invalidateAll();
      setFormOpen(false);
      toast.success(editing ? 'Đã cập nhật ví tiền' : 'Đã tạo ví tiền mới');
    },
    onError: (err) => toast.error(err.message),
  });

  const lockMut = useMutation({
    mutationFn: ({ id, lock }) =>
      lock ? accountsApi.lock(id, { hideFromTransactions: true }) : accountsApi.unlock(id),
    onSuccess: (_, vars) => {
      invalidateAll();
      toast.success(vars.lock ? 'Đã khóa và ẩn ví khỏi thu/chi' : 'Đã mở khóa ví');
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteMut = useMutation({
    mutationFn: ({ id, targetId }) => accountsApi.remove(id, targetId || undefined),
    onSuccess: () => {
      invalidateAll();
      setDeleteTarget(null);
      setTransferToId('');
      toast.success('Đã xóa ví tiền');
    },
    onError: (err) => toast.error(err.message),
  });

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const openEdit = (acc) => {
    setEditing(acc);
    setForm({
      name: acc.name,
      type: acc.type,
      currency: acc.currency,
      initialBalance: String(acc.initialBalance ?? 0),
      icon: acc.icon || '💵',
      color: acc.color || '#2563eb',
      isHidden: Boolean(acc.isHidden),
    });
    setFormOpen(true);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    saveMut.mutate({
      name: form.name,
      type: form.type,
      currency: form.currency,
      initialBalance: Number(form.initialBalance || 0),
      icon: form.icon || null,
      color: form.color || null,
      isHidden: form.isHidden,
    });
  };

  const accounts = summaryData?.accounts ?? [];
  const otherAccounts = accounts.filter((a) => a.id !== deleteTarget?.id);

  return (
    <div className="space-y-4 md:space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="hidden md:block">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-slate-100">Quản lý ví tiền</h1>
          <p className="text-sm text-gray-500 dark:text-slate-400">
            Theo dõi số dư, khóa/ẩn ví và thống kê dòng tiền theo từng ví
          </p>
        </div>
        <Button className="self-start sm:self-auto" onClick={openCreate}>
          <Plus className="w-4 h-4" />
          Thêm ví mới
        </Button>
      </header>

      {/* Summary */}
      <section className="grid grid-cols-2 sm:grid-cols-3 gap-3 md:gap-4">
        <div className="col-span-2 rounded-2xl bg-gradient-to-br from-[#228B22] via-[#2E9B3A] to-[#1A6E1A] p-4 sm:col-span-1 sm:p-5 text-white shadow-[0_10px_24px_-8px_rgba(34,139,34,0.45)]">
          <p className="text-xs font-medium text-green-100">Tổng số dư các ví</p>
          <p className="text-xl sm:text-2xl font-bold mt-1">
            {formatVND(summaryData?.totalBalance ?? 0)}
          </p>
        </div>
        <div className="card p-3.5 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Ví đang hoạt động</p>
          <p className="text-xl sm:text-2xl font-bold text-emerald-600 mt-1">{summaryData?.activeCount ?? 0}</p>
        </div>
        <div className="card p-3.5 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Ví đã khóa / lưu trữ</p>
          <p className="text-xl sm:text-2xl font-bold text-slate-600 dark:text-slate-300 mt-1">
            {summaryData?.lockedCount ?? 0}
          </p>
        </div>
      </section>

      {isLoading ? (
        <div className="card py-10 text-center text-sm text-slate-500">Đang tải danh sách ví...</div>
      ) : accounts.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Wallet}
            title="Chưa có ví tiền nào"
            description="Hãy thêm ví tiền mặt, ngân hàng hoặc ví điện tử để bắt đầu quản lý."
            action={<Button onClick={openCreate}>Thêm ví đầu tiên</Button>}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {accounts.map((acc) => {
            const typeLabel = ACCOUNT_TYPES.find((t) => t.value === acc.type)?.label ?? acc.type;
            return (
              <div
                key={acc.id}
                className={`card flex flex-col justify-between gap-4 ${
                  !acc.isActive ? 'opacity-75 border-dashed' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <WalletIcon type={acc.type || acc.name} size="md" />
                    <div className="min-w-0">
                      <h3 className="font-bold text-slate-900 dark:text-slate-100 truncate">
                        {acc.name}
                      </h3>
                      <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                        <Badge tone="blue">{typeLabel}</Badge>
                        {!acc.isActive && <Badge tone="red">Đã khóa</Badge>}
                        {acc.isHidden && (
                          <Badge tone="amber">
                            <EyeOff className="w-3 h-3" /> Ẩn thu/chi
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <p className="text-xs text-gray-400">Số dư hiện tại</p>
                  <p className="text-xl font-bold text-gray-900 dark:text-slate-100">
                    {formatVND(acc.balance, acc.currency)}
                  </p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    Số dư ban đầu: {formatVND(acc.initialBalance, acc.currency)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-3 border-t border-gray-100 dark:border-slate-800">
                  <Button
                    variant="ghost"
                    className="text-xs px-2.5 py-1.5"
                    onClick={() => {
                      setDetailTarget(acc);
                      setDetailTab('stats');
                    }}
                  >
                    <BarChart2 className="w-3.5 h-3.5" />
                    Dòng tiền
                  </Button>
                  <Button
                    variant="ghost"
                    className="text-xs px-2.5 py-1.5"
                    onClick={() => openEdit(acc)}
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    Sửa
                  </Button>
                  <Button
                    variant="ghost"
                    className="text-xs px-2.5 py-1.5"
                    onClick={() => lockMut.mutate({ id: acc.id, lock: acc.isActive })}
                  >
                    {acc.isActive ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                    {acc.isActive ? 'Khóa' : 'Mở'}
                  </Button>
                  <Button
                    variant="ghost"
                    className="text-xs px-2.5 py-1.5 text-red-600 hover:bg-red-50 ml-auto"
                    onClick={() => {
                      setDeleteTarget(acc);
                      setTransferToId('');
                    }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Thêm / Sửa Ví */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Chỉnh sửa ví tiền' : 'Thêm ví tiền mới'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Tên ví *"
            required
            containerClassName="mb-0"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            placeholder="Ví dụ: Techcombank, Tiền mặt..."
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Loại ví"
              containerClassName="mb-0"
              value={form.type}
              onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
            >
              {ACCOUNT_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </Select>
            <Select
              label="Đơn vị tiền tệ"
              containerClassName="mb-0"
              value={form.currency}
              onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value }))}
            >
              {(currencies.length ? currencies : [{ code: 'VND', name: 'VND' }]).map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code}
                </option>
              ))}
            </Select>
          </div>
          <Input
            label="Số dư ban đầu"
            type="number"
            containerClassName="mb-0"
            value={form.initialBalance}
            onChange={(e) => setForm((f) => ({ ...f, initialBalance: e.target.value }))}
          />
          <div>
            <label className="label-text">Biểu tượng & Màu sắc</label>
            <div className="flex flex-wrap items-center gap-2">
              {ICON_PRESETS.map((ic) => (
                <button
                  key={ic}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, icon: ic }))}
                  className={`w-9 h-9 rounded-lg border text-lg flex items-center justify-center ${
                    form.icon === ic ? 'border-primary-600 bg-primary-50' : 'border-gray-200'
                  }`}
                >
                  {ic}
                </button>
              ))}
              <div className="flex items-center gap-1.5 ml-auto">
                {COLOR_PRESETS.map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, color: col }))}
                    className={`w-6 h-6 rounded-full border-2 ${
                      form.color === col ? 'border-gray-900 scale-110' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: col }}
                  />
                ))}
              </div>
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={form.isHidden}
              onChange={(e) => setForm((f) => ({ ...f, isHidden: e.target.checked }))}
              className="rounded border-gray-300 text-primary-600"
            />
            <span>Ẩn ví khỏi màn hình nhập thu/chi nhanh</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setFormOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={saveMut.isPending}>
              {saveMut.isPending ? 'Đang lưu...' : 'Lưu ví'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Xóa Ví (kèm tùy chọn chuyển dữ liệu) */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={`Xóa ví "${deleteTarget?.name}"`}
        subtitle="Bạn có thể chuyển toàn bộ giao dịch sang ví khác trước khi xóa"
      >
        <div className="space-y-4">
          {otherAccounts.length > 0 && (
            <Select
              label="Chuyển dữ liệu sang ví khác (tuỳ chọn)"
              containerClassName="mb-0"
              value={transferToId}
              onChange={(e) => setTransferToId(e.target.value)}
            >
              <option value="">-- Không chuyển (xóa luôn giao dịch của ví này) --</option>
              {otherAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({formatVND(a.balance, a.currency)})
                </option>
              ))}
            </Select>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Hủy
            </Button>
            <Button
              variant="danger"
              disabled={deleteMut.isPending}
              onClick={() =>
                deleteMut.mutate({ id: deleteTarget.id, targetId: transferToId })
              }
            >
              {deleteMut.isPending ? 'Đang xóa...' : 'Xác nhận xóa'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal Chi tiết Dòng tiền & Lịch sử giao dịch của Ví */}
      <Modal
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={`Chi tiết ví: ${detailTarget?.name}`}
        size="lg"
      >
        <div className="space-y-4">
          <div className="flex gap-2 border-b border-gray-200 dark:border-slate-800 pb-2">
            <Button
              variant={detailTab === 'stats' ? 'primary' : 'ghost'}
              className="text-xs px-3 py-1.5"
              onClick={() => setDetailTab('stats')}
            >
              Thống kê dòng tiền
            </Button>
            <Button
              variant={detailTab === 'txs' ? 'primary' : 'ghost'}
              className="text-xs px-3 py-1.5"
              onClick={() => setDetailTab('txs')}
            >
              Lịch sử giao dịch
            </Button>
          </div>

          {detailTab === 'stats' && detailStats && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
              <div className="p-3 rounded-lg bg-gray-50 dark:bg-slate-800">
                <p className="text-xs text-gray-500">Tổng thu</p>
                <p className="font-bold text-green-600 mt-1">
                  {formatVND(detailStats.totalIncome, detailStats.currency)}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-gray-50 dark:bg-slate-800">
                <p className="text-xs text-gray-500">Tổng chi</p>
                <p className="font-bold text-red-600 mt-1">
                  {formatVND(detailStats.totalExpense, detailStats.currency)}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-gray-50 dark:bg-slate-800">
                <p className="text-xs text-gray-500">Chuyển đến</p>
                <p className="font-bold text-green-600 mt-1">
                  {formatVND(detailStats.transferIn, detailStats.currency)}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-gray-50 dark:bg-slate-800">
                <p className="text-xs text-gray-500">Chuyển đi (gồm phí)</p>
                <p className="font-bold text-amber-600 mt-1">
                  {formatVND(detailStats.transferOut, detailStats.currency)}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-gray-50 dark:bg-slate-800">
                <p className="text-xs text-gray-500">Dòng tiền ròng</p>
                <p className="font-bold mt-1">
                  {formatVND(detailStats.netFlow, detailStats.currency)}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-primary-50 dark:bg-[#1B2A1C]/60">
                <p className="text-xs text-gray-500">Số dư hiện tại</p>
                <p className="font-bold text-primary-700 dark:text-[#78C67E] mt-1">
                  {formatVND(detailStats.currentBalance, detailStats.currency)}
                </p>
              </div>
            </div>
          )}

          {detailTab === 'txs' && (
            <ul className="divide-y divide-gray-100 dark:divide-slate-800 max-h-80 overflow-y-auto text-sm">
              {(detailTxs?.items ?? []).map((tx) => (
                <li key={tx.id} className="py-2.5 flex justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium truncate">
                      {tx.category?.name || tx.note || (tx.type === 'INCOME' ? 'Thu nhập' : 'Chi tiêu')}
                    </p>
                    <p className="text-xs text-gray-400">
                      {tx.note && tx.category?.name ? `${tx.note} · ` : ''}
                      {formatDateTime(tx.occurredAt)}
                    </p>
                  </div>
                  <span
                    className={`font-semibold shrink-0 ${
                      tx.type === 'INCOME' ? 'text-green-600' : 'text-red-600'
                    }`}
                  >
                    {tx.type === 'INCOME' ? '+' : '-'}
                    {formatVND(tx.amount)}
                  </span>
                </li>
              ))}
              {!(detailTxs?.items?.length) && (
                <li className="py-6 text-center text-gray-400">Chưa có giao dịch nào ở ví này.</li>
              )}
            </ul>
          )}
        </div>
      </Modal>
    </div>
  );
}
