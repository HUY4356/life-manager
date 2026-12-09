import { useCallback, useEffect, useSyncExternalStore } from 'react';

/**
 * Quản lý trạng thái cài đặt PWA.
 *
 * - Bắt `beforeinstallprompt` (Chrome/Edge trên Windows, macOS, Android) và giữ lại
 *   sự kiện để hiển thị hộp thoại cài đặt gốc khi người dùng bấm nút.
 * - Nhận diện nền tảng và chế độ standalone để ẩn nút khi ứng dụng đã được cài.
 * - Trạng thái được giữ ở phạm vi module để nhiều component dùng chung và không bỏ lỡ
 *   sự kiện trước khi component được mount.
 */

const IOS_BANNER_KEY = 'lm_ios_install_banner_until';
const IOS_BANNER_HIDE_MS = 3 * 24 * 60 * 60 * 1000;

const listeners = new Set();
let initialized = false;
let deferredPrompt = null;
let appInstalled = false;

function hasWindow() {
  return typeof window !== 'undefined' && typeof navigator !== 'undefined';
}

function readStandalone() {
  if (!hasWindow()) return false;
  try {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches ||
      window.matchMedia('(display-mode: minimal-ui)').matches ||
      navigator.standalone === true
    );
  } catch {
    return false;
  }
}

function readPlatform() {
  if (!hasWindow()) {
    return { isIOS: false, isAndroid: false, isDesktop: true, isIOSSafari: false };
  }
  const ua = navigator.userAgent || '';
  const isIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isSafari =
    /Safari\//.test(ua) && !/(Chrome|Chromium|CriOS|EdgiOS|FxiOS|OPiOS|Android)/i.test(ua);

  return {
    isIOS,
    isAndroid,
    isDesktop: !isIOS && !isAndroid,
    isIOSSafari: isIOS && isSafari,
  };
}

const platform = readPlatform();

function createSnapshot() {
  return {
    canInstall: Boolean(deferredPrompt),
    isStandalone: appInstalled || readStandalone(),
    ...platform,
  };
}

let snapshot = createSnapshot();

function emit() {
  snapshot = createSnapshot();
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // Một listener lỗi không được làm hỏng các listener khác.
    }
  }
}

function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function getSnapshot() {
  return snapshot;
}

/** Gọi một lần khi ứng dụng khởi động để không bỏ lỡ `beforeinstallprompt`. */
export function initPWAInstall() {
  if (initialized || !hasWindow()) return;
  initialized = true;

  window.addEventListener('beforeinstallprompt', (event) => {
    // Ngăn Chrome tự hiện mini-infobar; ta chủ động mời cài bằng UI của ứng dụng.
    event.preventDefault();
    deferredPrompt = event;
    emit();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    appInstalled = true;
    emit();
  });

  try {
    const mql = window.matchMedia('(display-mode: standalone)');
    const onChange = () => emit();
    if (mql.addEventListener) mql.addEventListener('change', onChange);
    else if (mql.addListener) mql.addListener(onChange);
  } catch {
    // Trình duyệt cũ không hỗ trợ matchMedia change event.
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') emit();
  });

  emit();
}

/** Số millisecond còn lại trước khi banner iOS được phép hiện lại. */
export function iosBannerHiddenUntil() {
  if (!hasWindow()) return 0;
  try {
    const value = Number(window.localStorage.getItem(IOS_BANNER_KEY));
    return Number.isFinite(value) && value > Date.now() ? value : 0;
  } catch {
    return 0;
  }
}

export function dismissIOSBanner() {
  if (!hasWindow()) return;
  try {
    window.localStorage.setItem(IOS_BANNER_KEY, String(Date.now() + IOS_BANNER_HIDE_MS));
  } catch {
    // Chế độ riêng tư / chặn localStorage: vẫn ẩn trong phiên hiện tại.
  }
}

export function usePWAInstall() {
  useEffect(() => {
    initPWAInstall();
  }, []);

  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  const triggerInstall = useCallback(async () => {
    const prompt = deferredPrompt;
    if (!prompt) return 'unavailable';

    // Mỗi prompt chỉ dùng được một lần.
    deferredPrompt = null;
    emit();

    try {
      prompt.prompt();
      const choice = await prompt.userChoice;
      return choice?.outcome ?? 'dismissed';
    } catch {
      return 'error';
    }
  }, []);

  return { ...state, triggerInstall };
}
