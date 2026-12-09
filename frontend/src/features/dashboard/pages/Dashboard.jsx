import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  ArrowLeftRight,
  BarChart3,
  Calendar,
  Plus,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { api } from '../../../api/client.js';
import { formatVND, formatSignedVND, formatDateShort } from '../../../lib/format.js';
import { InstallAppButton } from '../../../components/pwa/InstallAppButton.jsx';

export default function DashboardPage() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api.get('/dashboard'),
  });

  if (isLoading) return <div className="py-10 text-center text-gray-500">Đang tải tổng quan...</div>;
  if (error) {
    return (
      <div className="mx-auto max-w-xl rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 p-6 text-center">
        <p className="text-sm text-red-700 dark:text-red-300">Không tải được dữ liệu: {error.message}</p>
        <button className="mt-3 text-sm font-medium text-red-800 dark:text-red-200 underline" onClick={() => refetch()}>
          Thử lại
        </button>
      </div>
    );
  }

  const cashflow = data?.summary?.month ?? {};
  const accounts = data?.accounts ?? [];
  const atRiskBudgets = (data?.budgets?.items ?? []).filter(
    (budget) => budget.status === 'WARNING' || budget.status === 'EXCEEDED',
  );
  const bills = data?.upcoming?.bills ?? [];
  const debts = data?.upcoming?.debts ?? [];
  const events = data?.upcoming?.events ?? [];
  const savingsGoals = data?.savingsGoals ?? [];
  const recentTxs = data?.recentTransactions ?? [];

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-slate-100">Tổng quan</h1>
          <p className="text-sm text-gray-500 dark:text-slate-400">Tháng {data?.month ?? ''}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/giao-dich" className="btn-primary text-xs sm:text-sm">
            <Plus className="w-4 h-4" />
            Ghi thu/chi
          </Link>
          <Link to="/lich" className="btn-secondary text-xs sm:text-sm">
            <Calendar className="w-4 h-4" />
            Lịch trình
          </Link>
          <Link to="/bao-cao" className="btn-secondary text-xs sm:text-sm">
            <BarChart3 className="w-4 h-4" />
            Báo cáo
          </Link>
          <InstallAppButton
            variant="secondary"
            label="Tải ứng dụng"
            showHelp={false}
            buttonClassName="text-xs sm:text-sm"
          />
        </div>
      </header>

      <section className="card">
        <div className="flex items-center justify-between gap-2 mb-2">
          <h2 className="text-sm font-medium text-gray-500 flex items-center gap-1.5">
            <Wallet className="w-4 h-4" />
            Tổng số dư
          </h2>
          <Link to="/vi-tien" className="text-xs font-medium text-primary-600 hover:underline">
            Quản lý ví →
          </Link>
        </div>
        <p className="text-2xl sm:text-3xl font-bold">{formatVND(data?.summary?.totalBalance)}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {accounts.map((account) => (
            <span
              key={account.id}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gray-100 dark:bg-slate-800 px-2.5 py-1 text-xs text-gray-700 dark:text-slate-300"
            >
              <span>{account.icon || '💳'}</span>
              <span>{account.name}:</span>
              <strong>{formatVND(account.balance, account.currency)}</strong>
            </span>
          ))}
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Metric
          label="Thu nhập tháng"
          value={formatVND(cashflow.income)}
          detail={`${cashflow.incomeCount ?? 0} giao dịch`}
          color="text-green-600"
          icon={TrendingUp}
        />
        <Metric
          label="Chi tiêu tháng"
          value={formatVND(cashflow.expense)}
          detail={`${cashflow.expenseCount ?? 0} giao dịch`}
          color="text-red-600"
          icon={TrendingDown}
        />
        <Metric
          label="Dòng tiền ròng"
          value={formatSignedVND(cashflow.net)}
          detail={`Tỷ lệ tiết kiệm: ${cashflow.savingsRate ?? 0}%`}
          color={cashflow.net >= 0 ? 'text-green-600' : 'text-red-600'}
          icon={ArrowLeftRight}
        />
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="card">
          <SectionTitle title="Giao dịch gần đây" count={recentTxs.length} to="/giao-dich" />
          {recentTxs.length ? (
            <ul className="divide-y divide-gray-100 dark:divide-slate-800">
              {recentTxs.slice(0, 5).map((tx) => (
                <li key={tx.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="font-medium text-sm text-gray-800 dark:text-slate-200 truncate">
                      {tx.category?.icon ? `${tx.category.icon} ` : ''}
                      {tx.category?.name || tx.note || (tx.type === 'INCOME' ? 'Thu nhập' : 'Chi tiêu')}
                    </p>
                    <p className="text-xs text-gray-400 truncate">
                      {tx.account?.name} · {formatDateShort(tx.occurredAt)}
                    </p>
                  </div>
                  <p
                    className={`font-semibold text-sm shrink-0 ${
                      tx.type === 'INCOME' ? 'text-green-600' : 'text-red-600'
                    }`}
                  >
                    {tx.type === 'INCOME' ? '+' : '-'}
                    {formatVND(tx.amount)}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState>Chưa có giao dịch nào.</EmptyState>
          )}
        </div>

        <div className="card">
          <SectionTitle title="Ngân sách cần chú ý" count={atRiskBudgets.length} to="/ngan-sach" />
          {atRiskBudgets.length ? (
            <ul className="divide-y divide-gray-100 dark:divide-slate-800">
              {atRiskBudgets.map((budget) => (
                <li key={budget.id} className="flex items-start justify-between gap-4 py-3">
                  <div>
                    <p className="font-medium text-gray-800 dark:text-slate-200">{budget.categoryName}</p>
                    <p className="text-xs text-gray-500">{budget.month} · {budget.percentUsed}%</p>
                  </div>
                  <div className="text-right">
                    <p className={`font-bold text-sm ${budget.status === 'EXCEEDED' ? 'text-red-600' : 'text-amber-600'}`}>
                      {budget.status === 'EXCEEDED' ? 'Đã vượt' : 'Sắp vượt'}
                    </p>
                    <p className="text-xs text-gray-500">
                      {formatVND(budget.spent)} / {formatVND(budget.limitAmount)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState>Không có ngân sách cần chú ý.</EmptyState>
          )}
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="card">
          <SectionTitle title="Hóa đơn sắp đến hạn" count={bills.length} to="/hoa-don" />
          {bills.length ? (
            <ul className="divide-y divide-gray-100 dark:divide-slate-800">
              {bills.map((bill) => (
                <li key={bill.id} className="flex justify-between gap-4 py-3">
                  <div>
                    <p className="font-medium text-gray-800 dark:text-slate-200">{bill.name}</p>
                    <p className="text-xs text-gray-500">{formatDateShort(bill.nextDueDate)}</p>
                  </div>
                  <p className="font-bold">{formatVND(bill.amount)}</p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState>Không có hóa đơn sắp đến hạn.</EmptyState>
          )}
        </div>

        <div className="card">
          <SectionTitle title="Khoản nợ sắp đến hạn" count={debts.length} to="/so-no" />
          {debts.length ? (
            <ul className="divide-y divide-gray-100 dark:divide-slate-800">
              {debts.map((debt) => (
                <li key={debt.id} className="flex justify-between gap-4 py-3">
                  <div>
                    <p className="font-medium text-gray-800 dark:text-slate-200">{debt.counterparty}</p>
                    <p className="text-xs text-gray-500">
                      {debt.type === 'BORROW' ? 'Mình cần trả' : 'Cần thu'} · {formatDateShort(debt.dueDate)}
                    </p>
                  </div>
                  <p className="font-bold">{formatVND(debt.remainingAmount)}</p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState>Không có khoản nợ cần nhắc.</EmptyState>
          )}
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="card">
          <SectionTitle title="Mục tiêu tiết kiệm đang mở" count={savingsGoals.length} to="/tiet-kiem" />
          {savingsGoals.length ? (
            <ul className="space-y-4">
              {savingsGoals.map((goal) => {
                const percent = Math.min(100, goal.percentCompleted ?? 0);
                return (
                  <li key={goal.id}>
                    <div className="mb-1 flex justify-between gap-4 text-sm">
                      <span className="font-medium text-gray-800 dark:text-slate-200">{goal.name}</span>
                      <span className="text-gray-500">
                        {formatVND(goal.currentAmount)} / {formatVND(goal.targetAmount)}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-gray-200 dark:bg-slate-800">
                      <div className="h-2 rounded-full bg-primary-600" style={{ width: `${percent}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState>Chưa có mục tiêu tiết kiệm đang mở.</EmptyState>
          )}
        </div>

        <div className="card">
          <SectionTitle title="Sự kiện sắp tới" count={events.length} to="/lich" />
          {events.length ? (
            <ul className="divide-y divide-gray-100 dark:divide-slate-800">
              {events.map((event) => (
                <li key={`${event.eventId}-${event.startAt}`} className="flex items-center justify-between gap-4 py-3">
                  <div>
                    <p className="font-medium text-gray-800 dark:text-slate-200">{event.title}</p>
                    <p className="text-xs text-gray-500">{formatDateShort(event.startAt)}</p>
                  </div>
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: event.color ?? '#94a3b8' }} />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState>Không có sự kiện trong khoảng sắp tới.</EmptyState>
          )}
        </div>
      </section>
    </div>
  );
}

function Metric({ label, value, detail, color, icon: Icon }) {
  return (
    <div className="card">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-gray-500">{label}</p>
        {Icon && <Icon className={`w-4 h-4 ${color}`} />}
      </div>
      <p className={`mt-1 text-xl sm:text-2xl font-bold ${color}`}>{value}</p>
      {detail && <p className="mt-1 text-xs text-gray-400">{detail}</p>}
    </div>
  );
}

function SectionTitle({ title, count, to }) {
  return (
    <div className="mb-3 flex items-center justify-between">
      <h2 className="font-medium text-gray-800 dark:text-slate-200">
        {title} <span className="text-xs text-gray-400 font-normal">({count})</span>
      </h2>
      {to && (
        <Link to={to} className="text-xs font-medium text-primary-600 hover:underline">
          Xem tất cả
        </Link>
      )}
    </div>
  );
}

function EmptyState({ children }) {
  return <p className="py-4 text-sm text-gray-400">{children}</p>;
}
