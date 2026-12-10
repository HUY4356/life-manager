import { useMemo, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, useOutletContext } from 'react-router-dom';
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  Calendar,
  Camera,
  ChevronRight,
  Eye,
  EyeOff,
  Menu,
  PiggyBank,
  Plus,
  Receipt,
  RefreshCw,
  Scale,
  Target,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, resolveAssetUrl, uploadImage } from '../../../api/client.js';
import { authApi } from '../../../api/auth.js';
import { reportsApi } from '../../../api/lifeApi.js';
import { syncNow, useSyncStatus } from '../../../api/sync.js';
import { authStore } from '../../../store/useAuthStore.js';
import { formatVND, formatSignedVND, formatDateShort } from '../../../lib/format.js';
import { useQueryClient } from '../../../app/providers.jsx';
import { ThemeToggle } from '../../../components/ui/ThemeToggle.jsx';
import { OfflineBanner } from '../../../components/ui/OfflineBanner.jsx';
import { InstallAppButton } from '../../../components/pwa/InstallAppButton.jsx';
import { useToast } from '../../../components/ui/Toast.jsx';
import {
  CHART_DONUT_COLORS,
  CategoryIcon,
  WalletIcon,
} from '../../../lib/categoryIconRegistry.jsx';

function getMonthRange(monthStr) {
  const now = new Date();
  let year = now.getFullYear();
  let month = now.getMonth() + 1;
  if (typeof monthStr === 'string' && /^\d{4}-\d{2}$/.test(monthStr)) {
    const [y, m] = monthStr.split('-').map(Number);
    year = y;
    month = m;
  }
  const start = new Date(year, month - 1, 1, 0, 0, 0, 0);
  const end = new Date(year, month, 0, 23, 59, 59, 999);
  return { from: start.toISOString(), to: end.toISOString() };
}

function getRecentDaysRange(days) {
  const end = new Date();
  end.setHours(23, 59, 59, 999);
  const start = new Date(end);
  start.setDate(start.getDate() - (days - 1));
  start.setHours(0, 0, 0, 0);
  return { from: start.toISOString(), to: end.toISOString() };
}

function formatShortDay(periodStr) {
  if (!periodStr) return '';
  const parts = String(periodStr).split('-');
  if (parts.length === 3) return `${parts[2]}/${parts[1]}`;
  if (parts.length === 2) return `T${parts[1]}`;
  return String(periodStr);
}

export default function DashboardPage() {
  const outletCtx = useOutletContext() || {};
  const [hideBalance, setHideBalance] = useState(false);
  const [overviewRange, setOverviewRange] = useState('week');
  const [accountTab, setAccountTab] = useState('all');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api.get('/dashboard'),
  });

  const monthRange = useMemo(() => getMonthRange(data?.month), [data?.month]);
  const chartRange = useMemo(
    () => (overviewRange === 'week' ? getRecentDaysRange(7) : monthRange),
    [overviewRange, monthRange],
  );

  const { data: categoryBreakdown } = useQuery({
    queryKey: ['dashboard', 'by-category', monthRange.from, monthRange.to],
    queryFn: () => reportsApi.byCategory(monthRange),
    enabled: Boolean(data),
    staleTime: 60_000,
  });

  const { data: cashflowSeries } = useQuery({
    queryKey: ['dashboard', 'cashflow', chartRange.from, chartRange.to],
    queryFn: () => reportsApi.cashflow({ ...chartRange, groupBy: 'day' }),
    enabled: Boolean(data),
    staleTime: 60_000,
  });

  const mobileHeroProps = {
    user: outletCtx.user,
    avatarSrc: outletCtx.avatarSrc,
    userInitial: outletCtx.userInitial,
    unreadCount: outletCtx.unreadCount ?? 0,
    openDrawer: outletCtx.openDrawer,
    totalBalance: data?.summary?.totalBalance ?? 0,
    hideBalance,
    onToggleBalance: () => setHideBalance((prev) => !prev),
    isLoading,
  };

  if (isLoading) {
    return (
      <div>
        <MobileDashboardHero {...mobileHeroProps} />
        <div className="rounded-t-3xl -mt-5 relative z-10 bg-[#F3F8FC] dark:bg-slate-950 px-3 pt-5 md:rounded-none md:mt-0 md:bg-transparent md:px-0 md:pt-6 space-y-4">
          <div className="hidden md:block h-36 rounded-2xl bg-sky-100/70 dark:bg-slate-900 animate-pulse" />
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="h-64 rounded-2xl bg-white dark:bg-slate-900 animate-pulse" />
            <div className="h-64 rounded-2xl bg-white dark:bg-slate-900 animate-pulse" />
            <div className="h-64 rounded-2xl bg-white dark:bg-slate-900 animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div>
        <MobileDashboardHero {...mobileHeroProps} />
        <div className="rounded-t-3xl -mt-5 relative z-10 bg-[#F3F8FC] dark:bg-slate-950 px-3 pt-6 md:rounded-none md:mt-0 md:bg-transparent md:px-0 md:pt-6">
          <div className="mx-auto max-w-xl rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 p-6 text-center">
            <p className="text-sm text-rose-700 dark:text-rose-300">
              Không tải được dữ liệu: {error.message}
            </p>
            <button
              className="mt-3 text-sm font-semibold text-rose-800 dark:text-rose-200 underline"
              onClick={() => refetch()}
            >
              Thử lại
            </button>
          </div>
        </div>
      </div>
    );
  }

  const cashflow = data?.summary?.month ?? {};
  const accounts = data?.accounts ?? [];
  const filteredAccounts =
    accountTab === 'active'
      ? accounts.filter((acc) => !acc.isArchived)
      : accounts;
  const atRiskBudgets = (data?.budgets?.items ?? []).filter(
    (budget) => budget.status === 'WARNING' || budget.status === 'EXCEEDED',
  );
  const bills = data?.upcoming?.bills ?? [];
  const debts = data?.upcoming?.debts ?? [];
  const events = data?.upcoming?.events ?? [];
  const savingsGoals = data?.savingsGoals ?? [];
  const recentTxs = data?.recentTransactions ?? [];

  const incomeVsExpenseData = [
    { name: 'Thu nhập', value: Number(cashflow.income ?? 0), fill: '#10B981' },
    { name: 'Chi tiêu', value: Number(cashflow.expense ?? 0), fill: '#F43F5E' },
  ];

  const allCategoryItems = categoryBreakdown?.items ?? [];
  const incomeItems = allCategoryItems.filter((item) => item.type === 'INCOME');
  const expenseItems = allCategoryItems.filter((item) => item.type === 'EXPENSE');

  const seriesData = (cashflowSeries?.series ?? []).slice(-10).map((item) => ({
    label: formatShortDay(item.period),
    income: Number(item.income ?? 0),
    expense: Number(item.expense ?? 0),
  }));

  return (
    <div>
      {/* Mobile Immersive Full-Bleed Blue Hero (< 768px) */}
      <MobileDashboardHero {...mobileHeroProps} />

      {/* Main Content Sheet (overlaps cleanly on mobile with rounded-t-3xl; fluid flat on desktop) */}
      <div className="rounded-t-3xl -mt-5 relative z-10 bg-[#F3F8FC] dark:bg-slate-950 px-3 pt-4 md:rounded-none md:mt-0 md:bg-transparent md:px-0 md:pt-0 space-y-5">
        <div className="md:hidden">
          <OfflineBanner />
        </div>

        {/* Desktop Header Bar */}
        <header className="hidden md:flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              Tổng quan tài chính
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Tháng {data?.month ?? ''} · Theo dõi dòng tiền & kế hoạch cá nhân
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/giao-dich?new=1" className="btn-primary text-sm">
              <Plus className="w-4 h-4" />
              Ghi thu/chi
            </Link>
            <Link to="/lich" className="btn-secondary text-sm">
              <Calendar className="w-4 h-4" />
              Lịch trình
            </Link>
            <Link to="/bao-cao" className="btn-secondary text-sm">
              <BarChart3 className="w-4 h-4" />
              Báo cáo
            </Link>
            <InstallAppButton
              variant="secondary"
              label="Tải ứng dụng"
              showHelp={false}
              buttonClassName="text-sm"
            />
          </div>
        </header>

        {/* Mobile Quick Action Row */}
        <div className="flex md:hidden items-center gap-2 overflow-x-auto pb-1">
          <Link to="/giao-dich?new=1" className="btn-primary text-xs shrink-0 whitespace-nowrap">
            <Plus className="w-3.5 h-3.5" />
            Ghi thu/chi
          </Link>
          <Link to="/lich" className="btn-secondary text-xs shrink-0 whitespace-nowrap">
            <Calendar className="w-3.5 h-3.5" />
            Lịch trình
          </Link>
          <Link to="/bao-cao" className="btn-secondary text-xs shrink-0 whitespace-nowrap">
            <BarChart3 className="w-3.5 h-3.5" />
            Báo cáo
          </Link>
        </div>

        {/* Main Analytics Bento Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left & Center Analytics Stack */}
          <div className="lg:col-span-8 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              {/* Hero Total Balance (Desktop only) + Income vs Expense Column */}
              <div className="md:col-span-5 space-y-4">
                {/* Desktop Hero Total Balance Card */}
                <section className="hidden md:block relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0095FF] via-[#0EA5E9] to-[#0284C7] p-5 text-white shadow-[0_12px_28px_-8px_rgba(0,149,255,0.45)]">
                <div className="pointer-events-none absolute -right-8 -top-8 w-32 h-32 rounded-full bg-white/15 blur-xl" />
                <div className="pointer-events-none absolute -left-10 -bottom-10 w-28 h-28 rounded-full bg-sky-300/20 blur-xl" />

                <div className="relative flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-sky-100 flex items-center gap-1.5">
                    <Wallet className="w-3.5 h-3.5" />
                    Tổng số dư khả dụng
                  </span>
                  <Link
                    to="/vi-tien"
                    className="inline-flex items-center gap-0.5 rounded-full bg-white/15 hover:bg-white/25 px-2.5 py-1 text-[11px] font-medium text-white transition-colors"
                  >
                    Ví tiền
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                <div className="relative mt-3 flex items-center justify-between gap-3">
                  <p className="text-2xl sm:text-3xl font-bold tracking-tight truncate">
                    {hideBalance ? '•••••••• đ' : formatVND(data?.summary?.totalBalance)}
                  </p>
                  <button
                    type="button"
                    onClick={() => setHideBalance((prev) => !prev)}
                    className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white transition-colors shrink-0"
                    aria-label={hideBalance ? 'Hiện số dư' : 'Ẩn số dư'}
                  >
                    {hideBalance ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                <div className="relative mt-4 pt-3 border-t border-white/15 flex items-center justify-between gap-2 text-xs text-sky-50">
                  <span>{accounts.length} tài khoản đang theo dõi</span>
                  <span className="font-semibold bg-white/15 px-2 py-0.5 rounded-full">
                    Tiết kiệm: {cashflow.savingsRate ?? 0}%
                  </span>
                </div>
              </section>

              {/* Income vs Expense Card */}
              <section className="card">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    Thu & Chi tháng {data?.month ?? ''}
                  </h2>
                  <Link
                    to="/bao-cao"
                    className="text-xs font-semibold text-[#0095FF] hover:underline"
                  >
                    Chi tiết
                  </Link>
                </div>

                <div className="h-36 w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={incomeVsExpenseData} barSize={32} margin={{ top: 8, right: 12, left: 12, bottom: 0 }}>
                      <XAxis
                        dataKey="name"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 12, fill: '#64748B' }}
                      />
                      <Tooltip
                        formatter={(val) => formatVND(val)}
                        contentStyle={{
                          borderRadius: '12px',
                          border: '1px solid #E2E8F0',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="value" radius={[10, 10, 4, 4]}>
                        {incomeVsExpenseData.map((entry) => (
                          <Cell key={entry.name} fill={entry.fill} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs sm:text-sm">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                      Tổng thu ({cashflow.incomeCount ?? 0})
                    </span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      {hideBalance ? '••••••' : formatVND(cashflow.income)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                      <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                      Tổng chi ({cashflow.expenseCount ?? 0})
                    </span>
                    <span className="font-bold text-rose-500 dark:text-rose-400">
                      {hideBalance ? '••••••' : formatVND(cashflow.expense)}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-dashed border-slate-200 dark:border-slate-700 flex items-center justify-between">
                    <span className="font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <ArrowLeftRight className="w-3.5 h-3.5 text-[#0095FF]" />
                      Chênh lệch
                    </span>
                    <span
                      className={`font-bold ${
                        (cashflow.net ?? 0) >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-500 dark:text-rose-400'
                      }`}
                    >
                      {hideBalance ? '••••••' : formatSignedVND(cashflow.net)}
                    </span>
                  </div>
                </div>
              </section>
            </div>

            {/* Breakdown Donut Charts Column */}
            <div className="md:col-span-7 space-y-4">
              <BreakdownDonutCard
                title="Cơ cấu thu nhập"
                subtitle="Tỷ trọng theo hạng mục thu"
                items={incomeItems}
                emptyLabel="Chưa có khoản thu trong tháng"
                hideBalance={hideBalance}
              />
              <BreakdownDonutCard
                title="Cơ cấu chi tiêu"
                subtitle="Tỷ trọng theo hạng mục chi"
                items={expenseItems}
                emptyLabel="Chưa có khoản chi trong tháng"
                hideBalance={hideBalance}
              />
            </div>
          </div>

          {/* Spending Overview Grouped Bar Chart */}
          <section className="card">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Biểu đồ thu chi theo ngày
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  So sánh trực quan dòng tiền thu & chi
                </p>
              </div>
              <div className="inline-flex rounded-xl bg-[#F3F8FC] dark:bg-slate-800 p-1 border border-slate-200/70 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setOverviewRange('week')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                    overviewRange === 'week'
                      ? 'bg-[#0095FF] text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                  }`}
                >
                  7 ngày
                </button>
                <button
                  type="button"
                  onClick={() => setOverviewRange('month')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                    overviewRange === 'month'
                      ? 'bg-[#0095FF] text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                  }`}
                >
                  Tháng này
                </button>
              </div>
            </div>

            {seriesData.length > 0 ? (
              <div className="h-56 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={seriesData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }} barGap={4}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" strokeOpacity={0.6} />
                    <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      tickFormatter={(v) => (v >= 1_000_000 ? `${(v / 1_000_000).toFixed(1)}M` : v >= 1000 ? `${Math.round(v / 1000)}k` : v)}
                    />
                    <Tooltip
                      formatter={(val, name) => [formatVND(val), name === 'income' ? 'Thu nhập' : 'Chi tiêu']}
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #E2E8F0',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="income" name="income" fill="#10B981" radius={[6, 6, 0, 0]} maxBarSize={18} />
                    <Bar dataKey="expense" name="expense" fill="#F43F5E" radius={[6, 6, 0, 0]} maxBarSize={18} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState>Chưa phát sinh giao dịch trong khoảng thời gian này.</EmptyState>
            )}
          </section>
        </div>

        {/* Right Sidebar Column: Recent Transactions + Account List */}
        <div className="lg:col-span-4 space-y-4">
          {/* Quick Summary Strip on Mobile/Compact + Recent Transactions */}
          <section className="card">
            <SectionTitle title="Giao dịch gần đây" count={recentTxs.length} to="/giao-dich" />
            {recentTxs.length ? (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {recentTxs.slice(0, 6).map((tx) => {
                  const isIncome = tx.type === 'INCOME';
                  const title =
                    tx.category?.name ||
                    tx.note ||
                    (isIncome ? 'Thu nhập' : 'Chi tiêu');
                  return (
                    <li
                      key={tx.id}
                      className="flex items-center justify-between gap-3 py-2.5 first:pt-1 last:pb-1"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <CategoryIcon category={tx.category || { name: title, type: tx.type }} size="sm" />
                        <div className="min-w-0">
                          <p className="font-semibold text-sm text-slate-800 dark:text-slate-100 truncate">
                            {title}
                          </p>
                          <p className="text-[11px] text-slate-400 truncate">
                            {formatDateShort(tx.occurredAt)}
                            {tx.note && tx.category?.name ? ` · ${tx.note}` : ''}
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p
                          className={`font-bold text-sm ${
                            isIncome
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-500 dark:text-rose-400'
                          }`}
                        >
                          {hideBalance
                            ? '••••••'
                            : `${isIncome ? '+' : '-'}${formatVND(tx.amount)}`}
                        </p>
                        {tx.account?.name && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#0095FF]" />
                            <span className="max-w-[100px] truncate">{tx.account.name}</span>
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState>Chưa có giao dịch nào.</EmptyState>
            )}
          </section>

          {/* Account List Card */}
          <section className="card">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                Danh sách ví ({accounts.length})
              </h2>
              <Link to="/vi-tien" className="text-xs font-semibold text-[#0095FF] hover:underline">
                Quản lý
              </Link>
            </div>

            <div className="flex gap-1.5 border-b border-slate-100 dark:border-slate-800 pb-2 mb-3">
              <button
                type="button"
                onClick={() => setAccountTab('all')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  accountTab === 'all'
                    ? 'bg-[#E6F4FF] text-[#0095FF] dark:bg-sky-950/60 dark:text-sky-300'
                    : 'text-slate-500 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'
                }`}
              >
                Tất cả ({accounts.length})
              </button>
              <button
                type="button"
                onClick={() => setAccountTab('active')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  accountTab === 'active'
                    ? 'bg-[#E6F4FF] text-[#0095FF] dark:bg-sky-950/60 dark:text-sky-300'
                    : 'text-slate-500 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'
                }`}
              >
                Đang dùng
              </button>
            </div>

            {filteredAccounts.length ? (
              <ul className="space-y-2">
                {filteredAccounts.map((account) => (
                  <li
                    key={account.id}
                    className="flex items-center justify-between gap-3 rounded-xl bg-[#F8FCFF] dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 px-3 py-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <WalletIcon type={account.type || account.name} size="sm" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {account.name}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate">
                          {account.currency || 'VND'}
                        </p>
                      </div>
                    </div>
                    <strong className="text-sm font-bold text-slate-900 dark:text-slate-100 shrink-0">
                      {hideBalance ? '••••••' : formatVND(account.balance, account.currency)}
                    </strong>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState>Chưa có tài khoản ví nào.</EmptyState>
            )}
          </section>
        </div>
      </div>

      {/* Budgets, Bills, Debts, Savings Goals & Events */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="card">
          <SectionTitle
            title="Ngân sách cần chú ý"
            count={atRiskBudgets.length}
            to="/ngan-sach"
            icon={Target}
          />
          {atRiskBudgets.length ? (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {atRiskBudgets.map((budget) => (
                <li key={budget.id} className="flex items-start justify-between gap-4 py-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CategoryIcon category={{ name: budget.categoryName }} size="sm" />
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-slate-800 dark:text-slate-200 truncate">
                        {budget.categoryName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {budget.month} · {budget.percentUsed}%
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className={`font-bold text-xs px-2 py-0.5 rounded-full inline-block ${
                        budget.status === 'EXCEEDED'
                          ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300'
                          : 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300'
                      }`}
                    >
                      {budget.status === 'EXCEEDED' ? 'Đã vượt' : 'Sắp vượt'}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      {formatVND(budget.spent)} / {formatVND(budget.limitAmount)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState>Tất cả ngân sách đều đang an toàn.</EmptyState>
          )}
        </div>

        <div className="card">
          <SectionTitle title="Hóa đơn sắp đến hạn" count={bills.length} to="/hoa-don" icon={Receipt} />
          {bills.length ? (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {bills.map((bill) => (
                <li key={bill.id} className="flex items-center justify-between gap-4 py-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CategoryIcon category={{ name: bill.name || 'Hóa đơn' }} size="sm" />
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-slate-800 dark:text-slate-200 truncate">
                        {bill.name}
                      </p>
                      <p className="text-xs text-slate-500">{formatDateShort(bill.nextDueDate)}</p>
                    </div>
                  </div>
                  <p className="font-bold text-sm text-slate-900 dark:text-slate-100 shrink-0">
                    {formatVND(bill.amount)}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState>Không có hóa đơn sắp đến hạn.</EmptyState>
          )}
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="card">
          <SectionTitle title="Khoản nợ sắp đến hạn" count={debts.length} to="/so-no" icon={Scale} />
          {debts.length ? (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {debts.map((debt) => (
                <li key={debt.id} className="flex justify-between gap-4 py-3">
                  <div>
                    <p className="font-semibold text-sm text-slate-800 dark:text-slate-200">
                      {debt.counterparty}
                    </p>
                    <p className="text-xs text-slate-500">
                      {debt.type === 'BORROW' ? 'Mình cần trả' : 'Cần thu'} ·{' '}
                      {formatDateShort(debt.dueDate)}
                    </p>
                  </div>
                  <p
                    className={`font-bold text-sm ${
                      debt.type === 'BORROW' ? 'text-rose-500' : 'text-emerald-600'
                    }`}
                  >
                    {formatVND(debt.remainingAmount)}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState>Không có khoản nợ cần nhắc.</EmptyState>
          )}
        </div>

        <div className="card">
          <SectionTitle
            title="Mục tiêu tiết kiệm"
            count={savingsGoals.length}
            to="/tiet-kiem"
            icon={PiggyBank}
          />
          {savingsGoals.length ? (
            <ul className="space-y-4">
              {savingsGoals.map((goal) => {
                const percent = Math.min(100, goal.percentCompleted ?? 0);
                return (
                  <li key={goal.id}>
                    <div className="mb-1.5 flex justify-between gap-3 text-xs sm:text-sm">
                      <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {goal.name}
                      </span>
                      <span className="text-slate-500 shrink-0 font-medium">{percent}%</span>
                    </div>
                    <div className="h-2.5 rounded-full bg-[#E6F4FF] dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#0095FF] to-[#10B981]"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {formatVND(goal.currentAmount)} / {formatVND(goal.targetAmount)}
                    </p>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState>Chưa có mục tiêu tiết kiệm đang mở.</EmptyState>
          )}
        </div>

        <div className="card">
          <SectionTitle title="Sự kiện sắp tới" count={events.length} to="/lich" icon={Calendar} />
          {events.length ? (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {events.map((event) => (
                <li
                  key={`${event.eventId}-${event.startAt}`}
                  className="flex items-center justify-between gap-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-slate-800 dark:text-slate-200 truncate">
                      {event.title}
                    </p>
                    <p className="text-xs text-slate-500">{formatDateShort(event.startAt)}</p>
                  </div>
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: event.color ?? '#0095FF' }}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState>Không có sự kiện trong khoảng sắp tới.</EmptyState>
          )}
        </div>
      </section>
      </div>
    </div>
  );
}

function MobileDashboardHero({
  user,
  avatarSrc,
  userInitial,
  unreadCount,
  openDrawer,
  totalBalance,
  hideBalance,
  onToggleBalance,
  isLoading,
}) {
  const { online, pending, syncing } = useSyncStatus();
  const coverInputRef = useRef(null);
  const queryClient = useQueryClient();
  const toast = useToast();
  const coverImageSrc = resolveAssetUrl(user?.coverImageUrl);

  const uploadCoverMutation = useMutation({
    mutationFn: async (file) => {
      const uploaded = await uploadImage(file, 'other');
      return authApi.updateProfile({ coverImageUrl: uploaded.url });
    },
    onSuccess: (updatedUser) => {
      authStore.user = updatedUser;
      queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
      toast.success('Đã cập nhật ảnh bìa');
    },
    onError: (error) => toast.error(error.message || 'Không thể cập nhật ảnh bìa'),
  });

  return (
    <section className="md:hidden relative overflow-hidden bg-gradient-to-br from-[#0084FF] via-[#009DFF] to-[#19C3FF] dark:from-[#0369A1] dark:via-[#0284C7] dark:to-[#0EA5E9] text-white pt-[calc(env(safe-area-inset-top,0px)+14px)] pb-10 px-4">
      {coverImageSrc && (
        <>
          <img
            src={coverImageSrc}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0 h-full w-full object-cover"
          />
          <div className="pointer-events-none absolute inset-0 z-0 bg-slate-950/55" />
        </>
      )}
      <div className="pointer-events-none absolute -right-10 -top-10 z-0 w-36 h-36 rounded-full bg-white/15 blur-2xl" />
      <div className="pointer-events-none absolute -left-8 bottom-0 z-0 w-28 h-28 rounded-full bg-cyan-200/20 blur-xl" />
      <input
        ref={coverInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) uploadCoverMutation.mutate(file);
          event.target.value = '';
        }}
        aria-label="Chọn ảnh bìa"
      />

      {/* Top Row: Avatar + Two-line Greeting on Left, Action Controls on Right */}
      <div className="relative z-10 flex items-center justify-between gap-2">
        <Link to="/cai-dat" className="flex items-center gap-2.5 min-w-0">
          {avatarSrc ? (
            <img
              src={avatarSrc}
              alt="Avatar"
              className="w-10 h-10 rounded-full object-cover border-2 border-white/40 shrink-0"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-white/20 border-2 border-white/40 text-white flex items-center justify-center font-bold text-sm shrink-0 backdrop-blur-sm">
              {userInitial || 'U'}
            </div>
          )}
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-white/85 leading-tight">Xin chào!</p>
            <p className="text-sm font-bold text-white leading-tight truncate">
              {user?.name || 'Người dùng'}
            </p>
          </div>
        </Link>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => syncNow()}
            aria-label="Đồng bộ dữ liệu"
            title={
              !online
                ? 'Đang ngoại tuyến'
                : pending > 0
                  ? `${pending} thao tác chờ đồng bộ`
                  : 'Đồng bộ dữ liệu'
            }
            className="relative p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white backdrop-blur-sm transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
            {(pending > 0 || !online) && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                {pending > 0 ? (pending > 9 ? '9+' : pending) : '!'}
              </span>
            )}
          </button>

          <Link
            to="/thong-bao"
            aria-label="Thông báo"
            className="relative p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white backdrop-blur-sm transition-colors"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </Link>

          <ThemeToggle tone="hero" />

          <button
            type="button"
            onClick={openDrawer}
            aria-label="Mở menu"
            className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white backdrop-blur-sm transition-colors"
          >
            <Menu className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Balance Display Directly on the Blue Hero Background */}
      <div className="relative z-10 mt-5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-white/85">Tổng số dư khả dụng</p>
          <div className="mt-1 flex items-center gap-2">
            {isLoading ? (
              <div className="h-8 w-36 rounded-xl bg-white/20 animate-pulse" />
            ) : (
              <p className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white truncate">
                {hideBalance ? '•••••••• đ' : formatVND(totalBalance)}
              </p>
            )}
            <button
              type="button"
              onClick={onToggleBalance}
              className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white transition-colors shrink-0"
              aria-label={hideBalance ? 'Hiện số dư' : 'Ẩn số dư'}
            >
              {hideBalance ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <Link
          to="/vi-tien"
          aria-label="Quản lý ví tiền"
          className="w-9 h-9 rounded-xl bg-white/20 hover:bg-white/30 text-white flex items-center justify-center backdrop-blur-sm transition-colors shrink-0"
        >
          <ChevronRight className="w-5 h-5" />
        </Link>
      </div>

      <div className="relative z-10 mt-3 flex justify-end">
        <button
          type="button"
          onClick={() => coverInputRef.current?.click()}
          disabled={uploadCoverMutation.isPending}
          aria-busy={uploadCoverMutation.isPending}
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-950/25 px-3 py-2 text-xs font-semibold text-white backdrop-blur-sm transition-colors hover:bg-slate-950/40 disabled:cursor-wait disabled:opacity-70"
        >
          <Camera className="h-4 w-4" aria-hidden="true" />
          {uploadCoverMutation.isPending
            ? 'Đang tải ảnh...'
            : coverImageSrc
              ? 'Đổi ảnh bìa'
              : 'Thêm ảnh bìa'}
        </button>
      </div>
    </section>
  );
}

function BreakdownDonutCard({ title, subtitle, items, emptyLabel, hideBalance }) {
  const chartItems = useMemo(() => {
    const top = items.slice(0, 5);
    const rest = items.slice(5);
    if (rest.length > 0) {
      const restTotal = rest.reduce((acc, item) => acc + Number(item.total || 0), 0);
      const restPercent = rest.reduce((acc, item) => acc + Number(item.percent || 0), 0);
      top.push({
        categoryId: 'other',
        categoryName: 'Khác',
        total: restTotal,
        percent: Math.round(restPercent * 10) / 10,
      });
    }
    return top.map((item, idx) => ({
      ...item,
      value: Number(item.total ?? 0),
      fill: CHART_DONUT_COLORS[idx % CHART_DONUT_COLORS.length],
    }));
  }, [items]);

  const hasData = chartItems.length > 0 && chartItems.some((item) => item.value > 0);

  return (
    <section className="card">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div>
          <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">{title}</h2>
          <p className="text-[11px] text-slate-400">{subtitle}</p>
        </div>
        <Link to="/bao-cao" className="text-xs font-semibold text-[#0095FF] hover:underline">
          Phân tích
        </Link>
      </div>

      {hasData ? (
        <div className="flex flex-col sm:flex-row items-center gap-4">
          <div className="w-36 h-36 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={chartItems}
                  dataKey="value"
                  nameKey="categoryName"
                  innerRadius={36}
                  outerRadius={60}
                  paddingAngle={3}
                  stroke="none"
                >
                  {chartItems.map((entry) => (
                    <Cell key={entry.categoryId || entry.categoryName} fill={entry.fill} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(val) => (hideBalance ? '••••••' : formatVND(val))}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <ul className="flex-1 w-full min-w-0 space-y-2">
            {chartItems.map((item) => (
              <li key={item.categoryId || item.categoryName} className="flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: item.fill }}
                  />
                  <span className="text-slate-700 dark:text-slate-200 truncate font-medium">
                    {item.categoryName}
                  </span>
                </span>
                <span className="font-bold text-slate-900 dark:text-slate-100 shrink-0">
                  {Number(item.percent ?? 0).toFixed(1)}%
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <EmptyState>{emptyLabel}</EmptyState>
      )}
    </section>
  );
}

function SectionTitle({ title, count, to, icon: Icon }) {
  return (
    <div className="mb-3 flex items-center justify-between">
      <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
        {Icon && <Icon className="w-4 h-4 text-[#0095FF]" />}
        <span>{title}</span>
        <span className="text-xs text-slate-400 font-normal">({count})</span>
      </h2>
      {to && (
        <Link to={to} className="text-xs font-semibold text-[#0095FF] hover:underline">
          Xem tất cả
        </Link>
      )}
    </div>
  );
}

function EmptyState({ children }) {
  return <p className="py-5 text-center text-xs sm:text-sm text-slate-400">{children}</p>;
}
