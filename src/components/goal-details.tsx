import { useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  interpolate,
  interpolateColor,
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { DetailsContent, type DetailsPage } from '@/components/details/content';
import { RING_SHARE, TRACK_OPACITY } from '@/components/progress-ring';
import type { Goal, GoalDetails } from '@/goals/goals';
import { dayProgress, todayCount } from '@/goals/plan';
import { useKeyboardTop } from '@/hooks/use-keyboard-top';
import { hasTyped, leaveField, useShortcuts } from '@/shortcuts/use-shortcuts';
import { useTheme, withOpacity } from '@/theme/tokens';

/** Where the card grows from: the bubble's center and size on screen. */
export interface BubbleOrigin {
  x: number;
  y: number;
  diameter: number;
  /** The bubble's label size, so the label fades out from where it was. */
  fontSize: number;
}

const MORPH_MS = 420;
const CLOSE_MS = 360;
const CONTENT_DELAY_MS = 200;
const CONTENT_FADE_MS = 220;
const CONTENT_OUT_MS = 120;
const FADE_MS = 200;
const KEYBOARD_MS = 250;
/** Close to iOS sheet motion: quick start, long soft landing. */
const EASE = Easing.bezier(0.32, 0.72, 0, 1);
const SPRING = { damping: 26, stiffness: 260, mass: 1 } as const;

const CARD_RADIUS = 28;
const PHONE_WIDTH_SHARE = 0.92;
const MAX_CARD_WIDTH = 560;
const PHONE_CARD_HEIGHT = 680;
const WEB_CARD_HEIGHT = 700;
const CARD_GAP = 8;
const SWIPE_DISTANCE = 120;
const SWIPE_VELOCITY = 800;

/**
 * A goal's details: the tapped bubble grows in place into a card, and
 * shrinks back into it on close. `focus` runs 0 (bubble) to 1 (card); the
 * field reads it too, so other bubbles step back while the card is open.
 */
export function GoalDetailsCard({
  goal,
  origin,
  focus,
  now,
  openDeadline = false,
  onUpdate,
  onFocusStep,
  onToggleFocus,
  onDone,
  onReopen,
  onRefine,
  onClosing,
  onClosed,
}: {
  goal: Goal;
  origin: BubbleOrigin;
  focus: SharedValue<number>;
  now: Date;
  /** Opens with the deadline editor showing. */
  openDeadline?: boolean;
  onUpdate(id: string, patch: GoalDetails): void;
  /** Makes a step the one focus across all goals; null clears it. */
  onFocusStep?(stepId: string | null): void;
  /** Focuses the goal, or unfocuses it. */
  onToggleFocus(): void;
  /** Marks the goal as done. */
  onDone(): void;
  /** Opens a done goal again; `before` is how it was, if known. */
  onReopen(before?: Goal): void;
  /** Asks the person's AI app to help; missing when there can be none. */
  onRefine?(): void;
  /** About to shrink: the last moment to say where to. */
  onClosing?(): void;
  onClosed(): void;
}) {
  const theme = useTheme();
  const tint = theme.tints[goal.tint];
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const keyboardTop = useKeyboardTop();
  const web = Platform.OS === 'web';

  // Target card rect, in window coordinates.
  const width = Math.min(window.width * PHONE_WIDTH_SHARE, MAX_CARD_WIDTH);
  const left = (window.width - width) / 2;
  const available = window.height - insets.top - insets.bottom - CARD_GAP * 4;
  // The card hugs its content, up to a phone or web cap.
  const [natural, setNatural] = useState<number | null>(null);
  const [page, setPage] = useState<DetailsPage>('main');
  // The card sizes to its content (up to the cap), so a short See all
  // page gets a short card instead of empty space.
  const onNaturalHeight = setNatural;
  const escapeRef = useRef<(() => boolean) | null>(null);
  const restHeight = Math.min(
    natural ?? Number.POSITIVE_INFINITY,
    web ? WEB_CARD_HEIGHT : PHONE_CARD_HEIGHT,
    available,
  );
  const restTop =
    insets.top + (window.height - insets.top - insets.bottom - restHeight) / 2;
  const keyboardUp = keyboardTop !== null && keyboardTop < window.height;
  const top = keyboardUp ? Math.min(restTop, insets.top + CARD_GAP) : restTop;
  const height = keyboardUp
    ? Math.min(restHeight, keyboardTop - CARD_GAP - top)
    : restHeight;

  const toTop = useSharedValue(top);
  const toHeight = useSharedValue(height);
  const content = useSharedValue(reducedMotion ? 1 : 0);
  const fade = useSharedValue(reducedMotion ? 0 : 1);
  const dragY = useSharedValue(0);
  const closing = useRef(false);
  const measured = useRef(false);

  useEffect(() => {
    // The first measurement lands mid-morph, so it takes effect at once.
    if (!measured.current && natural !== null) {
      measured.current = true;
      toTop.value = top;
      toHeight.value = height;
      return;
    }
    const timing = { duration: KEYBOARD_MS, easing: Easing.out(Easing.cubic) };
    toTop.value = withTiming(top, timing);
    toHeight.value = withTiming(height, timing);
  }, [top, height, toTop, toHeight, natural]);

  // Open: grow from the bubble, then bring the content in.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once on open
  useEffect(() => {
    if (reducedMotion) {
      focus.value = 1;
      fade.value = withTiming(1, { duration: FADE_MS });
      return;
    }
    focus.value = 0;
    focus.value = withTiming(1, { duration: MORPH_MS, easing: EASE });
    content.value = withDelay(
      CONTENT_DELAY_MS,
      withTiming(1, { duration: CONTENT_FADE_MS }),
    );
  }, []);

  const close = () => {
    if (closing.current) return;
    closing.current = true;
    onClosing?.();
    Keyboard.dismiss();
    const done = (finished?: boolean) => {
      'worklet';
      if (finished) scheduleOnRN(onClosed);
    };
    if (reducedMotion) {
      fade.value = withTiming(0, { duration: FADE_MS }, (finished) => {
        'worklet';
        if (finished) focus.value = 0;
        done(finished);
      });
      return;
    }
    // A done goal has no bubble to shrink back into, so it fades away.
    if (goal.doneAt) {
      focus.value = withDelay(FADE_MS, withTiming(0, { duration: FADE_MS }));
      fade.value = withTiming(0, { duration: FADE_MS }, done);
      return;
    }
    content.value = withTiming(0, { duration: CONTENT_OUT_MS });
    dragY.value = withTiming(0, { duration: CLOSE_MS, easing: EASE });
    focus.value = withDelay(
      CONTENT_OUT_MS / 2,
      withTiming(0, { duration: CLOSE_MS, easing: EASE }, done),
    );
  };

  const closeRef = useRef(close);
  closeRef.current = close;
  useShortcuts({
    // One level at a time: a menu or page, then the field, then the card. An
    // empty field has nothing to go back from.
    Escape: () => {
      if (escapeRef.current?.()) return;
      if (hasTyped()) leaveField();
      else close();
    },
  });

  const closeFromGesture = () => closeRef.current();
  const pan = usePanGesture({
    testID: 'details-pan',
    enabled: !web && !keyboardUp && page === 'main',
    activeOffsetY: 12,
    failOffsetX: [-20, 20],
    onUpdate: (event) => {
      'worklet';
      dragY.value = Math.max(0, event.translationY);
    },
    onDeactivate: (event) => {
      'worklet';
      if (
        event.translationY > SWIPE_DISTANCE ||
        event.velocityY > SWIPE_VELOCITY
      ) {
        scheduleOnRN(closeFromGesture);
      } else {
        dragY.value = withSpring(0, SPRING);
      }
    },
  });

  const from = {
    left: origin.x - origin.diameter / 2,
    top: origin.y - origin.diameter / 2,
    size: origin.diameter,
  };
  const line =
    dayProgress(todayCount(goal, now)) < 1
      ? withOpacity(tint.line, TRACK_OPACITY)
      : tint.line;
  const lineWidth = origin.diameter * RING_SHARE;
  const border = theme.border;
  const surface = theme.surface;

  const dimStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, focus.value) * fade.value,
  }));
  const cardStyle = useAnimatedStyle(() => {
    const p = focus.value;
    return {
      left: interpolate(p, [0, 1], [from.left, left]),
      top: interpolate(p, [0, 1], [from.top, toTop.value]),
      width: interpolate(p, [0, 1], [from.size, width]),
      height: interpolate(p, [0, 1], [from.size, toHeight.value]),
      borderRadius: interpolate(p, [0, 1], [from.size / 2, CARD_RADIUS]),
      backgroundColor: surface,
      borderColor: interpolateColor(p, [0, 0.7], [line, border]),
      borderWidth: interpolate(
        p,
        [0, 0.7],
        [lineWidth, StyleSheet.hairlineWidth],
        'clamp',
      ),
      opacity: fade.value,
      transform: [{ translateY: dragY.value }],
    };
  }, [
    from.left,
    from.top,
    from.size,
    left,
    width,
    line,
    lineWidth,
    border,
    surface,
  ]);
  const labelStyle = useAnimatedStyle(() => ({
    opacity: interpolate(focus.value, [0, 0.3], [1, 0], 'clamp'),
  }));
  const contentStyle = useAnimatedStyle(() => ({
    opacity: content.value,
    height: toHeight.value,
  }));

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: theme.dark
              ? 'rgba(0,0,0,0.5)'
              : 'rgba(20,20,24,0.22)',
          },
          dimStyle,
        ]}
      >
        <Pressable
          testID="details-dim"
          accessibilityRole="button"
          accessibilityLabel="Close details"
          onPress={close}
          style={[StyleSheet.absoluteFill, styles.dim]}
        />
      </Animated.View>
      <Animated.View testID="details-card" style={[styles.card, cardStyle]}>
        <Animated.View
          pointerEvents="none"
          style={[styles.ghostLabel, labelStyle]}
        >
          <Text
            numberOfLines={3}
            style={[
              styles.ghostText,
              {
                color: theme.textPrimary,
                maxWidth: origin.diameter * 0.84,
                fontSize: origin.fontSize,
                lineHeight: Math.round(origin.fontSize * 1.3),
              },
            ]}
          >
            {goal.text}
          </Text>
        </Animated.View>
        <Animated.View style={[{ width }, contentStyle]}>
          <DetailsContent
            goal={goal}
            theme={theme}
            now={now}
            initialDeadlineOpen={openDeadline}
            page={page}
            onPage={setPage}
            keyboardTop={keyboardUp ? keyboardTop : null}
            headerGesture={pan}
            escapeRef={escapeRef}
            onNaturalHeight={onNaturalHeight}
            onUpdate={(patch) => onUpdate(goal.id, patch)}
            onFocusStep={onFocusStep}
            onToggleFocus={onToggleFocus}
            onDone={onDone}
            onReopen={onReopen}
            onRefine={onRefine}
            onClose={close}
          />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  dim: {
    cursor: 'auto',
  },
  card: {
    position: 'absolute',
    overflow: 'hidden',
    boxShadow: '0 12px 40px rgba(0, 0, 0, 0.18)',
  },
  ghostLabel: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ghostText: {
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '500',
    textAlign: 'center',
  },
});
