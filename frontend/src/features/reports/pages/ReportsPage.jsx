import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { reportsApi } from '../../../api/lifeApi.js';
import { formatVND, toDateString } from '../../../lib/format.js';
import { Select } from '../../../components/ui/Select.jsx';
import { CHART_DONUT_COLORS, CategoryIcon } from '../../../lib/categoryIconRegistry.jsx';

const PIE_COLORS = CHART_DONUT_COLORS;

function defaultRange() {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1);
  const to = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  return { from: toDateString(from), to: toDateString(to) };
}

export default function ReportsPage() {
  const init = defaultRange();
  const [from, setFrom] = useState(init.from);
  const [to, setTo] = useState(init.to);
  const [groupBy, setGroupBy] = useState('day');

  const params = {
    from: new Date(`${from}T00:00:00`).toISOString(),
    to: new Date(`${to}T23:59:59`).toISOString(),
  };

  const { data: overview, isLoading } = useQuery({
    queryKey: ['reports', 'overview', from, to],
    queryFn: () => reportsApi.overview(params),
  });
  const { data: cashflow } = useQuery({
    queryKey: ['reports', 'cashflow', from, to, groupBy],
    queryFn: () => reportsApi.cashflow({ ...params, groupBy }),
  });
  const { data: byCategory } = useQuery({
    queryKey: ['reports', 'by-category', from, to],
    queryFn: () => reportsApi.byCategory({ ...params, type: 'EXPENSE' }),
  });
  const { data: byAccount } = useQuery({
    queryKey: ['reports', 'by-account', from, to],
    queryFn: () => reportsApi.byAccount(params),
  });
  const { data: eventStats } = useQuery({
    queryKey: ['reports', 'events', from, to],
    queryFn: () => reportsApi.events(params),
  });

  const applyPreset = (days) => {
    const end = new Date();
    const start = new Date(end.getTime() - days * 86_400_000);
    setFrom(toDateString(start));
    setTo(toDateString(end));
  };

  const expenseCategories = (byCategory?.items ?? []).filter((i) => i.type === 'EXPENSE');

  return (
    <div className="space-y-4 md:space-y-6">
      <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="hidden md:block">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-slate-100">
            Báo cáo & Thống kê
          </h1>
          <p className="text-sm text-gray-500 dark:text-slate-400">
            Phân tích dòng tiền thu chi, tỷ trọng danh mục, ví và thời gian sự kiện
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => applyPreset(7)}
            className="btn-secondary text-xs px-3 py-1.5"
          >
            7 ngày
          </button>
          <button
            type="button"
            onClick={() => applyPreset(30)}
            className="btn-secondary text-xs px-3 py-1.5"
          >
            30 ngày
          </button>
          <button
            type="button"
            onClick={() => applyPreset(90)}
            className="btn-secondary text-xs px-3 py-1.5"
          >
            3 tháng
          </button>
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="input-field w-auto py-1.5 text-xs"
          />
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="input-field w-auto py-1.5 text-xs"
          />
          <Select
            containerClassName="mb-0 w-28"
            value={groupBy}
            onChange={(e) => setGroupBy(e.target.value)}
            className="py-1.5 text-xs"
          >
            <option value="day">Theo ngày</option>
            <option value="week">Theo tuần</option>
            <option value="month">Theo tháng</option>
          </Select>
        </div>
      </header>

      {isLoading ? (
        <div className="card py-10 text-center text-sm text-gray-500">Đang tổng hợp báo cáo...</div>
      ) : (
        <>
          {/* KPI */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="card">
              <p className="text-xs text-slate-500">Tổng thu</p>
              <p className="text-lg sm:text-xl font-bold text-emerald-600 mt-1">
                {formatVND(overview?.cashflow?.income)}
              </p>
            </div>
            <div className="card">
              <p className="text-xs text-slate-500">Tổng chi</p>
              <p className="text-lg sm:text-xl font-bold text-rose-500 mt-1">
                {formatVND(overview?.cashflow?.expense)}
              </p>
            </div>
            <div className="card">
              <p className="text-xs text-slate-500">Chênh lệch ròng</p>
              <p className="text-lg sm:text-xl font-bold text-[#228B22] mt-1">
                {formatVND(overview?.cashflow?.net)}
              </p>
            </div>
            <div className="card">
              <p className="text-xs text-slate-500">Tỷ lệ tiết kiệm</p>
              <p className="text-lg sm:text-xl font-bold mt-1">
                {Math.round(Number(overview?.cashflow?.savingsRate ?? 0))}%
              </p>
            </div>
          </section>

          {/* Biểu đồ dòng tiền & Tỷ trọng danh mục */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="card">
              <h2 className="font-bold text-base mb-4 text-slate-900 dark:text-slate-100">Biểu đồ dòng tiền Thu / Chi</h2>
              {(cashflow?.series?.length ?? 0) === 0 ? (
                <p className="py-12 text-center text-sm text-slate-400">Chưa có dữ liệu trong khoảng này.</p>
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={cashflow.series}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" strokeOpacity={0.6} />
                      <XAxis dataKey="period" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#75757C' }} />
                      <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#75757C' }} tickFormatter={(v) => (Math.abs(v) >= 1e9 ? `${(v / 1e9).toFixed(1).replace('.0', '')} tỷ` : Math.abs(v) >= 1e6 ? `${(v / 1e6).toFixed(1).replace('.0', '')} tr` : Math.abs(v) >= 1e3 ? `${Math.round(v / 1e3)}k` : v)} />
                      <Tooltip formatter={(val) => formatVND(val)} contentStyle={{ borderRadius: '12px', border: '1px solid #E2E8F0', fontSize: '12px' }} />
                      <Legend />
                      <Bar dataKey="income" name="Thu nhập" fill="#10B981" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="expense" name="Chi tiêu" fill="#F43F5E" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="card">
              <h2 className="font-bold text-base mb-4 text-slate-900 dark:text-slate-100">Tỷ trọng chi tiêu theo danh mục</h2>
              {expenseCategories.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-400">Chưa có chi tiêu trong khoảng này.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={expenseCategories}
                          dataKey="total"
                          nameKey="categoryName"
                          innerRadius={45}
                          outerRadius={80}
                          paddingAngle={3}
                          stroke="none"
                        >
                          {expenseCategories.map((entry, idx) => (
                            <Cell
                              key={entry.categoryId ?? idx}
                              fill={PIE_COLORS[idx % PIE_COLORS.length]}
                            />
                          ))}
                        </Pie>
                        <Tooltip formatter={(val) => formatVND(val)} contentStyle={{ borderRadius: '12px', border: '1px solid #E2E8F0', fontSize: '12px' }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <ul className="space-y-2.5 text-xs max-h-64 overflow-y-auto">
                    {expenseCategories.map((c, idx) => (
                      <li key={c.categoryId ?? idx} className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 truncate">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                          />
                          <CategoryIcon category={{ name: c.categoryName, icon: c.icon }} size="xs" />
                          <span className="truncate font-medium text-slate-700 dark:text-slate-200">{c.categoryName}</span>
                        </span>
                        <span className="font-bold shrink-0 text-slate-900 dark:text-slate-100">
                          {c.percent}%
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </section>

          {/* Dòng tiền theo ví & Thời gian sự kiện */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="card overflow-x-auto">
              <h2 className="font-semibold text-base mb-3">Thống kê theo ví tiền</h2>
              <table className="w-full text-xs sm:text-sm text-left">
                <thead className="text-xs uppercase text-gray-400 border-b border-gray-100 dark:border-slate-800">
                  <tr>
                    <th className="py-2">Ví</th>
                    <th className="py-2 text-right">Thu</th>
                    <th className="py-2 text-right">Chi</th>
                    <th className="py-2 text-right">Số dư</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(byAccount?.accounts ?? []).map((a) => (
                    <tr key={a.accountId} className="hover:bg-[#F9FCF9] dark:hover:bg-slate-800/40">
                      <td className="py-2.5 font-semibold text-slate-800 dark:text-slate-100">{a.name}</td>
                      <td className="py-2.5 text-right font-medium text-emerald-600">{formatVND(a.income, a.currency)}</td>
                      <td className="py-2.5 text-right font-medium text-rose-500">{formatVND(a.expense, a.currency)}</td>
                      <td className="py-2.5 text-right font-bold text-slate-900 dark:text-slate-100">{formatVND(a.currentBalance, a.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="card">
              <h2 className="font-semibold text-base mb-3">
                Thống kê thời gian & sự kiện ({eventStats?.totalEvents ?? 0} sự kiện ·{' '}
                {eventStats?.totalHours ?? 0} giờ)
              </h2>
              <ul className="divide-y divide-gray-100 dark:divide-slate-800 text-sm">
                {(eventStats?.groups ?? []).map((g) => (
                  <li key={g.groupId ?? 'none'} className="py-2.5 flex justify-between gap-2">
                    <span className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: g.color || '#94a3b8' }}
                      />
                      {g.groupName} ({g.eventCount})
                    </span>
                    <span className="font-semibold">{g.totalHours} giờ</span>
                  </li>
                ))}
                {!(eventStats?.groups?.length) && (
                  <li className="py-6 text-center text-xs text-gray-400">Chưa có dữ liệu sự kiện.</li>
                )}
              </ul>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
