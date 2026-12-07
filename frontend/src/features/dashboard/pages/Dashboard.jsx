import { useQuery } from '@tanstack/react-query';
import { api } from '../../../api/client.js';
import { formatVND, formatSignedVND, formatDateShort } from '../../../lib/format.js';
import { Button } from '../../../components/ui/Button.jsx';

export default function DashboardPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api.get('/dashboard'),
  });

  if (isLoading) return <div className="text-center py-10 text-gray-500">Đang tải...</div>;
  if (error) return <div className="text-red-600 text-center py-10">{error.message}</div>;

  const {
    totalBalance,
    cashflow,
    budgets,
    debts,
    savings,
    bills,
    events,
    accounts,
  } = data || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Tổng quan</h1>
          <p className="text-sm text-gray-500">{new Date().toLocaleDateString('vi-VN')}</p>
        </div>
        <Button>Thêm giao dịch</Button>
      </div>
      <div className="card">
        <h3 className="text-sm font-medium text-gray-500 mb-2">Tổng tài sản</h3>
        <div className="text-3xl font-bold">{formatVND(totalBalance)}</div>
        <div className="flex gap-4 mt-2 text-sm text-gray-500">
          {accounts?.map((acc) => (
            <span key={acc.id}>{acc.name}: {formatVND(acc.balance)}</span>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="card">
          <h3 className="text-sm font-medium text-gray-500">Thu nhập tháng</h3>
          <div className="text-2xl font-bold text-green-600">{formatSignedVND(cashflow?.income)}</div>
          <p className="text-xs text-gray-400">{cashflow?.incomeCount} giao dịch</p>
        </div>
        <div className="card">
          <h3 className="text-sm font-medium text-gray-500">Chi tiêu tháng</h3>
          <div className="text-2xl font-bold text-red-600">{formatSignedVND(-cashflow?.expense)}</div>
          <p className="text-xs text-gray-400">{cashflow?.expenseCount} giao dịch</p>
        </div>
        <div className="card">
          <h3 className="text-sm font-medium text-gray-500">Lưu kiêm/thân</h3>
          <div className={`text-2xl font-bold ${cashflow?.net >= 0 ? 'text-green-600' : 'text-red-600'}`}>
            {formatSignedVND(cashflow?.net)}
          </div>
        </div>
      </div>

      <div className="card">
        <h3 className="text-sm font-medium text-gray-700 mb-3">Ngân sách sắp vượt</h3>
        {budgets?.items?.length ? (
          <ul className="divide-y divide-gray-100">
            {budgets.items.map((b) => (
              <li key={b.id} className="py-3 flex justify-between items-start">
                <div>
                  <div className="font-medium text-gray-800">{b.categoryName}</div>
                  <div className="text-xs text-gray-500">{b.month}</div>
                </div>
                <div className="text-right">
                  <div className={`font-bold ${b.status === 'EXCEEDED' ? 'text-red-600' : 'text-amber-600'}`}>
                    {b.status === 'EXCEEDED' ? 'Vượt' : 'Sắp vượt'}
                  </div>
                  <div className="text-xs text-gray-400">{formatVND(b.spent)} / {formatVND(b.limitAmount)}</div>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-gray-400">Không có ngân sách sắp vượt.</p>
        )}
      </div>

      <div className="card">
        <h3 className="text-sm font-medium text-gray-700 mb-3">Hóa đơn sắp tới</h3>
        {bills?.items?.length ? (
          <ul className="divide-y divide-gray-100">
            {bills.items.map((b) => (
              <li key={b.id} className="py-3 flex justify-between items-start">
                <div>
                  <div className="font-medium text-gray-800">{b.name}</div>
                  <div className="text-xs text-gray-500">{formatDateShort(b.nextDueDate)}</div>
                </div>
                <div className="text-right font-bold">{formatVND(b.amount)}</div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-gray-400">Không có hóa đơn sắp tới.</p>
        )}
      </div>

      <div className="card">
        <h3 className="text-sm font-medium text-gray-700 mb-3">Sổ nợ</h3>
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <div className="text-gray-500">Nợ người khác (borrow)</div>
            <div className="font-bold text-red-600">{formatVND(debts?.totalBorrowRemaining)}</div>
          </div>
          <div>
            <div className="text-gray-500">Người khác nợ mình (lend)</div>
            <div className="font-bold text-green-600">{formatVND(debts?.totalLendRemaining)}</div>
          </div>
        </div>
        <p className="text-xs text-gray-400 mt-2">
          {debts?.openCount} khoản đang mở · {debts?.overdueCount} quá hạn · {debts?.dueSoonCount} sắp đến hạn
        </p>
      </div>

      <div className="card">
        <h3 className="text-sm font-medium text-gray-700 mb-3">Mục tiêu tiết kiệm</h3>
        <div className="flex justify-between items-center mb-2">
          <div className="font-medium text-gray-800">Tổng đã tiết kiệm</div>
          <div className="font-bold">{formatVND(savings?.totalSaved)}</div>
        </div>
        <div className="w-full bg-gray-200 rounded-full h-2">
          <div
            className="bg-primary-600 h-2 rounded-full"
            style={{ width: `${Math.min(100, ((savings?.totalSaved ?? 0) / (savings?.totalTarget ?? 1)) * 100)}%` }}
          />
        </div>
        <p className="text-xs text-gray-500 mt-1">
          {savings?.completedCount}/{savings?.goalCount} mục tiêu đã hoàn thành
        </p>
      </div>

      <div className="card">
        <h3 className="text-sm font-medium text-gray-700 mb-3">Sự kiện hôm nay</h3>
        {events?.items?.length ? (
          <ul className="divide-y divide-gray-100">
            {events.items.map((e) => (
              <li key={e.eventId ?? e.id} className="py-3 flex justify-between items-start">
                <div>
                  <div className="font-medium text-gray-800">{e.title}</div>
                  <div className="text-xs text-gray-500">{formatDateShort(e.startAt)}</div>
                </div>
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: e.color ?? '#94a3b8' }}></span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-gray-400">Hôm nay không có sự kiện.</p>
        )}
      </div>
    </div>
  );
}