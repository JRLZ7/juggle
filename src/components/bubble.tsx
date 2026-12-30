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

import { CENTER_SCALE, placeBubble } from '@/bubbles/watch';
import type { Goal } from '@/goals/goals';
import { type DayCount, dayProgress } from '@/goals/plan';
import { useTheme } from '@/theme/tokens';

import { menuTriggerProps, type PressLike } from './goal-menu';
import { ProgressRing } from './progress-ring';

const FADE_MS = 350;
/** How long a bubble takes to glide to a new spot in the layout. */
const MOVE_MS = 520;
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

/** Label size for a bubble of this diameter. */
export function bubbleFontSize(diameter: number): number {
  return Math.max(
    MIN_FONT_SIZE,
    Math.min(MAX_FONT_SIZE, diameter * FONT_SHARE),
  );
}

/** A field changing width: `from` at progress 0, `to` at progress 1. */
export interface Resize {
  progress: SharedValue<number>;
  from: number;
  to: number;
}

export interface Viewport {
  halfWidth: number;
  halfHeight: number;
  /** Takes over from halfWidth, so the bubbles move without a new layout. */
  resize?: Resize;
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

  const radius = box / 2;
  const isFocused = focusCenter?.id === goal.id;
  const focusX = focusCenter?.x ?? 0;
  const focusY = focusCenter?.y ?? 0;
  const hasFocus = focusCenter != null;
  const { halfHeight, resize } = viewport;
  const halfFrom = resize ? resize.from / 2 : viewport.halfWidth;
  const halfTo = resize ? resize.to / 2 : halfFrom;
  const resizing = resize?.progress;
  const calm = reducedMotion;

  const animatedStyle = useAnimatedStyle(() => {
    const halfWidth = halfFrom + (halfTo - halfFrom) * (resizing?.value ?? 0);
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
        {
          scale:
            (spot.scale / CENTER_SCALE) *
            (1 - (1 - FOCUS_SCALE) * f) *
            popped *
            back,
        },
      ],
    };
  }, [
    radius,
    diameter,
    pitch,
    halfFrom,
    halfTo,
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
    const halfWidth = halfFrom + (halfTo - halfFrom) * (resizing?.value ?? 0);
    const sx = gridX.value + offsetX.value;
    const sy = gridY.value + offsetY.value;
    const spot = placeBubble(sx, sy, halfWidth, halfHeight, pitch, diameter);
    return {
      opacity: burst.value > 0 && burst.value < 1 ? 1 : 0,
      transform: [
        { translateX: halfWidth + spot.x - radius },
        { translateY: halfHeight + spot.y - radius },
        { scale: Math.max(spot.scale, 0.6) / CENTER_SCALE },
      ],
    };
  }, [radius, diameter, pitch, halfFrom, halfTo, halfHeight]);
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
      <Animated.View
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
