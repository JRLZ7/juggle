import Feather from '@expo/vector-icons/Feather';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  type LayoutChangeEvent,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import {
  GestureDetector,
  MouseButton,
  usePanGesture,
} from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  type SharedValue,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { Leaving } from '@/bubbles/use-leaving';
import {
  FIRST_RING,
  nearestRest,
  placeBubble,
  rubberBand,
  spiralCells,
} from '@/bubbles/watch';
import { type Goal, isOverdue, matchesQuery } from '@/goals/goals';
import { type DayCount, todayCount } from '@/goals/plan';
import { useTheme } from '@/theme/tokens';

import { Bubble, type Resize } from './bubble';
import { DRAG_DISTANCE, menuOnRelease } from './menu-on-release';

/** Size of a first-ring bubble: the middle one and both sides just fit. */
const SIDE_MARGIN = 6;
const MIN_DIAMETER = 76;
const MAX_DIAMETER = 124;
/** How far a release carries on, in seconds of its speed. */
const MOMENTUM = 0.1;
/** Two taps on empty space this close together recenter the field. */
const DOUBLE_TAP_MS = 320;
/** Wheel and trackpad scrolling settles on a bubble after this pause. */
const WHEEL_SETTLE_MS = 140;
const SPRING = { damping: 24, stiffness: 180, mass: 1 } as const;

export interface WatchBubble {
  id: string;
  /** Grid position, as an offset from the grid center. */
  x: number;
  y: number;
  goal: Goal;
  overdue: boolean;
  /** Its steps for today. */
  today: DayCount;
}

export interface WatchLayout {
  width: number;
  height: number;
  /** Distance between neighbouring grid cells. */
  pitch: number;
  /** Size of a bubble next to the middle one. */
  diameter: number;
  /** How far the field pans each way, so any bubble can reach the center. */
  boundsX: number;
  boundsY: number;
  bubbles: WatchBubble[];
}

export interface Frame {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Size of a first-ring bubble in a field of this size. */
function ringDiameter(width: number, height: number): number {
  const half = Math.min(width, height) / 2 - SIDE_MARGIN;
  const fits = half / (FIRST_RING + 0.5);
  return Math.min(MAX_DIAMETER, Math.max(MIN_DIAMETER, fits));
}

/**
 * Places goals, most important first, on the honeycomb: the first at the
 * center and the rest spiralling outward.
 */
export function layoutWatch(
  ranked: readonly Goal[],
  size: {
    width: number;
    height: number;
    /** Arranges the bubbles as if the field were this wide. */
    gridWidth?: number;
  },
  now: Date,
): WatchLayout {
  const { width, height, gridWidth = width } = size;
  const diameter = ringDiameter(gridWidth, height);
  const pitch = diameter * FIRST_RING;
  const cells = spiralCells(ranked.length, pitch, gridWidth / 2, height / 2);
  let boundsX = 0;
  let boundsY = 0;
  const bubbles = ranked.map((goal, index) => {
    const cell = cells[index] ?? { x: 0, y: 0 };
    boundsX = Math.max(boundsX, Math.abs(cell.x));
    boundsY = Math.max(boundsY, Math.abs(cell.y));
    return {
      id: goal.id,
      x: cell.x,
      y: cell.y,
      goal,
      overdue: isOverdue(goal, now),
      today: todayCount(goal, now),
    };
  });
  return {
    width,
    height,
    pitch,
    diameter,
    boundsX,
    boundsY,
    bubbles,
  };
}

/**
 * Where a bubble is drawn in field coordinates for a pan offset, and how
 * much bigger or smaller. Matches the bubble's animated style.
 */
export function bubbleOnScreen(
  layout: WatchLayout,
  bubble: { x: number; y: number },
  offsetX: number,
  offsetY: number,
): { x: number; y: number; scale: number } {
  const halfWidth = layout.width / 2;
  const halfHeight = layout.height / 2;
  const spot = placeBubble(
    bubble.x + offsetX,
    bubble.y + offsetY,
    halfWidth,
    halfHeight,
    layout.pitch,
    layout.diameter,
  );
  return {
    x: halfWidth + spot.x,
    y: halfHeight + spot.y,
    scale: spot.scale,
  };
}

/** The pan offset that brings a grid spot to the center, within bounds. */
export function offsetToCenter(
  layout: WatchLayout,
  spot: { x: number; y: number },
): { x: number; y: number } {
  const clamp = (value: number, limit: number) =>
    Math.max(-limit, Math.min(limit, value));
  return {
    x: clamp(-spot.x, layout.boundsX) + 0,
    y: clamp(-spot.y, layout.boundsY) + 0,
  };
}

/**
 * Draws a layout from layoutWatch on a field you can pan in any direction:
 * drag (one finger, or either mouse button), or scroll with a wheel or trackpad on
 * web. A release carries on gently and settles with a bubble in the middle.
 * Double tap empty space, or the recenter button, to return to the middle.
 */
export function WatchField({
  layout,
  resize,
  offsetX,
  offsetY,
  query,
  onSelect,
  onOpenMenu,
  onFrame,
  onRecenter,
  focus,
  focusedId = null,
  focusLifted = false,
  leaving = [],
  returned,
  bursting = [],
  burstDelay = 0,
  selecting = false,
  selectedIds = [],
  onToggle,
}: {
  layout: WatchLayout;
  /** The width while something slides in beside the field. */
  resize?: Resize;
  offsetX: SharedValue<number>;
  offsetY: SharedValue<number>;
  query: string;
  onSelect(id: string): void;
  onOpenMenu(id: string): void;
  onFrame(frame: Frame): void;
  onRecenter(): void;
  /** 0 to 1 while the details card of the goal with focusedId opens. */
  focus?: SharedValue<number>;
  focusedId?: string | null;
  /** The card grew from that bubble, not from a row of Today. */
  focusLifted?: boolean;
  /** Goals no longer in the layout, whose bubbles pop or fade in place. */
  leaving?: readonly Leaving[];
  /** Goals that just came back, whose bubbles appear softly. */
  returned?: ReadonlySet<string>;
  /** Goals whose missed-deadline burst is playing. */
  bursting?: readonly string[];
  burstDelay?: number;
  /** While choosing several goals, presses toggle them. */
  selecting?: boolean;
  selectedIds?: readonly string[];
  onToggle?(id: string): void;
}) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const fieldRef = useRef<ComponentRef<typeof View>>(null);
  const { boundsX, boundsY, pitch, width, height } = layout;
  const halfWidth = width / 2;
  const halfHeight = height / 2;
  const cells = layout.bubbles.map(({ x, y }) => ({ x, y }));

  // A drag that ends over a bubble is not a tap on it.
  const panning = useRef(false);
  const lastPanAt = useRef(0);
  const setPanning = (active: boolean) => {
    panning.current = active;
    if (!active) lastPanAt.current = Date.now();
  };
  const justPanned = () =>
    panning.current || Date.now() - lastPanAt.current < 250;
  const select = (id: string) => {
    if (!justPanned()) onSelect(id);
  };
  const toggle = (id: string) => {
    if (!justPanned()) onToggle?.(id);
  };
  const openMenu = (id: string) => {
    if (!justPanned()) onOpenMenu(id);
  };

  // The size comes from layout; the window position from a measurement, so
  // a details card can grow from a bubble wherever the field sits.
  const placed = useRef(false);
  const onLayout = (event: LayoutChangeEvent) => {
    // Stands in until the first measurement. After that it would only
    // swap the two places back and forth on every change of size.
    if (!placed.current) onFrame(event.nativeEvent.layout);
    fieldRef.current?.measureInWindow?.((x, y, w, h) => {
      if (!(w > 0 && h > 0)) return;
      placed.current = true;
      onFrame({ x, y, width: w, height: h });
    });
  };

  const settle = (vx: number, vy: number) => {
    'worklet';
    const rest = nearestRest(
      cells,
      offsetX.value + vx * MOMENTUM,
      offsetY.value + vy * MOMENTUM,
    );
    if (reducedMotion) {
      offsetX.value = withTiming(rest.x, { duration: 180 });
      offsetY.value = withTiming(rest.y, { duration: 180 });
      return;
    }
    offsetX.value = withSpring(rest.x, { ...SPRING, velocity: vx });
    offsetY.value = withSpring(rest.y, { ...SPRING, velocity: vy });
  };

  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const active = useSharedValue(false);
  const pan = usePanGesture({
    testID: 'field-pan',
    minDistance: DRAG_DISTANCE,
    mouseButton: MouseButton.LEFT | MouseButton.RIGHT,
    onBegin: () => {
      'worklet';
      cancelAnimation(offsetX);
      cancelAnimation(offsetY);
    },
    onActivate: (event) => {
      'worklet';
      active.value = true;
      startX.value = offsetX.value - event.translationX;
      startY.value = offsetY.value - event.translationY;
      scheduleOnRN(setPanning, true);
    },
    onUpdate: (event) => {
      'worklet';
      offsetX.value = rubberBand(
        startX.value + event.translationX,
        -boundsX,
        boundsX,
        halfWidth,
      );
      offsetY.value = rubberBand(
        startY.value + event.translationY,
        -boundsY,
        boundsY,
        halfHeight,
      );
    },
    onDeactivate: (event) => {
      'worklet';
      settle(event.velocityX, event.velocityY);
    },
    onFinalize: () => {
      'worklet';
      // A touch that stopped the momentum but never panned settles too.
      // Only a real pan blocks the tap that ends it.
      if (active.value) {
        active.value = false;
        scheduleOnRN(setPanning, false);
      } else {
        settle(0, 0);
      }
    },
  });

  // Wheel and two-finger trackpad scrolling on web.
  const bounds = useRef({ boundsX, boundsY, cells });
  bounds.current = { boundsX, boundsY, cells };
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const node = fieldRef.current as unknown as HTMLElement | null;
    if (!node?.addEventListener) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey) return;
      event.preventDefault();
      cancelAnimation(offsetX);
      cancelAnimation(offsetY);
      const b = bounds.current;
      const dx = event.shiftKey && !event.deltaX ? event.deltaY : event.deltaX;
      const dy = event.shiftKey ? 0 : event.deltaY;
      const step = (value: number, delta: number, limit: number) => {
        const next = value - delta;
        // Past the edge, scrolling meets growing resistance.
        if (Math.abs(next) > limit && Math.abs(next) > Math.abs(value)) {
          const past = Math.abs(value) - limit;
          return value - delta * Math.max(0.05, 0.4 - past / 200);
        }
        return next;
      };
      offsetX.value = step(offsetX.value, dx, b.boundsX);
      offsetY.value = step(offsetY.value, dy, b.boundsY);
      panning.current = true;
      clearTimeout(timer);
      timer = setTimeout(() => {
        panning.current = false;
        lastPanAt.current = Date.now();
        const rest = nearestRest(
          bounds.current.cells,
          offsetX.value,
          offsetY.value,
        );
        offsetX.value = withSpring(rest.x, SPRING);
        offsetY.value = withSpring(rest.y, SPRING);
      }, WHEEL_SETTLE_MS);
    };
    // Shift+click selects goals, so it must not highlight text too.
    const onMouseDown = (event: MouseEvent) => {
      if (event.shiftKey) event.preventDefault();
    };
    const stopMenuOnRelease = menuOnRelease(node);
    node.addEventListener('mousedown', onMouseDown);
    node.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      clearTimeout(timer);
      stopMenuOnRelease();
      node.removeEventListener('wheel', onWheel);
      node.removeEventListener('mousedown', onMouseDown);
    };
  }, [offsetX, offsetY]);

  // The recenter button shows once the field is panned away from the middle.
  const [away, setAway] = useState(false);
  useAnimatedReaction(
    () => Math.hypot(offsetX.value, offsetY.value) > pitch * 0.6,
    (next, previous) => {
      if (next !== previous) scheduleOnRN(setAway, next);
    },
    [pitch],
  );
  const recenterStyle = useAnimatedStyle(() => {
    const distance = Math.hypot(offsetX.value, offsetY.value);
    return {
      opacity: Math.min(1, Math.max(0, (distance - pitch * 0.4) / pitch)),
    };
  }, [pitch]);

  const lastTap = useRef(0);
  const onBackgroundPress = () => {
    Keyboard.dismiss();
    const now = Date.now();
    if (now - lastTap.current < DOUBLE_TAP_MS) {
      lastTap.current = 0;
      onRecenter();
      return;
    }
    lastTap.current = now;
  };

  // Leaving bubbles stay where they were last drawn, whatever moves next.
  const drawn = useRef<(WatchBubble & { leaving?: Leaving })[]>([]);
  drawn.current = [
    ...layout.bubbles,
    ...leaving.flatMap((entry) => {
      const last = drawn.current.find(({ id }) => id === entry.goal.id);
      return last ? [{ ...last, leaving: entry }] : [];
    }),
  ];

  const focused = drawn.current.find((b) => b.id === focusedId);
  // Once a goal is marked as done in its card, the others stay stepped back
  // from where it was until the card closes.
  const lastFocused = useRef<{ x: number; y: number; id: string } | null>(null);
  if (focused) {
    lastFocused.current = { x: focused.x, y: focused.y, id: focused.id };
  }
  const focusCenter =
    lastFocused.current?.id === focusedId
      ? { ...lastFocused.current, lifted: focusLifted }
      : null;
  const viewport = { halfWidth, halfHeight, resize };

  return (
    <View
      testID="bubble-field"
      ref={fieldRef}
      style={styles.field}
      onLayout={onLayout}
    >
      <GestureDetector gesture={pan}>
        <View style={StyleSheet.absoluteFill}>
          {/* Behind the bubbles, so only taps on empty space reach it. */}
          <Pressable
            testID="field-background"
            accessible={false}
            focusable={false}
            importantForAccessibility="no"
            onPress={onBackgroundPress}
            style={[StyleSheet.absoluteFill, styles.background]}
          />
          {width > 0 && height > 0
            ? drawn.current.map((bubble) => (
                <Bubble
                  key={bubble.id}
                  goal={bubble.goal}
                  x={bubble.x}
                  y={bubble.y}
                  diameter={layout.diameter}
                  pitch={pitch}
                  viewport={viewport}
                  offsetX={offsetX}
                  offsetY={offsetY}
                  matches={matchesQuery(bubble.goal, query)}
                  overdue={bubble.overdue}
                  today={bubble.today}
                  leaving={bubble.leaving}
                  returned={returned?.has(bubble.id)}
                  bursting={bursting.includes(bubble.id)}
                  burstDelay={burstDelay}
                  focus={focus}
                  focusCenter={focusCenter}
                  selecting={selecting}
                  selected={selectedIds.includes(bubble.id)}
                  onSelect={select}
                  onToggle={toggle}
                  onOpenMenu={openMenu}
                />
              ))
            : null}
        </View>
      </GestureDetector>
      <Animated.View
        pointerEvents={away ? 'auto' : 'none'}
        style={[styles.recenter, recenterStyle]}
      >
        <Pressable
          testID="field-recenter"
          accessibilityRole="button"
          accessibilityLabel="Back to the middle"
          onPress={onRecenter}
          style={({ pressed }) => [
            styles.recenterButton,
            {
              backgroundColor: theme.surface,
              borderColor: theme.border,
              opacity: pressed ? 0.7 : 1,
            },
          ]}
        >
          <Feather name="crosshair" size={18} color={theme.textSecondary} />
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    flex: 1,
    alignSelf: 'stretch',
    overflow: 'hidden',
  },
  background: {
    // A plain arrow, or a grab hand to show the field pans.
    cursor: 'grab',
  },
  recenter: {
    position: 'absolute',
    right: 16,
    bottom: 16,
  },
  recenterButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 4px 14px rgba(0, 0, 0, 0.12)',
  },
});
