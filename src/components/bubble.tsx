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

import {
  FADE_OUT_MS,
  type Leaving,
  POP_MS,
  RING_DELAY_MS,
  RING_MS,
} from '@/bubbles/use-leaving';
import { CENTER_SCALE, placeBubble } from '@/bubbles/watch';
import type { Goal } from '@/goals/goals';
import { type DayCount, dayProgress } from '@/goals/plan';
import { DURATION, GLIDE } from '@/theme/motion';
import { useTheme } from '@/theme/tokens';

import { menuTriggerProps, type PressLike } from './goal-menu';
import { ProgressRing } from './progress-ring';

/** The quick fades of reduced motion. */
const FADE_MS = 350;
const FADED_OPACITY = 0.08;

const MIN_FONT_SIZE = 11;
const MAX_FONT_SIZE = 15;
/** Label size as a share of the bubble. */
const FONT_SHARE = 0.125;
/** Size of the line under the label, as a share of the label's. */
const CAPTION_SHARE = 0.85;
/** Share of the diameter the label may use, so short words stay whole. */
const TEXT_WIDTH_RATIO = 0.82;

/** How far other bubbles move away from an opened one. */
const FOCUS_PUSH = 60;
const FOCUS_SCALE = 0.92;
const FOCUS_OPACITY = 0.25;
/** The check on a selected bubble. */
const BADGE = 24;
/** A touch browser can report one hold twice (long press, context menu). */
const HOLD_ECHO_MS = 700;

/** The burst when a deadline passes. */
const BURST_MS = 700;
const APPEAR_MS = 420;
const PARTICLES = 10;

/** A deleted goal: it swells, then swells more while it fades. */
const SWELL_SHARE = 0.6;
const POP_EASE = [0.42, 0, 0.58, 1] as const;
const RING_EASE = [0.2, 0.6, 0.3, 1] as const;
const RING_SPREAD = 0.7;

/** Label size for a bubble of this diameter. */
export function bubbleFontSize(diameter: number): number {
  return Math.max(
    MIN_FONT_SIZE,
    Math.min(MAX_FONT_SIZE, diameter * FONT_SHARE),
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
  today,
  leaving,
  returned = false,
  bursting = false,
  burstDelay = 0,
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
  /** Its steps for today, counted under its name. */
  today: DayCount;
  /** Set once the goal is gone: the bubble pops, or fades out if done. */
  leaving?: Leaving;
  /** Its goal came back, so it appears softly. */
  returned?: boolean;
  /** Plays the missed-deadline burst; the bubble reappears when it ends. */
  bursting?: boolean;
  burstDelay?: number;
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
  // Drawn at the size it has in the middle and scaled down elsewhere, so the
  // big one stays sharp.
  const box = diameter * CENTER_SCALE;
  const fontSize = bubbleFontSize(diameter) * CENTER_SCALE;
  const captionSize = fontSize * CAPTION_SHARE;
  // A caption takes the room of the third line.
  const status = overdue ? 'Overdue' : goal.pinned ? 'Focus' : null;
  const count = today.total > 0 ? `${today.done}/${today.total}` : null;
  const labelLines = status || count ? 2 : 3;
  const opacity = useSharedValue(matches ? 1 : FADED_OPACITY);
  // The grid position glides when the layout changes; a new bubble starts in
  // place.
  const gridX = useSharedValue(x);
  const gridY = useSharedValue(y);
  // 0 to 1 through the burst; `appear` brings the bubble back after it.
  const burst = useSharedValue(0);
  const appear = useSharedValue(returned && !reducedMotion ? 0 : 1);
  const burstSeen = useRef(false);
  // Milliseconds into the pop, for the bubble and its ring.
  const pop = useSharedValue(0);
  const fadeOut = useSharedValue(0);
  const popping = leaving?.why === 'deleted';

  const left = leaving !== undefined;
  const leaveDelay = leaving?.delay ?? 0;
  const wasLeft = useRef(returned && !reducedMotion);
  useEffect(() => {
    if (left) {
      wasLeft.current = true;
      const [value, end] = popping
        ? [pop, RING_DELAY_MS + RING_MS]
        : [fadeOut, 1];
      value.value = withDelay(
        leaveDelay,
        withTiming(end, {
          duration: popping ? end : FADE_OUT_MS,
          easing: popping ? Easing.linear : GLIDE,
        }),
      );
      return;
    }
    if (!wasLeft.current) return;
    // Undone, perhaps halfway: it appears again from nothing.
    wasLeft.current = false;
    pop.value = 0;
    fadeOut.value = 0;
    appear.value = 0;
    appear.value = withTiming(1, {
      duration: APPEAR_MS,
      easing: Easing.out(Easing.back(1.4)),
    });
  }, [left, popping, leaveDelay, pop, fadeOut, appear]);

  useEffect(() => {
    if (left) return;
    if (reducedMotion) {
      cancelAnimation(gridX);
      cancelAnimation(gridY);
      gridX.value = x;
      gridY.value = y;
      return;
    }
    const move = { duration: DURATION.medium, easing: GLIDE };
    gridX.value = withTiming(x, move);
    gridY.value = withTiming(y, move);
  }, [gridX, gridY, x, y, reducedMotion, left]);

  useEffect(() => {
    const target = matches ? 1 : FADED_OPACITY;
    opacity.value = reducedMotion
      ? target
      : withTiming(target, { duration: DURATION.short, easing: GLIDE });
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

  const radius = box / 2;
  const isFocused = focusCenter?.id === goal.id;
  const focusX = focusCenter?.x ?? 0;
  const focusY = focusCenter?.y ?? 0;
  const hasFocus = focusCenter != null;
  const { halfWidth, halfHeight } = viewport;
  const calm = reducedMotion;

  const animatedStyle = useAnimatedStyle(() => {
    const sx = gridX.value + offsetX.value;
    const sy = gridY.value + offsetY.value;
    const spot = placeBubble(sx, sy, halfWidth, halfHeight, pitch, diameter);
    let px = spot.x;
    let py = spot.y;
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
    let swell = 0;
    let vanish = 0;
    if (pop.value > 0) {
      const ease = Easing.bezierFn(...POP_EASE);
      const through = Math.min(1, pop.value / POP_MS);
      swell = ease(Math.min(1, through / SWELL_SHARE));
      vanish = ease(Math.max(0, through - SWELL_SHARE) / (1 - SWELL_SHARE));
    }
    return {
      opacity: isFocused
        ? 0
        : opacity.value *
          (1 - (1 - FOCUS_OPACITY) * f) *
          (1 - b) *
          (1 - vanish) *
          (1 - fadeOut.value) *
          appear.value,
      transform: [
        { translateX: halfWidth + px - radius },
        { translateY: halfHeight + py - radius },
        {
          scale:
            (spot.scale / CENTER_SCALE) *
            (1 - (1 - FOCUS_SCALE) * f) *
            popped *
            (1 + 0.06 * swell + 0.06 * vanish) *
            back,
        },
      ],
    };
  }, [
    radius,
    diameter,
    pitch,
    halfWidth,
    halfHeight,
    isFocused,
    hasFocus,
    focusX,
    focusY,
    calm,
  ]);

  // The rings and particles follow the bubble but are not faded with it.
  const burstFrameStyle = useAnimatedStyle(() => {
    const sx = gridX.value + offsetX.value;
    const sy = gridY.value + offsetY.value;
    const spot = placeBubble(sx, sy, halfWidth, halfHeight, pitch, diameter);
    return {
      opacity: pop.value > 0 || (burst.value > 0 && burst.value < 1) ? 1 : 0,
      transform: [
        { translateX: halfWidth + spot.x - radius },
        { translateY: halfHeight + spot.y - radius },
        {
          scale:
            (pop.value > 0 ? spot.scale : Math.max(spot.scale, 0.6)) /
            CENTER_SCALE,
        },
      ],
    };
  }, [radius, diameter, pitch, halfWidth, halfHeight]);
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
  // On the circle's edge, up and to the right.
  const badgeAt = radius * Math.SQRT1_2;
  const badge = BADGE * CENTER_SCALE;

  return (
    <>
      {bursting && !reducedMotion ? (
        <Animated.View
          testID={`burst-${goal.id}`}
          pointerEvents="none"
          style={[styles.root, { width: box, height: box }, burstFrameStyle]}
        >
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              {
                borderRadius: radius,
                borderWidth: 3,
                borderColor: tint.line,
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
              color={tint.line}
              burst={burst}
            />
          ))}
        </Animated.View>
      ) : null}
      {popping ? (
        <Animated.View
          testID={`pop-${goal.id}`}
          pointerEvents="none"
          style={[styles.root, { width: box, height: box }, burstFrameStyle]}
        >
          <PopRing color={tint.line} radius={radius} pop={pop} />
        </Animated.View>
      ) : null}
      <Animated.View
        aria-hidden={left}
        pointerEvents={left ? 'none' : 'auto'}
        style={[styles.root, { width: box, height: box }, animatedStyle]}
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
              borderRadius: radius,
              transform: [{ scale: pressed ? 0.97 : 1 }],
            },
          ]}
        >
          <ProgressRing
            size={box}
            color={tint.line}
            fill={selected ? tint.fill : theme.surface}
            progress={dayProgress(today)}
          />
          <Text
            numberOfLines={labelLines}
            style={[
              styles.label,
              {
                color: selected ? tint.text : theme.textPrimary,
                maxWidth: box * TEXT_WIDTH_RATIO,
                fontSize,
                lineHeight: Math.round(fontSize * 1.3),
              },
            ]}
          >
            {goal.text}
          </Text>
          {status || count ? (
            <Text
              numberOfLines={1}
              style={[
                styles.caption,
                {
                  color: selected ? tint.text : theme.textSecondary,
                  fontSize: captionSize,
                  lineHeight: Math.round(captionSize * 1.3),
                },
              ]}
            >
              {status ? (
                <Text
                  style={overdue && !selected ? { color: theme.danger } : null}
                >
                  {status}
                </Text>
              ) : null}
              {status && count ? ' · ' : null}
              {count ? (
                <Text testID={`today-count-${goal.id}`}>{count}</Text>
              ) : null}
            </Text>
          ) : null}
        </Pressable>
        {selected ? (
          <View
            testID={`selected-${goal.id}`}
            pointerEvents="none"
            style={[
              styles.badge,
              {
                width: badge,
                height: badge,
                borderRadius: badge / 2,
                left: radius + badgeAt - badge / 2,
                top: radius - badgeAt - badge / 2,
                backgroundColor: theme.primaryFill,
                borderColor: theme.background,
              },
            ]}
          >
            <Feather name="check" size={badge * 0.54} color={theme.onPrimary} />
          </View>
        ) : null}
      </Animated.View>
    </>
  );
}

/** The thin ring that spreads from a deleted goal as its bubble vanishes. */
function PopRing({
  color,
  radius,
  pop,
}: {
  color: string;
  radius: number;
  pop: SharedValue<number>;
}) {
  const style = useAnimatedStyle(() => {
    const at = Math.min(1, (pop.value - RING_DELAY_MS) / RING_MS);
    if (at <= 0) return { opacity: 0, transform: [{ scale: 1 }] };
    const spread = Easing.bezierFn(...RING_EASE)(at);
    return {
      opacity: 0.8 * (1 - spread),
      transform: [{ scale: 1 + RING_SPREAD * spread }],
    };
  });
  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        { borderRadius: radius, borderWidth: 3, borderColor: color },
        style,
      ]}
    />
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
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontWeight: '500',
    textAlign: 'center',
  },
  caption: {
    marginTop: 4,
    fontWeight: '500',
  },
  particle: {
    position: 'absolute',
  },
});
