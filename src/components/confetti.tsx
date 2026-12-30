import { type ComponentRef, useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { TintName } from '@/goals/goals';
import { mixColors, type Tint, useTheme } from '@/theme/tokens';

const CONFETTI_MS = 850;
const PIECES = 18;
/** Share of the time spent flying out; the rest is falling. */
const FLY_SHARE = 0.45;
const NEAREST = 38;
const FARTHEST = 62;
const FALL = 22;

interface Burst {
  id: number;
  /** Where it starts, in the window. */
  x: number;
  y: number;
  tint: TintName;
}

type Source = ComponentRef<typeof View> | null;

let lastId = 0;
let show: ((burst: Burst) => void) | null = null;

/** A small burst from the middle of a check, in shades of the goal's color. */
export function confettiFrom(source: Source, tint: TintName) {
  // Tests have no positions.
  const box = source?.getBoundingClientRect?.();
  if (!box?.width) return;
  lastId += 1;
  show?.({
    id: lastId,
    x: box.x + box.width / 2,
    y: box.y + box.height / 2,
    tint,
  });
}

/**
 * The same, for a key rather than a press: the check may be scrolled away,
 * on the other page or under something, and then nothing bursts.
 */
export function confettiIfSeen(source: Source, tint: TintName) {
  if (Platform.OS !== 'web' || !source) return;
  const box = source.getBoundingClientRect();
  const top = document.elementFromPoint(
    box.x + box.width / 2,
    box.y + box.height / 2,
  );
  if ((source as unknown as Element).contains(top)) confettiFrom(source, tint);
}

/**
 * Draws the bursts above everything, so no card or list cuts them off and
 * they stay put when the step they came from moves on.
 */
export function Confetti() {
  const reducedMotion = useReducedMotion();
  const [bursts, setBursts] = useState<Burst[]>([]);
  useEffect(() => {
    if (reducedMotion) return;
    show = (burst) => setBursts((list) => [...list, burst]);
    return () => {
      show = null;
    };
  }, [reducedMotion]);
  const remove = (id: number) =>
    setBursts((list) => list.filter((burst) => burst.id !== id));
  return (
    <View aria-hidden pointerEvents="none" style={styles.layer}>
      {bursts.map((burst) => (
        <ConfettiBurst key={burst.id} burst={burst} onDone={remove} />
      ))}
    </View>
  );
}

/** Shades that show on both a plain background and the goal's own fill. */
function shades({ line, text, fill }: Tint): string[] {
  return [line, text, mixColors(line, fill, 0.4), mixColors(line, text, 0.5)];
}

interface PieceLook {
  angle: number;
  distance: number;
  /** Degrees turned by the end. */
  turn: number;
  width: number;
  height: number;
  round: boolean;
  color: number;
}

/** Spread evenly, then nudged, so every burst is a little different. */
function newPieces(): PieceLook[] {
  return Array.from({ length: PIECES }, (_, i) => {
    const round = i % 6 === 0;
    return {
      angle: ((i + Math.random() * 0.8) / PIECES) * Math.PI * 2,
      distance: NEAREST + Math.random() * (FARTHEST - NEAREST),
      turn: (i % 2 ? 1 : -1) * (160 + Math.random() * 260),
      width: 5,
      height: round || i % 3 === 1 ? 5 : 8,
      round,
      color: i,
    };
  });
}

function ConfettiBurst({
  burst,
  onDone,
}: {
  burst: Burst;
  onDone(id: number): void;
}) {
  const theme = useTheme();
  const colors = shades(theme.tints[burst.tint]);
  const [pieces] = useState(newPieces);
  // 0 to 1 over the whole burst, shared by every piece.
  const time = useSharedValue(0);
  // How far out the pieces are, 0 to 1: fast at first, then slowing down.
  const flown = useDerivedValue(() =>
    Easing.bezierFn(0.1, 0.7, 0.4, 1)(Math.min(1, time.value / FLY_SHARE)),
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: plays once
  useEffect(() => {
    time.value = withTiming(
      1,
      { duration: CONFETTI_MS, easing: Easing.linear },
      () => {
        'worklet';
        scheduleOnRN(onDone, burst.id);
      },
    );
  }, []);
  return (
    <View
      testID="confetti"
      style={[styles.burst, { left: burst.x, top: burst.y }]}
    >
      {pieces.map((piece) => (
        <Piece
          key={piece.color}
          look={piece}
          color={colors[piece.color % colors.length] ?? theme.textPrimary}
          time={time}
          flown={flown}
        />
      ))}
    </View>
  );
}

function Piece({
  look,
  color,
  time,
  flown,
}: {
  look: PieceLook;
  color: string;
  time: SharedValue<number>;
  flown: SharedValue<number>;
}) {
  const { angle, distance, turn, width, height, round } = look;
  const style = useAnimatedStyle(() => {
    const falling = Math.max(0, (time.value - FLY_SHARE) / (1 - FLY_SHARE));
    const out = distance * flown.value;
    return {
      opacity: 1 - falling * falling,
      transform: [
        { translateX: Math.cos(angle) * out },
        { translateY: Math.sin(angle) * out + FALL * falling * falling },
        { rotate: `${turn * time.value}deg` },
      ],
    };
  }, [angle, distance, turn]);
  return (
    <Animated.View
      style={[
        styles.piece,
        {
          width,
          height,
          left: -width / 2,
          top: -height / 2,
          borderRadius: round ? width / 2 : 1,
          backgroundColor: color,
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  layer: {
    ...StyleSheet.absoluteFill,
    // Pieces past the window's edge must not make the page scroll.
    overflow: 'hidden',
  },
  burst: {
    position: 'absolute',
  },
  piece: {
    position: 'absolute',
  },
});
