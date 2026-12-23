import Feather from '@expo/vector-icons/Feather';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import {
  type LayoutChangeEvent,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  type SharedValue,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDecay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import {
  fisheyePull,
  fisheyeScale,
  rubberBand,
  spiralCells,
} from '@/bubbles/watch';
import {
  bubbleDiameter,
  type Goal,
  isOverdue,
  matchesQuery,
} from '@/goals/goals';
import { useTheme } from '@/theme/tokens';

import { Bubble } from './bubble';

/** Largest base diameter bubbleDiameter gives (an overdue goal). */
const MAX_BASE_DIAMETER = 128;
/** Clear space between the largest neighbouring bubbles at full size. */
const GRID_GAP = 10;
/** Grid pitch: the field fits about this many cells across its short side. */
const CELLS_ACROSS = 3;
const MIN_PITCH = 116;
const MAX_PITCH = 172;
/** Momentum is gentle: only part of the release speed carries on. */
const MOMENTUM = 0.6;
const DECELERATION = 0.994;
/** Two taps on empty space this close together recenter the field. */
const DOUBLE_TAP_MS = 320;
/** Wheel and trackpad scrolling settles back inside after this pause. */
const WHEEL_SETTLE_MS = 140;
const SPRING = { damping: 24, stiffness: 180, mass: 1 } as const;

export interface WatchBubble {
  id: string;
  /** Grid position, as an offset from the grid center. */
  x: number;
  y: number;
  diameter: number;
  goal: Goal;
  overdue: boolean;
}

export interface WatchLayout {
  width: number;
  height: number;
  /** Distance between neighbouring grid cells. */
  pitch: number;
  /** How much labels grow with the bubbles. */
  textScale: number;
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

/** Grid pitch for a field of this size. */
export function gridPitch(width: number, height: number): number {
  const short = Math.min(width, height);
  if (!(short > 0)) return MIN_PITCH;
  return Math.min(MAX_PITCH, Math.max(MIN_PITCH, short / CELLS_ACROSS));
}

/**
 * Places goals, most important first, on the honeycomb: the first at the
 * center and the rest spiralling outward.
 */
export function layoutWatch(
  ranked: readonly Goal[],
  size: { width: number; height: number },
  now: Date,
): WatchLayout {
  const { width, height } = size;
  const pitch = gridPitch(width, height);
  const sizeScale = (pitch - GRID_GAP) / MAX_BASE_DIAMETER;
  const cells = spiralCells(ranked.length, pitch, width / 2, height / 2);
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
      diameter: bubbleDiameter(goal, now) * sizeScale,
      goal,
      overdue: isOverdue(goal, now),
    };
  });
  return {
    width,
    height,
    pitch,
    textScale: Math.min(1.5, sizeScale),
    boundsX,
    boundsY,
    bubbles,
  };
}

/**
 * Where a bubble is drawn in field coordinates for a pan offset, and how
 * much the fisheye shrinks it. Matches the bubble's animated style.
 */
export function bubbleOnScreen(
  layout: WatchLayout,
  bubble: { x: number; y: number },
  offsetX: number,
  offsetY: number,
): { x: number; y: number; scale: number } {
  const halfWidth = layout.width / 2;
  const halfHeight = layout.height / 2;
  const sx = bubble.x + offsetX;
  const sy = bubble.y + offsetY;
  const scale = fisheyeScale(sx, sy, halfWidth, halfHeight);
  const pull = fisheyePull(scale, layout.pitch);
  const length = Math.hypot(sx, sy);
  const toward = length > 0.001 ? Math.min(pull, length) / length : 0;
  return {
    x: halfWidth + sx * (1 - toward),
    y: halfHeight + sy * (1 - toward),
    scale,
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
 * drag (one finger, or the mouse), or scroll with a wheel or trackpad on
 * web. A release carries on gently and settles back inside the grid.
 * Double tap empty space, or the recenter button, to return to the middle.
 */
export function WatchField({
  layout,
  offsetX,
  offsetY,
  query,
  onSelect,
  onOpenMenu,
  onFrame,
  onRecenter,
  focus,
  focusedId = null,
  bursting = [],
  burstDelay = 0,
  selecting = false,
  selectedIds = [],
  onToggle,
}: {
  layout: WatchLayout;
  offsetX: SharedValue<number>;
  offsetY: SharedValue<number>;
  query: string;
  onSelect(id: string): void;
  onOpenMenu(id: string): void;
  onFrame(frame: Frame): void;
  onRecenter(): void;
  /** 0 to 1 while a details card opens from the bubble with focusedId. */
  focus?: SharedValue<number>;
  focusedId?: string | null;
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
  const onLayout = (event: LayoutChangeEvent) => {
    const frame = event.nativeEvent.layout;
    onFrame(frame);
    fieldRef.current?.measureInWindow?.((x, y, w, h) => {
      if (w > 0 && h > 0) onFrame({ x, y, width: w, height: h });
    });
  };

  const settle = (vx: number, vy: number) => {
    'worklet';
    const clampX = Math.max(-boundsX, Math.min(boundsX, offsetX.value));
    const clampY = Math.max(-boundsY, Math.min(boundsY, offsetY.value));
    if (reducedMotion) {
      offsetX.value = withTiming(clampX, { duration: 180 });
      offsetY.value = withTiming(clampY, { duration: 180 });
      return;
    }
    offsetX.value = withDecay({
      velocity: vx * MOMENTUM,
      deceleration: DECELERATION,
      clamp: [-boundsX, boundsX],
      rubberBandEffect: true,
      rubberBandFactor: 0.9,
    });
    offsetY.value = withDecay({
      velocity: vy * MOMENTUM,
      deceleration: DECELERATION,
      clamp: [-boundsY, boundsY],
      rubberBandEffect: true,
      rubberBandFactor: 0.9,
    });
  };

  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const active = useSharedValue(false);
  const settled = () => {
    'worklet';
    return (
      Math.abs(offsetX.value) <= boundsX && Math.abs(offsetY.value) <= boundsY
    );
  };
  const pan = usePanGesture({
    testID: 'field-pan',
    minDistance: 6,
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
      } else if (!settled()) {
        settle(0, 0);
      }
    },
  });

  // Wheel and two-finger trackpad scrolling on web.
  const bounds = useRef({ boundsX, boundsY, halfWidth, halfHeight });
  bounds.current = { boundsX, boundsY, halfWidth, halfHeight };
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
        const latest = bounds.current;
        const clampX = Math.max(
          -latest.boundsX,
          Math.min(latest.boundsX, offsetX.value),
        );
        const clampY = Math.max(
          -latest.boundsY,
          Math.min(latest.boundsY, offsetY.value),
        );
        offsetX.value = withSpring(clampX, SPRING);
        offsetY.value = withSpring(clampY, SPRING);
      }, WHEEL_SETTLE_MS);
    };
    // Shift+click selects goals, so it must not highlight text too.
    const onMouseDown = (event: MouseEvent) => {
      if (event.shiftKey) event.preventDefault();
    };
    node.addEventListener('mousedown', onMouseDown);
    node.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      clearTimeout(timer);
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
    const now = Date.now();
    if (now - lastTap.current < DOUBLE_TAP_MS) {
      lastTap.current = 0;
      onRecenter();
      return;
    }
    lastTap.current = now;
  };

  const focused = layout.bubbles.find((b) => b.id === focusedId);
  const focusCenter = focused
    ? { x: focused.x, y: focused.y, id: focused.id }
    : null;
  const viewport = { halfWidth, halfHeight };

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
            ? layout.bubbles.map((bubble) => (
                <Bubble
                  key={bubble.id}
                  goal={bubble.goal}
                  x={bubble.x}
                  y={bubble.y}
                  diameter={bubble.diameter}
                  pitch={pitch}
                  viewport={viewport}
                  offsetX={offsetX}
                  offsetY={offsetY}
                  matches={matchesQuery(bubble.goal, query)}
                  overdue={bubble.overdue}
                  bursting={bursting.includes(bubble.id)}
                  burstDelay={burstDelay}
                  textScale={layout.textScale}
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
