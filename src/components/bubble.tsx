import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import type { Goal } from '@/goals/goals';
import { useTheme } from '@/theme/tokens';

import { menuTriggerProps } from './goal-menu';

const DRIFT = 7;
const DRIFT_PERIOD_MS = 6000;
const PHASE_STEP_MS = 1300;
const FADE_MS = 350;
/** How long a bubble takes to glide to a new spot in the layout. */
const MOVE_MS = 450;
const FADED_OPACITY = 0.08;
const RING_WIDTH = 2;
const RING_OFFSET = 4;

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
/** Opacity of the progress fill, a soft level of the tint's strong colour. */
const PROGRESS_OPACITY = 0.22;

/** Room a bubble can take beyond its circle: drift plus the selection ring. */
export const BUBBLE_OVERHANG = DRIFT + RING_WIDTH + RING_OFFSET;

/** Label size for a bubble of this diameter in a field of this scale. */
export function bubbleFontSize(diameter: number, textScale = 1): number {
  const shrink = Math.min(1, diameter / (FULL_FONT_DIAMETER * textScale));
  return Math.max(
    MIN_FONT_SIZE,
    Math.min(MAX_FONT_SIZE, FONT_SIZE * textScale * shrink),
  );
}

export function Bubble({
  goal,
  x,
  y,
  diameter,
  index,
  matches,
  selected,
  overdue,
  textScale = 1,
  focus,
  focusCenter,
  onSelect,
  onOpenMenu,
}: {
  goal: Goal;
  x: number;
  y: number;
  diameter: number;
  index: number;
  matches: boolean;
  selected: boolean;
  overdue: boolean;
  /** The field's bubble scale; the label grows along with it. */
  textScale?: number;
  /** 0 to 1 while a goal's details card opens; 1 is fully open. */
  focus?: SharedValue<number>;
  /** Center (field coordinates) of the opened bubble, or null if none. */
  focusCenter?: { x: number; y: number; id: string } | null;
  onSelect(id: string): void;
  onOpenMenu(id: string): void;
}) {
  const theme = useTheme();
  const tint = theme.tints[goal.tint];
  const reducedMotion = useReducedMotion();
  // Text grows with the field scale, and bubbles shrunk to fit many goals
  // get slightly smaller text.
  const fontSize = bubbleFontSize(diameter, textScale);
  // Three full-width lines plus "Overdue" only clear the circle's curve at
  // full size; a shrunk overdue bubble gets two lines so no corner clips.
  const shrunk = diameter < OVERDUE_DIAMETER * textScale - 0.5;
  const labelLines = overdue && shrunk ? 2 : 3;
  const drift = useSharedValue(0);
  const opacity = useSharedValue(matches ? 1 : FADED_OPACITY);
  // The center glides when the layout changes; a new bubble starts in place.
  const centerX = useSharedValue(x);
  const centerY = useSharedValue(y);

  useEffect(() => {
    if (reducedMotion) {
      cancelAnimation(centerX);
      cancelAnimation(centerY);
      centerX.value = x;
      centerY.value = y;
      return;
    }
    const move = { duration: MOVE_MS, easing: Easing.inOut(Easing.cubic) };
    centerX.value = withTiming(x, move);
    centerY.value = withTiming(y, move);
  }, [centerX, centerY, x, y, reducedMotion]);

  useEffect(() => {
    if (reducedMotion) {
      cancelAnimation(drift);
      drift.value = 0;
      return;
    }
    const half = DRIFT_PERIOD_MS / 2;
    const ease = Easing.inOut(Easing.sin);
    // Every bubble starts moving at once; a per-index direction and first-leg
    // length desync them so the field never bobs in step.
    const first = index % 2 === 0 ? -DRIFT : DRIFT;
    drift.value = withSequence(
      withTiming(first, {
        duration: half / 2 + ((index * PHASE_STEP_MS) % half),
        easing: Easing.out(Easing.sin),
      }),
      withRepeat(
        withSequence(
          withTiming(-first, { duration: half, easing: ease }),
          withTiming(first, { duration: half, easing: ease }),
        ),
        -1,
      ),
    );
    return () => cancelAnimation(drift);
  }, [drift, index, reducedMotion]);

  useEffect(() => {
    const target = matches ? 1 : FADED_OPACITY;
    opacity.value = reducedMotion
      ? target
      : withTiming(target, {
          duration: FADE_MS,
          easing: Easing.out(Easing.quad),
        });
  }, [matches, opacity, reducedMotion]);

  const radius = diameter / 2;
  // Bubbles move straight away from the opened one; the opened one hides
  // while the details card stands in for it.
  const isFocused = focusCenter?.id === goal.id;
  let pushX = 0;
  let pushY = 0;
  if (focusCenter && !isFocused) {
    const dx = x - focusCenter.x;
    const dy = y - focusCenter.y;
    const length = Math.hypot(dx, dy) || 1;
    pushX = (dx / length) * FOCUS_PUSH;
    pushY = (dy / length) * FOCUS_PUSH;
  }
  const hasFocus = focusCenter != null;
  const animatedStyle = useAnimatedStyle(() => {
    const f = hasFocus ? (focus?.value ?? 0) : 0;
    return {
      left: centerX.value - radius,
      top: centerY.value - radius,
      opacity: isFocused ? 0 : opacity.value * (1 - (1 - FOCUS_OPACITY) * f),
      transform: [
        { translateY: drift.value + pushY * f },
        { translateX: pushX * f },
        { scale: 1 - (1 - FOCUS_SCALE) * f },
      ],
    };
  }, [radius, isFocused, pushX, pushY, hasFocus]);
  const progress = Math.min(1, Math.max(0, goal.progress ?? 0));

  return (
    <Animated.View
      style={[
        styles.root,
        { width: diameter, height: diameter },
        animatedStyle,
      ]}
    >
      {selected ? (
        <View
          testID={`ring-${goal.id}`}
          pointerEvents="none"
          style={[
            styles.ring,
            {
              borderColor: tint.text,
              borderRadius: diameter / 2 + RING_OFFSET + RING_WIDTH,
            },
          ]}
        />
      ) : null}
      <Pressable
        testID={`bubble-${goal.id}`}
        accessibilityRole="button"
        accessibilityLabel={goal.text}
        accessibilityState={{ disabled: !matches, selected }}
        // Faded bubbles stay pressable so their menu still opens; only
        // selecting is off.
        {...menuTriggerProps(
          () => onOpenMenu(goal.id),
          matches ? () => onSelect(goal.id) : undefined,
        )}
        style={({ pressed }) => [
          styles.circle,
          {
            borderRadius: diameter / 2,
            backgroundColor: tint.fill,
            transform: [{ scale: pressed ? 0.97 : 1 }],
          },
        ]}
      >
        {progress > 0 ? (
          <View
            pointerEvents="none"
            style={[
              styles.progress,
              {
                height: `${progress * 100}%`,
                backgroundColor: tint.text,
              },
            ]}
          />
        ) : null}
        <Text
          numberOfLines={labelLines}
          style={[
            styles.label,
            {
              color: tint.text,
              maxWidth: diameter * TEXT_WIDTH_RATIO,
              fontSize,
              lineHeight: Math.round(fontSize * 1.3),
            },
          ]}
        >
          {goal.text}
        </Text>
        {overdue ? (
          <Text style={[styles.overdue, { color: tint.text }]}>Overdue</Text>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
  },
  ring: {
    position: 'absolute',
    top: -(RING_OFFSET + RING_WIDTH),
    left: -(RING_OFFSET + RING_WIDTH),
    right: -(RING_OFFSET + RING_WIDTH),
    bottom: -(RING_OFFSET + RING_WIDTH),
    borderWidth: RING_WIDTH,
  },
  circle: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 6,
    overflow: 'hidden',
  },
  progress: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    opacity: PROGRESS_OPACITY,
  },
  label: {
    fontWeight: '500',
    textAlign: 'center',
  },
  overdue: {
    marginTop: 4,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    opacity: 0.75,
  },
});
