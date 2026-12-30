import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { SharedValue } from 'react-native-reanimated';

import { useGlide } from './use-glide';

const PANEL_KEY = 'juggle.today-panel.v1';

/**
 * Whether Today shows beside the bubbles on a wide window, remembered on
 * this device. It is open until a saved choice says otherwise, so a slow,
 * missing or unreadable value never holds anything up.
 */
export function useTodayPanel(): {
  open: boolean;
  /** Still on its way in or out. */
  moving: boolean;
  /** How far it is open: 0 is out of sight, 1 is fully in. */
  slide: SharedValue<number>;
  setOpen(open: boolean): void;
} {
  const [open, setOpenState] = useState(true);
  const [moving, setMoving] = useState(false);
  const { value: slide, glideTo } = useGlide(1);
  // A choice made before the saved one arrives wins over it.
  const chosen = useRef(false);

  useEffect(() => {
    AsyncStorage.getItem(PANEL_KEY)
      .then((saved) => {
        if (chosen.current || saved !== 'closed') return;
        // Only a choice slides; this is just how it starts.
        slide.value = 0;
        setOpenState(false);
      })
      .catch(() => {});
  }, [slide]);

  // After the new state is drawn, so drawing it does not hold up the slide.
  useEffect(() => {
    if (chosen.current) glideTo(open ? 1 : 0, () => setMoving(false));
  }, [open, glideTo]);

  const setOpen = useCallback(
    (next: boolean) => {
      chosen.current = true;
      if (next !== open) {
        setOpenState(next);
        setMoving(true);
      }
      // Only a preference: if it cannot be saved, it still holds for now.
      AsyncStorage.setItem(PANEL_KEY, next ? 'open' : 'closed').catch(() => {});
    },
    [open],
  );

  return { open, moving, slide, setOpen };
}
