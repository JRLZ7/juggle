import Feather from '@expo/vector-icons/Feather';
import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { fisheyePull, fisheyeScale } from '@/bubbles/watch';
import type { Goal } from '@/goals/goals';
import { ON_BOLD, useTheme } from '@/theme/tokens';

import { menuTriggerProps, type PressLike } from './goal-menu';

const FADE_MS = 350;
/** How long a bubble takes to glide to a new spot in the layout. */
const MOVE_MS = 520;
const FADED_OPACITY = 0.08;

const FONT_SIZE = 13;
const MIN_FONT_SIZE = 11;
const MAX_FONT_SIZE = 17;
/** Bubbles at least this wide (before field scaling) use the full font size. */
const FULL_FONT_DIAMETER = 80;
/** Share of the diameter the label may use, so short words stay whole. */
const TEXT_WIDTH_RATIO = 0.84;
/** Unshrunk diameter of an overdue bubble (before field scaling). */
const OVERDUE_DIAMETER = 128;

/** How far other bubbles move away from an opened one. */
const FOCUS_PUSH = 60;
const FOCUS_SCALE = 0.92;
const FOCUS_OPACITY = 0.25;
/** Space between a bubble and the ring around it. */
const RING_GAP = 3;
/** The check on a selected bubble. */
const BADGE = 26;
/** A touch browser can report one hold twice (long press, context menu). */
const HOLD_ECHO_MS = 700;

/** The burst when a deadline passes. */
const BURST_MS = 700;
const APPEAR_MS = 420;
const PARTICLES = 10;

/** Label size for a bubble of this diameter in a field of this scale. */
export function bubbleFontSize(diameter: number, textScale = 1): number {
  const shrink = Math.min(1, diameter / (FULL_FONT_DIAMETER * textScale));
  return Math.max(
    MIN_FONT_SIZE,
    Math.min(MAX_FONT_SIZE, FONT_SIZE * textScale * shrink),
  );
}

export interface Viewport {
  halfWidth: number;
  halfHeight: number;
}

export function Bubble({
  goal,
  x,
  y,
  diameter,
  pitch,
  viewport,
  offsetX,
  offsetY,
  matches,
  overdue,
  bursting = false,
  burstDelay = 0,
  textScale = 1,
  focus,
  focusCenter,
  selecting = false,
  selected = false,
  onSelect,
  onToggle,
  onOpenMenu,
}: {
  goal: Goal;
  /** Grid position, as an offset from the grid center. */
  x: number;
  y: number;
  diameter: number;
  /** Distance between neighbouring grid cells. */
  pitch: number;
  viewport: Viewport;
  /** How far the field is panned. */
  offsetX: SharedValue<number>;
  offsetY: SharedValue<number>;
  matches: boolean;
  overdue: boolean;
  /** Plays the missed-deadline burst; the bubble reappears when it ends. */
  bursting?: boolean;
  burstDelay?: number;
  /** The field's bubble scale; the label grows along with it. */
  textScale?: number;
  /** 0 to 1 while a goal's details card opens; 1 is fully open. */
  focus?: SharedValue<number>;
  /** Grid position of the opened bubble, or null if none. */
  focusCenter?: { x: number; y: number; id: string } | null;
  /** While choosing several goals, any press toggles this one. */
  selecting?: boolean;
  selected?: boolean;
  onSelect(id: string): void;
  onToggle?(id: string): void;
  onOpenMenu(id: string): void;
}) {
  const theme = useTheme();
  const tint = theme.tints[goal.tint];
  const reducedMotion = useReducedMotion();
  const fontSize = bubbleFontSize(diameter, textScale);
  // Three full-width lines plus a caption only clear the circle's curve at
  // full size; a shrunk bubble with a caption gets two lines.
  const caption = overdue ? 'Overdue' : goal.pinned ? 'Focus' : null;
  const shrunk = diameter < OVERDUE_DIAMETER * textScale - 0.5;
  const labelLines = caption && shrunk ? 2 : 3;
  const opacity = useSharedValue(matches ? 1 : FADED_OPACITY);
  // The grid position glides when the layout changes; a new bubble starts in
  // place.
  const gridX = useSharedValue(x);
  const gridY = useSharedValue(y);
  // 0 to 1 through the burst; `appear` brings the bubble back after it.
  const burst = useSharedValue(0);
  const appear = useSharedValue(1);
  const burstSeen = useRef(false);

  useEffect(() => {
    if (reducedMotion) {
      cancelAnimation(gridX);
      cancelAnimation(gridY);
      gridX.value = x;
      gridY.value = y;
      return;
    }
    const move = { duration: MOVE_MS, easing: Easing.inOut(Easing.cubic) };
    gridX.value = withTiming(x, move);
    gridY.value = withTiming(y, move);
  }, [gridX, gridY, x, y, reducedMotion]);

  useEffect(() => {
    const target = matches ? 1 : FADED_OPACITY;
    opacity.value = reducedMotion
      ? target
      : withTiming(target, {
          duration: FADE_MS,
          easing: Easing.out(Easing.quad),
        });
  }, [matches, opacity, reducedMotion]);

  useEffect(() => {
    if (bursting) {
      burstSeen.current = true;
      burst.value = 0;
      burst.value = withDelay(
        burstDelay,
        withTiming(1, {
          duration: reducedMotion ? FADE_MS : BURST_MS,
          easing: Easing.out(Easing.cubic),
        }),
      );
      return;
    }
    if (!burstSeen.current) return;
    // Back in its new spot after the reshuffle.
    burstSeen.current = false;
    burst.value = 0;
    appear.value = 0;
    appear.value = withTiming(1, {
      duration: reducedMotion ? FADE_MS : APPEAR_MS,
      easing: reducedMotion ? Easing.linear : Easing.out(Easing.back(1.4)),
    });
  }, [bursting, burstDelay, burst, appear, reducedMotion]);

  const radius = diameter / 2;
  const isFocused = focusCenter?.id === goal.id;
  const focusX = focusCenter?.x ?? 0;
  const focusY = focusCenter?.y ?? 0;
  const hasFocus = focusCenter != null;
  const { halfWidth, halfHeight } = viewport;
  const calm = reducedMotion;

  const animatedStyle = useAnimatedStyle(() => {
    const sx = gridX.value + offsetX.value;
    const sy = gridY.value + offsetY.value;
    const scale = fisheyeScale(sx, sy, halfWidth, halfHeight);
    const pull = fisheyePull(scale, pitch);
    const length = Math.hypot(sx, sy);
    let px = sx;
    let py = sy;
    if (length > 0.001) {
      const toward = Math.min(pull, length);
      px -= (sx / length) * toward;
      py -= (sy / length) * toward;
    }
    // Bubbles move straight away from the opened one.
    const f = hasFocus ? (focus?.value ?? 0) : 0;
    if (hasFocus && !isFocused) {
      const dx = gridX.value - focusX;
      const dy = gridY.value - focusY;
      const away = Math.hypot(dx, dy) || 1;
      px += (dx / away) * FOCUS_PUSH * f;
      py += (dy / away) * FOCUS_PUSH * f;
    }
    const b = burst.value;
    const popped = calm ? 1 : 1 + 0.28 * b;
    const back = calm ? 1 : 0.6 + 0.4 * appear.value;
    return {
      opacity: isFocused
        ? 0
        : opacity.value *
          (1 - (1 - FOCUS_OPACITY) * f) *
          (1 - b) *
          appear.value,
      transform: [
        { translateX: halfWidth + px - radius },
        { translateY: halfHeight + py - radius },
        { scale: scale * (1 - (1 - FOCUS_SCALE) * f) * popped * back },
      ],
    };
  }, [
    radius,
    pitch,
    halfWidth,
    halfHeight,
    isFocused,
    hasFocus,
    focusX,
    focusY,
    calm,
  ]);

  // The ring and particles of the burst follow the bubble but are not faded
  // with it.
  const burstFrameStyle = useAnimatedStyle(() => {
    const sx = gridX.value + offsetX.value;
    const sy = gridY.value + offsetY.value;
    const scale = fisheyeScale(sx, sy, halfWidth, halfHeight);
    const pull = fisheyePull(scale, pitch);
    const length = Math.hypot(sx, sy);
    const toward = length > 0.001 ? Math.min(pull, length) / length : 0;
    return {
      opacity: burst.value > 0 && burst.value < 1 ? 1 : 0,
      transform: [
        { translateX: halfWidth + sx * (1 - toward) - radius },
        { translateY: halfHeight + sy * (1 - toward) - radius },
        { scale: Math.max(scale, 0.6) },
      ],
    };
  }, [radius, pitch, halfWidth, halfHeight]);
  const ringStyle = useAnimatedStyle(() => ({
    opacity: 0.7 * (1 - burst.value),
    transform: [{ scale: 1 + 0.9 * burst.value }],
  }));

  const lastHold = useRef(0);
  const press = (event?: PressLike) => {
    if (selecting || event?.nativeEvent?.shiftKey) onToggle?.(goal.id);
    else onSelect(goal.id);
  };
  const hold = () => {
    if (!selecting) {
      onOpenMenu(goal.id);
      return;
    }
    if (!matches || Date.now() - lastHold.current < HOLD_ECHO_MS) return;
    lastHold.current = Date.now();
    onToggle?.(goal.id);
  };
  const ring = selected ? 3 : goal.pinned && !selecting ? 2 : 0;
  // On the circle's edge, up and to the right.
  const badgeAt = radius * Math.SQRT1_2;

  return (
    <>
      {bursting && !reducedMotion ? (
        <Animated.View
          testID={`burst-${goal.id}`}
          pointerEvents="none"
          style={[
            styles.root,
            { width: diameter, height: diameter },
            burstFrameStyle,
          ]}
        >
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              {
                borderRadius: radius,
                borderWidth: 3,
                borderColor: tint.bold,
              },
              ringStyle,
            ]}
          />
          {Array.from({ length: PARTICLES }, (_, i) => (
            <Particle
              // biome-ignore lint/suspicious/noArrayIndexKey: fixed set
              key={i}
              index={i}
              radius={radius}
              color={tint.bold}
              burst={burst}
            />
          ))}
        </Animated.View>
      ) : null}
      <Animated.View
        style={[
          styles.root,
          { width: diameter, height: diameter },
          animatedStyle,
        ]}
      >
        <Pressable
          testID={`bubble-${goal.id}`}
          accessibilityRole="button"
          accessibilityLabel={goal.text}
          accessibilityState={{ disabled: !matches, selected }}
          // Faded bubbles stay pressable so their menu still opens; only
          // opening is off.
          {...menuTriggerProps(hold, matches ? press : undefined)}
          style={({ pressed }) => [
            styles.circle,
            {
              borderRadius: diameter / 2,
              backgroundColor: tint.bold,
              transform: [{ scale: pressed ? 0.97 : 1 }],
            },
            ring > 0
              ? {
                  boxShadow: `0 0 0 ${RING_GAP}px ${theme.background}, 0 0 0 ${RING_GAP + ring}px ${tint.bold}`,
                }
              : null,
          ]}
        >
          <Text
            numberOfLines={labelLines}
            style={[
              styles.label,
              {
                color: ON_BOLD,
                maxWidth: diameter * TEXT_WIDTH_RATIO,
                fontSize,
                lineHeight: Math.round(fontSize * 1.3),
              },
            ]}
          >
            {goal.text}
          </Text>
          {caption ? <Text style={styles.caption}>{caption}</Text> : null}
        </Pressable>
        {selected ? (
          <View
            testID={`selected-${goal.id}`}
            pointerEvents="none"
            style={[
              styles.badge,
              {
                left: radius + badgeAt - BADGE / 2,
                top: radius - badgeAt - BADGE / 2,
                backgroundColor: theme.primaryFill,
                borderColor: theme.background,
              },
            ]}
          >
            <Feather name="check" size={14} color={theme.onPrimary} />
          </View>
        ) : null}
      </Animated.View>
    </>
  );
}

function Particle({
  index,
  radius,
  color,
  burst,
}: {
  index: number;
  radius: number;
  color: string;
  burst: SharedValue<number>;
}) {
  const angle = (index / PARTICLES) * Math.PI * 2 + 0.3;
  const reach = radius * (0.9 + (index % 3) * 0.18);
  const size = 6 + (index % 3) * 2;
  const style = useAnimatedStyle(() => {
    const b = burst.value;
    const distance = radius * 0.6 + reach * b;
    return {
      opacity: b < 0.05 ? 0 : 1 - b,
      transform: [
        { translateX: Math.cos(angle) * distance },
        { translateY: Math.sin(angle) * distance },
        { scale: 1 - 0.5 * b },
      ],
    };
  }, [angle, reach, radius]);
  return (
    <Animated.View
      style={[
        styles.particle,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          left: radius - size / 2,
          top: radius - size / 2,
          backgroundColor: color,
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  circle: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 6,
    overflow: 'hidden',
    userSelect: 'none',
  },
  badge: {
    position: 'absolute',
    width: BADGE,
    height: BADGE,
    borderRadius: BADGE / 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontWeight: '500',
    textAlign: 'center',
  },
  caption: {
    marginTop: 4,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    color: ON_BOLD,
  },
  particle: {
    position: 'absolute',
  },
});
