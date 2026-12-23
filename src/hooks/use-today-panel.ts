import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';

const PANEL_KEY = 'juggle.today-panel.v1';

/**
 * Whether Today shows beside the bubbles on a wide window, remembered on
 * this device. It is open until a saved choice says otherwise, so a slow,
 * missing or unreadable value never holds anything up.
 */
export function useTodayPanel(): {
  open: boolean;
  setOpen(open: boolean): void;
} {
  const [open, setOpenState] = useState(true);
  // A choice made before the saved one arrives wins over it.
  const chosen = useRef(false);

  useEffect(() => {
    AsyncStorage.getItem(PANEL_KEY)
      .then((saved) => {
        if (!chosen.current && saved === 'closed') setOpenState(false);
      })
      .catch(() => {});
  }, []);

  const setOpen = useCallback((next: boolean) => {
    chosen.current = true;
    setOpenState(next);
    // Only a preference: if it cannot be saved, it still holds for now.
    AsyncStorage.setItem(PANEL_KEY, next ? 'open' : 'closed').catch(() => {});
  }, []);

  return { open, setOpen };
}
