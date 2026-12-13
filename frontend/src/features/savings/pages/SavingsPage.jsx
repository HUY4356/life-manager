import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowDownCircle, ArrowUpCircle, Edit2, PiggyBank, Plus, Trash2 } from 'lucide-react';
import { accountsApi, savingsApi } from '../../../api/lifeApi.js';
import { useQueryClient } from '../../../app/providers.jsx';
import { formatDateShort, formatVND, toDateString } from '../../../lib/format.js';
import { Button } from '../../../components/ui/Button.jsx';
import { Input } from '../../../components/ui/Input.jsx';
import { Select } from '../../../components/ui/Select.jsx';
import { Modal } from '../../../components/ui/Modal.jsx';
import { Badge } from '../../../components/ui/Badge.jsx';
import { EmptyState } from '../../../components/ui/EmptyState.jsx';
import { useToast } from '../../../components/ui/Toast.jsx';
import { CategoryIcon } from '../../../lib/categoryIconRegistry.jsx';

export default function SavingsPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    name: '',
    targetAmount: '',
    currentAmount: '0',
    startDate: toDateString(),
    targetDate: '',
    icon: '🐷',
    note: '',
  });

  const [moveModal, setMoveModal] = useState(null); // { goal, mode: 'deposit' | 'withdraw' }
  const [moveForm, setMoveForm] = useState({ amount: '', accountId: '', note: '' });

  const { data: goals = [], isLoading } = useQuery({
    queryKey: ['savings-goals'],
    queryFn: savingsApi.list,
  });

  const { data: activeAccounts = [] } = useQuery({
    queryKey: ['accounts', 'forTransaction'],
    queryFn: () => accountsApi.list({ forTransaction: true }),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['savings-goals'] });
    queryClient.invalidateQueries({ queryKey: ['accounts'] });
    queryClient.invalidateQueries({ queryKey: ['transactions'] });
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const saveMut = useMutation({
    mutationFn: (payload) =>
      editing ? savingsApi.update(editing.id, payload) : savingsApi.create(payload),
    onSuccess: () => {
      invalidate();
      setModalOpen(false);
      toast.success(editing ? 'Đã cập nhật mục tiêu' : 'Đã tạo mục tiêu tiết kiệm');
    },
    onError: (err) => toast.error(err.message),
  });

  const moveMut = useMutation({
    mutationFn: ({ id, mode, payload }) =>
      mode === 'deposit' ? savingsApi.deposit(id, payload) : savingsApi.withdraw(id, payload),
    onSuccess: (res, vars) => {
      invalidate();
      setMoveModal(null);
      if (vars.mode === 'deposit' && res.isCompleted) {
        toast.success(`🎉 Chúc mừng! Mục tiêu "${res.name}" đã hoàn thành!`);
      } else {
        toast.success(vars.mode === 'deposit' ? 'Đã trích tiền vào mục tiêu' : 'Đã rút tiền từ mục tiêu');
      }
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteMut = useMutation({
    mutationFn: (id) => savingsApi.remove(id),
    onSuccess: () => {
      invalidate();
      toast.success('Đã xóa mục tiêu tiết kiệm');
    },
    onError: (err) => toast.error(err.message),
  });

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      targetAmount: '',
      currentAmount: '0',
      startDate: toDateString(),
      targetDate: '',
      icon: '🐷',
      note: '',
    });
    setModalOpen(true);
  };

  const openEdit = (g) => {
    setEditing(g);
    setForm({
      name: g.name,
      targetAmount: String(g.targetAmount),
      currentAmount: String(g.currentAmount),
      startDate: toDateString(g.startDate),
      targetDate: g.targetDate ? toDateString(g.targetDate) : '',
      icon: g.icon || '🐷',
      note: g.note || '',
    });
    setModalOpen(true);
  };

  const openMove = (goal, mode) => {
    setMoveModal({ goal, mode });
    setMoveForm({ amount: '', accountId: activeAccounts[0]?.id ?? '', note: '' });
  };

  return (
    <div className="space-y-4 md:space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="hidden md:block">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-slate-100">
            Mục tiêu tiết kiệm (Lợn đất)
          </h1>
          <p className="text-sm text-gray-500 dark:text-slate-400">
            Theo dõi tiến độ tích lũy và trích tiền trực tiếp từ ví vào quỹ tiết kiệm
          </p>
        </div>
        <Button className="self-start sm:self-auto" onClick={openCreate}>
          <Plus className="w-4 h-4" />
          Tạo mục tiêu mới
        </Button>
      </header>

      {isLoading ? (
        <div className="card py-10 text-center text-sm text-gray-500">Đang tải mục tiêu...</div>
      ) : goals.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={PiggyBank}
            title="Chưa có mục tiêu tiết kiệm nào"
            action={<Button onClick={openCreate}>Tạo mục tiêu đầu tiên</Button>}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {goals.map((g) => {
            const pct = Math.min(100, g.percentCompleted ?? 0);
            return (
              <div key={g.id} className="card space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <CategoryIcon category={{ name: 'Tiết kiệm', icon: g.icon }} size="md" />
                    <div className="min-w-0">
                      <h3 className="font-bold text-slate-900 dark:text-slate-100 truncate">
                        {g.name}
                      </h3>
                      <p className="text-xs text-slate-400">
                        Bắt đầu: {formatDateShort(g.startDate)}
                        {g.targetDate ? ` · Hạn: ${formatDateShort(g.targetDate)}` : ''}
                      </p>
                    </div>
                  </div>
                  <Badge tone={g.isCompleted ? 'green' : 'blue'}>
                    {g.isCompleted ? 'Hoàn thành' : `${pct}%`}
                  </Badge>
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1.5">
                    <span>Đã tích lũy: <strong>{formatVND(g.currentAmount)}</strong></span>
                    <span className="text-slate-500">Mục tiêu: {formatVND(g.targetAmount)}</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[#EAF6EB] dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${g.isCompleted ? 'bg-emerald-500' : 'bg-gradient-to-r from-[#228B22] to-[#10B981]'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="text-xs text-gray-500 mt-1.5">
                    Còn thiếu: <strong>{formatVND(Math.max(0, g.remaining))}</strong>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-gray-100 dark:border-slate-800">
                  {!g.isCompleted && (
                    <Button
                      className="text-xs px-3 py-1.5"
                      onClick={() => openMove(g, 'deposit')}
                    >
                      <ArrowDownCircle className="w-3.5 h-3.5" />
                      Trích tiền vào
                    </Button>
                  )}
                  {g.currentAmount > 0 && (
                    <Button
                      variant="secondary"
                      className="text-xs px-3 py-1.5"
                      onClick={() => openMove(g, 'withdraw')}
                    >
                      <ArrowUpCircle className="w-3.5 h-3.5" />
                      Rút tiền
                    </Button>
                  )}
                  <div className="flex gap-1 ml-auto">
                    <Button variant="ghost" className="px-2 py-1.5 text-xs" onClick={() => openEdit(g)}>
                      <Edit2 className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      className="px-2 py-1.5 text-xs text-red-600 hover:bg-red-50"
                      onClick={() => deleteMut.mutate(g.id)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Tạo / Sửa mục tiêu */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Chỉnh sửa mục tiêu tiết kiệm' : 'Tạo mục tiêu tiết kiệm mới'}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMut.mutate({
              name: form.name,
              targetAmount: Number(form.targetAmount),
              currentAmount: Number(form.currentAmount || 0),
              startDate: new Date(form.startDate).toISOString(),
              targetDate: form.targetDate ? new Date(form.targetDate).toISOString() : null,
              icon: form.icon || null,
              note: form.note || null,
            });
          }}
          className="space-y-4"
        >
          <Input
            label="Tên mục tiêu *"
            required
            containerClassName="mb-0"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            placeholder="Ví dụ: Quỹ dự phòng, Mua xe..."
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Số tiền mục tiêu (VND) *"
              type="number"
              required
              min={1}
              containerClassName="mb-0"
              value={form.targetAmount}
              onChange={(e) => setForm((f) => ({ ...f, targetAmount: e.target.value }))}
            />
            <Input
              label="Số tiền ban đầu"
              type="number"
              min={0}
              containerClassName="mb-0"
              value={form.currentAmount}
              onChange={(e) => setForm((f) => ({ ...f, currentAmount: e.target.value }))}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Ngày bắt đầu *"
              type="date"
              required
              containerClassName="mb-0"
              value={form.startDate}
              onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
            />
            <Input
              label="Ngày dự kiến hoàn thành"
              type="date"
              containerClassName="mb-0"
              value={form.targetDate}
              onChange={(e) => setForm((f) => ({ ...f, targetDate: e.target.value }))}
            />
          </div>
          <Input
            label="Ghi chú"
            containerClassName="mb-0"
            value={form.note}
            onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={saveMut.isPending}>
              {saveMut.isPending ? 'Đang lưu...' : 'Lưu mục tiêu'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Nạp / Rút tiền */}
      <Modal
        open={Boolean(moveModal)}
        onClose={() => setMoveModal(null)}
        title={
          moveModal?.mode === 'deposit'
            ? `Trích tiền vào "${moveModal?.goal?.name}"`
            : `Rút tiền từ "${moveModal?.goal?.name}"`
        }
        subtitle={
          moveModal?.mode === 'deposit'
            ? 'Nếu chọn ví, hệ thống sẽ tự động trừ tiền từ ví và cộng vào quỹ tiết kiệm'
            : 'Nếu chọn ví, số tiền rút sẽ được hoàn về ví đã chọn'
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            moveMut.mutate({
              id: moveModal.goal.id,
              mode: moveModal.mode,
              payload: {
                amount: Number(moveForm.amount),
                ...(moveForm.accountId ? { accountId: moveForm.accountId } : {}),
                ...(moveForm.note ? { note: moveForm.note } : {}),
              },
            });
          }}
          className="space-y-4"
        >
          <Input
            label="Số tiền (VND) *"
            type="number"
            required
            min={1}
            containerClassName="mb-0"
            value={moveForm.amount}
            onChange={(e) => setMoveForm((f) => ({ ...f, amount: e.target.value }))}
          />
          <Select
            label={moveModal?.mode === 'deposit' ? 'Trừ từ ví' : 'Hoàn vào ví'}
            containerClassName="mb-0"
            value={moveForm.accountId}
            onChange={(e) => setMoveForm((f) => ({ ...f, accountId: e.target.value }))}
          >
            <option value="">-- Không liên kết ví --</option>
            {activeAccounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({formatVND(a.balance, a.currency)})
              </option>
            ))}
          </Select>
          <Input
            label="Ghi chú"
            containerClassName="mb-0"
            value={moveForm.note}
            onChange={(e) => setMoveForm((f) => ({ ...f, note: e.target.value }))}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setMoveModal(null)}>
              Hủy
            </Button>
            <Button type="submit" disabled={moveMut.isPending}>
              {moveMut.isPending ? 'Đang xử lý...' : 'Xác nhận'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
