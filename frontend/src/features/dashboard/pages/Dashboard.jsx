import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useOutletContext } from 'react-router-dom';
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  Calendar,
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
import { api, resolveAssetUrl } from '../../../api/client.js';
import { reportsApi } from '../../../api/lifeApi.js';
import { syncNow, useSyncStatus } from '../../../api/sync.js';
import { formatVND, formatSignedVND, formatDateShort } from '../../../lib/format.js';
import { ThemeToggle } from '../../../components/ui/ThemeToggle.jsx';
import { OfflineBanner } from '../../../components/ui/OfflineBanner.jsx';
import { useStatusBarColor } from '../../../hooks/useStatusBarColor.js';
import { InstallAppButton } from '../../../components/pwa/InstallAppButton.jsx';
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
  const [hideBalance, setHideBalance] = useState(true);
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

  const coverImageSrc = resolveAssetUrl(outletCtx.user?.coverImageUrl);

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
    coverImageSrc,
  };

  if (isLoading) {
    return (
      <div>
        <MobileDashboardHero {...mobileHeroProps} />
        <div className="rounded-t-3xl -mt-5 relative z-10 bg-[#F4F8F4] dark:bg-slate-950 px-3 pt-5 md:rounded-none md:mt-0 md:bg-transparent md:px-0 md:pt-6 space-y-4">
          <div className="hidden md:block h-36 rounded-2xl bg-green-100/70 dark:bg-slate-900 animate-pulse" />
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
        <div className="rounded-t-3xl -mt-5 relative z-10 bg-[#F4F8F4] dark:bg-slate-950 px-3 pt-6 md:rounded-none md:mt-0 md:bg-transparent md:px-0 md:pt-6">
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

  const mobileExpensePct =
    Number(cashflow.income) > 0
      ? Math.min(100, Math.round((Number(cashflow.expense) / Number(cashflow.income)) * 100))
      : 0;
  const mobileBudgets = data?.budgets?.items ?? [];
  const monthLabel = (() => {
    const parts = String(data?.month ?? '').split('-');
    return parts.length === 2 ? `Tháng ${Number(parts[1])}/${parts[0]}` : 'Tháng này';
  })();

  return (
    <div>
      {/* ─── Mobile dashboard (md:hidden) ─────────────────────────────────── */}
      <div className="md:hidden">
        <MobileDashboardHero {...mobileHeroProps} />

        <div className="relative z-10 -mt-6 rounded-t-[28px] bg-[#F4F8F4] dark:bg-[#0A0A0B] px-3.5 pt-4 pb-1 space-y-4">
          <OfflineBanner />

          {/* Quick actions */}
          <div className="grid grid-cols-4 gap-2">
            {[
              { to: '/giao-dich?new=1', label: 'Ghi chép', icon: Plus, tile: 'bg-primary-50 text-primary-700 dark:bg-[#1B2A1C] dark:text-[#78C67E]' },
              { to: '/giao-dich', label: 'Chuyển khoản', icon: ArrowLeftRight, tile: 'bg-sky-50 text-sky-600 dark:bg-sky-950/50 dark:text-sky-300' },
              { to: '/ngan-sach', label: 'Ngân sách', icon: Target, tile: 'bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-300' },
              { to: '/bao-cao', label: 'Báo cáo', icon: BarChart3, tile: 'bg-violet-50 text-violet-600 dark:bg-violet-950/40 dark:text-violet-300' },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.label}
                  to={item.to}
                  className="flex flex-col items-center gap-1.5 rounded-2xl border border-[#E9F1EA] bg-white py-3 shadow-[0_2px_10px_-6px_rgba(23,23,26,0.18)] active:scale-[0.97] transition-transform dark:border-white/[0.06] dark:bg-[#141416]"
                >
                  <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${item.tile}`}>
                    <Icon className="h-[18px] w-[18px]" />
                  </span>
                  <span className="text-[10px] font-medium text-slate-600 dark:text-slate-300">
                    {item.label}
                  </span>
                </Link>
              );
            })}
          </div>

          {/* Month overview */}
          <section className="rounded-2xl border border-[#E9F1EA] bg-white p-4 shadow-[0_2px_14px_-8px_rgba(23,23,26,0.18)] dark:border-white/[0.06] dark:bg-[#141416]">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                  {monthLabel}
                </p>
                <h2 className="mt-0.5 text-[15px] font-semibold text-slate-900 dark:text-slate-100">
                  Dòng tiền
                </h2>
              </div>
              <Link
                to="/bao-cao"
                className="shrink-0 text-[11px] font-semibold text-primary-700 dark:text-[#78C67E]"
              >
                Xem báo cáo
              </Link>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-[#F1F8F2] px-3 py-2.5 dark:bg-[#1B2A1C]/60">
                <p className="text-[10px] font-medium text-primary-700/80 dark:text-[#9AD3A0]">Thu nhập</p>
                <p className="mt-0.5 truncate text-[13px] font-bold text-primary-700 dark:text-[#78C67E]">
                  {hideBalance ? '••••' : formatVND(cashflow.income)}
                </p>
              </div>
              <div className="rounded-xl bg-rose-50 px-3 py-2.5 dark:bg-rose-950/40">
                <p className="text-[10px] font-medium text-rose-500/80">Chi tiêu</p>
                <p className="mt-0.5 truncate text-[13px] font-bold text-rose-500">
                  {hideBalance ? '••••' : formatVND(cashflow.expense)}
                </p>
              </div>
            </div>

            <div className="mt-3">
              <div className="mb-1 flex items-center justify-between text-[10px] text-slate-400">
                <span>Đã dùng {mobileExpensePct}% thu nhập</span>
                <span>Tiết kiệm {Math.round(Number(cashflow.savingsRate ?? 0))}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-[#EAF6EB] dark:bg-[#1B2A1C]">
                <div
                  className={`h-full rounded-full ${
                    mobileExpensePct >= 90 ? 'bg-rose-500' : 'bg-primary-500'
                  }`}
                  style={{ width: `${mobileExpensePct}%` }}
                />
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between rounded-xl bg-[#F7FAF7] px-3 py-2 dark:bg-white/[0.04]">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Chênh lệch tháng
              </span>
              <span
                className={`text-[12px] font-bold ${
                  Number(cashflow.net) >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-500 dark:text-rose-400'
                }`}
              >
                {hideBalance ? '••••' : formatSignedVND(cashflow.net)}
              </span>
            </div>
          </section>

          {/* Top spending categories */}
          {expenseItems.length > 0 && (
            <section className="rounded-2xl border border-[#E9F1EA] bg-white p-4 shadow-[0_2px_14px_-8px_rgba(23,23,26,0.18)] dark:border-white/[0.06] dark:bg-[#141416]">
              <div className="flex items-center justify-between">
                <h2 className="text-[14px] font-semibold text-slate-900 dark:text-slate-100">
                  Chi tiêu theo danh mục
                </h2>
                <Link
                  to="/bao-cao"
                  className="text-[11px] font-semibold text-primary-700 dark:text-[#78C67E]"
                >
                  Xem tất cả
                </Link>
              </div>
              <ul className="mt-3 space-y-2.5">
                {expenseItems.slice(0, 4).map((item) => {
                  const pct = Math.max(0, Math.min(100, Number(item.percent ?? 0)));
                  return (
                    <li key={item.categoryId || item.categoryName} className="flex items-center gap-2.5">
                      <CategoryIcon category={{ name: item.categoryName }} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                            {item.categoryName}
                          </span>
                          <span className="shrink-0 font-semibold text-slate-500 dark:text-slate-400">
                            {hideBalance ? '••••' : formatVND(item.total)}
                          </span>
                        </div>
                        <div className="mt-1 h-1 overflow-hidden rounded-full bg-[#EFF5EF] dark:bg-[#1B2A1C]">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#4CAF50] to-[#228B22]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* Budgets */}
          {mobileBudgets.length > 0 && (
            <section className="rounded-2xl border border-[#E9F1EA] bg-white p-4 shadow-[0_2px_14px_-8px_rgba(23,23,26,0.18)] dark:border-white/[0.06] dark:bg-[#141416]">
              <div className="flex items-center justify-between">
                <h2 className="text-[14px] font-semibold text-slate-900 dark:text-slate-100">
                  Ngân sách
                </h2>
                <Link
                  to="/ngan-sach"
                  className="text-[11px] font-semibold text-primary-700 dark:text-[#78C67E]"
                >
                  Xem tất cả
                </Link>
              </div>
              <ul className="mt-3 space-y-3">
                {mobileBudgets.slice(0, 3).map((budget) => {
                  const pct = Math.max(0, Math.min(100, Number(budget.percentUsed ?? 0)));
                  const isOver = budget.status === 'EXCEEDED';
                  const isWarn = budget.status === 'WARNING';
                  const barClass = isOver
                    ? 'bg-rose-500'
                    : isWarn
                      ? 'bg-amber-400'
                      : 'bg-primary-500';
                  return (
                    <li key={budget.id} className="flex items-center gap-2.5">
                      <CategoryIcon category={{ name: budget.categoryName }} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-[12px] font-medium text-slate-700 dark:text-slate-200">
                            {budget.categoryName}
                          </p>
                          <span
                            className={`shrink-0 text-[10px] font-semibold ${
                              isOver
                                ? 'text-rose-500'
                                : isWarn
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-primary-700 dark:text-[#78C67E]'
                            }`}
                          >
                            {Math.round(pct)}%
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#EFF5EF] dark:bg-[#1B2A1C]">
                          <div className={`h-full rounded-full ${barClass}`} style={{ width: `${pct}%` }} />
                        </div>
                        <p className="mt-1 text-[10px] text-slate-400">
                          {hideBalance ? '••••' : formatVND(budget.spent)} /{' '}
                          {hideBalance ? '••••' : formatVND(budget.limitAmount)}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* Recent transactions */}
          <section className="rounded-2xl border border-[#E9F1EA] bg-white p-4 shadow-[0_2px_14px_-8px_rgba(23,23,26,0.18)] dark:border-white/[0.06] dark:bg-[#141416]">
            <div className="flex items-center justify-between">
              <h2 className="text-[14px] font-semibold text-slate-900 dark:text-slate-100">
                Giao dịch gần đây
              </h2>
              <Link
                to="/giao-dich"
                className="text-[11px] font-semibold text-primary-700 dark:text-[#78C67E]"
              >
                Xem tất cả
              </Link>
            </div>
            {recentTxs.length ? (
              <ul className="mt-1 divide-y divide-slate-100 dark:divide-white/[0.06]">
                {recentTxs.slice(0, 5).map((tx) => {
                  const isIncome = tx.type === 'INCOME';
                  const title =
                    tx.category?.name || tx.note || (isIncome ? 'Thu nhập' : 'Chi tiêu');
                  return (
                    <li
                      key={tx.id}
                      className="flex items-center justify-between gap-3 py-2.5 first:pt-2 last:pb-1"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <CategoryIcon
                          category={tx.category || { name: title, type: tx.type }}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-[12px] font-medium text-slate-800 dark:text-slate-100">
                            {title}
                          </p>
                          <p className="truncate text-[10px] text-slate-400">
                            {formatDateShort(tx.occurredAt)}
                            {tx.account?.name ? ` · ${tx.account.name}` : ''}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 text-[12px] font-bold ${
                          isIncome
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-500 dark:text-rose-400'
                        }`}
                      >
                        {hideBalance
                          ? '••••'
                          : `${isIncome ? '+' : '-'}${formatVND(tx.amount)}`}
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="py-4 text-center text-[11px] text-slate-400">Chưa có giao dịch nào.</p>
            )}
          </section>

          {/* Upcoming */}
          {(bills.length > 0 || debts.length > 0 || events.length > 0) && (
            <section className="rounded-2xl border border-[#E9F1EA] bg-white p-4 shadow-[0_2px_14px_-8px_rgba(23,23,26,0.18)] dark:border-white/[0.06] dark:bg-[#141416]">
              <div className="flex items-center justify-between">
                <h2 className="text-[14px] font-semibold text-slate-900 dark:text-slate-100">
                  Sắp tới
                </h2>
                <Link
                  to="/lich"
                  className="text-[11px] font-semibold text-primary-700 dark:text-[#78C67E]"
                >
                  Xem tất cả
                </Link>
              </div>
              <ul className="mt-1 divide-y divide-slate-100 dark:divide-white/[0.06]">
                {bills.slice(0, 2).map((bill) => (
                  <li
                    key={`bill-${bill.id}`}
                    className="flex items-center justify-between gap-3 py-2.5 first:pt-2"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-300">
                        <Receipt className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[12px] font-medium text-slate-800 dark:text-slate-100">
                          {bill.name}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          Hóa đơn · {formatDateShort(bill.nextDueDate)}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                      {hideBalance ? '••••' : formatVND(bill.amount)}
                    </span>
                  </li>
                ))}
                {debts.slice(0, 1).map((debt) => (
                  <li
                    key={`debt-${debt.id}`}
                    className="flex items-center justify-between gap-3 py-2.5 first:pt-2"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-500 dark:bg-rose-950/40 dark:text-rose-300">
                        <Scale className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[12px] font-medium text-slate-800 dark:text-slate-100">
                          {debt.counterparty}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {debt.type === 'BORROW' ? 'Cần trả' : 'Cần thu'} ·{' '}
                          {formatDateShort(debt.dueDate)}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 text-[11px] font-semibold ${
                        debt.type === 'BORROW' ? 'text-rose-500' : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {hideBalance ? '••••' : formatVND(debt.remainingAmount)}
                    </span>
                  </li>
                ))}
                {events.slice(0, 1).map((event) => (
                  <li
                    key={`event-${event.eventId}-${event.startAt}`}
                    className="flex items-center justify-between gap-3 py-2.5 first:pt-2 last:pb-1"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/40 dark:text-sky-300">
                        <Calendar className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[12px] font-medium text-slate-800 dark:text-slate-100">
                          {event.title}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          Sự kiện · {formatDateShort(event.startAt)}
                        </p>
                      </div>
                    </div>
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: event.color ?? '#228B22' }}
                    />
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className="h-2" />
        </div>
      </div>

      {/* ─── Desktop dashboard (md:block) ─────────────────────────────────── */}
      <div className="hidden md:block rounded-none mt-0 bg-transparent px-0 pt-0 space-y-5">

        {/* Desktop Header Bar */}
        <header className="hidden md:flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              Tổng quan tài chính
            </h1>
            {/* <p className="text-sm text-slate-500 dark:text-slate-400">
              {monthLabel} · Theo dõi dòng tiền & kế hoạch cá nhân
            </p> */}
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
                <section className="hidden md:block relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#228B22] via-[#2E9B3A] to-[#1A6E1A] p-5 text-white shadow-[0_12px_28px_-8px_rgba(34,139,34,0.45)]">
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
                <div className="pointer-events-none absolute -right-8 -top-8 z-0 w-32 h-32 rounded-full bg-white/15 blur-xl" />
                <div className="pointer-events-none absolute -left-10 -bottom-10 z-0 w-28 h-28 rounded-full bg-green-300/20 blur-xl" />

                <div className="relative z-10 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-green-100 flex items-center gap-1.5">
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

                <div className="relative z-10 mt-3 flex items-center justify-between gap-3">
                  <p className="text-2xl sm:text-3xl font-bold tracking-tight truncate">
                    {hideBalance ? '••••••••' : formatVND(data?.summary?.totalBalance)}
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

                <div className="relative z-10 mt-4 pt-3 border-t border-white/15 flex items-center justify-between gap-2 text-xs text-green-50">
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
                    Thu & Chi · {monthLabel}
                  </h2>
                  <Link
                    to="/bao-cao"
                    className="text-xs font-semibold text-[#228B22] hover:underline"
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
                        tick={{ fontSize: 12, fill: '#75757C' }}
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
                      <ArrowLeftRight className="w-3.5 h-3.5 text-[#228B22]" />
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
              <div className="inline-flex rounded-xl bg-[#F4F8F4] dark:bg-slate-800 p-1 border border-slate-200/70 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setOverviewRange('week')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                    overviewRange === 'week'
                      ? 'bg-[#228B22] text-white shadow-sm'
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
                      ? 'bg-[#228B22] text-white shadow-sm'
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
                    <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#75757C' }} />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: '#75757C' }}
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
                            <span className="w-1.5 h-1.5 rounded-full bg-[#228B22]" />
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
              <Link to="/vi-tien" className="text-xs font-semibold text-[#228B22] hover:underline">
                Quản lý
              </Link>
            </div>

            <div className="flex gap-1.5 border-b border-slate-100 dark:border-slate-800 pb-2 mb-3">
              <button
                type="button"
                onClick={() => setAccountTab('all')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  accountTab === 'all'
                    ? 'bg-[#EAF6EB] text-[#228B22] dark:bg-[#1B2A1C]/70 dark:text-[#78C67E]'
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
                    ? 'bg-[#EAF6EB] text-[#228B22] dark:bg-[#1B2A1C]/70 dark:text-[#78C67E]'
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
                    className="flex items-center justify-between gap-3 rounded-xl bg-[#F9FCF9] dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 px-3 py-2.5"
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
                    <div className="h-2.5 rounded-full bg-[#EAF6EB] dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#228B22] to-[#10B981]"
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
                    style={{ backgroundColor: event.color ?? '#228B22' }}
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
  coverImageSrc,
}) {
  const { online, pending, syncing } = useSyncStatus();
  const statusBarColor = useStatusBarColor(coverImageSrc);

  return (
    <>
      {/* Dải tint 11px: iOS 26+ lấy màu thanh trạng thái từ phần tử fixed ở mép trên.
          background-clip: text để không vẽ gì lên giao diện. */}
      <div
        aria-hidden="true"
        className="md:hidden fixed top-0 inset-x-0 h-[11px] pointer-events-none z-[2147483647]"
        style={{
          backgroundColor: statusBarColor,
          WebkitBackgroundClip: 'text',
          backgroundClip: 'text',
          color: 'transparent',
        }}
      />
      <section className="md:hidden relative overflow-hidden bg-gradient-to-br from-[#1E7B1E] via-[#228B22] to-[#2E9B3A] dark:from-[#123F16] dark:via-[#14571A] dark:to-[#1A6E1A] text-white pt-[calc(env(safe-area-inset-top,0px)+12px)] pb-14 px-4">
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
        <div className="pointer-events-none absolute -left-8 bottom-0 z-0 w-28 h-28 rounded-full bg-green-200/20 blur-xl" />

        {/* Hàng trên: lời chào + điều khiển */}
        <div className="relative z-10 flex items-center justify-between gap-2">
          <Link to="/cai-dat" className="flex items-center gap-2.5 min-w-0">
            {avatarSrc ? (
              <img
                src={avatarSrc}
                alt="Avatar"
                className="w-9 h-9 rounded-full object-cover border-2 border-white/50 shadow-sm shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-white/20 border-2 border-white/50 text-white flex items-center justify-center font-bold text-[13px] shrink-0 backdrop-blur-sm">
                {userInitial || 'U'}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-white/70 leading-tight">
                Xin chào
              </p>
              <p className="text-[13px] font-semibold text-white leading-tight truncate">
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
              className="relative w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white backdrop-blur-sm transition-colors flex items-center justify-center"
            >
              <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
              {(pending > 0 || !online) && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center ring-2 ring-[#228B22]">
                  {pending > 0 ? (pending > 9 ? '9+' : pending) : '!'}
                </span>
              )}
            </button>

            <Link
              to="/thong-bao"
              aria-label="Thông báo"
              className="relative w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white backdrop-blur-sm transition-colors flex items-center justify-center"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center ring-2 ring-[#228B22]">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </Link>

            <button
              type="button"
              onClick={openDrawer}
              aria-label="Mở menu"
              className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white backdrop-blur-sm transition-colors flex items-center justify-center"
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Số dư */}
        <div className="relative z-10 mt-5">
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-[11px] font-medium text-white/75">
                <Wallet className="w-3.5 h-3.5" />
                Tổng số dư khả dụng
              </p>
              <div className="mt-1 flex items-center gap-2">
                {isLoading ? (
                  <div className="h-7 w-36 rounded-xl bg-white/25 animate-pulse" />
                ) : (
                  <p className="text-[27px] font-extrabold tracking-tight text-white truncate">
                    {hideBalance ? '••••••••' : formatVND(totalBalance)}
                  </p>
                )}
                <button
                  type="button"
                  onClick={onToggleBalance}
                  className="p-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white transition-colors shrink-0"
                  aria-label={hideBalance ? 'Hiện số dư' : 'Ẩn số dư'}
                >
                  {hideBalance ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <Link
              to="/vi-tien"
              aria-label="Quản lý ví tiền"
              className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center backdrop-blur-sm transition-colors shrink-0"
            >
              <ChevronRight className="w-5 h-5" />
            </Link>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-medium text-white/85 backdrop-blur-sm">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  online ? 'bg-emerald-300' : 'bg-amber-300'
                }`}
              />
              {online ? (syncing ? 'Đang đồng bộ...' : 'Đã đồng bộ') : 'Ngoại tuyến'}
            </span>
            {pending > 0 && (
              <span className="rounded-full bg-white/15 px-2 py-1 text-[10px] font-medium text-white/85 backdrop-blur-sm">
                {pending} thao tác chờ
              </span>
            )}
          </div>
        </div>
      </section>
    </>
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
        <Link to="/bao-cao" className="text-xs font-semibold text-[#228B22] hover:underline">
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
        {Icon && <Icon className="w-4 h-4 text-[#228B22]" />}
        <span>{title}</span>
        <span className="text-xs text-slate-400 font-normal">({count})</span>
      </h2>
      {to && (
        <Link to={to} className="text-xs font-semibold text-[#228B22] hover:underline">
          Xem tất cả
        </Link>
      )}
    </div>
  );
}

function EmptyState({ children }) {
  return <p className="py-5 text-center text-xs sm:text-sm text-slate-400">{children}</p>;
}
