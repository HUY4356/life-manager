import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AlarmClock, CheckCircle2, Edit2, Plus, Receipt, Trash2 } from 'lucide-react';
import {
  accountsApi,
  billsApi,
  categoriesApi,
  debtsApi,
  eventsApi,
  remindersApi,
} from '../../../api/lifeApi.js';
import { useQueryClient } from '../../../app/providers.jsx';
import { formatDateShort, formatDateTime, formatVND, toDateString } from '../../../lib/format.js';
import { Button } from '../../../components/ui/Button.jsx';
import { Input } from '../../../components/ui/Input.jsx';
import { Select } from '../../../components/ui/Select.jsx';
import { Modal } from '../../../components/ui/Modal.jsx';
import { Badge } from '../../../components/ui/Badge.jsx';
import { EmptyState } from '../../../components/ui/EmptyState.jsx';
import { useToast } from '../../../components/ui/Toast.jsx';
import { CategoryIcon } from '../../../lib/categoryIconRegistry.jsx';

export default function BillsPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('bills'); // 'bills' | 'reminders'
  const [billModalOpen, setBillModalOpen] = useState(false);
  const [editingBill, setEditingBill] = useState(null);
  const [payModal, setPayModal] = useState(null);
  const [remModalOpen, setRemModalOpen] = useState(false);

  const [billForm, setBillForm] = useState({
    name: '',
    amount: '',
    freq: 'MONTHLY',
    categoryId: '',
    accountId: '',
    startDate: toDateString(),
    autoPay: false,
    remindMinutes: '1440',
    note: '',
  });

  const [payForm, setPayForm] = useState({ accountId: '', note: '' });
  const [remForm, setRemForm] = useState({
    targetType: 'event',
    targetId: '',
    thoiGianTruoc: '30',
    phuongThuc: 'IN_APP',
  });

  const { data: bills = [], isLoading: loadingBills } = useQuery({
    queryKey: ['bills'],
    queryFn: () => billsApi.list(),
  });
  const { data: reminders = [], isLoading: loadingReminders } = useQuery({
    queryKey: ['reminders'],
    queryFn: () => remindersApi.list(),
    enabled: tab === 'reminders',
  });
  const { data: activeAccounts = [] } = useQuery({
    queryKey: ['accounts', 'forTransaction'],
    queryFn: () => accountsApi.list({ forTransaction: true }),
  });
  const { data: expenseCategories = [] } = useQuery({
    queryKey: ['categories', 'EXPENSE'],
    queryFn: () => categoriesApi.list({ type: 'EXPENSE' }),
  });
  const { data: debts = [] } = useQuery({
    queryKey: ['debts'],
    queryFn: () => debtsApi.list(),
    enabled: remModalOpen && remForm.targetType === 'debt',
  });
  const { data: events = [] } = useQuery({
    queryKey: ['events', 'for-reminder'],
    queryFn: () =>
      eventsApi.list({
        from: new Date().toISOString(),
        to: new Date(Date.now() + 90 * 86_400_000).toISOString(),
      }),
    enabled: remModalOpen && remForm.targetType === 'event',
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['bills'] });
    queryClient.invalidateQueries({ queryKey: ['reminders'] });
    queryClient.invalidateQueries({ queryKey: ['accounts'] });
    queryClient.invalidateQueries({ queryKey: ['transactions'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const saveBillMut = useMutation({
    mutationFn: (payload) =>
      editingBill ? billsApi.update(editingBill.id, payload) : billsApi.create(payload),
    onSuccess: () => {
      invalidate();
      setBillModalOpen(false);
      toast.success(editingBill ? 'Đã cập nhật hóa đơn' : 'Đã tạo hóa đơn định kỳ');
    },
    onError: (err) => toast.error(err.message),
  });

  const payBillMut = useMutation({
    mutationFn: ({ id, payload }) => billsApi.pay(id, payload),
    onSuccess: (res) => {
      invalidate();
      setPayModal(null);
      toast.success(`Đã thanh toán! Kỳ tiếp theo: ${formatDateShort(res.nextDueDate)}`);
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteBillMut = useMutation({
    mutationFn: (id) => billsApi.remove(id),
    onSuccess: () => {
      invalidate();
      toast.success('Đã xóa hóa đơn định kỳ');
    },
    onError: (err) => toast.error(err.message),
  });

  const createRemMut = useMutation({
    mutationFn: (formState) => {
      const base = {
        thoiGianTruoc: Number(formState.thoiGianTruoc),
        phuongThuc: formState.phuongThuc,
      };
      if (formState.targetType === 'event') {
        return remindersApi.createForEvent({ ...base, eventId: formState.targetId });
      }
      if (formState.targetType === 'bill') {
        return remindersApi.createForBill({ ...base, recurringBillId: formState.targetId });
      }
      return remindersApi.createForDebt({ ...base, debtId: formState.targetId });
    },
    onSuccess: () => {
      invalidate();
      setRemModalOpen(false);
      toast.success('Đã đặt nhắc nhở');
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteRemMut = useMutation({
    mutationFn: (id) => remindersApi.remove(id),
    onSuccess: () => {
      invalidate();
      toast.success('Đã xóa nhắc nhở');
    },
    onError: (err) => toast.error(err.message),
  });

  const openCreateBill = () => {
    setEditingBill(null);
    setBillForm({
      name: '',
      amount: '',
      freq: 'MONTHLY',
      categoryId: expenseCategories[0]?.id ?? '',
      accountId: activeAccounts[0]?.id ?? '',
      startDate: toDateString(),
      autoPay: false,
      remindMinutes: '1440',
      note: '',
    });
    setBillModalOpen(true);
  };

  const openEditBill = (b) => {
    setEditingBill(b);
    const freqMatch = b.rrule?.match(/FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)/);
    setBillForm({
      name: b.name,
      amount: String(b.amount),
      freq: freqMatch?.[1] ?? 'MONTHLY',
      categoryId: b.categoryId ?? '',
      accountId: b.accountId ?? '',
      startDate: toDateString(b.nextDueDate),
      autoPay: Boolean(b.autoPay),
      remindMinutes: '',
      note: b.note ?? '',
    });
    setBillModalOpen(true);
  };

  const uniqueEvents = Array.from(new Map(events.map((e) => [e.eventId, e])).values());

  return (
    <div className="space-y-4 md:space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="hidden md:block">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-slate-100">
            Hóa đơn định kỳ & Nhắc nhở
          </h1>
          <p className="text-sm text-gray-500 dark:text-slate-400">
            Quản lý tiền điện, nước, thuê nhà lặp lại và cấu hình nhắc nhở tự động
          </p>
        </div>
        <div className="flex gap-2">
          {tab === 'bills' ? (
            <Button onClick={openCreateBill}>
              <Plus className="w-4 h-4" />
              Thêm hóa đơn
            </Button>
          ) : (
            <Button
              onClick={() => {
                setRemForm({
                  targetType: 'bill',
                  targetId: bills[0]?.id ?? '',
                  thoiGianTruoc: '1440',
                  phuongThuc: 'IN_APP',
                });
                setRemModalOpen(true);
              }}
            >
              <Plus className="w-4 h-4" />
              Đặt nhắc nhở
            </Button>
          )}
        </div>
      </header>

      <div className="inline-flex rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-1 shadow-sm">
        {[
          ['bills', 'Hóa đơn định kỳ'],
          ['reminders', 'Nhắc nhở đã đặt'],
        ].map(([val, label]) => (
          <button
            key={val}
            type="button"
            onClick={() => setTab(val)}
            className={`px-4 py-1.5 rounded-xl text-sm font-semibold transition-all ${
              tab === val
                ? 'bg-[#228B22] text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab Hóa đơn định kỳ */}
      {tab === 'bills' && (
        loadingBills ? (
          <div className="card py-10 text-center text-sm text-gray-500">Đang tải hóa đơn...</div>
        ) : bills.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={Receipt}
              title="Chưa có hóa đơn định kỳ nào"
              action={<Button onClick={openCreateBill}>Thêm hóa đơn đầu tiên</Button>}
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {bills.map((b) => (
              <div key={b.id} className="card space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-3 min-w-0">
                    <CategoryIcon category={b.category || { name: b.name || 'Hóa đơn' }} size="sm" />
                    <div className="min-w-0">
                      <h3 className="font-bold text-base text-slate-900 dark:text-slate-100 truncate">{b.name}</h3>
                      <p className="text-xs text-slate-400">
                        Đến hạn: <strong>{formatDateShort(b.nextDueDate)}</strong>
                        {b.category?.name ? ` · ${b.category.name}` : ''}
                      </p>
                      <div className="flex flex-wrap gap-1.5 mt-1.5">
                        <Badge tone={b.isActive ? 'green' : 'gray'}>
                          {b.isActive ? 'Đang hoạt động' : 'Tạm ngưng'}
                        </Badge>
                        {b.autoPay && <Badge tone="blue">Tự động trừ tiền</Badge>}
                      </div>
                    </div>
                  </div>
                  <p className="font-bold text-lg text-rose-500 shrink-0">{formatVND(b.amount)}</p>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-gray-100 dark:border-slate-800">
                  <Button
                    className="text-xs px-3 py-1.5"
                    onClick={() => {
                      setPayModal(b);
                      setPayForm({
                        accountId: b.accountId ?? activeAccounts[0]?.id ?? '',
                        note: '',
                      });
                    }}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Thanh toán kỳ này
                  </Button>
                  <div className="flex gap-1">
                    <Button variant="ghost" className="px-2 py-1.5" onClick={() => openEditBill(b)}>
                      <Edit2 className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      className="px-2 py-1.5 text-red-600 hover:bg-red-50"
                      onClick={() => deleteBillMut.mutate(b.id)}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {/* Tab Nhắc nhở */}
      {tab === 'reminders' && (
        <div className="card p-0 overflow-hidden">
          {loadingReminders ? (
            <div className="py-10 text-center text-sm text-gray-500">Đang tải nhắc nhở...</div>
          ) : reminders.length === 0 ? (
            <EmptyState icon={AlarmClock} title="Chưa có nhắc nhở nào" />
          ) : (
            <ul className="divide-y divide-gray-100 dark:divide-slate-800">
              {reminders.map((r) => {
                const targetTitle =
                  r.event?.title ||
                  r.recurringBill?.name ||
                  (r.debt ? `Nợ: ${r.debt.counterparty}` : 'Nhắc nhở');
                return (
                  <li key={r.id} className="p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-sm truncate">{targetTitle}</p>
                      <p className="text-xs text-gray-400">
                        Gửi lúc: {formatDateTime(r.scheduledAt)} · Trước {r.thoiGianTruoc} phút ·{' '}
                        {r.phuongThuc}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge tone={r.isSent ? 'gray' : 'blue'}>
                        {r.isSent ? 'Đã gửi' : 'Chờ gửi'}
                      </Badge>
                      <button
                        type="button"
                        onClick={() => deleteRemMut.mutate(r.id)}
                        className="p-1 text-gray-400 hover:text-red-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* Modal Tạo / Sửa Hóa đơn */}
      <Modal
        open={billModalOpen}
        onClose={() => setBillModalOpen(false)}
        title={editingBill ? 'Sửa hóa đơn định kỳ' : 'Tạo hóa đơn định kỳ'}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveBillMut.mutate({
              name: billForm.name,
              amount: Number(billForm.amount),
              rrule: `FREQ=${billForm.freq}`,
              categoryId: billForm.categoryId || null,
              accountId: billForm.accountId || null,
              ...(editingBill ? {} : { startDate: new Date(billForm.startDate).toISOString() }),
              autoPay: billForm.autoPay,
              note: billForm.note || null,
              ...(!editingBill && billForm.remindMinutes
                ? { remindMinutes: Number(billForm.remindMinutes) }
                : {}),
            });
          }}
          className="space-y-4"
        >
          <Input
            label="Tên hóa đơn *"
            required
            containerClassName="mb-0"
            value={billForm.name}
            onChange={(e) => setBillForm((f) => ({ ...f, name: e.target.value }))}
            placeholder="Ví dụ: Tiền điện, Internet, Thuê nhà..."
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Số tiền (VND) *"
              type="number"
              required
              min={1}
              containerClassName="mb-0"
              value={billForm.amount}
              onChange={(e) => setBillForm((f) => ({ ...f, amount: e.target.value }))}
            />
            <Select
              label="Chu kỳ lặp"
              containerClassName="mb-0"
              value={billForm.freq}
              onChange={(e) => setBillForm((f) => ({ ...f, freq: e.target.value }))}
            >
              <option value="MONTHLY">Hàng tháng</option>
              <option value="WEEKLY">Hàng tuần</option>
              <option value="YEARLY">Hàng năm</option>
              <option value="DAILY">Hàng ngày</option>
            </Select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Danh mục"
              containerClassName="mb-0"
              value={billForm.categoryId}
              onChange={(e) => setBillForm((f) => ({ ...f, categoryId: e.target.value }))}
            >
              <option value="">-- Không chọn --</option>
              {expenseCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Select
              label="Ví thanh toán mặc định"
              containerClassName="mb-0"
              value={billForm.accountId}
              onChange={(e) => setBillForm((f) => ({ ...f, accountId: e.target.value }))}
            >
              <option value="">-- Không chọn --</option>
              {activeAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          </div>

          {!editingBill && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Ngày bắt đầu tính hạn *"
                type="date"
                required
                containerClassName="mb-0"
                value={billForm.startDate}
                onChange={(e) => setBillForm((f) => ({ ...f, startDate: e.target.value }))}
              />
              <Select
                label="Nhắc trước"
                containerClassName="mb-0"
                value={billForm.remindMinutes}
                onChange={(e) => setBillForm((f) => ({ ...f, remindMinutes: e.target.value }))}
              >
                <option value="">Không nhắc</option>
                <option value="60">1 giờ</option>
                <option value="1440">1 ngày</option>
                <option value="4320">3 ngày</option>
              </Select>
            </div>
          )}

          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={billForm.autoPay}
              onChange={(e) => setBillForm((f) => ({ ...f, autoPay: e.target.checked }))}
              className="rounded border-gray-300 text-primary-600"
            />
            <span>Tự động trừ tiền từ ví mặc định khi đến hạn</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setBillModalOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={saveBillMut.isPending}>
              {saveBillMut.isPending ? 'Đang lưu...' : 'Lưu hóa đơn'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Thanh toán hóa đơn */}
      <Modal
        open={Boolean(payModal)}
        onClose={() => setPayModal(null)}
        title={`Thanh toán "${payModal?.name}"`}
        subtitle={`Số tiền: ${formatVND(payModal?.amount)}`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            payBillMut.mutate({
              id: payModal.id,
              payload: {
                ...(payForm.accountId ? { accountId: payForm.accountId } : {}),
                ...(payForm.note ? { note: payForm.note } : {}),
              },
            });
          }}
          className="space-y-4"
        >
          <Select
            label="Trừ tiền từ ví"
            containerClassName="mb-0"
            value={payForm.accountId}
            onChange={(e) => setPayForm((f) => ({ ...f, accountId: e.target.value }))}
          >
            <option value="">-- Chỉ đánh dấu đã trả --</option>
            {activeAccounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({formatVND(a.balance, a.currency)})
              </option>
            ))}
          </Select>
          <Input
            label="Ghi chú"
            containerClassName="mb-0"
            value={payForm.note}
            onChange={(e) => setPayForm((f) => ({ ...f, note: e.target.value }))}
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setPayModal(null)}>
              Hủy
            </Button>
            <Button type="submit" disabled={payBillMut.isPending}>
              {payBillMut.isPending ? 'Đang xử lý...' : 'Xác nhận thanh toán'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Đặt nhắc nhở */}
      <Modal
        open={remModalOpen}
        onClose={() => setRemModalOpen(false)}
        title="Đặt nhắc nhở mới"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createRemMut.mutate(remForm);
          }}
          className="space-y-4"
        >
          <Select
            label="Loại đối tượng"
            containerClassName="mb-0"
            value={remForm.targetType}
            onChange={(e) =>
              setRemForm((f) => ({ ...f, targetType: e.target.value, targetId: '' }))
            }
          >
            <option value="bill">Hóa đơn định kỳ</option>
            <option value="event">Sự kiện</option>
            <option value="debt">Sổ nợ (có hạn trả)</option>
          </Select>

          <Select
            label="Chọn mục cần nhắc *"
            required
            containerClassName="mb-0"
            value={remForm.targetId}
            onChange={(e) => setRemForm((f) => ({ ...f, targetId: e.target.value }))}
          >
            <option value="">-- Chọn --</option>
            {remForm.targetType === 'bill' &&
              bills.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({formatDateShort(b.nextDueDate)})
                </option>
              ))}
            {remForm.targetType === 'event' &&
              uniqueEvents.map((ev) => (
                <option key={ev.eventId} value={ev.eventId}>
                  {ev.title} ({formatDateShort(ev.occurrenceStart)})
                </option>
              ))}
            {remForm.targetType === 'debt' &&
              debts
                .filter((d) => d.dueDate)
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.counterparty} ({formatDateShort(d.dueDate)})
                  </option>
                ))}
          </Select>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Nhắc trước (phút)"
              type="number"
              required
              min={0}
              containerClassName="mb-0"
              value={remForm.thoiGianTruoc}
              onChange={(e) => setRemForm((f) => ({ ...f, thoiGianTruoc: e.target.value }))}
            />
            <Select
              label="Phương thức"
              containerClassName="mb-0"
              value={remForm.phuongThuc}
              onChange={(e) => setRemForm((f) => ({ ...f, phuongThuc: e.target.value }))}
            >
              <option value="IN_APP">Trong ứng dụng</option>
              <option value="PUSH">Thông báo đẩy</option>
              <option value="EMAIL">Email</option>
            </Select>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRemModalOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={createRemMut.isPending}>
              {createRemMut.isPending ? 'Đang lưu...' : 'Đặt nhắc nhở'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
