import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import interactionPlugin from '@fullcalendar/interaction';
import viLocale from '@fullcalendar/core/locales/vi';
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  CheckCircle2,
  Clock,
  Edit2,
  FolderKanban,
  Link2,
  MapPin,
  Plus,
  Trash2,
  Unlink,
} from 'lucide-react';
import { eventGroupsApi, eventsApi, transactionsApi } from '../../../api/lifeApi.js';
import { useQueryClient } from '../../../app/providers.jsx';
import {
  formatDateTime,
  formatDuration,
  formatVND,
  toDateString,
  toDateTimeLocalString,
} from '../../../lib/format.js';
import { Button } from '../../../components/ui/Button.jsx';
import { Input } from '../../../components/ui/Input.jsx';
import { Select } from '../../../components/ui/Select.jsx';
import { Modal } from '../../../components/ui/Modal.jsx';
import { Badge } from '../../../components/ui/Badge.jsx';
import { EmptyState } from '../../../components/ui/EmptyState.jsx';
import { useToast } from '../../../components/ui/Toast.jsx';

const WEEKDAYS = [
  ['MO', 'T2'],
  ['TU', 'T3'],
  ['WE', 'T4'],
  ['TH', 'T5'],
  ['FR', 'T6'],
  ['SA', 'T7'],
  ['SU', 'CN'],
];

const STATUS_BADGE = {
  PENDING: { label: 'Chờ xác nhận', tone: 'amber' },
  CONFIRMED: { label: 'Đã lên lịch', tone: 'blue' },
  COMPLETED: { label: 'Hoàn thành', tone: 'green' },
  CANCELLED: { label: 'Đã hủy', tone: 'red' },
};

export default function EventsPage() {
  const toast = useToast();
  const queryClient = useQueryClient();

  const [view, setView] = useState('month'); // day | week | month
  const [cursorDate, setCursorDate] = useState(() => toDateString());
  const [filterGroupId, setFilterGroupId] = useState('');

  // Form modal
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [conflicts, setConflicts] = useState([]);
  const [form, setForm] = useState({
    title: '',
    groupId: '',
    startAt: toDateTimeLocalString(),
    endAt: toDateTimeLocalString(new Date(Date.now() + 3600_000)),
    allDay: false,
    location: '',
    description: '',
    color: '#2563eb',
    trangThaiBan: true,
    remindMinutes: '15',
    repeatType: 'NONE', // NONE | DAILY | WEEKLY | MONTHLY | YEARLY
    khoangCach: '1',
    days: ['MO'],
    soLanLap: '',
    ngayKetThuc: '',
  });

  // Detail modal
  const [detailId, setDetailId] = useState(null);
  const [linkTxId, setLinkTxId] = useState('');
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [rescheduleForm, setRescheduleForm] = useState({ startAt: '', endAt: '' });

  // Group manager modal
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [groupForm, setGroupForm] = useState({ name: '', color: '#2563eb' });

  const { data: occurrences = [], isLoading } = useQuery({
    queryKey: ['events', view, cursorDate, filterGroupId],
    queryFn: () =>
      eventsApi.list({
        view,
        date: cursorDate,
        ...(filterGroupId && { groupId: filterGroupId }),
      }),
  });

  const { data: groups = [] } = useQuery({
    queryKey: ['event-groups'],
    queryFn: eventGroupsApi.list,
  });

  const { data: groupStats } = useQuery({
    queryKey: ['event-groups', 'stats', cursorDate],
    queryFn: () => {
      const d = new Date(cursorDate);
      const from = new Date(d.getFullYear(), d.getMonth(), 1).toISOString();
      const to = new Date(d.getFullYear(), d.getMonth() + 1, 1).toISOString();
      return eventGroupsApi.stats({ from, to });
    },
    enabled: groupModalOpen,
  });

  const { data: detailEvent } = useQuery({
    queryKey: ['events', 'detail', detailId],
    queryFn: () => eventsApi.get(detailId),
    enabled: Boolean(detailId),
  });

  const { data: recentTxsData } = useQuery({
    queryKey: ['transactions', 'for-event-link'],
    queryFn: () => transactionsApi.list({ page: 1, limit: 50 }),
    enabled: Boolean(detailId),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['events'] });
    queryClient.invalidateQueries({ queryKey: ['event-groups'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const runConflictCheck = async (startStr, endStr, excludeEventId) => {
    if (!startStr || !endStr) return;
    try {
      const res = await eventsApi.checkConflict({
        startAt: new Date(startStr).toISOString(),
        endAt: new Date(endStr).toISOString(),
        ...(excludeEventId && { excludeEventId }),
      });
      setConflicts(res.conflicts ?? []);
    } catch {
      setConflicts([]);
    }
  };

  const saveMut = useMutation({
    mutationFn: (payload) =>
      editing ? eventsApi.update(editing.id, payload) : eventsApi.create(payload),
    onSuccess: (res) => {
      invalidate();
      setFormOpen(false);
      toast.success(editing ? 'Đã cập nhật sự kiện' : 'Đã tạo sự kiện mới');
      if (res?.hasConflict && res.conflicts?.length) {
        toast.warning(`Lưu ý: Sự kiện trùng giờ với ${res.conflicts.length} lịch khác`);
      }
    },
    onError: (err) => toast.error(err.message),
  });

  const completeMut = useMutation({
    mutationFn: (id) => eventsApi.complete(id),
    onSuccess: () => {
      invalidate();
      toast.success('Đã đánh dấu hoàn thành sự kiện');
    },
    onError: (err) => toast.error(err.message),
  });

  const rescheduleMut = useMutation({
    mutationFn: ({ id, payload }) => eventsApi.reschedule(id, payload),
    onSuccess: () => {
      invalidate();
      setRescheduleOpen(false);
      toast.success('Đã dời lịch sự kiện');
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteMut = useMutation({
    mutationFn: (id) => eventsApi.remove(id),
    onSuccess: () => {
      invalidate();
      setDetailId(null);
      toast.success('Đã xóa sự kiện và gỡ giao dịch liên kết');
    },
    onError: (err) => toast.error(err.message),
  });

  const linkTxMut = useMutation({
    mutationFn: ({ eventId, txId }) => eventsApi.linkTransaction(eventId, txId),
    onSuccess: () => {
      invalidate();
      setLinkTxId('');
      toast.success('Đã gắn giao dịch vào sự kiện');
    },
    onError: (err) => toast.error(err.message),
  });

  const unlinkTxMut = useMutation({
    mutationFn: ({ eventId, txId }) => eventsApi.unlinkTransaction(eventId, txId),
    onSuccess: () => {
      invalidate();
      toast.success('Đã gỡ giao dịch khỏi sự kiện');
    },
    onError: (err) => toast.error(err.message),
  });

  const createGroupMut = useMutation({
    mutationFn: (payload) => eventGroupsApi.create(payload),
    onSuccess: () => {
      invalidate();
      setGroupForm({ name: '', color: '#2563eb' });
      toast.success('Đã tạo nhóm sự kiện');
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteGroupMut = useMutation({
    mutationFn: (id) => eventGroupsApi.remove(id),
    onSuccess: () => {
      invalidate();
      toast.success('Đã xóa nhóm sự kiện');
    },
    onError: (err) => toast.error(err.message),
  });

  const openCreate = (dateStr) => {
    setEditing(null);
    setConflicts([]);
    const base = dateStr ? new Date(`${dateStr}T09:00:00`) : new Date();
    const end = new Date(base.getTime() + 3600_000);
    setForm({
      title: '',
      groupId: filterGroupId || '',
      startAt: toDateTimeLocalString(base),
      endAt: toDateTimeLocalString(end),
      allDay: false,
      location: '',
      description: '',
      color: '#2563eb',
      trangThaiBan: true,
      remindMinutes: '15',
      repeatType: 'NONE',
      khoangCach: '1',
      days: ['MO'],
      soLanLap: '',
      ngayKetThuc: '',
    });
    setFormOpen(true);
    runConflictCheck(toDateTimeLocalString(base), toDateTimeLocalString(end));
  };

  const openEdit = (ev) => {
    setEditing(ev);
    setConflicts([]);
    const startStr = toDateTimeLocalString(ev.startAt);
    const endStr = toDateTimeLocalString(ev.endAt);
    setForm({
      title: ev.title,
      groupId: ev.groupId ?? '',
      startAt: startStr,
      endAt: endStr,
      allDay: Boolean(ev.allDay),
      location: ev.location ?? '',
      description: ev.description ?? '',
      color: ev.color ?? '#2563eb',
      trangThaiBan: Boolean(ev.trangThaiBan),
      remindMinutes: ev.remindMinutes != null ? String(ev.remindMinutes) : '',
      repeatType: ev.recurrenceRule?.loaiLap ?? 'NONE',
      khoangCach: String(ev.recurrenceRule?.khoangCach ?? 1),
      days: ev.recurrenceRule?.ngayTrongTuan?.split(',') ?? ['MO'],
      soLanLap: ev.recurrenceRule?.soLanLap ? String(ev.recurrenceRule.soLanLap) : '',
      ngayKetThuc: ev.recurrenceRule?.ngayKetThuc ? toDateString(ev.recurrenceRule.ngayKetThuc) : '',
    });
    setDetailId(null);
    setFormOpen(true);
  };

  const calendarEvents = useMemo(
    () =>
      occurrences.map((o) => ({
        id: o.eventId,
        title: o.title,
        start: o.occurrenceStart,
        end: o.occurrenceEnd,
        allDay: o.allDay,
        backgroundColor: o.color || o.group?.color || '#2563eb',
        borderColor: o.color || o.group?.color || '#2563eb',
      })),
    [occurrences],
  );

  const handleSubmit = (e) => {
    e.preventDefault();
    const payload = {
      title: form.title,
      groupId: form.groupId || null,
      startAt: new Date(form.startAt).toISOString(),
      endAt: new Date(form.endAt).toISOString(),
      allDay: form.allDay,
      location: form.location || null,
      description: form.description || null,
      color: form.color || null,
      trangThaiBan: form.trangThaiBan,
      remindMinutes: form.remindMinutes !== '' ? Number(form.remindMinutes) : null,
      ...(form.repeatType !== 'NONE'
        ? {
            recurrence: {
              loaiLap: form.repeatType,
              khoangCach: Number(form.khoangCach || 1),
              ...(form.repeatType === 'WEEKLY' && form.days.length
                ? { ngayTrongTuan: form.days.join(',') }
                : {}),
              ...(form.soLanLap ? { soLanLap: Number(form.soLanLap) } : {}),
              ...(form.ngayKetThuc
                ? { ngayKetThuc: new Date(form.ngayKetThuc).toISOString() }
                : {}),
            },
          }
        : { rrule: null }),
    };
    saveMut.mutate(payload);
  };

  return (
    <div className="space-y-4 md:space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="hidden md:block">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-slate-100">
            Sự kiện & Lịch trình
          </h1>
          <p className="text-sm text-gray-500 dark:text-slate-400">
            Xem lịch theo ngày/tuần/tháng, kiểm tra trùng lịch, lặp lại và gắn giao dịch
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setGroupModalOpen(true)}>
            <FolderKanban className="w-4 h-4" />
            Nhóm & Thống kê
          </Button>
          <Button onClick={() => openCreate(cursorDate)}>
            <Plus className="w-4 h-4" />
            Tạo sự kiện
          </Button>
        </div>
      </header>

      {/* Thanh điều khiển chế độ xem */}
      <div className="card flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-gray-100 dark:bg-slate-800 p-1">
            {[
              ['day', 'Ngày'],
              ['week', 'Tuần'],
              ['month', 'Tháng'],
            ].map(([v, label]) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                  view === v
                    ? 'bg-white dark:bg-slate-900 text-primary-700 dark:text-green-400 shadow-sm'
                    : 'text-gray-600 dark:text-slate-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <input
            type="date"
            value={cursorDate}
            onChange={(e) => setCursorDate(e.target.value)}
            className="input-field w-auto py-1.5"
          />
        </div>

        <Select
          containerClassName="mb-0 sm:w-56"
          value={filterGroupId}
          onChange={(e) => setFilterGroupId(e.target.value)}
        >
          <option value="">Tất cả nhóm sự kiện</option>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </Select>
      </div>

      {/* Lịch FullCalendar cho tháng (trên desktop & tablet) + Danh sách sự kiện */}
      {view === 'month' && (
        <div className="card hidden overflow-x-auto md:block">
          <div className="min-w-[600px]">
            <FullCalendar
              plugins={[dayGridPlugin, interactionPlugin]}
              initialView="dayGridMonth"
              initialDate={cursorDate}
              key={cursorDate.slice(0, 7)}
              locale={viLocale}
              height="auto"
              headerToolbar={{ left: 'title', center: '', right: '' }}
              events={calendarEvents}
              dateClick={(info) => openCreate(info.dateStr)}
              eventClick={(info) => setDetailId(info.event.id)}
            />
          </div>
        </div>
      )}

      {/* Danh sách sự kiện trong khung thời gian (tối ưu cho điện thoại và view ngày/tuần) */}
      <div className="card">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold text-base flex items-center gap-2">
            <CalendarIcon className="w-4 h-4 text-primary-600" />
            Danh sách sự kiện ({occurrences.length})
          </h2>
        </div>

        {isLoading ? (
          <p className="py-6 text-center text-sm text-gray-500">Đang tải lịch...</p>
        ) : occurrences.length === 0 ? (
          <EmptyState
            icon={CalendarIcon}
            title="Không có sự kiện nào trong khoảng này"
            action={<Button onClick={() => openCreate(cursorDate)}>Thêm sự kiện</Button>}
          />
        ) : (
          <ul className="divide-y divide-gray-100 dark:divide-slate-800">
            {occurrences.map((ev) => {
              const st = STATUS_BADGE[ev.trangThai ?? 'CONFIRMED'] ?? STATUS_BADGE.CONFIRMED;
              return (
                <li
                  key={`${ev.eventId}-${ev.occurrenceStart}`}
                  onClick={() => setDetailId(ev.eventId)}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer hover:bg-gray-50/70 dark:hover:bg-slate-800/40 px-2 rounded-lg"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span
                      className="w-3 h-3 rounded-full mt-1.5 shrink-0"
                      style={{ backgroundColor: ev.color || ev.group?.color || '#2563eb' }}
                    />
                    <div className="min-w-0">
                      <p className="font-medium text-sm text-gray-900 dark:text-slate-100 truncate">
                        {ev.title}
                      </p>
                      <p className="text-xs text-gray-500 flex flex-wrap items-center gap-x-2">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatDateTime(ev.occurrenceStart)} ({formatDuration(ev.durationMinutes)})
                        </span>
                        {ev.location && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3" /> {ev.location}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {ev.group && <Badge tone="gray">{ev.group.name}</Badge>}
                    <Badge tone={st.tone}>{st.label}</Badge>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Modal Tạo / Sửa Sự kiện */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Chỉnh sửa sự kiện' : 'Tạo sự kiện mới'}
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Tiêu đề sự kiện *"
            required
            containerClassName="mb-0"
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Bắt đầu *"
              type="datetime-local"
              required
              containerClassName="mb-0"
              value={form.startAt}
              onChange={(e) => {
                const val = e.target.value;
                setForm((f) => ({ ...f, startAt: val }));
                runConflictCheck(val, form.endAt, editing?.id);
              }}
            />
            <Input
              label="Kết thúc *"
              type="datetime-local"
              required
              containerClassName="mb-0"
              value={form.endAt}
              onChange={(e) => {
                const val = e.target.value;
                setForm((f) => ({ ...f, endAt: val }));
                runConflictCheck(form.startAt, val, editing?.id);
              }}
            />
          </div>

          {conflicts.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 space-y-1">
              <p className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                Phát hiện trùng lịch ({conflicts.length} sự kiện):
              </p>
              {conflicts.map((c) => (
                <p key={`${c.eventId}-${c.startAt}`}>
                  • {c.title} ({formatDateTime(c.startAt)} → {formatDateTime(c.endAt)})
                </p>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Nhóm sự kiện"
              containerClassName="mb-0"
              value={form.groupId}
              onChange={(e) => setForm((f) => ({ ...f, groupId: e.target.value }))}
            >
              <option value="">-- Không thuộc nhóm --</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </Select>
            <Input
              label="Địa điểm"
              containerClassName="mb-0"
              value={form.location}
              onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Lặp lại"
              containerClassName="mb-0"
              value={form.repeatType}
              onChange={(e) => setForm((f) => ({ ...f, repeatType: e.target.value }))}
            >
              <option value="NONE">Không lặp</option>
              <option value="DAILY">Hàng ngày</option>
              <option value="WEEKLY">Hàng tuần</option>
              <option value="MONTHLY">Hàng tháng</option>
              <option value="YEARLY">Hàng năm</option>
            </Select>

            <Select
              label="Nhắc nhở trước"
              containerClassName="mb-0"
              value={form.remindMinutes}
              onChange={(e) => setForm((f) => ({ ...f, remindMinutes: e.target.value }))}
            >
              <option value="">Không nhắc</option>
              <option value="5">5 phút</option>
              <option value="15">15 phút</option>
              <option value="30">30 phút</option>
              <option value="60">1 giờ</option>
              <option value="1440">1 ngày</option>
            </Select>
          </div>

          {form.repeatType !== 'NONE' && (
            <div className="p-3 rounded-xl bg-gray-50 dark:bg-slate-800/60 space-y-3">
              {form.repeatType === 'WEEKLY' && (
                <div>
                  <label className="label-text text-xs">Các thứ trong tuần</label>
                  <div className="flex flex-wrap gap-1.5">
                    {WEEKDAYS.map(([code, label]) => {
                      const active = form.days.includes(code);
                      return (
                        <button
                          key={code}
                          type="button"
                          onClick={() =>
                            setForm((f) => ({
                              ...f,
                              days: active ? f.days.filter((d) => d !== code) : [...f.days, code],
                            }))
                          }
                          className={`px-2.5 py-1 rounded-md text-xs font-medium border ${
                            active
                              ? 'bg-primary-600 text-white border-primary-600'
                              : 'bg-white dark:bg-slate-900 border-gray-200'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <Input
                  label="Khoảng cách"
                  type="number"
                  min={1}
                  containerClassName="mb-0"
                  value={form.khoangCach}
                  onChange={(e) => setForm((f) => ({ ...f, khoangCach: e.target.value }))}
                />
                <Input
                  label="Số lần lặp"
                  type="number"
                  min={1}
                  containerClassName="mb-0"
                  value={form.soLanLap}
                  onChange={(e) => setForm((f) => ({ ...f, soLanLap: e.target.value }))}
                />
                <Input
                  label="Đến ngày"
                  type="date"
                  containerClassName="mb-0"
                  value={form.ngayKetThuc}
                  onChange={(e) => setForm((f) => ({ ...f, ngayKetThuc: e.target.value }))}
                />
              </div>
            </div>
          )}

          <Input
            label="Mô tả"
            containerClassName="mb-0"
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          />

          <div className="flex flex-wrap items-center gap-4 text-sm">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.allDay}
                onChange={(e) => setForm((f) => ({ ...f, allDay: e.target.checked }))}
              />
              <span>Cả ngày</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.trangThaiBan}
                onChange={(e) => setForm((f) => ({ ...f, trangThaiBan: e.target.checked }))}
              />
              <span>Đánh dấu bận</span>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setFormOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={saveMut.isPending}>
              {saveMut.isPending ? 'Đang lưu...' : 'Lưu sự kiện'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Chi tiết sự kiện */}
      <Modal
        open={Boolean(detailEvent)}
        onClose={() => {
          setDetailId(null);
          setRescheduleOpen(false);
        }}
        title={detailEvent?.title ?? 'Chi tiết sự kiện'}
        subtitle={
          detailEvent
            ? `${formatDateTime(detailEvent.startAt)} → ${formatDateTime(detailEvent.endAt)} (${formatDuration(detailEvent.durationMinutes)})`
            : ''
        }
        size="lg"
      >
        {detailEvent && (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap gap-2">
              <Badge tone={(STATUS_BADGE[detailEvent.trangThai ?? 'CONFIRMED'] ?? STATUS_BADGE.CONFIRMED).tone}>
                {(STATUS_BADGE[detailEvent.trangThai ?? 'CONFIRMED'] ?? STATUS_BADGE.CONFIRMED).label}
              </Badge>
              {detailEvent.group && <Badge tone="blue">{detailEvent.group.name}</Badge>}
              {detailEvent.location && <Badge tone="gray">📍 {detailEvent.location}</Badge>}
            </div>

            {detailEvent.description && (
              <p className="text-gray-600 dark:text-slate-300">{detailEvent.description}</p>
            )}

            <div className="flex flex-wrap gap-2">
              {detailEvent.trangThai !== 'COMPLETED' && (
                <Button
                  className="text-xs px-3 py-1.5"
                  onClick={() => completeMut.mutate(detailEvent.id)}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Hoàn thành
                </Button>
              )}
              <Button
                variant="secondary"
                className="text-xs px-3 py-1.5"
                onClick={() => {
                  setRescheduleForm({
                    startAt: toDateTimeLocalString(detailEvent.startAt),
                    endAt: toDateTimeLocalString(detailEvent.endAt),
                  });
                  setRescheduleOpen((o) => !o);
                }}
              >
                <Clock className="w-3.5 h-3.5" />
                Dời lịch
              </Button>
              <Button
                variant="secondary"
                className="text-xs px-3 py-1.5"
                onClick={() => openEdit(detailEvent)}
              >
                <Edit2 className="w-3.5 h-3.5" />
                Sửa
              </Button>
              <Button
                variant="danger"
                className="text-xs px-3 py-1.5 ml-auto"
                onClick={() => deleteMut.mutate(detailEvent.id)}
              >
                <Trash2 className="w-3.5 h-3.5" />
                Xóa
              </Button>
            </div>

            {rescheduleOpen && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  rescheduleMut.mutate({
                    id: detailEvent.id,
                    payload: {
                      startAt: new Date(rescheduleForm.startAt).toISOString(),
                      endAt: new Date(rescheduleForm.endAt).toISOString(),
                    },
                  });
                }}
                className="p-3 rounded-xl bg-gray-50 dark:bg-slate-800 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Input
                    label="Thời gian bắt đầu mới"
                    type="datetime-local"
                    required
                    containerClassName="mb-0"
                    value={rescheduleForm.startAt}
                    onChange={(e) => setRescheduleForm((r) => ({ ...r, startAt: e.target.value }))}
                  />
                  <Input
                    label="Thời gian kết thúc mới"
                    type="datetime-local"
                    required
                    containerClassName="mb-0"
                    value={rescheduleForm.endAt}
                    onChange={(e) => setRescheduleForm((r) => ({ ...r, endAt: e.target.value }))}
                  />
                </div>
                <Button type="submit" className="text-xs" disabled={rescheduleMut.isPending}>
                  Xác nhận dời lịch
                </Button>
              </form>
            )}

            {/* Giao dịch liên kết */}
            <div className="pt-3 border-t border-gray-100 dark:border-slate-800 space-y-3">
              <p className="font-medium flex items-center gap-1.5">
                <Link2 className="w-4 h-4" />
                Giao dịch thu/chi liên kết ({detailEvent.transactions?.length ?? 0})
              </p>

              <div className="flex flex-col sm:flex-row gap-2">
                <Select
                  containerClassName="mb-0 flex-1"
                  value={linkTxId}
                  onChange={(e) => setLinkTxId(e.target.value)}
                >
                  <option value="">-- Chọn giao dịch để gắn vào sự kiện --</option>
                  {(recentTxsData?.items ?? []).map((tx) => (
                    <option key={tx.id} value={tx.id}>
                      {tx.type === 'INCOME' ? '+' : '-'}
                      {formatVND(tx.amount)} — {tx.note || tx.category?.name || 'Giao dịch'} (
                      {formatDateTime(tx.occurredAt)})
                    </option>
                  ))}
                </Select>
                <Button
                  variant="secondary"
                  disabled={!linkTxId || linkTxMut.isPending}
                  onClick={() => linkTxMut.mutate({ eventId: detailEvent.id, txId: linkTxId })}
                >
                  Gắn giao dịch
                </Button>
              </div>

              <ul className="divide-y divide-gray-100 dark:divide-slate-800">
                {(detailEvent.transactions ?? []).map((tx) => (
                  <li key={tx.id} className="py-2 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-medium">{tx.note || 'Giao dịch'}</p>
                      <p className="text-xs text-gray-400">{formatDateTime(tx.occurredAt)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={tx.type === 'INCOME' ? 'text-green-600 font-semibold' : 'text-red-600 font-semibold'}>
                        {tx.type === 'INCOME' ? '+' : '-'}
                        {formatVND(tx.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          unlinkTxMut.mutate({ eventId: detailEvent.id, txId: tx.id })
                        }
                        className="p-1 text-gray-400 hover:text-red-600"
                        title="Gỡ liên kết"
                      >
                        <Unlink className="w-4 h-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Nhóm sự kiện & Thống kê thời gian */}
      <Modal
        open={groupModalOpen}
        onClose={() => setGroupModalOpen(false)}
        title="Nhóm sự kiện & Thống kê thời gian"
        size="lg"
      >
        <div className="space-y-4 md:space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createGroupMut.mutate(groupForm);
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <Input
              placeholder="Tên nhóm sự kiện mới..."
              required
              containerClassName="mb-0 flex-1"
              value={groupForm.name}
              onChange={(e) => setGroupForm((g) => ({ ...g, name: e.target.value }))}
            />
            <input
              type="color"
              value={groupForm.color}
              onChange={(e) => setGroupForm((g) => ({ ...g, color: e.target.value }))}
              className="h-10 w-14 rounded-lg border border-gray-300 cursor-pointer"
            />
            <Button type="submit" disabled={createGroupMut.isPending}>
              Thêm nhóm
            </Button>
          </form>

          <div>
            <p className="text-sm font-medium mb-2">
              Thống kê tháng này (Tổng: {groupStats?.totalHours ?? 0} giờ)
            </p>
            <ul className="divide-y divide-gray-100 dark:divide-slate-800 text-sm">
              {(groupStats?.groups ?? []).map((g) => (
                <li key={g.groupId ?? 'none'} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: g.color || '#94a3b8' }}
                    />
                    <span className="font-medium">{g.groupName}</span>
                    <Badge tone="gray">{g.eventCount} sự kiện</Badge>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-semibold text-primary-600">{g.totalHours} giờ</span>
                    {g.groupId && (
                      <button
                        type="button"
                        onClick={() => deleteGroupMut.mutate(g.groupId)}
                        className="p-1 text-gray-400 hover:text-red-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Modal>
    </div>
  );
}
