import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  ArrowLeftRight,
  Calendar,
  Edit2,
  Filter,
  Image as ImageIcon,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  accountsApi,
  categoriesApi,
  eventsApi,
  transactionsApi,
  transfersApi,
} from '../../../api/lifeApi.js';
import { resolveAssetUrl, uploadImage } from '../../../api/client.js';
import { useQueryClient } from '../../../app/providers.jsx';
import { formatDateTime, formatVND, toDateTimeLocalString } from '../../../lib/format.js';
import { Button } from '../../../components/ui/Button.jsx';
import { Input } from '../../../components/ui/Input.jsx';
import { Select } from '../../../components/ui/Select.jsx';
import { Modal } from '../../../components/ui/Modal.jsx';
import { Badge } from '../../../components/ui/Badge.jsx';
import { EmptyState } from '../../../components/ui/EmptyState.jsx';
import { useToast } from '../../../components/ui/Toast.jsx';

export default function TransactionsPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('tx'); // 'tx' | 'transfer'
  const [filters, setFilters] = useState({
    type: '',
    accountId: '',
    categoryId: '',
    from: '',
    to: '',
    page: 1,
  });

  // Modal giao dịch
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState(null);
  const [txForm, setTxForm] = useState({
    accountId: '',
    categoryId: '',
    type: 'EXPENSE',
    amount: '',
    note: '',
    eventId: '',
    receiptImageUrl: '',
    occurredAt: toDateTimeLocalString(),
  });
  const [uploadingReceipt, setUploadingReceipt] = useState(false);

  // Modal chuyển khoản
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [transferForm, setTransferForm] = useState({
    sourceId: '',
    destId: '',
    amount: '',
    fee: '0',
    note: '',
    occurredAt: toDateTimeLocalString(),
  });

  const { data: accounts = [] } = useQuery({
    queryKey: ['accounts'],
    queryFn: () => accountsApi.list(),
  });
  const { data: activeAccounts = [] } = useQuery({
    queryKey: ['accounts', 'forTransaction'],
    queryFn: () => accountsApi.list({ forTransaction: true }),
  });
  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: () => categoriesApi.list(),
  });
  const { data: events = [] } = useQuery({
    queryKey: ['events', 'for-link'],
    queryFn: () => {
      const from = new Date(Date.now() - 30 * 86_400_000).toISOString();
      const to = new Date(Date.now() + 60 * 86_400_000).toISOString();
      return eventsApi.list({ from, to });
    },
  });

  const { data: txData, isLoading: loadingTx } = useQuery({
    queryKey: ['transactions', filters],
    queryFn: () =>
      transactionsApi.list({
        ...filters,
        from: filters.from ? new Date(filters.from).toISOString() : undefined,
        to: filters.to ? new Date(`${filters.to}T23:59:59`).toISOString() : undefined,
        limit: 20,
      }),
    enabled: tab === 'tx',
  });

  const { data: transferData, isLoading: loadingTransfers } = useQuery({
    queryKey: ['transfers'],
    queryFn: () => transfersApi.list({ page: 1, limit: 30 }),
    enabled: tab === 'transfer',
  });

  const invalidateFinance = () => {
    queryClient.invalidateQueries({ queryKey: ['transactions'] });
    queryClient.invalidateQueries({ queryKey: ['transfers'] });
    queryClient.invalidateQueries({ queryKey: ['accounts'] });
    queryClient.invalidateQueries({ queryKey: ['budgets'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const saveTxMut = useMutation({
    mutationFn: (payload) =>
      editingTx ? transactionsApi.update(editingTx.id, payload) : transactionsApi.create(payload),
    onSuccess: (res) => {
      invalidateFinance();
      setTxModalOpen(false);
      toast.success(editingTx ? 'Đã cập nhật giao dịch' : 'Đã ghi giao dịch');
      if (res?.budgetAlert) {
        const a = res.budgetAlert;
        const msg = a.overBudget
          ? `⚠️ Đã vượt ngân sách "${a.categoryName}" (${a.percentUsed}% - ${formatVND(a.spent)} / ${formatVND(a.limitAmount)})`
          : `⚠️ Sắp chạm ngưỡng ngân sách "${a.categoryName}" (${a.percentUsed}%)`;
        toast.warning(msg, 7000);
      }
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteTxMut = useMutation({
    mutationFn: (id) => transactionsApi.remove(id),
    onSuccess: () => {
      invalidateFinance();
      toast.success('Đã xóa giao dịch và hoàn trả số dư ví');
    },
    onError: (err) => toast.error(err.message),
  });

  const createTransferMut = useMutation({
    mutationFn: (payload) => transfersApi.create(payload),
    onSuccess: (res) => {
      invalidateFinance();
      setTransferModalOpen(false);
      toast.success(
        `Chuyển tiền thành công (Đã trừ ${formatVND(res.totalDeducted)} từ ví nguồn)`,
      );
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteTransferMut = useMutation({
    mutationFn: (id) => transfersApi.remove(id),
    onSuccess: () => {
      invalidateFinance();
      toast.success('Đã xóa chuyển khoản và hoàn trả số dư');
    },
    onError: (err) => toast.error(err.message),
  });

  const openCreateTx = () => {
    setEditingTx(null);
    setTxForm({
      accountId: activeAccounts[0]?.id ?? accounts[0]?.id ?? '',
      categoryId: '',
      type: 'EXPENSE',
      amount: '',
      note: '',
      eventId: '',
      receiptImageUrl: '',
      occurredAt: toDateTimeLocalString(),
    });
    setTxModalOpen(true);
  };

  const openEditTx = (tx) => {
    setEditingTx(tx);
    setTxForm({
      accountId: tx.accountId,
      categoryId: tx.categoryId ?? '',
      type: tx.type,
      amount: String(tx.amount),
      note: tx.note ?? '',
      eventId: tx.eventId ?? '',
      receiptImageUrl: tx.receiptImageUrl ?? '',
      occurredAt: toDateTimeLocalString(tx.occurredAt),
    });
    setTxModalOpen(true);
  };

  const openTransfer = () => {
    setTransferForm({
      sourceId: activeAccounts[0]?.id ?? '',
      destId: activeAccounts[1]?.id ?? activeAccounts[0]?.id ?? '',
      amount: '',
      fee: '0',
      note: '',
      occurredAt: toDateTimeLocalString(),
    });
    setTransferModalOpen(true);
  };

  const handleReceiptUpload = async (file) => {
    setUploadingReceipt(true);
    try {
      const res = await uploadImage(file, 'receipt');
      setTxForm((f) => ({ ...f, receiptImageUrl: res.url }));
      toast.success('Đã tải ảnh hóa đơn');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setUploadingReceipt(false);
    }
  };

  const filteredCategories = categories.filter((c) => c.type === txForm.type);
  const uniqueEvents = Array.from(new Map(events.map((e) => [e.eventId, e])).values());

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-slate-100">
            Giao dịch & Chuyển khoản
          </h1>
          <p className="text-sm text-gray-500 dark:text-slate-400">
            Ghi thu chi, đính kèm hóa đơn, gắn sự kiện và chuyển tiền giữa các ví
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={openTransfer}>
            <ArrowLeftRight className="w-4 h-4" />
            Chuyển giữa các ví
          </Button>
          <Button onClick={openCreateTx}>
            <Plus className="w-4 h-4" />
            Thêm thu / chi
          </Button>
        </div>
      </header>

      {/* Tabs */}
      <div className="inline-flex rounded-xl bg-gray-100 dark:bg-slate-800 p-1">
        {[
          ['tx', 'Giao dịch Thu / Chi'],
          ['transfer', 'Chuyển tiền giữa các ví'],
        ].map(([val, label]) => (
          <button
            key={val}
            type="button"
            onClick={() => setTab(val)}
            className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              tab === val
                ? 'bg-white dark:bg-slate-900 text-primary-700 dark:text-blue-400 shadow-sm'
                : 'text-gray-600 dark:text-slate-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab Thu/Chi */}
      {tab === 'tx' && (
        <>
          <div className="card">
            <div className="flex items-center gap-2 text-xs font-semibold text-gray-500 uppercase mb-3">
              <Filter className="w-3.5 h-3.5" />
              Bộ lọc
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <Select
                containerClassName="mb-0"
                value={filters.type}
                onChange={(e) => setFilters((f) => ({ ...f, type: e.target.value, page: 1 }))}
              >
                <option value="">Tất cả loại</option>
                <option value="EXPENSE">Chi tiêu</option>
                <option value="INCOME">Thu nhập</option>
              </Select>
              <Select
                containerClassName="mb-0"
                value={filters.accountId}
                onChange={(e) => setFilters((f) => ({ ...f, accountId: e.target.value, page: 1 }))}
              >
                <option value="">Tất cả ví</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
              <Select
                containerClassName="mb-0"
                value={filters.categoryId}
                onChange={(e) => setFilters((f) => ({ ...f, categoryId: e.target.value, page: 1 }))}
              >
                <option value="">Tất cả danh mục</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.type === 'INCOME' ? 'Thu' : 'Chi'})
                  </option>
                ))}
              </Select>
              <Input
                type="date"
                containerClassName="mb-0"
                value={filters.from}
                onChange={(e) => setFilters((f) => ({ ...f, from: e.target.value, page: 1 }))}
              />
              <Input
                type="date"
                containerClassName="mb-0"
                value={filters.to}
                onChange={(e) => setFilters((f) => ({ ...f, to: e.target.value, page: 1 }))}
              />
            </div>
          </div>

          {loadingTx ? (
            <div className="card py-10 text-center text-sm text-gray-500">Đang tải giao dịch...</div>
          ) : !(txData?.items?.length) ? (
            <div className="card">
              <EmptyState
                icon={ArrowLeftRight}
                title="Chưa có giao dịch phù hợp"
                action={<Button onClick={openCreateTx}>Thêm giao dịch mới</Button>}
              />
            </div>
          ) : (
            <div className="card p-0 overflow-hidden">
              {/* Mobile list */}
              <ul className="divide-y divide-gray-100 dark:divide-slate-800 md:hidden">
                {txData.items.map((tx) => (
                  <li key={tx.id} className="p-4 flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <p className="font-medium text-sm text-gray-900 dark:text-slate-100 truncate">
                        {tx.category?.icon ? `${tx.category.icon} ` : ''}
                        {tx.category?.name || 'Chưa phân loại'}
                      </p>
                      {tx.note && <p className="text-xs text-gray-500 truncate">{tx.note}</p>}
                      <div className="flex flex-wrap gap-1.5 text-[11px] text-gray-400">
                        <span>{tx.account?.name}</span>
                        <span>· {formatDateTime(tx.occurredAt)}</span>
                        {tx.event && <Badge tone="purple">📅 {tx.event.title}</Badge>}
                        {tx.receiptImageUrl && <Badge tone="blue">🧾 Hóa đơn</Badge>}
                      </div>
                    </div>
                    <div className="text-right shrink-0 space-y-1">
                      <p
                        className={`font-bold text-sm ${
                          tx.type === 'INCOME' ? 'text-green-600' : 'text-red-600'
                        }`}
                      >
                        {tx.type === 'INCOME' ? '+' : '-'}
                        {formatVND(tx.amount)}
                      </p>
                      <div className="flex justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openEditTx(tx)}
                          className="p-1 text-gray-400 hover:text-gray-700"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteTxMut.mutate(tx.id)}
                          className="p-1 text-gray-400 hover:text-red-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>

              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-gray-50 dark:bg-slate-800/60 text-xs uppercase text-gray-500">
                    <tr>
                      <th className="px-4 py-3">Thời gian</th>
                      <th className="px-4 py-3">Danh mục & Ghi chú</th>
                      <th className="px-4 py-3">Ví</th>
                      <th className="px-4 py-3">Liên kết</th>
                      <th className="px-4 py-3 text-right">Số tiền</th>
                      <th className="px-4 py-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                    {txData.items.map((tx) => (
                      <tr key={tx.id} className="hover:bg-gray-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">
                          {formatDateTime(tx.occurredAt)}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium">
                            {tx.category?.icon ? `${tx.category.icon} ` : ''}
                            {tx.category?.name || 'Chưa phân loại'}
                          </p>
                          {tx.note && <p className="text-xs text-gray-400">{tx.note}</p>}
                        </td>
                        <td className="px-4 py-3 text-gray-600 dark:text-slate-300">
                          {tx.account?.name}
                        </td>
                        <td className="px-4 py-3 space-x-1">
                          {tx.event && (
                            <Badge tone="purple">
                              <Calendar className="w-3 h-3" /> {tx.event.title}
                            </Badge>
                          )}
                          {tx.receiptImageUrl && (
                            <a
                              href={resolveAssetUrl(tx.receiptImageUrl)}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-xs text-primary-600 hover:underline"
                            >
                              <ImageIcon className="w-3.5 h-3.5" /> Ảnh
                            </a>
                          )}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-bold whitespace-nowrap ${
                            tx.type === 'INCOME' ? 'text-green-600' : 'text-red-600'
                          }`}
                        >
                          {tx.type === 'INCOME' ? '+' : '-'}
                          {formatVND(tx.amount)}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEditTx(tx)}
                            className="p-1.5 text-gray-400 hover:text-gray-700"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteTxMut.mutate(tx.id)}
                            className="p-1.5 text-gray-400 hover:text-red-600"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {txData.total > txData.limit && (
                <div className="p-3 border-t border-gray-100 dark:border-slate-800 flex items-center justify-between text-xs text-gray-500">
                  <span>
                    Trang {txData.page} / {Math.ceil(txData.total / txData.limit)} ({txData.total} giao dịch)
                  </span>
                  <div className="flex gap-2">
                    <Button
                      variant="secondary"
                      className="px-3 py-1 text-xs"
                      disabled={filters.page <= 1}
                      onClick={() => setFilters((f) => ({ ...f, page: f.page - 1 }))}
                    >
                      Trước
                    </Button>
                    <Button
                      variant="secondary"
                      className="px-3 py-1 text-xs"
                      disabled={filters.page * txData.limit >= txData.total}
                      onClick={() => setFilters((f) => ({ ...f, page: f.page + 1 }))}
                    >
                      Sau
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Tab Chuyển tiền giữa các ví */}
      {tab === 'transfer' && (
        <div className="card p-0 overflow-hidden">
          {loadingTransfers ? (
            <div className="py-10 text-center text-sm text-gray-500">Đang tải lịch sử chuyển khoản...</div>
          ) : !(transferData?.items?.length) ? (
            <EmptyState
              icon={ArrowLeftRight}
              title="Chưa có giao dịch chuyển tiền nào"
              action={<Button onClick={openTransfer}>Chuyển tiền ngay</Button>}
            />
          ) : (
            <ul className="divide-y divide-gray-100 dark:divide-slate-800">
              {transferData.items.map((tr) => (
                <li key={tr.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-sm">
                      {tr.source?.name} → {tr.dest?.name}
                    </p>
                    <p className="text-xs text-gray-400">
                      {formatDateTime(tr.occurredAt)}
                      {tr.fee > 0 ? ` · Phí: ${formatVND(tr.fee)}` : ''}
                      {tr.note ? ` · ${tr.note}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-bold text-primary-600">{formatVND(tr.amount)}</span>
                    <button
                      type="button"
                      onClick={() => deleteTransferMut.mutate(tr.id)}
                      className="p-1 text-gray-400 hover:text-red-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Modal Thêm / Sửa Giao dịch */}
      <Modal
        open={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        title={editingTx ? 'Chỉnh sửa giao dịch' : 'Thêm giao dịch thu / chi'}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveTxMut.mutate({
              accountId: txForm.accountId,
              categoryId: txForm.categoryId || null,
              type: txForm.type,
              amount: Number(txForm.amount),
              note: txForm.note || null,
              eventId: txForm.eventId || null,
              receiptImageUrl: txForm.receiptImageUrl || null,
              occurredAt: new Date(txForm.occurredAt).toISOString(),
            });
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-2">
            {[
              ['EXPENSE', 'Chi tiêu'],
              ['INCOME', 'Thu nhập'],
            ].map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setTxForm((f) => ({ ...f, type: val, categoryId: '' }))}
                className={`py-2 rounded-lg text-sm font-semibold border transition-colors ${
                  txForm.type === val
                    ? val === 'EXPENSE'
                      ? 'bg-red-50 border-red-300 text-red-700'
                      : 'bg-green-50 border-green-300 text-green-700'
                    : 'border-gray-200 text-gray-500'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <Input
            label="Số tiền (VND) *"
            type="number"
            required
            min={1}
            containerClassName="mb-0"
            value={txForm.amount}
            onChange={(e) => setTxForm((f) => ({ ...f, amount: e.target.value }))}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Ví tiền *"
              required
              containerClassName="mb-0"
              value={txForm.accountId}
              onChange={(e) => setTxForm((f) => ({ ...f, accountId: e.target.value }))}
            >
              <option value="">-- Chọn ví --</option>
              {(editingTx ? accounts : activeAccounts).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({formatVND(a.balance, a.currency)})
                </option>
              ))}
            </Select>

            <Select
              label="Danh mục"
              containerClassName="mb-0"
              value={txForm.categoryId}
              onChange={(e) => setTxForm((f) => ({ ...f, categoryId: e.target.value }))}
            >
              <option value="">-- Chưa phân loại --</option>
              {filteredCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.icon ? `${c.icon} ` : ''}
                  {c.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Thời gian"
              type="datetime-local"
              required
              containerClassName="mb-0"
              value={txForm.occurredAt}
              onChange={(e) => setTxForm((f) => ({ ...f, occurredAt: e.target.value }))}
            />

            <Select
              label="Gắn vào sự kiện (tuỳ chọn)"
              containerClassName="mb-0"
              value={txForm.eventId}
              onChange={(e) => setTxForm((f) => ({ ...f, eventId: e.target.value }))}
            >
              <option value="">-- Không gắn sự kiện --</option>
              {uniqueEvents.map((ev) => (
                <option key={ev.eventId} value={ev.eventId}>
                  {ev.title}
                </option>
              ))}
            </Select>
          </div>

          <Input
            label="Ghi chú"
            containerClassName="mb-0"
            value={txForm.note}
            onChange={(e) => setTxForm((f) => ({ ...f, note: e.target.value }))}
            placeholder="Ví dụ: Ăn trưa cùng team..."
          />

          <div className="space-y-2">
            <label className="label-text mb-0">Ảnh hóa đơn đính kèm (tuỳ chọn)</label>
            <div className="flex flex-wrap items-center gap-2">
              <label className="btn-secondary text-xs py-1.5 px-3 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                {uploadingReceipt ? 'Đang tải...' : 'Chọn ảnh'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleReceiptUpload(file);
                  }}
                />
              </label>
              {txForm.receiptImageUrl && (
                <a
                  href={resolveAssetUrl(txForm.receiptImageUrl)}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs text-primary-600 underline"
                >
                  Xem ảnh hóa đơn
                </a>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setTxModalOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={saveTxMut.isPending}>
              {saveTxMut.isPending ? 'Đang lưu...' : 'Lưu giao dịch'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Chuyển tiền giữa các ví */}
      <Modal
        open={transferModalOpen}
        onClose={() => setTransferModalOpen(false)}
        title="Chuyển tiền giữa các ví"
        subtitle="Số dư ví nguồn sẽ bị trừ (số tiền + phí) và cộng vào ví đích"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createTransferMut.mutate({
              sourceId: transferForm.sourceId,
              destId: transferForm.destId,
              amount: Number(transferForm.amount),
              fee: Number(transferForm.fee || 0),
              note: transferForm.note || null,
              occurredAt: new Date(transferForm.occurredAt).toISOString(),
            });
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Từ ví nguồn *"
              required
              containerClassName="mb-0"
              value={transferForm.sourceId}
              onChange={(e) => setTransferForm((f) => ({ ...f, sourceId: e.target.value }))}
            >
              {activeAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({formatVND(a.balance)})
                </option>
              ))}
            </Select>
            <Select
              label="Đến ví đích *"
              required
              containerClassName="mb-0"
              value={transferForm.destId}
              onChange={(e) => setTransferForm((f) => ({ ...f, destId: e.target.value }))}
            >
              {activeAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({formatVND(a.balance)})
                </option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Số tiền chuyển *"
              type="number"
              required
              min={1}
              containerClassName="mb-0"
              value={transferForm.amount}
              onChange={(e) => setTransferForm((f) => ({ ...f, amount: e.target.value }))}
            />
            <Input
              label="Phí giao dịch"
              type="number"
              min={0}
              containerClassName="mb-0"
              value={transferForm.fee}
              onChange={(e) => setTransferForm((f) => ({ ...f, fee: e.target.value }))}
            />
          </div>
          <Input
            label="Thời gian"
            type="datetime-local"
            containerClassName="mb-0"
            value={transferForm.occurredAt}
            onChange={(e) => setTransferForm((f) => ({ ...f, occurredAt: e.target.value }))}
          />
          <Input
            label="Ghi chú"
            containerClassName="mb-0"
            value={transferForm.note}
            onChange={(e) => setTransferForm((f) => ({ ...f, note: e.target.value }))}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setTransferModalOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={createTransferMut.isPending}>
              {createTransferMut.isPending ? 'Đang chuyển...' : 'Xác nhận chuyển'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
