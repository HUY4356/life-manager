import { useState } from 'react';
import { Share, X } from 'lucide-react';
import {
  dismissIOSBanner,
  iosBannerHiddenUntil,
  usePWAInstall,
} from '../../hooks/usePWAInstall.js';

/**
 * Thanh gợi ý cài đặt chỉ dành cho iOS Safari (chưa cài ứng dụng).
 * Ẩn tạm 3 ngày sau khi người dùng bấm đóng, lưu trong localStorage.
 */
export function IOSInstallBanner() {
  const { isIOSSafari, isStandalone } = usePWAInstall();
  const [hidden, setHidden] = useState(() => iosBannerHiddenUntil() > Date.now());

  if (!isIOSSafari || isStandalone || hidden) return null;

  const handleClose = () => {
    dismissIOSBanner();
    setHidden(true);
  };

  return (
    <div
      role="region"
      aria-label="Gợi ý cài ứng dụng trên iOS"
      className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+5rem)] z-[60] flex items-start gap-2.5 rounded-xl border border-gray-200 bg-white/95 px-3 py-2.5 text-xs text-gray-700 shadow-lg backdrop-blur dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200 sm:inset-x-auto sm:right-4 sm:bottom-4 sm:max-w-sm sm:text-sm"
    >
      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-600 dark:bg-primary-700/20 dark:text-[#78C67E]">
        <Share className="h-4 w-4" />
      </span>

      <p className="min-w-0 flex-1 leading-snug">
        Cài ứng dụng về máy: Bấm biểu tượng <strong>Chia sẻ</strong> ở thanh dưới → chọn{' '}
        <strong>Thêm vào MH chính</strong>
      </p>

      <button
        type="button"
        onClick={handleClose}
        aria-label="Ẩn gợi ý cài đặt"
        className="-mr-1 -mt-1 shrink-0 rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
