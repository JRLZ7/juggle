import { Easing } from 'react-native-reanimated';

/**
 * How things move, in one place so the whole app feels the same: a slow
 * start, quicker through the middle, and a slow landing.
 */
export const GLIDE = Easing.bezier(0.65, 0, 0.35, 1);

/**
 * Two moves that read as one, like a bubble gliding to the middle and then
 * growing: only the first starts slowly and only the last lands slowly, so
 * nothing stops where they meet.
 */
export const GLIDE_ON = Easing.bezier(0.6, 0, 0.7, 1);
export const GLIDE_FROM = Easing.bezier(0.25, 0.1, 0.3, 1);
/** The same curve, as a plain function to read its speed from. */
export const glideAt = Easing.bezierFn(0.65, 0, 0.35, 1);

export const DURATION = {
  /** Small things: a tab, a menu, a row making room. */
  short: 260,
  /** A bubble gliding to a new spot. */
  medium: 440,
  /** Opening a goal, which happens all day, so a little quicker. */
  toMiddle: 370,
  card: 480,
  /** Large surfaces: Today, turning the page. */
  long: 560,
} as const;

/** How firmly something already moving is brought to its target. */
const PULL = 10;

/**
 * For something that is already moving, as GLIDE would stop it first: goes
 * on at its present speed and lands softly, without passing its target.
 * `speed` is in whole trips per duration, below 0 when moving away.
 */
export function carryOn(speed: number): (t: number) => number {
  'worklet';
  const pull = Math.max(PULL, speed);
  return (t) => {
    'worklet';
    return 1 - (1 + (pull - speed) * t) * Math.exp(-pull * t);
  };
}
