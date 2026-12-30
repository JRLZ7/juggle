import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { useGlide } from '@/hooks/use-glide';
import { carryOn, DURATION } from '@/theme/motion';
import { type Theme, useTheme } from '@/theme/tokens';

export type Page = 'goals' | 'today';

/** Share of the screen a drag must cover to turn the page. */
const TURN_SHARE = 0.25;
/** Speed (points per second) that turns the page whatever the distance. */
const TURN_VELOCITY = 500;
/** Folded corner size at rest, and how much it grows while peeled. */
const CORNER = 34;
const CORNER_GROW = 46;
/** Touch area around the folded corner. */
const CORNER_HIT = 60;
/** Height of the page indicator. */
export const INDICATOR_HEIGHT = 30;

/**
 * Two pages on iPhone and narrow web: goals on top, today's tasks beneath.
 * Hold the folded corner at the top right and swipe down to peel the goals
 * page away; on the taskboard the corner is at the bottom left, swipe up to
 * bring goals back. A tap on either corner, or on the page indicator, turns
 * the page too.
 */
export function PageFlip({
  goals,
  today,
  page,
  onPageChange,
  insetTop,
  insetBottom,
}: {
  goals: ReactNode;
  today: ReactNode;
  page: Page;
  onPageChange(page: Page): void;
  insetTop: number;
  insetBottom: number;
}) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const [height, setHeight] = useState(0);
  // 0 shows goals, 1 shows today.
  const { value: progress, glideTo } = useGlide(page === 'today' ? 1 : 0);
  const heightValue = useSharedValue(0);

  // Turn to the page asked for (a tap, the indicator). A drag that turned
  // the page already carries it there.
  const dragTo = useRef<Page | null>(null);
  useEffect(() => {
    const there = dragTo.current === page;
    dragTo.current = null;
    if (!there) glideTo(page === 'today' ? 1 : 0);
  }, [page, glideTo]);
  const turned = (next: Page) => {
    if (next === page) return;
    dragTo.current = next;
    onPageChange(next);
  };

  // A drag that turned the page should not also count as a tap.
  const dragged = useRef(0);
  const markDragged = () => {
    dragged.current = Date.now();
  };
  const tap = (next: Page) => {
    if (Date.now() - dragged.current < 300) return;
    onPageChange(next);
  };

  /** Lets go of the page at the finger's speed, in points per second. */
  const settle = (target: number, velocity: number) => {
    'worklet';
    const distance = (target - progress.value) * (heightValue.value || 1);
    const speed = distance ? (velocity * DURATION.long) / 1000 / distance : 0;
    progress.value = reducedMotion
      ? target
      : withTiming(target, {
          duration: DURATION.long,
          easing: carryOn(speed),
        });
    scheduleOnRN(turned, target === 1 ? 'today' : 'goals');
  };

  const peel = usePanGesture({
    testID: 'corner-peel',
    activeOffsetY: 6,
    onActivate: () => {
      'worklet';
      scheduleOnRN(markDragged);
    },
    onUpdate: (event) => {
      'worklet';
      const h = heightValue.value || 1;
      progress.value = Math.min(1, Math.max(0, event.translationY / h));
    },
    onDeactivate: (event) => {
      'worklet';
      const turn =
        progress.value > TURN_SHARE || event.velocityY > TURN_VELOCITY;
      settle(turn ? 1 : 0, event.velocityY);
    },
  });

  const unpeel = usePanGesture({
    testID: 'corner-unpeel',
    activeOffsetY: -6,
    onActivate: () => {
      'worklet';
      scheduleOnRN(markDragged);
    },
    onUpdate: (event) => {
      'worklet';
      const h = heightValue.value || 1;
      progress.value = Math.min(1, Math.max(0, 1 + event.translationY / h));
    },
    onDeactivate: (event) => {
      'worklet';
      const turn =
        progress.value < 1 - TURN_SHARE || event.velocityY < -TURN_VELOCITY;
      settle(turn ? 0 : 1, event.velocityY);
    },
  });

  const goalsStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: progress.value * heightValue.value }],
    // The lifted page casts a shadow on the one beneath while it moves.
    boxShadow:
      progress.value > 0.001
        ? '0px -10px 30px rgba(0, 0, 0, 0.18)'
        : '0px 0px 0px rgba(0, 0, 0, 0)',
  }));

  const onGoals = page === 'goals';

  return (
    <View
      style={styles.root}
      onLayout={(event) => {
        const next = event.nativeEvent.layout.height;
        heightValue.value = next;
        setHeight(next);
      }}
    >
      <View
        testID="page-today"
        style={[StyleSheet.absoluteFill, { backgroundColor: theme.background }]}
        accessibilityElementsHidden={onGoals}
        importantForAccessibility={onGoals ? 'no-hide-descendants' : 'auto'}
      >
        {today}
        <GestureDetector gesture={unpeel}>
          <View style={[styles.corner, { left: 0, bottom: insetBottom }]}>
            <Pressable
              testID="corner-goals"
              accessibilityRole="button"
              accessibilityLabel="Show goals"
              accessibilityHint="Swipe up or double tap to go back to goals"
              onPress={() => tap('goals')}
              style={StyleSheet.absoluteFill}
            >
              <Fold
                theme={theme}
                progress={progress}
                from={1}
                corner="bottom-left"
              />
            </Pressable>
          </View>
        </GestureDetector>
      </View>
      <Animated.View
        testID="page-goals"
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: theme.background },
          goalsStyle,
        ]}
        accessibilityElementsHidden={!onGoals}
        importantForAccessibility={onGoals ? 'auto' : 'no-hide-descendants'}
        pointerEvents={height > 0 && !onGoals ? 'box-none' : 'auto'}
      >
        {goals}
        <GestureDetector gesture={peel}>
          <View style={[styles.corner, { right: 0, top: insetTop }]}>
            <Pressable
              testID="corner-today"
              accessibilityRole="button"
              accessibilityLabel="Show today's tasks"
              accessibilityHint="Swipe down or double tap to see today's tasks"
              onPress={() => tap('today')}
              style={StyleSheet.absoluteFill}
            >
              <Fold
                theme={theme}
                progress={progress}
                from={0}
                corner="top-right"
              />
            </Pressable>
          </View>
        </GestureDetector>
      </Animated.View>
      <PageIndicator
        page={page}
        onPageChange={onPageChange}
        bottom={insetBottom}
      />
    </View>
  );
}

/**
 * A dog-eared page corner: the flap folded over the page, and the triangle
 * of the page beneath that the fold uncovers. Grows while it is peeled.
 */
function Fold({
  theme,
  progress,
  from,
  corner,
}: {
  theme: Theme;
  progress: SharedValue<number>;
  /** The progress value where this corner rests. */
  from: number;
  corner: 'top-right' | 'bottom-left';
}) {
  const style = useAnimatedStyle(() => {
    const peeled = Math.min(1, Math.abs(progress.value - from) * 4);
    const size = CORNER + CORNER_GROW * peeled;
    return {
      borderTopWidth: size,
      borderLeftWidth: size,
    };
  }, [from]);
  // The diagonal runs from the top left to the bottom right; the top-right
  // triangle is one border, the bottom-left the other.
  const flap = theme.dark ? theme.surfaceMuted : theme.surface;
  const beneath = theme.dark ? '#2E2E33' : '#E4E4E0';
  const topRight = corner === 'top-right' ? beneath : flap;
  const bottomLeft = corner === 'top-right' ? flap : beneath;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.fold,
        corner === 'top-right' ? styles.foldTopRight : styles.foldBottomLeft,
        { borderTopColor: topRight, borderLeftColor: bottomLeft },
        style,
      ]}
    />
  );
}

/** Which page is showing; tap a label to turn to it. */
function PageIndicator({
  page,
  onPageChange,
  bottom,
}: {
  page: Page;
  onPageChange(page: Page): void;
  bottom: number;
}) {
  const theme = useTheme();
  const item = (value: Page, label: string) => {
    const active = page === value;
    return (
      <Pressable
        testID={`page-indicator-${value}`}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        onPress={() => onPageChange(value)}
        style={[
          styles.indicatorItem,
          { backgroundColor: active ? theme.primaryFill : 'transparent' },
        ]}
      >
        <Text
          style={[
            styles.indicatorText,
            { color: active ? theme.onPrimary : theme.textSecondary },
          ]}
        >
          {label}
        </Text>
      </Pressable>
    );
  };
  return (
    <View
      pointerEvents="box-none"
      style={[styles.indicatorRow, { bottom: bottom + 4 }]}
    >
      <View
        accessibilityRole="tablist"
        style={[
          styles.indicator,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        {item('goals', 'Goals')}
        {item('today', 'Today')}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    overflow: 'hidden',
  },
  corner: {
    position: 'absolute',
    width: CORNER_HIT,
    height: CORNER_HIT,
  },
  fold: {
    position: 'absolute',
    width: 0,
    height: 0,
  },
  foldTopRight: {
    top: 0,
    right: 0,
  },
  foldBottomLeft: {
    bottom: 0,
    left: 0,
  },
  indicatorRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  indicator: {
    flexDirection: 'row',
    height: INDICATOR_HEIGHT,
    borderRadius: INDICATOR_HEIGHT / 2,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 3,
    gap: 2,
  },
  indicatorItem: {
    height: INDICATOR_HEIGHT - 6 - StyleSheet.hairlineWidth * 2,
    borderRadius: (INDICATOR_HEIGHT - 6) / 2,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  indicatorText: {
    fontSize: 12,
    fontWeight: '600',
  },
});
