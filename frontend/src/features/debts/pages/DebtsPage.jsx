import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { CheckCircle2, Plus, Scale, Trash2 } from 'lucide-react';
import { accountsApi, debtsApi } from '../../../api/lifeApi.js';
import { useQueryClient } from '../../../app/providers.jsx';
import { formatDateShort, formatVND, toDateString } from '../../../lib/format.js';
import { Button } from '../../../components/ui/Button.jsx';
import { Input } from '../../../components/ui/Input.jsx';
import { Select } from '../../../components/ui/Select.jsx';
import { Modal } from '../../../components/ui/Modal.jsx';
import { Badge } from '../../../components/ui/Badge.jsx';
import { EmptyState } from '../../../components/ui/EmptyState.jsx';
import { useToast } from '../../../components/ui/Toast.jsx';

export default function DebtsPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [filterType, setFilterType] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [payTarget, setPayTarget] = useState(null);

  const [form, setForm] = useState({
    type: 'BORROW',
    counterparty: '',
    totalAmount: '',
    interestRate: '0',
    startDate: toDateString(),
    dueDate: '',
    accountId: '',
    remindMinutes: '1440',
    note: '',
  });

  const [payForm, setPayForm] = useState({
    amount: '',
    accountId: '',
    paidAt: toDateString(),
    note: '',
  });

  const { data: debts = [], isLoading } = useQuery({
    queryKey: ['debts', filterType, filterStatus],
    queryFn: () =>
      debtsApi.list({
        ...(filterType && { type: filterType }),
        ...(filterStatus && { status: filterStatus }),
      }),
  });

  const { data: summary } = useQuery({
    queryKey: ['debts', 'summary'],
    queryFn: debtsApi.summary,
  });

  const { data: activeAccounts = [] } = useQuery({
    queryKey: ['accounts', 'forTransaction'],
    queryFn: () => accountsApi.list({ forTransaction: true }),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['debts'] });
    queryClient.invalidateQueries({ queryKey: ['accounts'] });
    queryClient.invalidateQueries({ queryKey: ['transactions'] });
    queryClient.invalidateQueries({ queryKey: ['reminders'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const createMut = useMutation({
    mutationFn: (payload) => debtsApi.create(payload),
    onSuccess: () => {
      invalidate();
      setCreateOpen(false);
      toast.success('Đã tạo khoản nợ mới');
    },
    onError: (err) => toast.error(err.message),
  });

  const payMut = useMutation({
    mutationFn: ({ id, payload }) => debtsApi.addPayment(id, payload),
    onSuccess: () => {
      invalidate();
      setPayTarget(null);
      toast.success('Đã ghi nhận thanh toán');
    },
    onError: (err) => toast.error(err.message),
  });

  const removePaymentMut = useMutation({
    mutationFn: ({ debtId, paymentId }) => debtsApi.removePayment(debtId, paymentId),
    onSuccess: () => {
      invalidate();
      setPayTarget(null);
      toast.success('Đã xóa lần thanh toán');
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteMut = useMutation({
    mutationFn: (id) => debtsApi.remove(id),
    onSuccess: () => {
      invalidate();
      toast.success('Đã xóa khoản nợ');
    },
    onError: (err) => toast.error(err.message),
  });

  const openCreate = () => {
    setForm({
      type: 'BORROW',
      counterparty: '',
      totalAmount: '',
      interestRate: '0',
      startDate: toDateString(),
      dueDate: '',
      accountId: activeAccounts[0]?.id ?? '',
      remindMinutes: '1440',
      note: '',
    });
    setCreateOpen(true);
  };

  const openPay = (debt) => {
    setPayTarget(debt);
    setPayForm({
      amount: String(debt.remainingAmount),
      accountId: activeAccounts[0]?.id ?? '',
      paidAt: toDateString(),
      note: '',
    });
  };

  return (
    <div className="space-y-4 md:space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="hidden md:block">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-slate-100">Quản lý Sổ nợ</h1>
          <p className="text-sm text-gray-500 dark:text-slate-400">
            Theo dõi vay/cho vay, ghi nhận trả nợ cập nhật số dư ví và nhắc hạn chót
          </p>
        </div>
        <Button className="self-start sm:self-auto" onClick={openCreate}>
          <Plus className="w-4 h-4" />
          Tạo khoản vay / cho vay
        </Button>
      </header>

      {/* Tổng hợp */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="card">
          <p className="text-xs text-slate-500">Tổng phải trả (Đi vay)</p>
          <p className="text-lg sm:text-xl font-bold text-rose-500 mt-1">
            {formatVND(summary?.totalBorrow ?? 0)}
          </p>
        </div>
        <div className="card">
          <p className="text-xs text-slate-500">Tổng cần thu (Cho vay)</p>
          <p className="text-lg sm:text-xl font-bold text-emerald-600 mt-1">
            {formatVND(summary?.totalLend ?? 0)}
          </p>
        </div>
        <div className="card">
          <p className="text-xs text-slate-500">Nợ ròng</p>
          <p className="text-lg sm:text-xl font-bold text-[#228B22] mt-1">{formatVND(summary?.netDebt ?? 0)}</p>
        </div>
        <div className="card">
          <p className="text-xs text-slate-500">Quá hạn / Sắp đến hạn</p>
          <p className="text-lg sm:text-xl font-bold text-amber-500 mt-1">
            {summary?.overdueCount ?? 0} / {summary?.upcomingCount ?? 0}
          </p>
        </div>
      </section>

      {/* Bộ lọc */}
      <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:gap-3">
        <Select
          containerClassName="mb-0 w-full sm:w-44"
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
        >
          <option value="">Tất cả loại</option>
          <option value="BORROW">Mình đi vay</option>
          <option value="LEND">Mình cho vay</option>
        </Select>
        <Select
          containerClassName="mb-0 w-full sm:w-44"
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
        >
          <option value="">Tất cả trạng thái</option>
          <option value="OPEN">Chưa trả</option>
          <option value="PARTIAL">Trả một phần</option>
          <option value="SETTLED">Đã tất toán</option>
        </Select>
      </div>

      {isLoading ? (
        <div className="card py-10 text-center text-sm text-gray-500">Đang tải sổ nợ...</div>
      ) : debts.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Scale}
            title="Chưa có khoản nợ nào"
            action={<Button onClick={openCreate}>Thêm khoản nợ</Button>}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {debts.map((d) => {
            const pct =
              d.totalAmount > 0 ? Math.min(100, Math.round((d.paidAmount / d.totalAmount) * 100)) : 0;
            return (
              <div key={d.id} className="card space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={d.type === 'BORROW' ? 'red' : 'green'}>
                        {d.type === 'BORROW' ? 'Đi vay' : 'Cho vay'}
                      </Badge>
                      <Badge
                        tone={
                          d.status === 'SETTLED' ? 'green' : d.status === 'PARTIAL' ? 'amber' : 'gray'
                        }
                      >
                        {d.status === 'SETTLED'
                          ? 'Đã tất toán'
                          : d.status === 'PARTIAL'
                            ? 'Trả một phần'
                            : 'Đang mở'}
                      </Badge>
                    </div>
                    <h3 className="font-semibold text-base mt-1.5 truncate">{d.counterparty}</h3>
                    <p className="text-xs text-gray-400">
                      Ngày: {formatDateShort(d.startDate)}
                      {d.dueDate ? ` · Hạn: ${formatDateShort(d.dueDate)}` : ''}
                      {d.interestRate > 0 ? ` · Lãi ${d.interestRate}%/năm` : ''}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs text-gray-400">Còn lại</p>
                    <p className="font-bold text-lg text-gray-900 dark:text-slate-100">
                      {formatVND(d.remainingAmount)}
                    </p>
                    {d.interestAmount > 0 && (
                      <p className="text-[11px] text-amber-600">
                        Lãi tạm tính: {formatVND(d.interestAmount)}
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs text-gray-500 mb-1">
                    <span>Đã trả: {formatVND(d.paidAmount)}</span>
                    <span>Gốc: {formatVND(d.totalAmount)} ({pct}%)</span>
                  </div>
                  <div className="h-2 rounded-full bg-gray-200 dark:bg-slate-800 overflow-hidden">
                    <div className="h-full rounded-full bg-primary-600" style={{ width: `${pct}%` }} />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-gray-100 dark:border-slate-800">
                  <Button
                    variant={d.status === 'SETTLED' ? 'secondary' : 'primary'}
                    className="text-xs px-3 py-1.5"
                    onClick={() => openPay(d)}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {d.status === 'SETTLED'
                      ? 'Lịch sử trả'
                      : d.type === 'BORROW'
                        ? 'Ghi nhận trả nợ'
                        : 'Ghi nhận thu nợ'}
                  </Button>
                  <Button
                    variant="ghost"
                    className="px-2.5 py-1.5 text-xs text-red-600 hover:bg-red-50"
                    onClick={() => deleteMut.mutate(d.id)}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal tạo khoản vay/cho vay */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Tạo khoản vay / cho vay"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMut.mutate({
              type: form.type,
              counterparty: form.counterparty,
              totalAmount: Number(form.totalAmount),
              interestRate: Number(form.interestRate || 0),
              startDate: new Date(form.startDate).toISOString(),
              dueDate: form.dueDate ? new Date(form.dueDate).toISOString() : null,
              note: form.note || null,
              ...(form.accountId ? { accountId: form.accountId } : {}),
              ...(form.dueDate && form.remindMinutes
                ? { remindMinutes: Number(form.remindMinutes) }
                : {}),
            });
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-2">
            {[
              ['BORROW', 'Mình đi vay'],
              ['LEND', 'Mình cho vay'],
            ].map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setForm((f) => ({ ...f, type: val }))}
                className={`py-2 rounded-lg text-sm font-semibold border ${
                  form.type === val
                    ? 'bg-primary-50 border-primary-400 text-primary-700'
                    : 'border-gray-200 text-gray-500'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <Input
            label="Tên người giao dịch *"
            required
            containerClassName="mb-0"
            value={form.counterparty}
            onChange={(e) => setForm((f) => ({ ...f, counterparty: e.target.value }))}
            placeholder="Ví dụ: Anh Minh, Ngân hàng..."
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Số tiền gốc (VND) *"
              type="number"
              required
              min={1}
              containerClassName="mb-0"
              value={form.totalAmount}
              onChange={(e) => setForm((f) => ({ ...f, totalAmount: e.target.value }))}
            />
            <Input
              label="Lãi suất (%/năm)"
              type="number"
              step="0.1"
              min={0}
              max={100}
              containerClassName="mb-0"
              value={form.interestRate}
              onChange={(e) => setForm((f) => ({ ...f, interestRate: e.target.value }))}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Ngày vay *"
              type="date"
              required
              containerClassName="mb-0"
              value={form.startDate}
              onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
            />
            <Input
              label="Hạn trả (tuỳ chọn)"
              type="date"
              containerClassName="mb-0"
              value={form.dueDate}
              onChange={(e) => setForm((f) => ({ ...f, dueDate: e.target.value }))}
            />
          </div>

          <Select
            label="Tạo giao dịch thu/chi ban đầu ở ví"
            containerClassName="mb-0"
            value={form.accountId}
            onChange={(e) => setForm((f) => ({ ...f, accountId: e.target.value }))}
          >
            <option value="">-- Không ghi vào ví --</option>
            {activeAccounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({formatVND(a.balance, a.currency)})
              </option>
            ))}
          </Select>

          {form.dueDate && (
            <Select
              label="Đặt nhắc nhở hạn chót"
              containerClassName="mb-0"
              value={form.remindMinutes}
              onChange={(e) => setForm((f) => ({ ...f, remindMinutes: e.target.value }))}
            >
              <option value="">Không nhắc</option>
              <option value="60">Trước 1 giờ</option>
              <option value="1440">Trước 1 ngày</option>
              <option value="4320">Trước 3 ngày</option>
            </Select>
          )}

          <Input
            label="Ghi chú"
            containerClassName="mb-0"
            value={form.note}
            onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={createMut.isPending}>
              {createMut.isPending ? 'Đang lưu...' : 'Lưu khoản nợ'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Thanh toán & Lịch sử trả nợ */}
      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title={`Chi tiết thanh toán — ${payTarget?.counterparty}`}
        subtitle={`Còn lại: ${formatVND(payTarget?.remainingAmount ?? 0)}`}
      >
        <div className="space-y-4 md:space-y-5">
          {payTarget?.status !== 'SETTLED' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                payMut.mutate({
                  id: payTarget.id,
                  payload: {
                    amount: Number(payForm.amount),
                    ...(payForm.accountId ? { accountId: payForm.accountId } : {}),
                    paidAt: new Date(payForm.paidAt).toISOString(),
                    ...(payForm.note ? { note: payForm.note } : {}),
                  },
                });
              }}
              className="space-y-3 p-3 rounded-xl bg-gray-50 dark:bg-slate-800/60"
            >
              <p className="text-sm font-medium">
                {payTarget?.type === 'BORROW' ? 'Ghi nhận trả nợ' : 'Ghi nhận thu nợ'}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Số tiền *"
                  type="number"
                  required
                  min={1}
                  max={payTarget?.remainingAmount}
                  containerClassName="mb-0"
                  value={payForm.amount}
                  onChange={(e) => setPayForm((f) => ({ ...f, amount: e.target.value }))}
                />
                <Input
                  label="Ngày thanh toán"
                  type="date"
                  required
                  containerClassName="mb-0"
                  value={payForm.paidAt}
                  onChange={(e) => setPayForm((f) => ({ ...f, paidAt: e.target.value }))}
                />
              </div>
              <Select
                label="Cập nhật số dư ví"
                containerClassName="mb-0"
                value={payForm.accountId}
                onChange={(e) => setPayForm((f) => ({ ...f, accountId: e.target.value }))}
              >
                <option value="">-- Không cập nhật ví --</option>
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({formatVND(a.balance, a.currency)})
                  </option>
                ))}
              </Select>
              <Button type="submit" className="w-full" disabled={payMut.isPending}>
                {payMut.isPending ? 'Đang ghi nhận...' : 'Xác nhận thanh toán'}
              </Button>
            </form>
          )}

          <div>
            <p className="text-sm font-medium mb-2">
              Lịch sử thanh toán ({payTarget?.payments?.length ?? 0})
            </p>
            <ul className="divide-y divide-gray-100 dark:divide-slate-800 text-sm max-h-52 overflow-y-auto">
              {(payTarget?.payments ?? []).map((p) => (
                <li key={p.id} className="py-2 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold">{formatVND(p.amount)}</p>
                    <p className="text-xs text-gray-400">
                      {formatDateShort(p.paidAt)}
                      {p.note ? ` · ${p.note}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      removePaymentMut.mutate({ debtId: payTarget.id, paymentId: p.id })
                    }
                    className="p-1 text-gray-400 hover:text-red-600"
                    title="Xóa lần thanh toán"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              ))}
              {!(payTarget?.payments?.length) && (
                <li className="py-4 text-center text-xs text-gray-400">Chưa có lần thanh toán nào.</li>
              )}
            </ul>
          </div>
        </div>
      </Modal>
    </div>
  );
}
