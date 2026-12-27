import { useEffect } from 'react';
import { useAppContext } from '../app/AppContext';

/**
 * Subscribes a view/list to live SSE updates (via realtimeTick), window focus,
 * document visibilitychange, and a 30-second polling fallback.
 */
export function useLiveResource(refetch: () => void | Promise<void>, deps: ReadonlyArray<unknown> = []): void {
  const { realtimeTick, isAuthenticated } = useAppContext();

  useEffect(() => {
    void refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [realtimeTick, isAuthenticated, ...deps]);

  useEffect(() => {
    const onFocus = () => {
      void refetch();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void refetch();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    const timer = setInterval(() => {
      void refetch();
    }, 30_000);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
