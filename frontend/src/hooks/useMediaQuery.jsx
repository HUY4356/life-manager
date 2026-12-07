import { useState, useEffect } from 'react';

/** Hook kiểm tra media query, ví dụ useMediaQuery('(min-width: 768px)') */
export function useMediaQuery(query) {
  const [matches, setMatches] = useState(false);

  useEffect(() => {
    const mql = window.matchMedia(query);
    setMatches(mql.matches);
    const handler = (e) => setMatches(e.matches);
    mql.addEventListener('change', handler);
    return () => mql.removeEventListener('change', handler);
  }, [query]);

  return matches;
}

/** Dành cho layout: true khi màn hình đủ rộng để hiển thị sidebar */
export function useIsDesktop() {
  return useMediaQuery('(min-width: 768px)');
}