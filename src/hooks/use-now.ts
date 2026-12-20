import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** How often the coarse clock ticks while the app is open. */
export const CLOCK_TICK_MS = 60_000;

/**
 * The current time, refreshed every minute and whenever the app returns to
 * the foreground, so deadlines that pass while the app is open update labels
 * and rank. Coarse on purpose: nothing on screen needs seconds.
 */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const refresh = () => setNow(new Date());
    const timer = setInterval(refresh, CLOCK_TICK_MS);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, []);
  return now;
}
