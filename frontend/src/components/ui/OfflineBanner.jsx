import { useState } from 'react';
import { AlertTriangle, CloudOff, RefreshCw } from 'lucide-react';
import { syncNow, useSyncStatus } from '../../api/sync.js';
import { ConflictManager } from './ConflictManager.jsx';

const TONES = {
  amber:
    'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200',
  blue:
    'border-green-200 bg-green-50 text-green-900 dark:border-[#2F5A33] dark:bg-[#1B2A1C]/70 dark:text-[#9AD3A0]',
  red:
    'border-red-200 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200',
};

/**
 * Thanh trạng thái offline/đồng bộ.
 * Hiển thị khi mất mạng, đang đẩy hàng đợi, còn thao tác chờ hoặc có xung đột.
 */
export function OfflineBanner() {
  const { online, pending, syncing, conflicts } = useSyncStatus();
  const [conflictOpen, setConflictOpen] = useState(false);

  if (online && pending === 0 && !syncing && conflicts === 0) return null;

  let tone = 'amber';
  let text = '';
  let Icon = CloudOff;

  if (!online) {
    text =
      pending > 0
        ? `Đang offline · ${pending} thao tác sẽ được đồng bộ khi có mạng`
        : 'Đang offline · đang hiển thị dữ liệu đã lưu trên thiết bị';
    Icon = CloudOff;
  } else if (syncing) {
    text = 'Đang đồng bộ thao tác offline...';
    tone = 'blue';
    Icon = RefreshCw;
  } else if (pending > 0) {
    text = `${pending} thao tác đang chờ đồng bộ`;
    Icon = AlertTriangle;
  }

  if (conflicts > 0) {
    tone = 'red';
    Icon = AlertTriangle;
    text = `${conflicts} thao tác không thể đồng bộ và đã được giữ lại để bạn kiểm tra`;
  }

  return (
    <>
      <div
        role="status"
        className={`mb-4 flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2 text-xs sm:text-sm ${TONES[tone]}`}
      >
      <Icon className={`w-4 h-4 shrink-0 ${syncing ? 'animate-spin' : ''}`} />
      <span className="min-w-0 flex-1">{text}</span>
      {online && pending > 0 && !syncing && (
        <button
          type="button"
          onClick={() => syncNow()}
          className="rounded-lg border border-current/30 px-2.5 py-1 font-medium hover:bg-white/40 dark:hover:bg-black/20"
        >
          Đồng bộ ngay
        </button>
      )}
      {conflicts > 0 && (
        <button
          type="button"
          onClick={() => setConflictOpen(true)}
          className="rounded-lg border border-current/30 px-2.5 py-1 font-medium hover:bg-white/40 dark:hover:bg-black/20"
          title="Xem chi tiết từng thao tác bị từ chối và quyết định giữ lại, hủy hoặc thử lại sau."
        >
          Quản lý xung đột
        </button>
      )}
    </div>
    <ConflictManager open={conflictOpen} onClose={() => setConflictOpen(false)} />
    </>
  );
}
