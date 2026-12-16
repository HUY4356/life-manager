import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlignLeft,
  ArrowLeftRight,
  Calendar,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Edit2,
  Filter,
  History,
  Image as ImageIcon,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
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
import { validateImageFile } from '../../../lib/imageFile.js';
import { Button } from '../../../components/ui/Button.jsx';
import { Input } from '../../../components/ui/Input.jsx';
import { Select } from '../../../components/ui/Select.jsx';
import { Modal } from '../../../components/ui/Modal.jsx';
import { Badge } from '../../../components/ui/Badge.jsx';
import { EmptyState } from '../../../components/ui/EmptyState.jsx';
import { useToast } from '../../../components/ui/Toast.jsx';
import { CategoryIcon, WalletIcon } from '../../../lib/categoryIconRegistry.jsx';
import { CategoryPickerModal } from '../components/CategoryPickerModal.jsx';

const FAV_STORAGE_KEY = 'lm-fav-category-ids';

function readStoredFavoriteIds() {
  try {
    const raw = localStorage.getItem(FAV_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function TransactionsPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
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
  const [typeMenuOpen, setTypeMenuOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [freqExpanded, setFreqExpanded] = useState(true);
  const [extraExpanded, setExtraExpanded] = useState(false);
  const [favoriteIds, setFavoriteIds] = useState(() => readStoredFavoriteIds());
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
  const [filtersOpen, setFiltersOpen] = useState(false);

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

  // Hỗ trợ mở nhanh từ nút "+ Ghi chép" ở sidebar/mobile FAB (?new=1)
  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setSearchParams({}, { replace: true });
      setEditingTx(null);
      setExtraExpanded(false);
      setTypeMenuOpen(false);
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
    }
  }, [searchParams, setSearchParams, activeAccounts, accounts]);

  // Nếu ví tải xong sau khi modal đã mở, tự chọn ví đầu tiên khi chưa có
  useEffect(() => {
    if (txModalOpen && !editingTx && !txForm.accountId) {
      const defaultId = activeAccounts[0]?.id ?? accounts[0]?.id ?? '';
      if (defaultId) {
        setTxForm((prev) => ({ ...prev, accountId: defaultId }));
      }
    }
  }, [txModalOpen, editingTx, txForm.accountId, activeAccounts, accounts]);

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

  const toggleFavorite = (categoryId) => {
    setFavoriteIds((prev) => {
      const next = prev.includes(categoryId)
        ? prev.filter((id) => id !== categoryId)
        : [categoryId, ...prev];
      try {
        localStorage.setItem(FAV_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Bỏ qua lỗi quota storage
      }
      return next;
    });
  };

  const openCreateTx = () => {
    setEditingTx(null);
    setTypeMenuOpen(false);
    setExtraExpanded(false);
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
    setTypeMenuOpen(false);
    setExtraExpanded(Boolean(tx.eventId || tx.receiptImageUrl));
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
    const validationError = validateImageFile(file, { label: 'Ảnh hóa đơn' });
    if (validationError) {
      toast.error(validationError);
      return;
    }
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

  const filteredCategories = useMemo(
    () => categories.filter((c) => c.type === txForm.type),
    [categories, txForm.type],
  );

  // Sắp xếp Mục hay dùng: ưu tiên danh mục được ghim sao, sau đó lấy tối đa 7 danh mục đầu
  const quickCategories = useMemo(() => {
    const favs = filteredCategories.filter((c) => favoriteIds.includes(c.id));
    const rest = filteredCategories.filter((c) => !favoriteIds.includes(c.id));
    return [...favs, ...rest].slice(0, 7);
  }, [filteredCategories, favoriteIds]);

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === txForm.categoryId) || null,
    [categories, txForm.categoryId],
  );

  const walletChoices = editingTx ? accounts : activeAccounts;
  const selectedWallet = useMemo(
    () => walletChoices.find((a) => a.id === txForm.accountId) || null,
    [walletChoices, txForm.accountId],
  );

  const uniqueEvents = Array.from(new Map(events.map((e) => [e.eventId, e])).values());

  return (
    <div className="space-y-4 md:space-y-5">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="hidden md:block">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            Giao dịch & Chuyển khoản
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Ghi thu chi, đính kèm hóa đơn, gắn sự kiện và chuyển tiền giữa các ví
          </p>
        </div>
        <div className="hidden md:flex flex-wrap gap-2">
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
      <div className="flex w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-1 shadow-sm md:inline-flex md:w-auto">
        {[
          ['tx', 'Thu / Chi', 'Giao dịch Thu / Chi'],
          ['transfer', 'Chuyển tiền', 'Chuyển tiền giữa các ví'],
        ].map(([val, shortLabel, label]) => (
          <button
            key={val}
            type="button"
            onClick={() => setTab(val)}
            className={`flex-1 whitespace-nowrap px-3 py-1.5 rounded-xl text-sm font-semibold transition-all md:flex-none md:px-4 ${
              tab === val
                ? 'bg-[#228B22] text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            <span className="md:hidden">{shortLabel}</span>
            <span className="hidden md:inline">{label}</span>
          </button>
        ))}
      </div>

      {/* Tab Thu/Chi */}
      {tab === 'tx' && (
        <>
          <div className="card p-3.5 md:p-4">
            <button
              type="button"
              onClick={() => setFiltersOpen((v) => !v)}
              className="flex w-full items-center justify-between gap-2 md:hidden"
              aria-expanded={filtersOpen}
            >
              <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <Filter className="w-3.5 h-3.5 text-[#228B22]" />
                Bộ lọc
                {[filters.type, filters.accountId, filters.categoryId, filters.from, filters.to].filter(Boolean).length > 0 && (
                  <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-primary-600 px-1 text-[9px] font-bold text-white">
                    {[filters.type, filters.accountId, filters.categoryId, filters.from, filters.to].filter(Boolean).length}
                  </span>
                )}
              </span>
              <ChevronDown
                className={`h-4 w-4 text-slate-400 transition-transform ${filtersOpen ? 'rotate-180' : ''}`}
              />
            </button>
            <div className="hidden items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 md:flex">
              <Filter className="w-3.5 h-3.5 text-[#228B22]" />
              Bộ lọc
            </div>
            <div
              className={`${filtersOpen ? 'grid' : 'hidden'} mt-3 grid-cols-1 gap-3 sm:grid-cols-2 md:grid md:grid-cols-2 md:mt-3 lg:grid-cols-5`}
            >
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
            <div className="card py-10 text-center text-sm text-slate-500">
              Đang tải giao dịch...
            </div>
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
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 md:hidden">
                {txData.items.map((tx) => {
                  const isIncome = tx.type === 'INCOME';
                  return (
                    <li key={tx.id} className="p-4 flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <CategoryIcon
                          category={
                            tx.category || { name: isIncome ? 'Thu nhập' : 'Chi tiêu', type: tx.type }
                          }
                          size="sm"
                        />
                        <div className="min-w-0 space-y-1">
                          <p className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                            {tx.category?.name || 'Chưa phân loại'}
                          </p>
                          {tx.note && <p className="text-xs text-slate-500 truncate">{tx.note}</p>}
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                            <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 font-medium">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#228B22]" />
                              {tx.account?.name}
                            </span>
                            <span>· {formatDateTime(tx.occurredAt)}</span>
                            {tx.event && <Badge tone="purple">📅 {tx.event.title}</Badge>}
                            {tx.receiptImageUrl && <Badge tone="blue">🧾 Hóa đơn</Badge>}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0 space-y-1">
                        <p
                          className={`font-bold text-sm ${
                            isIncome ? 'text-emerald-600' : 'text-rose-500'
                          }`}
                        >
                          {isIncome ? '+' : '-'}
                          {formatVND(tx.amount)}
                        </p>
                        <div className="flex justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEditTx(tx)}
                            className="p-1 text-slate-400 hover:text-slate-700"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteTxMut.mutate(tx.id)}
                            className="p-1 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>

              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#F4F8F4] dark:bg-slate-800/60 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Thời gian</th>
                      <th className="px-4 py-3">Danh mục & Ghi chú</th>
                      <th className="px-4 py-3">Ví</th>
                      <th className="px-4 py-3">Liên kết</th>
                      <th className="px-4 py-3 text-right">Số tiền</th>
                      <th className="px-4 py-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {txData.items.map((tx) => {
                      const isIncome = tx.type === 'INCOME';
                      return (
                        <tr
                          key={tx.id}
                          className="hover:bg-[#F9FCF9] dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                            {formatDateTime(tx.occurredAt)}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              <CategoryIcon
                                category={
                                  tx.category || {
                                    name: isIncome ? 'Thu nhập' : 'Chi tiêu',
                                    type: tx.type,
                                  }
                                }
                                size="sm"
                              />
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-800 dark:text-slate-100">
                                  {tx.category?.name || 'Chưa phân loại'}
                                </p>
                                {tx.note && <p className="text-xs text-slate-400 truncate max-w-xs">{tx.note}</p>}
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4F8F4] dark:bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200">
                              <WalletIcon type={tx.account?.type || tx.account?.name} size="xs" />
                              {tx.account?.name}
                            </span>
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
                                className="inline-flex items-center gap-1 text-xs text-[#228B22] hover:underline"
                              >
                                <ImageIcon className="w-3.5 h-3.5" /> Ảnh
                              </a>
                            )}
                          </td>
                          <td
                            className={`px-4 py-3 text-right font-bold whitespace-nowrap ${
                              isIncome ? 'text-emerald-600' : 'text-rose-500'
                            }`}
                          >
                            {isIncome ? '+' : '-'}
                            {formatVND(tx.amount)}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openEditTx(tx)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-[#228B22] hover:bg-[#EAF6EB]"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteTxMut.mutate(tx.id)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {txData.total > txData.limit && (
                <div className="p-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
                  <span>
                    Trang {txData.page} / {Math.ceil(txData.total / txData.limit)} ({txData.total}{' '}
                    giao dịch)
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
            <div className="py-10 text-center text-sm text-slate-500">
              Đang tải lịch sử chuyển khoản...
            </div>
          ) : !(transferData?.items?.length) ? (
            <EmptyState
              icon={ArrowLeftRight}
              title="Chưa có giao dịch chuyển tiền nào"
              action={<Button onClick={openTransfer}>Chuyển tiền ngay</Button>}
            />
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {transferData.items.map((tr) => (
                <li key={tr.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <CategoryIcon category={{ name: 'Chuyển tiền' }} size="sm" />
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-slate-800 dark:text-slate-100 truncate">
                        {tr.source?.name} → {tr.dest?.name}
                      </p>
                      <p className="text-xs text-slate-400 truncate">
                        {formatDateTime(tr.occurredAt)}
                        {tr.fee > 0 ? ` · Phí: ${formatVND(tr.fee)}` : ''}
                        {tr.note ? ` · ${tr.note}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-bold text-[#228B22]">{formatVND(tr.amount)}</span>
                    <button
                      type="button"
                      onClick={() => deleteTransferMut.mutate(tr.id)}
                      className="p-1 text-slate-400 hover:text-rose-600"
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

      {/* Modal Thêm / Sửa Giao dịch (Reference Image 1 Layout) */}
      <Modal
        open={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        hideHeader
        noPadding
        size="md"
        panelClassName="bg-[#F4F8F4] dark:bg-slate-950"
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
          className="flex flex-col max-h-[90vh]"
        >
          {/* Sky-Blue Gradient Top Header */}
          <div className="bg-gradient-to-b from-[#DFF2E0] via-[#EDF8EE] to-[#F4F8F4] dark:from-slate-900 dark:via-slate-900 dark:to-slate-950 px-4 pt-3.5 pb-3 flex items-center justify-between relative shrink-0">
            <button
              type="button"
              onClick={() => setTxModalOpen(false)}
              className="p-2 rounded-xl text-slate-600 hover:bg-white/60 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Đóng"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setTypeMenuOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white dark:bg-slate-800 border border-[#78C67E] dark:border-[#2F5A33] text-sm font-bold text-slate-900 dark:text-slate-100 shadow-sm"
              >
                <span>{txForm.type === 'INCOME' ? 'Thu tiền' : 'Chi tiền'}</span>
                <ChevronDown className="w-4 h-4 text-[#228B22]" />
              </button>

              {typeMenuOpen && (
                <div className="absolute left-1/2 -translate-x-1/2 mt-2 w-44 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl py-1.5 z-20">
                  <button
                    type="button"
                    onClick={() => {
                      setTxForm((f) => ({ ...f, type: 'EXPENSE', categoryId: '' }));
                      setTypeMenuOpen(false);
                    }}
                    className={`w-full text-left px-4 py-2 text-sm font-semibold flex items-center justify-between ${
                      txForm.type === 'EXPENSE'
                        ? 'bg-[#EAF6EB] text-[#228B22] dark:bg-[#1B2A1C]/70'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span>Chi tiền</span>
                    <span className="w-2 h-2 rounded-full bg-rose-500" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTxForm((f) => ({ ...f, type: 'INCOME', categoryId: '' }));
                      setTypeMenuOpen(false);
                    }}
                    className={`w-full text-left px-4 py-2 text-sm font-semibold flex items-center justify-between ${
                      txForm.type === 'INCOME'
                        ? 'bg-[#EAF6EB] text-[#228B22] dark:bg-[#1B2A1C]/70'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span>Thu tiền</span>
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  </button>
                  {!editingTx && (
                    <button
                      type="button"
                      onClick={() => {
                        setTypeMenuOpen(false);
                        setTxModalOpen(false);
                        openTransfer();
                      }}
                      className="w-full text-left px-4 py-2 text-sm font-semibold text-[#228B22] hover:bg-slate-50 dark:hover:bg-slate-800 border-t border-slate-100 dark:border-slate-800 mt-1 pt-2 flex items-center justify-between"
                    >
                      <span>Chuyển tiền</span>
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setTxModalOpen(false)}
              className="p-2 rounded-xl text-slate-600 hover:bg-white/60 dark:text-slate-300 dark:hover:bg-slate-800"
              title="Lịch sử giao dịch"
              aria-label="Lịch sử giao dịch"
            >
              <History className="w-5 h-5" />
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-3">
            {/* Amount Card */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 p-4 text-center shadow-[0_2px_10px_-3px_rgba(46,155,58,0.08)]">
              <label htmlFor="tx-amount-input" className="block text-xs font-medium text-slate-400 mb-1">
                Số tiền
              </label>
              <div className="flex items-baseline justify-center gap-1.5">
                <input
                  id="tx-amount-input"
                  type="number"
                  required
                  min={1}
                  placeholder="0"
                  value={txForm.amount}
                  onChange={(e) => setTxForm((f) => ({ ...f, amount: e.target.value }))}
                  className={`w-48 sm:w-56 text-center text-3xl sm:text-4xl font-extrabold bg-transparent border-0 focus:outline-none focus:ring-0 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${
                    txForm.type === 'INCOME'
                      ? 'text-emerald-500 placeholder-emerald-300'
                      : 'text-rose-500 placeholder-rose-400'
                  }`}
                />
                <span
                  className={`text-2xl font-bold ${
                    txForm.type === 'INCOME' ? 'text-emerald-500' : 'text-rose-500'
                  }`}
                >
                  đ
                </span>
              </div>
              {Number(txForm.amount) > 0 && (
                <p className="text-[11px] font-medium text-slate-400 mt-1">
                  {formatVND(Number(txForm.amount))}
                </p>
              )}
            </div>

            {/* Category Selector + Frequently Used 4-col Grid Card */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 overflow-hidden shadow-[0_2px_10px_-3px_rgba(46,155,58,0.08)]">
              <div className="px-4 py-3 flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="flex items-center gap-3 min-w-0 text-left flex-1"
                >
                  {selectedCategory ? (
                    <>
                      <CategoryIcon category={selectedCategory} size="sm" />
                      <span className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                        {selectedCategory.name}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center shrink-0">
                        <Plus className="w-5 h-5" />
                      </span>
                      <span className="text-sm font-medium text-slate-400 truncate">
                        Chọn hạng mục
                      </span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="inline-flex items-center gap-0.5 text-sm font-semibold text-[#228B22] hover:text-[#1A6E1A] shrink-0"
                >
                  <span>Tất cả</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="px-4 pt-3 pb-3.5">
                <button
                  type="button"
                  onClick={() => setFreqExpanded((prev) => !prev)}
                  className="flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-slate-600 mb-2.5"
                >
                  <span>Mục hay dùng</span>
                  {freqExpanded ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>

                {freqExpanded && (
                  <div className="grid grid-cols-4 gap-2">
                    {quickCategories.map((cat) => {
                      const active = txForm.categoryId === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() =>
                            setTxForm((f) => ({
                              ...f,
                              categoryId: f.categoryId === cat.id ? '' : cat.id,
                            }))
                          }
                          className={`flex flex-col items-center gap-1.5 p-2 rounded-2xl transition-all text-center ${
                            active
                              ? 'bg-[#EAF6EB] ring-2 ring-[#228B22] dark:bg-[#1B2A1C]/70'
                              : 'hover:bg-[#F9FCF9] dark:hover:bg-slate-800/70'
                          }`}
                        >
                          <CategoryIcon
                            category={cat}
                            size="md"
                            favorite={favoriteIds.includes(cat.id)}
                          />
                          <span className="text-[11px] font-medium text-slate-700 dark:text-slate-200 line-clamp-1">
                            {cat.name}
                          </span>
                        </button>
                      );
                    })}

                    <Link
                      to="/danh-muc"
                      onClick={() => setTxModalOpen(false)}
                      className="flex flex-col items-center gap-1.5 p-2 rounded-2xl hover:bg-[#EAF6EB]/60 dark:hover:bg-slate-800/70 transition-colors text-center"
                    >
                      <span className="w-11 h-11 rounded-2xl bg-[#EAF6EB] dark:bg-[#1B2A1C]/70 text-[#228B22] flex items-center justify-center">
                        <Pencil className="w-5 h-5" />
                      </span>
                      <span className="text-[11px] font-semibold text-[#228B22]">Chỉnh sửa</span>
                    </Link>
                  </div>
                )}
              </div>
            </div>

            {/* Clean Icon-Prefixed Wallet / Date / Note Card */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 shadow-[0_2px_10px_-3px_rgba(46,155,58,0.08)]">
              {/* Wallet row */}
              <div className="px-4 py-3 flex items-center gap-3">
                <WalletIcon
                  type={selectedWallet?.type || selectedWallet?.name}
                  size="sm"
                />
                <select
                  required
                  value={txForm.accountId}
                  onChange={(e) => setTxForm((f) => ({ ...f, accountId: e.target.value }))}
                  className="flex-1 min-w-0 bg-transparent text-sm font-semibold text-slate-800 dark:text-slate-100 focus:outline-none"
                >
                  <option value="">-- Chọn ví tiền --</option>
                  {walletChoices.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({formatVND(a.balance, a.currency)})
                    </option>
                  ))}
                </select>
              </div>

              {/* Date row */}
              <div className="px-4 py-3 flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center shrink-0">
                  <Calendar className="w-4 h-4" />
                </span>
                <input
                  type="datetime-local"
                  required
                  value={txForm.occurredAt}
                  onChange={(e) => setTxForm((f) => ({ ...f, occurredAt: e.target.value }))}
                  className="flex-1 min-w-0 bg-transparent text-sm font-medium text-slate-700 dark:text-slate-200 focus:outline-none"
                />
              </div>

              {/* Note row */}
              <div className="px-4 py-3 flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center shrink-0">
                  <AlignLeft className="w-4 h-4" />
                </span>
                <input
                  type="text"
                  value={txForm.note}
                  onChange={(e) => setTxForm((f) => ({ ...f, note: e.target.value }))}
                  placeholder="Diễn giải"
                  className="flex-1 min-w-0 bg-transparent text-sm text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none"
                />
              </div>
            </div>

            {/* Expandable Extra Details Card (Event + Receipt) */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 overflow-hidden shadow-[0_2px_10px_-3px_rgba(46,155,58,0.08)]">
              <button
                type="button"
                onClick={() => setExtraExpanded((prev) => !prev)}
                className="w-full py-3 px-4 text-center text-sm font-semibold text-[#228B22] hover:bg-[#F9FCF9] dark:hover:bg-slate-800/50 transition-colors"
              >
                {extraExpanded ? 'Ẩn chi tiết' : 'Thêm chi tiết'}
              </button>

              {extraExpanded && (
                <div className="px-4 pb-4 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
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

                  <div className="space-y-1.5">
                    <label className="label-text mb-0">Ảnh hóa đơn đính kèm (tuỳ chọn)</label>
                    <div className="flex flex-wrap items-center gap-2">
                      <label
                        className={`btn-secondary text-xs py-1.5 px-3 ${
                          uploadingReceipt ? 'opacity-60 cursor-wait' : 'cursor-pointer'
                        }`}
                        aria-busy={uploadingReceipt}
                      >
                        <Upload className="w-3.5 h-3.5" />
                        {uploadingReceipt ? 'Đang tải...' : 'Chọn ảnh'}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          disabled={uploadingReceipt}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            // Reset để có thể chọn lại đúng tệp đó sau khi lỗi/thử lại.
                            e.target.value = '';
                            if (file) handleReceiptUpload(file);
                          }}
                        />
                      </label>
                      {txForm.receiptImageUrl && (
                        <a
                          href={resolveAssetUrl(txForm.receiptImageUrl)}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-medium text-[#228B22] underline"
                        >
                          Xem ảnh hóa đơn
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Bottom Full-Width Primary CTA */}
          <div className="p-4 pt-2 bg-[#F4F8F4] dark:bg-slate-950 border-t border-slate-200/60 dark:border-slate-800 shrink-0 pb-safe">
            <button
              type="submit"
              disabled={saveTxMut.isPending}
              className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#228B22] to-[#2E9B3A] hover:brightness-105 text-white font-bold text-base shadow-lg shadow-[#228B22]/30 disabled:opacity-50 transition-all cursor-pointer"
            >
              {saveTxMut.isPending ? 'Đang lưu...' : 'Lưu lại'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Nested Categorized Category Picker Modal */}
      <CategoryPickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        type={txForm.type}
        onChangeType={(newType) => setTxForm((f) => ({ ...f, type: newType, categoryId: '' }))}
        categories={categories}
        selectedId={txForm.categoryId}
        favoriteIds={favoriteIds}
        onToggleFavorite={toggleFavorite}
        onSelect={(cat) => setTxForm((f) => ({ ...f, categoryId: cat.id }))}
      />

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
