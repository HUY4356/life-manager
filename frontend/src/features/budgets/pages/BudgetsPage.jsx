import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Edit2, Plus, RefreshCw, Target, Trash2 } from 'lucide-react';
import { budgetsApi, categoriesApi } from '../../../api/lifeApi.js';
import { useQueryClient } from '../../../app/providers.jsx';
import { formatVND, toMonthString } from '../../../lib/format.js';
import { Button } from '../../../components/ui/Button.jsx';
import { Input } from '../../../components/ui/Input.jsx';
import { Select } from '../../../components/ui/Select.jsx';
import { Modal } from '../../../components/ui/Modal.jsx';
import { Badge } from '../../../components/ui/Badge.jsx';
import { EmptyState } from '../../../components/ui/EmptyState.jsx';
import { useToast } from '../../../components/ui/Toast.jsx';
import { CategoryIcon } from '../../../lib/categoryIconRegistry.jsx';

export default function BudgetsPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [month, setMonth] = useState(() => toMonthString());
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    categoryId: '',
    name: '',
    limitAmount: '',
    period: 'MONTHLY',
    alertThreshold: '80',
    autoAlert: true,
    autoRenew: false,
  });

  const { data: budgets = [], isLoading } = useQuery({
    queryKey: ['budgets', month],
    queryFn: () => budgetsApi.list(month),
  });

  const { data: expenseCategories = [] } = useQuery({
    queryKey: ['categories', 'EXPENSE'],
    queryFn: () => categoriesApi.list({ type: 'EXPENSE' }),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['budgets'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const saveMut = useMutation({
    mutationFn: (payload) =>
      editing
        ? budgetsApi.update(editing.id, payload)
        : budgetsApi.upsert({ ...payload, month }),
    onSuccess: () => {
      invalidate();
      setModalOpen(false);
      toast.success(editing ? 'Đã cập nhật ngân sách' : 'Đã thiết lập ngân sách');
    },
    onError: (err) => toast.error(err.message),
  });

  const renewMut = useMutation({
    mutationFn: () => budgetsApi.renew(month),
    onSuccess: (res) => {
      invalidate();
      toast.success(
        `Đã gia hạn ${res.renewedCount} ngân sách từ ${res.sourceMonth} sang ${res.targetMonth}`,
      );
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteMut = useMutation({
    mutationFn: (id) => budgetsApi.remove(id),
    onSuccess: () => {
      invalidate();
      toast.success('Đã xóa ngân sách');
    },
    onError: (err) => toast.error(err.message),
  });

  const openCreate = () => {
    setEditing(null);
    setForm({
      categoryId: expenseCategories[0]?.id ?? '',
      name: '',
      limitAmount: '',
      period: 'MONTHLY',
      alertThreshold: '80',
      autoAlert: true,
      autoRenew: false,
    });
    setModalOpen(true);
  };

  const openEdit = (b) => {
    setEditing(b);
    setForm({
      categoryId: b.categoryId,
      name: b.name ?? '',
      limitAmount: String(b.limitAmount),
      period: b.period ?? 'MONTHLY',
      alertThreshold: String(b.alertThreshold ?? 80),
      autoAlert: Boolean(b.autoAlert),
      autoRenew: Boolean(b.autoRenew),
    });
    setModalOpen(true);
  };

  const totalLimit = budgets.reduce((s, b) => s + Number(b.limitAmount), 0);
  const totalSpent = budgets.reduce((s, b) => s + Number(b.spent), 0);
  const totalPct = totalLimit > 0 ? Math.min(100, Math.round((totalSpent / totalLimit) * 100)) : 0;

  return (
    <div className="space-y-4 md:space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="hidden md:block">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-slate-100">Thiết lập ngân sách</h1>
          <p className="text-sm text-gray-500 dark:text-slate-400">
            Kiểm soát chi tiêu theo danh mục, cảnh báo vượt mức và tự động gia hạn
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="input-field w-auto"
          />
          <Button variant="secondary" onClick={() => renewMut.mutate()} disabled={renewMut.isPending}>
            <RefreshCw className="w-4 h-4" />
            Gia hạn kỳ sau
          </Button>
          <Button onClick={openCreate}>
            <Plus className="w-4 h-4" />
            Thêm ngân sách
          </Button>
        </div>
      </header>

      {/* Tổng quan tháng */}
      <section className="card space-y-3">
        <div className="flex flex-wrap justify-between gap-2 text-sm">
          <div>
            <p className="text-xs text-gray-500">
              Tổng chi / Tổng hạn mức · Tháng {Number(String(month).slice(5, 7))}/{String(month).slice(0, 4)}
            </p>
            <p className="text-xl font-bold mt-0.5">
              {formatVND(totalSpent)}{' '}
              <span className="text-sm font-normal text-gray-400">/ {formatVND(totalLimit)}</span>
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-gray-500">Còn lại</p>
            <p className={`text-lg font-bold ${totalLimit - totalSpent < 0 ? 'text-red-600' : 'text-green-600'}`}>
              {formatVND(totalLimit - totalSpent)}
            </p>
          </div>
        </div>
        <div className="h-2.5 rounded-full bg-gray-200 dark:bg-slate-800 overflow-hidden">
          <div
            className={`h-full rounded-full ${
              totalSpent > totalLimit ? 'bg-red-600' : totalPct >= 80 ? 'bg-amber-500' : 'bg-primary-600'
            }`}
            style={{ width: `${totalPct}%` }}
          />
        </div>
      </section>

      {isLoading ? (
        <div className="card py-10 text-center text-sm text-gray-500">Đang tải ngân sách...</div>
      ) : budgets.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Target}
            title={`Chưa có ngân sách nào trong tháng ${month}`}
            description="Đặt hạn mức chi tiêu cho từng danh mục để nhận cảnh báo khi sắp vượt."
            action={<Button onClick={openCreate}>Tạo ngân sách</Button>}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {budgets.map((b) => {
            const pct = Math.min(100, b.percentUsed ?? 0);
            const barColor =
              b.status === 'EXCEEDED'
                ? 'bg-rose-500'
                : b.status === 'WARNING'
                  ? 'bg-amber-500'
                  : 'bg-emerald-500';
            const badgeTone =
              b.status === 'EXCEEDED' ? 'red' : b.status === 'WARNING' ? 'amber' : 'green';
            const badgeText =
              b.status === 'EXCEEDED' ? 'Vượt mức' : b.status === 'WARNING' ? 'Sắp vượt' : 'An toàn';

            return (
              <div key={b.id} className="card space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CategoryIcon category={{ name: b.categoryName, icon: b.icon }} size="sm" />
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 dark:text-slate-100 truncate">
                        {b.name || b.categoryName}
                      </p>
                      <p className="text-xs text-slate-400 truncate">
                        Danh mục: {b.categoryName} · Ngưỡng CB: {b.alertThreshold}%
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Badge tone={badgeTone}>{badgeText}</Badge>
                    {b.autoRenew && <Badge tone="blue">Tự gia hạn</Badge>}
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1.5">
                    <span>Đã chi: <strong>{formatVND(b.spent)}</strong> ({Math.round(b.percentUsed)}%)</span>
                    <span className="text-gray-500">Hạn mức: {formatVND(b.limitAmount)}</span>
                  </div>
                  <div className="h-2 rounded-full bg-gray-200 dark:bg-slate-800 overflow-hidden">
                    <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                  </div>
                  <p className="text-xs text-gray-500 mt-1.5">
                    Còn lại:{' '}
                    <strong className={b.remaining < 0 ? 'text-red-600' : 'text-gray-800 dark:text-slate-200'}>
                      {formatVND(b.remaining)}
                    </strong>
                  </p>
                </div>

                <div className="flex justify-end gap-1 pt-2 border-t border-gray-100 dark:border-slate-800">
                  <Button variant="ghost" className="px-2.5 py-1 text-xs" onClick={() => openEdit(b)}>
                    <Edit2 className="w-3.5 h-3.5" /> Sửa
                  </Button>
                  <Button
                    variant="ghost"
                    className="px-2.5 py-1 text-xs text-red-600 hover:bg-red-50"
                    onClick={() => deleteMut.mutate(b.id)}
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Xóa
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Chỉnh sửa ngân sách' : `Thiết lập ngân sách (${month})`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMut.mutate({
              ...(editing ? {} : { categoryId: form.categoryId }),
              name: form.name || null,
              period: form.period,
              limitAmount: Number(form.limitAmount),
              alertThreshold: Number(form.alertThreshold),
              autoAlert: form.autoAlert,
              autoRenew: form.autoRenew,
            });
          }}
          className="space-y-4"
        >
          {!editing && (
            <Select
              label="Danh mục chi tiêu *"
              required
              containerClassName="mb-0"
              value={form.categoryId}
              onChange={(e) => setForm((f) => ({ ...f, categoryId: e.target.value }))}
            >
              {expenseCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.icon ? `${c.icon} ` : ''}
                  {c.name}
                </option>
              ))}
            </Select>
          )}
          <Input
            label="Tên ngân sách (tuỳ chọn)"
            containerClassName="mb-0"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            placeholder="Ví dụ: Ngân sách ăn uống tháng"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Hạn mức chi tiêu (VND) *"
              type="number"
              required
              min={1}
              containerClassName="mb-0"
              value={form.limitAmount}
              onChange={(e) => setForm((f) => ({ ...f, limitAmount: e.target.value }))}
            />
            <Input
              label="Ngưỡng cảnh báo (%)"
              type="number"
              min={1}
              max={100}
              containerClassName="mb-0"
              value={form.alertThreshold}
              onChange={(e) => setForm((f) => ({ ...f, alertThreshold: e.target.value }))}
            />
          </div>
          <div className="space-y-2 text-sm">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.autoAlert}
                onChange={(e) => setForm((f) => ({ ...f, autoAlert: e.target.checked }))}
                className="rounded border-gray-300 text-primary-600"
              />
              <span>Tự động gửi thông báo cảnh báo chi lố</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.autoRenew}
                onChange={(e) => setForm((f) => ({ ...f, autoRenew: e.target.checked }))}
                className="rounded border-gray-300 text-primary-600"
              />
              <span>Tự động gia hạn sang tháng tiếp theo</span>
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={saveMut.isPending}>
              {saveMut.isPending ? 'Đang lưu...' : 'Lưu ngân sách'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
