import { useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  interpolate,
  type SharedValue,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { BubbleFace } from '@/components/bubble-face';
import { DetailsContent, type DetailsPage } from '@/components/details/content';
import { type Goal, type GoalDetails, isOverdue } from '@/goals/goals';
import { todayCount } from '@/goals/plan';
import { useKeyboardTop } from '@/hooks/use-keyboard-top';
import { hasTyped, leaveField, useShortcuts } from '@/shortcuts/use-shortcuts';
import { DURATION, GLIDE, GLIDE_FROM } from '@/theme/motion';
import { useTheme } from '@/theme/tokens';

/** Where the card grows from, on screen: a bubble, or a dot for a row. */
export interface BubbleOrigin {
  x: number;
  y: number;
  diameter: number;
  /** The bubble's label size. Missing for a dot, which shows no face. */
  fontSize?: number;
}

const FADE_MS = 200;
/**
 * How far along the way each part shows, from bubble (0) to card (1). The
 * bubble's face hands over to the content partway, and the other way around on
 * close, so neither lingers and the card is never blank.
 */
const SHELL_IN = [0, 0.15];
const FACE_OUT = [0.05, 0.45];
const CONTENT_IN = [0.35, 0.9];
const SPRING = { damping: 26, stiffness: 260, mass: 1 } as const;

const CARD_RADIUS = 28;
const WIDTH_SHARE = 0.92;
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
  reservedRight = 0,
  focus,
  now,
  glided = false,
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
  /** Width taken by Today; the card is centered in what is left. */
  reservedRight?: number;
  focus: SharedValue<number>;
  now: Date;
  /** The bubble was already moving, so the card carries on from there. */
  glided?: boolean;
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
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const keyboardTop = useKeyboardTop();
  const web = Platform.OS === 'web';

  // Target card rect, in window coordinates.
  const reserved = useSharedValue(reservedRight);
  const sides = useDerivedValue(() => {
    const room =
      window.width - insets.left - Math.max(reserved.value, insets.right);
    const width = Math.min(room * WIDTH_SHARE, MAX_CARD_WIDTH);
    const left = insets.left + (room - width) / 2;
    // On whole pixels at rest, for sharp text; in between it would stutter.
    const resting = reserved.value === reservedRight;
    return { width, left: resting ? Math.round(left) : left };
  }, [window.width, insets.left, insets.right, reservedRight]);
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
    insets.top +
    Math.round((window.height - insets.top - insets.bottom - restHeight) / 2);
  const keyboardUp = keyboardTop !== null && keyboardTop < window.height;
  const top = keyboardUp ? Math.min(restTop, insets.top + CARD_GAP) : restTop;
  const height = keyboardUp
    ? Math.min(restHeight, keyboardTop - CARD_GAP - top)
    : restHeight;

  const toTop = useSharedValue(top);
  const toHeight = useSharedValue(height);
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
    const timing = { duration: DURATION.short, easing: GLIDE };
    toTop.value = withTiming(top, timing);
    toHeight.value = withTiming(height, timing);
  }, [top, height, toTop, toHeight, natural]);

  // Today opening or closing beside the card moves it to its new center.
  useEffect(() => {
    reserved.value = reducedMotion
      ? reservedRight
      : withTiming(reservedRight, { duration: DURATION.long, easing: GLIDE });
  }, [reserved, reservedRight, reducedMotion]);

  // Open: grow from the bubble. Every part follows `focus`.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once on open
  useEffect(() => {
    if (reducedMotion) {
      focus.value = 1;
      fade.value = withTiming(1, { duration: FADE_MS });
      return;
    }
    focus.value = 0;
    focus.value = withTiming(1, {
      duration: DURATION.card,
      easing: glided ? GLIDE_FROM : GLIDE,
    });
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
    const glide = { duration: DURATION.card, easing: GLIDE };
    dragY.value = withTiming(0, glide);
    focus.value = withTiming(0, glide, done);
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

  const dimStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, focus.value) * fade.value,
  }));
  const size = useDerivedValue(() => {
    const p = focus.value;
    return {
      width: interpolate(p, [0, 1], [from.size, sides.value.width]),
      height: interpolate(p, [0, 1], [from.size, toHeight.value]),
    };
  }, [from.size]);
  // Placed by a transform, like the bubble, so both land on the same pixels.
  const cardStyle = useAnimatedStyle(() => {
    const p = focus.value;
    return {
      width: size.value.width,
      height: size.value.height,
      opacity: fade.value,
      transform: [
        { translateX: interpolate(p, [0, 1], [from.left, sides.value.left]) },
        {
          translateY:
            interpolate(p, [0, 1], [from.top, toTop.value]) + dragY.value,
        },
      ],
    };
  }, [from.left, from.top]);
  // Rounded for the size it has by then, so its corners stay close to the
  // bubble's ring until that has faded.
  const radiusStyle = useAnimatedStyle(() => {
    const round = Math.min(size.value.width, size.value.height) / 2;
    return {
      borderRadius: interpolate(focus.value, [0, 1], [round, CARD_RADIUS]),
    };
  });
  const shellStyle = useAnimatedStyle(() => ({
    opacity: interpolate(focus.value, SHELL_IN, [0, 1], 'clamp'),
  }));
  // The face grows with the card, from the size and place of the bubble.
  const faceStyle = useAnimatedStyle(() => {
    const { width, height } = size.value;
    return {
      opacity: interpolate(focus.value, FACE_OUT, [1, 0], 'clamp'),
      transform: [
        { translateX: (width - from.size) / 2 },
        { translateY: (height - from.size) / 2 },
        { scale: Math.min(width, height) / from.size },
      ],
    };
  }, [from.size]);
  const contentStyle = useAnimatedStyle(() => ({
    opacity: interpolate(focus.value, CONTENT_IN, [0, 1], 'clamp'),
    width: sides.value.width,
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
          style={[
            styles.shell,
            { backgroundColor: theme.surface, borderColor: theme.border },
            radiusStyle,
            shellStyle,
          ]}
        />
        <Animated.View style={[styles.clip, radiusStyle]}>
          {origin.fontSize ? (
            <Animated.View
              testID="details-face"
              // Only a picture of the bubble, so nothing reads it out.
              aria-hidden
              pointerEvents="none"
              style={[styles.face, faceStyle]}
            >
              <BubbleFace
                goal={goal}
                size={origin.diameter}
                fontSize={origin.fontSize}
                overdue={isOverdue(goal, now)}
                today={todayCount(goal, now)}
              />
            </Animated.View>
          ) : null}
          <Animated.View style={contentStyle}>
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
    left: 0,
    top: 0,
  },
  shell: {
    ...StyleSheet.absoluteFill,
    borderWidth: StyleSheet.hairlineWidth,
    boxShadow: '0 12px 40px rgba(0, 0, 0, 0.18)',
  },
  // Centers the content, which is wider than the card until it has grown.
  clip: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    overflow: 'hidden',
  },
  face: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
});
