import { useEffect, useState } from 'react';
import { useTheme } from '../store/useThemeStore.js';

// Màu dự phòng khi chưa có ảnh bìa (trùng màu đầu gradient của hero mobile).
const LIGHT_NO_COVER = '#0084FF';
const DARK_NO_COVER = '#0369A1';
// Khi có ảnh bìa nhưng không đọc được pixel (CORS/canvas), dùng tông tối
// gần với lớp phủ bg-slate-950/55 để thanh trạng thái không bị lạc tông.
const COVER_FALLBACK_LIGHT = '#1E293B';
const COVER_FALLBACK_DARK = '#0B1220';

function channelsToHex(r, g, b) {
  return `#${[r, g, b]
    .map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0'))
    .join('')}`;
}

/**
 * Lấy màu trung bình dải trên của ảnh bìa rồi trộn lớp phủ tối
 * (bg-slate-950/55) giống như hero đang hiển thị.
 */
export function sampleCoverTopColor(src) {
  return new Promise((resolve, reject) => {
    if (!src) {
      reject(new Error('missing src'));
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      try {
        const width = 32;
        const height = Math.max(8, Math.round((img.naturalHeight / img.naturalWidth) * width));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) throw new Error('canvas unavailable');
        ctx.drawImage(img, 0, 0, width, height);
        const band = Math.max(1, Math.round(height * 0.18));
        const { data } = ctx.getImageData(0, 0, width, band);
        let r = 0;
        let g = 0;
        let b = 0;
        let count = 0;
        for (let i = 0; i < data.length; i += 4) {
          r += data[i];
          g += data[i + 1];
          b += data[i + 2];
          count += 1;
        }
        if (!count) throw new Error('empty image data');
        r /= count;
        g /= count;
        b /= count;
        // rgba(2, 6, 23, 0.55) phủ lên ảnh
        resolve(channelsToHex(r * 0.45 + 2 * 0.55, g * 0.45 + 6 * 0.55, b * 0.45 + 23 * 0.55));
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error('image load failed'));
    img.src = src;
  });
}

/**
 * Màu thanh trạng thái theo ảnh bìa của Dashboard.
 * - Cập nhật meta theme-color (Android/Chrome, iOS cũ).
 * - Trả về màu cho dải tint cố định (iOS 26+ lấy màu từ phần tử fixed ở mép trên).
 */
export function useStatusBarColor(coverImageSrc) {
  const { isDark } = useTheme();
  const fallback = coverImageSrc
    ? isDark
      ? COVER_FALLBACK_DARK
      : COVER_FALLBACK_LIGHT
    : isDark
      ? DARK_NO_COVER
      : LIGHT_NO_COVER;
  const [color, setColor] = useState(fallback);

  useEffect(() => {
    let cancelled = false;
    setColor(fallback);
    if (!coverImageSrc) return undefined;
    sampleCoverTopColor(coverImageSrc)
      .then((sampled) => {
        if (!cancelled) setColor(sampled);
      })
      .catch(() => {
        // Giữ màu dự phòng nếu ảnh khác origin không cho đọc pixel.
      });
    return () => {
      cancelled = true;
    };
  }, [coverImageSrc, fallback]);

  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', color);
    return () => {
      const dark = document.documentElement.classList.contains('dark');
      if (meta) meta.setAttribute('content', dark ? '#0F172A' : '#0095FF');
    };
  }, [color]);

  return color;
}
