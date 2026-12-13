import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Bell, CheckCheck, Eye, EyeOff, Trash2 } from 'lucide-react';
import { notificationsApi } from '../../../api/lifeApi.js';
import { useQueryClient } from '../../../app/providers.jsx';
import { formatDateTime } from '../../../lib/format.js';
import { Button } from '../../../components/ui/Button.jsx';
import { Select } from '../../../components/ui/Select.jsx';
import { Badge } from '../../../components/ui/Badge.jsx';
import { EmptyState } from '../../../components/ui/EmptyState.jsx';
import { useToast } from '../../../components/ui/Toast.jsx';

const TYPE_INFO = {
  REMINDER: { label: 'Nhắc nhở', tone: 'blue' },
  BILL: { label: 'Hóa đơn', tone: 'purple' },
  DEBT: { label: 'Sổ nợ', tone: 'amber' },
  SAVINGS: { label: 'Tiết kiệm', tone: 'green' },
  BUDGET: { label: 'Ngân sách', tone: 'red' },
  SYSTEM: { label: 'Hệ thống', tone: 'gray' },
};

export default function NotificationsPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [filterRead, setFilterRead] = useState('all'); // all | unread
  const [filterType, setFilterType] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['notifications', filterRead, filterType],
    queryFn: () =>
      notificationsApi.list({
        ...(filterRead === 'unread' ? { isRead: false } : {}),
        ...(filterType ? { type: filterType } : {}),
        limit: 50,
      }),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const toggleReadMut = useMutation({
    mutationFn: ({ id, read }) =>
      read ? notificationsApi.markRead(id) : notificationsApi.markUnread(id),
    onSuccess: invalidate,
  });

  const readAllMut = useMutation({
    mutationFn: notificationsApi.readAll,
    onSuccess: (res) => {
      invalidate();
      toast.success(`Đã đánh dấu đã đọc ${res.count} thông báo`);
    },
  });

  const deleteReadMut = useMutation({
    mutationFn: notificationsApi.deleteRead,
    onSuccess: (res) => {
      invalidate();
      toast.success(`Đã dọn ${res.count} thông báo đã đọc`);
    },
  });

  const removeMut = useMutation({
    mutationFn: (id) => notificationsApi.remove(id),
    onSuccess: invalidate,
  });

  const items = data?.items ?? [];

  return (
    <div className="space-y-4 md:space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="hidden md:block">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-slate-100">Thông báo</h1>
          <p className="text-sm text-gray-500 dark:text-slate-400">
            {/* Cảnh báo ngân sách, nhắc hóa đơn, sổ nợ và thông báo từ hệ thống  */} ({data?.unreadCount ?? 0} chưa đọc)
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => readAllMut.mutate()} disabled={readAllMut.isPending}>
            <CheckCheck className="w-4 h-4" />
            Đọc tất cả
          </Button>
          <Button variant="secondary" onClick={() => deleteReadMut.mutate()} disabled={deleteReadMut.isPending}>
            <Trash2 className="w-4 h-4" />
            Xóa đã đọc
          </Button>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-xl bg-gray-100 dark:bg-slate-800 p-1">
          {[
            ['all', 'Tất cả'],
            ['unread', 'Chưa đọc'],
          ].map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setFilterRead(val)}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-medium ${
                filterRead === val
                  ? 'bg-white dark:bg-slate-900 text-primary-700 dark:text-green-400 shadow-sm'
                  : 'text-gray-600 dark:text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <Select
          containerClassName="mb-0 w-44"
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
        >
          <option value="">Tất cả loại</option>
          {Object.entries(TYPE_INFO).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </Select>
      </div>

      <div className="card p-0 overflow-hidden">
        {isLoading ? (
          <div className="py-10 text-center text-sm text-gray-500">Đang tải thông báo...</div>
        ) : items.length === 0 ? (
          <EmptyState icon={Bell} title="Không có thông báo nào" />
        ) : (
          <ul className="divide-y divide-gray-100 dark:divide-slate-800">
            {items.map((n) => {
              const info = TYPE_INFO[n.type] ?? TYPE_INFO.SYSTEM;
              return (
                <li
                  key={n.id}
                  className={`p-4 flex items-start justify-between gap-3 ${
                    !n.isRead ? 'bg-green-50/40 dark:bg-[#1B2A1C]/50' : ''
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {!n.isRead && <span className="w-2 h-2 rounded-full bg-primary-600" />}
                      <Badge tone={info.tone}>{info.label}</Badge>
                      <span className="font-semibold text-sm text-gray-900 dark:text-slate-100">
                        {n.title}
                      </span>
                    </div>
                    <p className="text-sm text-gray-600 dark:text-slate-300">{n.content}</p>
                    <p className="text-xs text-gray-400">{formatDateTime(n.createdAt)}</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleReadMut.mutate({ id: n.id, read: !n.isRead })}
                      className="p-1.5 rounded-lg text-gray-400 hover:text-primary-600 hover:bg-gray-100 dark:hover:bg-slate-800"
                      title={n.isRead ? 'Đánh dấu chưa đọc' : 'Đánh dấu đã đọc'}
                    >
                      {n.isRead ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeMut.mutate(n.id)}
                      className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50"
                      title="Xóa thông báo"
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
    </div>
  );
}
