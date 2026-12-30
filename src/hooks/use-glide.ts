import { useCallback, useRef } from 'react';
import {
  type SharedValue,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { carryOn, DURATION, glideAt } from '@/theme/motion';

/**
 * A value for a large surface that glides between places. Sent elsewhere on
 * the way, it turns around from where it is, at the speed it has.
 */
export function useGlide(start: number): {
  value: SharedValue<number>;
  /** `onRest` runs on arrival, unless it was sent elsewhere first. */
  glideTo(target: number, onRest?: () => void): void;
} {
  const reducedMotion = useReducedMotion();
  const value = useSharedValue(start);
  const last = useRef({ at: 0, distance: 0, curve: glideAt });

  const glideTo = useCallback(
    (target: number, onRest?: () => void) => {
      const distance = target - value.value;
      if (reducedMotion || distance === 0) {
        value.value = target;
        onRest?.();
        return;
      }
      const before = last.current;
      const t = (Date.now() - before.at) / DURATION.long;
      const step = 0.01;
      const speed =
        t < 1
          ? ((before.curve(t + step) - before.curve(t)) / step) *
            before.distance
          : 0;
      const curve = speed === 0 ? glideAt : carryOn(speed / distance);
      last.current = { at: Date.now(), distance, curve };
      value.value = withTiming(
        target,
        { duration: DURATION.long, easing: curve },
        (arrived) => {
          'worklet';
          if (arrived && onRest) scheduleOnRN(onRest);
        },
      );
    },
    [value, reducedMotion],
  );

  return { value, glideTo };
}
