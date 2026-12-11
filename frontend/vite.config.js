import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // Tự cập nhật service worker khi có bản mới, không cần người dùng bấm "Cập nhật".
      registerType: 'autoUpdate',
      // Plugin tự chèn script đăng ký /sw.js vào bản build (dev không đăng ký).
      injectRegister: 'auto',
      manifest: {
        name: 'Life Manager',
        short_name: 'LifeManager',
        description: 'Quản lý tài chính cá nhân và thời biểu',
        lang: 'vi',
        theme_color: '#0095FF',
        background_color: '#ffffff',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        scope: '/',
        icons: [
          {
            src: '/icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // Cache app shell và asset tĩnh để mở ứng dụng khi offline.
        globPatterns: ['**/*.{js,css,html,png,svg,ico,webmanifest}'],
        cleanupOutdatedCaches: true,
        navigateFallback: '/index.html',
        // Không trả index.html cho request API.
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            // Toàn bộ API đi thẳng ra mạng. Dữ liệu offline do IndexedDB trong app
            // (lib/offlineDb.js) quản lý; service worker không được cache/giả lập API,
            // đặc biệt là /sync/push, /sync/pull và mọi URL từ VITE_API_BASE_URL.
            urlPattern: ({ url }) =>
              url.pathname.startsWith('/api/') ||
              url.pathname.startsWith('/sync/') ||
              url.origin !== self.location.origin,
            handler: 'NetworkOnly',
            method: 'GET',
          },
          {
            urlPattern: ({ url }) =>
              url.pathname.startsWith('/api/') ||
              url.pathname.startsWith('/sync/') ||
              url.origin !== self.location.origin,
            handler: 'NetworkOnly',
            method: 'POST',
          },
          {
            urlPattern: ({ url }) =>
              url.pathname.startsWith('/api/') ||
              url.pathname.startsWith('/sync/') ||
              url.origin !== self.location.origin,
            handler: 'NetworkOnly',
            method: 'PUT',
          },
          {
            urlPattern: ({ url }) =>
              url.pathname.startsWith('/api/') ||
              url.pathname.startsWith('/sync/') ||
              url.origin !== self.location.origin,
            handler: 'NetworkOnly',
            method: 'PATCH',
          },
          {
            urlPattern: ({ url }) =>
              url.pathname.startsWith('/api/') ||
              url.pathname.startsWith('/sync/') ||
              url.origin !== self.location.origin,
            handler: 'NetworkOnly',
            method: 'DELETE',
          },
        ],
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
});
