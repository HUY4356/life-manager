/**
 * URL gốc của API.
 *
 * Mặc định "/api" để Vite dev proxy và Nginx production chuyển tiếp sang backend.
 * Tách riêng file này để cả client.js và sync.js dùng chung mà không import vòng.
 */
export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '/api').replace(/\/+$/, '');
