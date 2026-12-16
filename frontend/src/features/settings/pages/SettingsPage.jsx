import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  Camera,
  History,
  Image as ImageIcon,
  KeyRound,
  LogOut,
  MonitorSmartphone,
  Settings as SettingsIcon,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { authApi, clearSession } from '../../../api/auth.js';
import { resolveAssetUrl, uploadImage } from '../../../api/client.js';
import { accountsApi, systemApi } from '../../../api/lifeApi.js';
import { authStore } from '../../../store/useAuthStore.js';
import { useTheme } from '../../../store/useThemeStore.js';
import { useQueryClient } from '../../../app/providers.jsx';
import { formatDateTime, formatVND, toDateString } from '../../../lib/format.js';
import { validateImageFile } from '../../../lib/imageFile.js';
import { Input } from '../../../components/ui/Input.jsx';
import { Select } from '../../../components/ui/Select.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import { Modal } from '../../../components/ui/Modal.jsx';
import { Badge } from '../../../components/ui/Badge.jsx';
import { ThemeToggle } from '../../../components/ui/ThemeToggle.jsx';
import { useToast } from '../../../components/ui/Toast.jsx';
import { InstallAppButton } from '../../../components/pwa/InstallAppButton.jsx';
import { usePWAInstall } from '../../../hooks/usePWAInstall.js';

const TABS = [
  { id: 'profile', label: 'Hồ sơ', icon: UserIcon },
  { id: 'security', label: 'Bảo mật & Phiên', icon: KeyRound },
  { id: 'settings', label: 'Cài đặt', icon: SettingsIcon },
  { id: 'activity', label: 'Nhật ký', icon: History },
];

export default function SettingsPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();
  const { isStandalone } = usePWAInstall();
  const [tab, setTab] = useState('profile');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePass, setDeletePass] = useState('');

  const { data: me } = useQuery({ queryKey: ['auth', 'me'], queryFn: authApi.me });
  const { data: summary } = useQuery({ queryKey: ['auth', 'summary'], queryFn: authApi.summary });
  const { data: settings } = useQuery({ queryKey: ['settings'], queryFn: authApi.getSettings });
  const { data: accounts = [] } = useQuery({ queryKey: ['accounts'], queryFn: () => accountsApi.list() });
  const { data: currencies = [] } = useQuery({ queryKey: ['system', 'currencies'], queryFn: systemApi.currencies });
  const { data: sessions = [], refetch: refetchSessions } = useQuery({
    queryKey: ['auth', 'sessions'],
    queryFn: authApi.sessions,
    enabled: tab === 'security',
  });
  const { data: activityData } = useQuery({
    queryKey: ['auth', 'activity'],
    queryFn: () => authApi.activity('?page=1&limit=30'),
    enabled: tab === 'activity',
  });

  const [profileForm, setProfileForm] = useState({
    name: '',
    username: '',
    phone: '',
    birthDate: '',
  });
  useEffect(() => {
    if (me) {
      setProfileForm({
        name: me.name ?? '',
        username: me.username ?? '',
        phone: me.phone ?? '',
        birthDate: me.birthDate ? toDateString(me.birthDate) : '',
      });
    }
  }, [me]);

  const [passForm, setPassForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [settingsForm, setSettingsForm] = useState(null);
  useEffect(() => {
    if (settings) {
      setSettingsForm({
        language: settings.language ?? 'vi',
        currency: settings.currency ?? 'VND',
        timeZone: settings.timeZone ?? 'Asia/Ho_Chi_Minh',
        weekStart: settings.weekStart ?? 1,
        theme: settings.theme ?? 'system',
        defaultAccountId: settings.defaultAccountId ?? '',
        monthlyStartDay: settings.monthlyStartDay ?? 1,
        notifyPush: settings.notifyPush ?? true,
        notifyEmail: settings.notifyEmail ?? false,
        notifyBill: settings.notifyBill ?? true,
        notifyBudget: settings.notifyBudget ?? true,
        notifyDebt: settings.notifyDebt ?? true,
      });
    }
  }, [settings]);

  const updateProfileMut = useMutation({
    mutationFn: (payload) => authApi.updateProfile(payload),
    onSuccess: (user) => {
      authStore.user = user;
      queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
      toast.success('Đã cập nhật hồ sơ cá nhân');
    },
    onError: (err) => toast.error(err.message),
  });

  const uploadAvatarMut = useMutation({
    mutationFn: async (file) => {
      const uploaded = await uploadImage(file, 'avatar');
      return authApi.updateAvatar({ avatarUrl: uploaded.url });
    },
    onSuccess: (user) => {
      authStore.user = user;
      queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
      toast.success('Đã thay đổi ảnh đại diện');
    },
    onError: (err) => toast.error(err.message),
  });

  const coverInputRef = useRef(null);

  const updateCoverMut = useMutation({
    mutationFn: async (file) => {
      const uploaded = await uploadImage(file, 'other');
      return authApi.updateProfile({ coverImageUrl: uploaded.url });
    },
    onSuccess: (user) => {
      authStore.user = user;
      queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
      toast.success('Đã cập nhật ảnh bìa');
    },
    onError: (err) => toast.error(err.message),
  });

  const removeCoverMut = useMutation({
    mutationFn: () => authApi.updateProfile({ coverImageUrl: null }),
    onSuccess: (user) => {
      authStore.user = user;
      queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
      toast.success('Đã xóa ảnh bìa');
    },
    onError: (err) => toast.error(err.message),
  });

  const handlePickCover = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const validationError = validateImageFile(file, { label: 'Ảnh bìa' });
    if (validationError) {
      toast.error(validationError);
      return;
    }
    updateCoverMut.mutate(file);
  };

  const handlePickAvatar = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const validationError = validateImageFile(file, { label: 'Ảnh đại diện' });
    if (validationError) {
      toast.error(validationError);
      return;
    }
    uploadAvatarMut.mutate(file);
  };

  const changePassMut = useMutation({
    mutationFn: ({ currentPassword, newPassword }) =>
      authApi.changePassword({ currentPassword, newPassword }),
    onSuccess: () => {
      toast.success('Đổi mật khẩu thành công. Vui lòng đăng nhập lại');
      clearSession();
      queryClient.clear();
      navigate('/login');
    },
    onError: (err) => toast.error(err.message),
  });

  const revokeSessionsMut = useMutation({
    mutationFn: authApi.revokeAllSessions,
    onSuccess: (res) => {
      refetchSessions();
      toast.success(res?.message || 'Đã đăng xuất khỏi mọi thiết bị');
    },
    onError: (err) => toast.error(err.message),
  });

  const updateSettingsMut = useMutation({
    mutationFn: (payload) => authApi.updateSettings(payload),
    onSuccess: (data) => {
      setTheme(data.theme, { persistRemote: false });
      queryClient.invalidateQueries({ queryKey: ['settings'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success('Đã lưu cài đặt ứng dụng');
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteAccountMut = useMutation({
    mutationFn: (password) => authApi.deleteAccount(password),
    onSuccess: () => {
      clearSession();
      queryClient.clear();
      navigate('/login');
      toast.info('Tài khoản đã được xóa vĩnh viễn');
    },
    onError: (err) => toast.error(err.message),
  });

  const handleSaveProfile = (e) => {
    e.preventDefault();
    updateProfileMut.mutate({
      name: profileForm.name || undefined,
      username: profileForm.username || null,
      phone: profileForm.phone || null,
      birthDate: profileForm.birthDate || null,
    });
  };

  const handleSavePassword = (e) => {
    e.preventDefault();
    if (passForm.newPassword !== passForm.confirm) {
      toast.error('Xác nhận mật khẩu mới không khớp');
      return;
    }
    changePassMut.mutate({
      currentPassword: passForm.currentPassword,
      newPassword: passForm.newPassword,
    });
  };

  const handleSaveSettings = (e) => {
    e.preventDefault();
    if (!settingsForm) return;
    updateSettingsMut.mutate({
      ...settingsForm,
      theme,
      weekStart: Number(settingsForm.weekStart),
      monthlyStartDay: Number(settingsForm.monthlyStartDay),
      defaultAccountId: settingsForm.defaultAccountId || null,
    });
  };

  const avatarSrc = resolveAssetUrl(me?.avatarUrl);
  const coverImageSrc = resolveAssetUrl(me?.coverImageUrl);
  const isCoverBusy = updateCoverMut.isPending || removeCoverMut.isPending;

  return (
    <div className="space-y-4 md:space-y-6">
      <header className="hidden md:block">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-slate-100">Hồ sơ & Cài đặt</h1>
        <p className="text-sm text-gray-500 dark:text-slate-400">
          Quản lý thông tin cá nhân, bảo mật, phiên đăng nhập và tuỳ chỉnh hệ thống
        </p>
      </header>

      {/* Tabs responsive */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 border-b border-gray-200 dark:border-slate-800">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`shrink-0 inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-t-lg border-b-2 transition-colors ${
                active
                  ? 'border-primary-600 text-primary-700 bg-primary-50/50 dark:text-green-400 dark:bg-slate-900'
                  : 'border-transparent text-gray-500 hover:text-gray-800 dark:text-slate-400'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Hồ sơ */}
      {tab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <section className="card flex flex-col items-center overflow-hidden p-0 text-center">
            {/* Ảnh bìa làm nền phía sau ảnh đại diện */}
            <div className="relative h-36 sm:h-44 w-full bg-gradient-to-br from-[#228B22] via-[#2E9B3A] to-[#1A6E1A]">
              {coverImageSrc ? (
                <img
                  src={coverImageSrc}
                  alt="Ảnh bìa"
                  className="absolute inset-0 h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-sm font-medium text-white/80">
                  Chưa có ảnh bìa
                </div>
              )}
              <div className="pointer-events-none absolute inset-0 bg-slate-950/30" />
              <div className="absolute right-2 top-2 z-10 flex flex-wrap items-center justify-end gap-1.5">
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  disabled={isCoverBusy}
                  onChange={handlePickCover}
                  aria-label="Chọn ảnh bìa"
                />
                <button
                  type="button"
                  onClick={() => coverInputRef.current?.click()}
                  disabled={isCoverBusy}
                  aria-busy={updateCoverMut.isPending}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-950/55 px-2.5 py-1.5 text-xs font-semibold text-white backdrop-blur-sm transition-colors hover:bg-slate-950/70 disabled:cursor-wait disabled:opacity-60"
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                  {updateCoverMut.isPending
                    ? 'Đang tải...'
                    : coverImageSrc
                      ? 'Đổi ảnh bìa'
                      : 'Thêm ảnh bìa'}
                </button>
                {coverImageSrc && (
                  <button
                    type="button"
                    onClick={() => removeCoverMut.mutate()}
                    disabled={isCoverBusy}
                    aria-busy={removeCoverMut.isPending}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600/80 px-2.5 py-1.5 text-xs font-semibold text-white backdrop-blur-sm transition-colors hover:bg-rose-600 disabled:cursor-wait disabled:opacity-60"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {removeCoverMut.isPending ? 'Đang xóa...' : 'Xóa ảnh bìa'}
                  </button>
                )}
              </div>
            </div>

            <div className="relative z-10 -mt-12 flex w-full flex-col items-center px-4 pb-4 text-center">
              <div className="relative">
                {avatarSrc ? (
                  <img
                    src={avatarSrc}
                    alt="Avatar"
                    className="w-24 h-24 rounded-full object-cover border-4 border-white dark:border-slate-800 shadow-lg"
                  />
                ) : (
                  <div className="w-24 h-24 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center text-3xl font-bold border-4 border-white dark:border-slate-800 shadow-lg">
                    {(me?.name || me?.email || 'U').charAt(0).toUpperCase()}
                  </div>
                )}
                <label
                  className={`absolute bottom-0 right-0 w-8 h-8 rounded-full bg-primary-600 text-white flex items-center justify-center shadow hover:bg-primary-700 ${
                    uploadAvatarMut.isPending ? 'opacity-60 cursor-wait' : 'cursor-pointer'
                  }`}
                  aria-busy={uploadAvatarMut.isPending}
                >
                  <Camera className="w-4 h-4" />
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={uploadAvatarMut.isPending}
                    onChange={handlePickAvatar}
                  />
                </label>
              </div>
              <h2 className="mt-3 font-semibold text-lg">{me?.name || 'Người dùng'}</h2>
              <p className="max-w-full px-4 text-sm text-gray-500 break-all">{me?.email}</p>
              <div className="mt-2 flex items-center gap-2">
                <Badge tone={me?.role === 'ADMIN' ? 'purple' : 'blue'}>{me?.role || 'USER'}</Badge>
                {me?.lastLoginAt && (
                  <span className="text-xs text-gray-400">
                    Đăng nhập: {formatDateTime(me.lastLoginAt)}
                  </span>
                )}
              </div>

              {summary && (
                <div className="w-full mt-5 pt-4 border-t border-gray-100 dark:border-slate-800 space-y-2 text-sm text-left">
                  <div className="flex justify-between">
                    <span className="text-gray-500">Tổng tài sản</span>
                    <span className="font-semibold text-primary-600">{formatVND(summary.totalBalance)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Số lượng ví</span>
                    <span className="font-medium">{summary.accounts?.length ?? 0}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Nợ ròng</span>
                    <span className="font-medium">{formatVND(summary.debts?.netDebt)}</span>
                  </div>
                </div>
              )}
            </div>
          </section>

          <form onSubmit={handleSaveProfile} className="card lg:col-span-2 space-y-4">
            <h3 className="font-semibold text-base">Thông tin cá nhân</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Họ và tên"
                containerClassName="mb-0"
                value={profileForm.name}
                onChange={(e) => setProfileForm((p) => ({ ...p, name: e.target.value }))}
              />
              <Input
                label="Tên đăng nhập"
                containerClassName="mb-0"
                value={profileForm.username}
                onChange={(e) => setProfileForm((p) => ({ ...p, username: e.target.value }))}
              />
              <Input
                label="Số điện thoại"
                type="tel"
                containerClassName="mb-0"
                value={profileForm.phone}
                onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))}
              />
              <Input
                label="Ngày sinh"
                type="date"
                containerClassName="mb-0"
                value={profileForm.birthDate}
                onChange={(e) => setProfileForm((p) => ({ ...p, birthDate: e.target.value }))}
              />
            </div>
            <div className="flex justify-end">
              <Button type="submit" disabled={updateProfileMut.isPending}>
                {updateProfileMut.isPending ? 'Đang lưu...' : 'Lưu thay đổi'}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Tab 2: Bảo mật & Phiên đăng nhập */}
      {tab === 'security' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleSavePassword} className="card space-y-4">
            <h3 className="font-semibold text-base">Đổi mật khẩu</h3>
            <Input
              label="Mật khẩu hiện tại"
              type="password"
              required
              containerClassName="mb-0"
              value={passForm.currentPassword}
              onChange={(e) => setPassForm((p) => ({ ...p, currentPassword: e.target.value }))}
            />
            <Input
              label="Mật khẩu mới (tối thiểu 8 ký tự)"
              type="password"
              required
              minLength={8}
              containerClassName="mb-0"
              value={passForm.newPassword}
              onChange={(e) => setPassForm((p) => ({ ...p, newPassword: e.target.value }))}
            />
            <Input
              label="Nhập lại mật khẩu mới"
              type="password"
              required
              minLength={8}
              containerClassName="mb-0"
              value={passForm.confirm}
              onChange={(e) => setPassForm((p) => ({ ...p, confirm: e.target.value }))}
            />
            <Button type="submit" disabled={changePassMut.isPending}>
              {changePassMut.isPending ? 'Đang cập nhật...' : 'Đổi mật khẩu'}
            </Button>
          </form>

          <div className="space-y-6">
            <div className="card space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold text-base flex items-center gap-2">
                  <MonitorSmartphone className="w-4 h-4" />
                  Phiên đăng nhập ({sessions.length})
                </h3>
                <Button
                  variant="secondary"
                  className="text-xs py-1.5 px-3"
                  onClick={() => revokeSessionsMut.mutate()}
                  disabled={revokeSessionsMut.isPending}
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Đăng xuất tất cả
                </Button>
              </div>
              <ul className="divide-y divide-gray-100 dark:divide-slate-800 max-h-52 overflow-y-auto text-sm">
                {sessions.map((s) => (
                  <li key={s.id} className="py-2 flex justify-between gap-2">
                    <span className="text-gray-700 dark:text-slate-300">
                      Tạo: {formatDateTime(s.createdAt)}
                    </span>
                    <span className="text-xs text-gray-400">
                      Hết hạn: {formatDateTime(s.expiresAt)}
                    </span>
                  </li>
                ))}
                {sessions.length === 0 && (
                  <li className="py-3 text-xs text-gray-400">Không có phiên hoạt động.</li>
                )}
              </ul>
            </div>

            <div className="card border-red-200 dark:border-red-900/50 space-y-3">
              <h3 className="font-semibold text-base text-red-700 dark:text-red-400 flex items-center gap-2">
                <Trash2 className="w-4 h-4" />
                Vùng nguy hiểm — Xóa tài khoản
              </h3>
              <p className="text-xs text-gray-500">
                Hành động này sẽ xóa vĩnh viễn tài khoản cùng toàn bộ ví, giao dịch, lịch và dữ liệu của bạn.
              </p>
              <Button variant="danger" onClick={() => setDeleteOpen(true)}>
                Yêu cầu xóa tài khoản
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Cài đặt ứng dụng */}
      {tab === 'settings' && settingsForm && (
        <form onSubmit={handleSaveSettings} className="card space-y-5">
          <h3 className="font-semibold text-base">Tuỳ chỉnh ứng dụng</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="label-text">Giao diện (Sáng / Tối)</label>
              <ThemeToggle variant="segmented" />
            </div>

            <Select
              label="Đơn vị tiền tệ mặc định"
              containerClassName="mb-0"
              value={settingsForm.currency}
              onChange={(e) => setSettingsForm((s) => ({ ...s, currency: e.target.value }))}
            >
              {(currencies.length ? currencies : [{ code: 'VND', name: 'Việt Nam Đồng' }]).map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))}
            </Select>

            <Select
              label="Ví mặc định khi ghi giao dịch"
              containerClassName="mb-0"
              value={settingsForm.defaultAccountId}
              onChange={(e) => setSettingsForm((s) => ({ ...s, defaultAccountId: e.target.value }))}
            >
              <option value="">-- Không chọn --</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>

            <Select
              label="Ngôn ngữ"
              containerClassName="mb-0"
              value={settingsForm.language}
              onChange={(e) => setSettingsForm((s) => ({ ...s, language: e.target.value }))}
            >
              <option value="vi">Tiếng Việt</option>
              <option value="en">English</option>
            </Select>

            <Select
              label="Ngày bắt đầu tuần"
              containerClassName="mb-0"
              value={settingsForm.weekStart}
              onChange={(e) => setSettingsForm((s) => ({ ...s, weekStart: e.target.value }))}
            >
              <option value={1}>Thứ Hai</option>
              <option value={0}>Chủ Nhật</option>
            </Select>

            <Input
              label="Ngày chốt tháng tài chính (1–28)"
              type="number"
              min={1}
              max={28}
              containerClassName="mb-0"
              value={settingsForm.monthlyStartDay}
              onChange={(e) => setSettingsForm((s) => ({ ...s, monthlyStartDay: e.target.value }))}
            />
          </div>

          <div className="pt-2 border-t border-gray-100 dark:border-slate-800">
            <p className="text-sm font-medium mb-3">Tùy chọn thông báo</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
              {[
                ['notifyBudget', 'Cảnh báo vượt ngân sách'],
                ['notifyBill', 'Nhắc hóa đơn định kỳ'],
                ['notifyDebt', 'Nhắc hạn trả nợ'],
                ['notifyPush', 'Thông báo đẩy (Push)'],
                ['notifyEmail', 'Thông báo qua Email'],
              ].map(([key, label]) => (
                <label key={key} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(settingsForm[key])}
                    onChange={(e) => setSettingsForm((s) => ({ ...s, [key]: e.target.checked }))}
                    className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" disabled={updateSettingsMut.isPending}>
              {updateSettingsMut.isPending ? 'Đang lưu...' : 'Lưu cài đặt'}
            </Button>
          </div>
        </form>
      )}

      {/* Tab 4: Nhật ký hoạt động */}
      {tab === 'activity' && (
        <div className="card">
          <h3 className="font-semibold text-base mb-3">Nhật ký hoạt động gần đây</h3>
          <ul className="divide-y divide-gray-100 dark:divide-slate-800 text-sm">
            {(activityData?.items ?? []).map((log) => (
              <li key={log.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <div>
                  <span className="text-gray-700 dark:text-slate-300">{log.detail || log.targetModel}</span>
                </div>
                <span className="text-xs text-gray-400">{formatDateTime(log.createdAt)}</span>
              </li>
            ))}
            {!(activityData?.items?.length) && (
              <li className="py-6 text-center text-sm text-gray-400">Chưa có nhật ký hoạt động.</li>
            )}
          </ul>
        </div>
      )}

      {/* Tải ứng dụng về thiết bị (chỉ hiển thị trên desktop, ẩn trên điện thoại & tab Nhật ký) */}
      {!isStandalone && tab !== 'activity' && (
        <div className="hidden md:flex card flex-row items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary-50 text-primary-600 dark:bg-primary-700/20 dark:text-[#78C67E] flex items-center justify-center shrink-0">
              <MonitorSmartphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-base">Tải ứng dụng về thiết bị</h3>
              <p className="text-sm text-gray-500 dark:text-slate-400">
                Cài Life Manager như ứng dụng trên Android, iPhone/iPad hoặc máy tính để mở
                nhanh và vẫn dùng được khi mất mạng.
              </p>
            </div>
          </div>
          <InstallAppButton
            forceGuide
            showHelp={false}
            label="Tải ứng dụng về thiết bị"
            buttonClassName="shrink-0 whitespace-nowrap"
          />
        </div>
      )}

      {/* Modal xác nhận xóa tài khoản */}
      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Xác nhận xóa tài khoản"
        subtitle="Nhập mật khẩu hiện tại để xóa vĩnh viễn tài khoản"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            deleteAccountMut.mutate(deletePass);
          }}
          className="space-y-4"
        >
          <Input
            label="Mật khẩu xác nhận"
            type="password"
            required
            value={deletePass}
            onChange={(e) => setDeletePass(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleteOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" variant="danger" disabled={deleteAccountMut.isPending}>
              {deleteAccountMut.isPending ? 'Đang xóa...' : 'Xóa vĩnh viễn'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
