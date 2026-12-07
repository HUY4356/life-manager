import { createContext, useContext, useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { authStore } from '../store/useAuthStore.js';
import { authApi } from '../api/auth.js';

const QueryContext = createContext(null);

export function Providers({ children }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 1000 * 60 * 1, // 1 phút
            gcTime: 1000 * 60 * 10, // 10 phút
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  // Lắng nghe thay đổi auth để tự refetch dữ liệu cần thiết
  useEffect(() => {
    const unsub = authStore.subscribe(() => {
      // Khi đăng xuất hoặc đăng nhập xong, invalidate các query liên quan
      if (queryClient) {
        queryClient.invalidateQueries({ predicate: () => true });
      }
    });
    return unsub;
  }, [queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <QueryContext.Provider value={queryClient}>{children}</QueryContext.Provider>
    </QueryClientProvider>
  );
}

export function useQueryClient() {
  const client = useContext(QueryContext);
  if (!client) throw new Error('useQueryClient phải dùng bên trong Providers');
  return client;
}