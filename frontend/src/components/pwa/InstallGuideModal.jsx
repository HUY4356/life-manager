import { useEffect, useState } from 'react';
import { Apple, Monitor, Smartphone } from 'lucide-react';
import { Modal } from '../ui/Modal.jsx';
import { Button } from '../ui/Button.jsx';
import { usePWAInstall } from '../../hooks/usePWAInstall.js';

const TABS = [
  { id: 'android', label: 'Android (Chrome)', icon: Smartphone },
  { id: 'ios', label: 'iOS (Safari)', icon: Apple },
  { id: 'desktop', label: 'Máy tính (Chrome / Edge)', icon: Monitor },
];

const GUIDES = {
  android: {
    title: 'Cài trên Android bằng Chrome',
    note: 'Bạn cần mở Life Manager bằng Chrome (không phải trình duyệt trong ứng dụng Facebook/Zalo).',
    steps: [
      {
        art: 'chrome-menu',
        title: 'Mở menu của Chrome',
        desc: 'Bấm biểu tượng ba chấm ⋮ ở góc trên bên phải thanh địa chỉ.',
      },
      {
        art: 'install-tray',
        title: 'Chọn “Cài đặt ứng dụng”',
        desc: 'Chọn “Cài đặt ứng dụng” hoặc “Thêm vào Màn hình chính” trong menu.',
      },
      {
        art: 'home',
        title: 'Xác nhận và mở ứng dụng',
        desc: 'Bấm “Cài đặt”. Biểu tượng Life Manager sẽ xuất hiện trên màn hình chính.',
      },
    ],
    tip: 'Sau khi cài, ứng dụng chạy toàn màn hình và vẫn mở được khi mất mạng.',
  },
  ios: {
    title: 'Cài trên iPhone / iPad bằng Safari',
    note: 'Tính năng cài ứng dụng chỉ có trong Safari. Nếu đang dùng Chrome trên iOS, hãy mở lại bằng Safari.',
    steps: [
      {
        art: 'ios-share',
        title: 'Bấm nút Chia sẻ',
        desc: 'Bấm biểu tượng Chia sẻ (ô vuông có mũi tên đi lên) ở thanh dưới Safari.',
      },
      {
        art: 'ios-add',
        title: 'Chọn “Thêm vào MH chính”',
        desc: 'Kéo xuống trong bảng chia sẻ và chọn “Thêm vào Màn hình chính”.',
      },
      {
        art: 'home',
        title: 'Bấm “Thêm”',
        desc: 'Đặt tên nếu muốn rồi bấm “Thêm”. Biểu tượng ứng dụng sẽ nằm trên màn hình chính.',
      },
    ],
    tip: 'iOS không có hộp thoại cài đặt tự động — luôn cài qua nút Chia sẻ của Safari.',
  },
  desktop: {
    title: 'Cài trên máy tính bằng Chrome / Edge',
    note: 'Firefox và Safari trên macOS chưa hỗ trợ cài PWA; hãy dùng Chrome hoặc Microsoft Edge.',
    steps: [
      {
        art: 'desktop-install',
        title: 'Bấm biểu tượng cài đặt trên thanh địa chỉ',
        desc: 'Biểu tượng màn hình có mũi tên tải xuống nằm ở bên phải thanh địa chỉ.',
      },
      {
        art: 'desktop-prompt',
        title: 'Chọn “Cài đặt”',
        desc: 'Trong hộp thoại hiện ra, bấm “Cài đặt” (Install).',
      },
      {
        art: 'desktop-app',
        title: 'Mở từ menu ứng dụng',
        desc: 'Ứng dụng được thêm vào Start menu / Launchpad và mở như một cửa sổ riêng.',
      },
    ],
    tip: 'Bạn cũng có thể vào menu ⋮ của Chrome → “Lưu và chia sẻ” → “Cài đặt Life Manager”.',
  },
};

/** Icon minh họa dạng SVG nội tuyến, không phụ thuộc ảnh ngoài. */
function StepIllustration({ name }) {
  const common = {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.6,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
    className: 'w-6 h-6',
  };

  switch (name) {
    case 'chrome-menu':
      return (
        <svg {...common}>
          <circle cx="12" cy="5.5" r="1.4" fill="currentColor" stroke="none" />
          <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
          <circle cx="12" cy="18.5" r="1.4" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'install-tray':
      return (
        <svg {...common}>
          <path d="M12 3v10" />
          <path d="m8 9 4 4 4-4" />
          <path d="M5 16v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" />
        </svg>
      );
    case 'ios-share':
      return (
        <svg {...common}>
          <path d="M12 15V3" />
          <path d="m8 6 4-4 4 4" />
          <path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
        </svg>
      );
    case 'ios-add':
      return (
        <svg {...common}>
          <rect x="4" y="3" width="16" height="18" rx="2.5" />
          <path d="M12 7.5v9M7.5 12h9" />
        </svg>
      );
    case 'desktop-install':
      return (
        <svg {...common}>
          <rect x="3" y="4" width="18" height="13" rx="2" />
          <path d="M8 21h8M12 17v4" />
          <path d="M12 7.5v4" />
          <path d="m9.5 9.5 2.5 2.5 2.5-2.5" />
        </svg>
      );
    case 'desktop-prompt':
      return (
        <svg {...common}>
          <rect x="3" y="4" width="18" height="13" rx="2" />
          <rect x="6.5" y="8" width="11" height="5" rx="1.2" />
          <path d="M8 21h8" />
        </svg>
      );
    case 'desktop-app':
      return (
        <svg {...common}>
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="M3 9h18" />
          <path d="M7 12.5h4M7 15.5h7" />
        </svg>
      );
    case 'home':
    default:
      return (
        <svg {...common}>
          <path d="m12 3 8 7v10a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1V10Z" />
        </svg>
      );
  }
}

/**
 * Modal hướng dẫn cài đặt theo 3 nền tảng, tự mở đúng tab của thiết bị hiện tại.
 * Dùng chung trạng thái với usePWAInstall nên không cần truyền prop nền tảng.
 */
export function InstallGuideModal({ open, onClose, initialTab }) {
  const { isIOS, isAndroid } = usePWAInstall();
  const detected = isIOS ? 'ios' : isAndroid ? 'android' : 'desktop';
  const [tab, setTab] = useState(initialTab ?? detected);

  useEffect(() => {
    if (open) setTab(initialTab ?? detected);
  }, [open, initialTab, detected]);

  const guide = GUIDES[tab] ?? GUIDES.desktop;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Tải ứng dụng về thiết bị"
      subtitle="Cài Life Manager như một ứng dụng thật — mở nhanh, không cần trình duyệt"
      size="lg"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Đã hiểu
        </Button>
      }
    >
      <div className="space-y-4">
        <div
          role="tablist"
          aria-label="Chọn nền tảng"
          className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 rounded-xl bg-gray-100 dark:bg-slate-800 p-1"
        >
          {TABS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center justify-center gap-2 rounded-lg px-2 py-2 text-center text-xs sm:text-sm font-medium leading-tight transition-colors ${
                  active
                    ? 'bg-white text-primary-700 shadow-sm dark:bg-slate-900 dark:text-blue-300'
                    : 'text-gray-500 hover:text-gray-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div>
          <h4 className="font-semibold text-gray-900 dark:text-slate-100">{guide.title}</h4>
          {guide.note && (
            <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">{guide.note}</p>
          )}
        </div>

        <ol className="space-y-2.5">
          {guide.steps.map((step, index) => (
            <li
              key={step.title}
              className="flex items-start gap-3 rounded-xl border border-gray-200 dark:border-slate-800 p-3"
            >
              <div className="w-10 h-10 rounded-lg bg-primary-50 text-primary-600 dark:bg-primary-700/20 dark:text-blue-300 flex items-center justify-center shrink-0">
                <StepIllustration name={step.art} />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium text-gray-900 dark:text-slate-100">
                  <span className="mr-1.5 inline-flex w-5 h-5 items-center justify-center rounded-full bg-primary-600 text-[11px] text-white align-middle">
                    {index + 1}
                  </span>
                  {step.title}
                </p>
                <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">{step.desc}</p>
              </div>
            </li>
          ))}
        </ol>

        {guide.tip && (
          <p className="rounded-lg bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
            {guide.tip}
          </p>
        )}
      </div>
    </Modal>
  );
}
