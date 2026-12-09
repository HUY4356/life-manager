import { createContext, useContext, useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { authStore } from '../store/useAuthStore.js';
import { themeStore } from '../store/useThemeStore.js';
import { authApi } from '../api/auth.js';
import { getSyncState, initSync, subscribeSync, syncNow } from '../api/sync.js';
import { ToastProvider } from '../components/ui/Toast.jsx';

const QueryContext = createContext(null);

export function applyTheme(theme = 'system') {
  themeStore.setTheme(theme, { persistRemote: false });
}

export function Providers({ children }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            
            networkMode: 'always',
            staleTime: 1000 * 60 * 1,
            gcTime: 1000 * 60 * 10,
            refetchOnWindowFocus: false,
          },
          mutations: {
            // Thao tác ghi khi offline cần chạy mutationFn để client.js đưa vào
            
            networkMode: 'always',
          },
        },
      }),
  );

  useEffect(() => {
    const unsub = authStore.subscribe(() => {
      if (queryClient) {
        queryClient.invalidateQueries({ predicate: () => true });
      }
      // Đăng nhập/token mới: đẩy hàng đợi còn sót rồi kiểm tra dữ liệu mới.
      if (authStore.accessToken) syncNow().catch(() => undefined);
    });
    return unsub;
  }, [queryClient]);

  // Khởi động đồng bộ offline và refetch khi hàng đợi vừa được đẩy lên server.
  useEffect(() => {
    initSync();
    let lastChangedAt = getSyncState().lastChangedAt ?? 0;
    const unsub = subscribeSync(() => {
      const state = getSyncState();
      if ((state.lastChangedAt ?? 0) !== lastChangedAt) {
        lastChangedAt = state.lastChangedAt ?? 0;
        queryClient.invalidateQueries({ predicate: () => true });
      }
    });
    return unsub;
  }, [queryClient]);

  // Có mạng trở lại: refetch để thấy dữ liệu mới từ thiết bị khác.
  useEffect(() => {
    const onOnline = () => queryClient.invalidateQueries({ predicate: () => true });
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [queryClient]);

  useEffect(() => {
    if (!authStore.accessToken) return undefined;

    let active = true;
    authApi.me()
      .then((user) => {
        if (active) authStore.user = user;
      })
      .catch((err) => {
        // Chỉ xóa phiên khi token thực sự bị từ chối. Khi offline, lỗi mạng
        // không được đăng xuất người dùng khỏi ứng dụng.
        if (active && err?.status === 401) authStore.clear();
      });

    authApi.getSettings()
      .then((settings) => {
        if (active && settings?.theme) {
          themeStore.setTheme(settings.theme, { persistRemote: false });
        }
      })
      .catch(() => {
        // Bỏ qua nếu chưa có cài đặt
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <QueryContext.Provider value={queryClient}>
        <ToastProvider>{children}</ToastProvider>
      </QueryContext.Provider>
    </QueryClientProvider>
  );
}

export function useQueryClient() {
  const client = useContext(QueryContext);
  if (!client) throw new Error('useQueryClient phải dùng bên trong Providers');
  return client;
}
