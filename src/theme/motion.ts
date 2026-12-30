import { Easing } from 'react-native-reanimated';

/**
 * How things move, in one place so the whole app feels the same: a slow
 * start, quicker through the middle, and a slow landing.
 */
export const GLIDE = Easing.bezier(0.65, 0, 0.35, 1);

export const DURATION = {
  /** Small things: a tab, a menu, a row making room. */
  short: 260,
  /** A bubble gliding to a new spot. */
  medium: 440,
  /** Large surfaces: a goal's card, Today, turning the page. */
  long: 560,
} as const;
