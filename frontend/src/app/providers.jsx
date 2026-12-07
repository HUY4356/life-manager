import { createContext, useContext, useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { authStore } from '../store/useAuthStore.js';
import { themeStore } from '../store/useThemeStore.js';
import { authApi } from '../api/auth.js';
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
            staleTime: 1000 * 60 * 1,
            gcTime: 1000 * 60 * 10,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  useEffect(() => {
    const unsub = authStore.subscribe(() => {
      if (queryClient) {
        queryClient.invalidateQueries({ predicate: () => true });
      }
    });
    return unsub;
  }, [queryClient]);

  useEffect(() => {
    if (!authStore.accessToken) return undefined;

    let active = true;
    authApi.me()
      .then((user) => {
        if (active) authStore.user = user;
      })
      .catch(() => {
        if (active) authStore.clear();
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
