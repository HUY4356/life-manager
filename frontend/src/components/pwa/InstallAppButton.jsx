import { useState } from 'react';
import { Download, HelpCircle } from 'lucide-react';
import { Button } from '../ui/Button.jsx';
import { InstallGuideModal } from './InstallGuideModal.jsx';
import { usePWAInstall } from '../../hooks/usePWAInstall.js';

/**
 * Nút cài đặt thông minh.
 *
 * - Ẩn hoàn toàn khi ứng dụng đang chạy ở chế độ đã cài (standalone).
 * - Có `beforeinstallprompt`: bấm nút sẽ mở hộp thoại cài đặt gốc của trình duyệt.
 * - iOS hoặc trình duyệt không hỗ trợ prompt: bấm nút sẽ mở modal hướng dẫn.
 *
 * `forceGuide` dùng cho Footer / Cài đặt: luôn mở modal hướng dẫn thay vì prompt.
 */
export function InstallAppButton({
  label = 'Tải về thiết bị',
  variant = 'primary',
  className = '',
  buttonClassName = '',
  showHelp = true,
  forceGuide = false,
  align = 'start',
  initialTab,
}) {
  const { isStandalone, canInstall, triggerInstall } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  if (isStandalone) return null;

  const handleClick = async () => {
    if (forceGuide || !canInstall) {
      setGuideOpen(true);
      return;
    }
    const outcome = await triggerInstall();
    // Prompt không dùng được (trình duyệt đổi ý / lỗi): chuyển sang hướng dẫn.
    if (outcome === 'unavailable' || outcome === 'error') setGuideOpen(true);
  };

  const alignClass = align === 'center' ? 'items-center text-center' : 'items-start';

  return (
    <div className={`flex flex-col gap-1.5 ${alignClass} ${className}`}>
      <Button
        type="button"
        variant={variant}
        onClick={handleClick}
        className={buttonClassName}
      >
        <Download className="w-4 h-4" />
        {label}
      </Button>

      {showHelp && (
        <button
          type="button"
          onClick={() => setGuideOpen(true)}
          className="inline-flex items-center gap-1 text-xs font-medium text-primary-600 hover:text-primary-700 hover:underline dark:text-green-400 dark:hover:text-[#78C67E]"
        >
          <HelpCircle className="w-3.5 h-3.5" />
          Hướng dẫn cài đặt
        </button>
      )}

      <InstallGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        initialTab={initialTab}
      />
    </div>
  );
}
