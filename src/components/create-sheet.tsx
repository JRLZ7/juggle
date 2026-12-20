import Feather from '@expo/vector-icons/Feather';
import { useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  type LayoutChangeEvent,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  GestureDetector,
  GestureHandlerRootView,
  usePanGesture,
} from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import type { DeadlinePreset } from '@/goals/goals';
import { layout, useTheme } from '@/theme/tokens';

import { CARD_PADDING, CreateForm } from './create-form';
import type { CreateHostProps } from './create-host-props';

/** How far a swipe must travel, as a share of the card, to open or close. */
const SWIPE_SHARE = 0.25;
/** Upward or downward speed (points per second) that opens or closes. */
const SWIPE_VELOCITY = 500;
/** Card height used for the open threshold before the card is measured. */
const ESTIMATED_CARD_HEIGHT = 240;
const FLY_MS = 450;
const FADE_MS = 200;
/** Size of the circle the card shrinks into when no target is known. */
const FLY_DIAMETER = 96;
const CARD_RADIUS = 24;
const HANDLE_HEIGHT = 56;
/** Space between the card and the screen bottom (or the keyboard). */
const CARD_GAP = 12;
/** Share of the finger's travel the collapsed handle follows. */
const HANDLE_FOLLOW = 0.35;
const SPRING = { damping: 26, stiffness: 260, mass: 1 } as const;

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function CreateSheet({
  onCreate,
  emptyState,
  flyTarget,
}: CreateHostProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const [open, setOpen] = useState(emptyState);
  const [flying, setFlying] = useState<Rect | null>(null);
  const [keyboardShown, setKeyboardShown] = useState(false);
  // Read synchronously by submit and close, which can arrive before a render.
  const flyingRef = useRef(false);

  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const shown = Keyboard.addListener(
      ios ? 'keyboardWillShow' : 'keyboardDidShow',
      () => setKeyboardShown(true),
    );
    const hidden = Keyboard.addListener(
      ios ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setKeyboardShown(false),
    );
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);

  // Collapsed handle follows the finger while it is dragged up.
  const handleDrag = useSharedValue(0);
  // Open card: vertical offset from its resting place and opacity.
  const cardY = useSharedValue(emptyState ? 0 : window.height);
  const cardOpacity = useSharedValue(1);
  const cardHeight = useSharedValue(ESTIMATED_CARD_HEIGHT);
  const placed = useRef(emptyState);
  const cardRect = useRef<Rect | null>(null);
  // Panel-to-bubble ghost that replaces the card during the fly-up.
  const ghostX = useSharedValue(0);
  const ghostY = useSharedValue(0);
  const ghostW = useSharedValue(0);
  const ghostH = useSharedValue(0);
  const ghostRadius = useSharedValue(CARD_RADIUS);
  const ghostOpacity = useSharedValue(1);

  /** Opens the sheet; `lift` is how far the handle was dragged up (<= 0). */
  const show = (lift: number) => {
    placed.current = false;
    cardOpacity.value = 1;
    // Where the card starts is decided once it is measured, see onCardLayout.
    cardY.value = window.height + lift;
    handleDrag.value = 0;
    setOpen(true);
  };

  const hide = () => {
    flyingRef.current = false;
    setOpen(false);
    setFlying(null);
    handleDrag.value = 0;
  };

  const close = () => {
    if (flyingRef.current) return;
    Keyboard.dismiss();
    if (reducedMotion) {
      cardOpacity.value = withTiming(0, { duration: FADE_MS }, (done) => {
        'worklet';
        if (done) scheduleOnRN(hide);
      });
      return;
    }
    // All the way off screen, wherever the keyboard left the card.
    cardY.value = withTiming(
      window.height,
      { duration: 260, easing: Easing.in(Easing.quad) },
      (done) => {
        'worklet';
        if (done) scheduleOnRN(hide);
      },
    );
  };

  const onCardLayout = (event: LayoutChangeEvent) => {
    const { x, y, width, height } = event.nativeEvent.layout;
    cardRect.current = { x, y, width, height };
    cardHeight.value = height;
    if (placed.current) return;
    placed.current = true;
    if (reducedMotion) {
      cardY.value = 0;
      return;
    }
    // Start with the card's top where the lifted handle's top is, so a swipe
    // hands over without a jump. The handle rests CARD_GAP higher than the
    // card's bottom edge (home pads the handle by insets.bottom + 24).
    const lift = cardY.value - window.height;
    cardY.value = Math.max(0, height - HANDLE_HEIGHT - CARD_GAP + lift);
    cardY.value = withSpring(0, SPRING);
  };

  const finishCreate = (text: string, preset: DeadlinePreset) => {
    onCreate(text, preset);
    hide();
  };

  const handleCreate = (text: string, preset: DeadlinePreset) => {
    // A second submit during the fly-up would cancel the first one's timing.
    if (flyingRef.current) return;
    Keyboard.dismiss();
    const rect = cardRect.current;
    if (reducedMotion || !rect) {
      onCreate(text, preset);
      close();
      return;
    }
    // Into the spot the new bubble will take, or the screen center.
    const target = flyTarget?.(text, preset) ?? {
      x: window.width / 2,
      y: window.height / 2,
      diameter: FLY_DIAMETER,
    };
    const size = target.diameter;
    ghostX.value = rect.x;
    ghostY.value = rect.y;
    ghostW.value = rect.width;
    ghostH.value = rect.height;
    ghostRadius.value = CARD_RADIUS;
    ghostOpacity.value = 1;
    cardOpacity.value = 0;
    flyingRef.current = true;
    setFlying(rect);

    const timing = { duration: FLY_MS, easing: Easing.inOut(Easing.cubic) };
    ghostX.value = withTiming(target.x - size / 2, timing);
    ghostY.value = withTiming(target.y - size / 2, timing);
    ghostW.value = withTiming(size, timing);
    ghostH.value = withTiming(size, timing);
    ghostRadius.value = withTiming(size / 2, timing);
    ghostOpacity.value = withTiming(
      0,
      { duration: FLY_MS, easing: Easing.in(Easing.quad) },
      (done) => {
        'worklet';
        if (done) scheduleOnRN(finishCreate, text, preset);
      },
    );
  };

  const handlePan = usePanGesture({
    testID: 'sheet-handle-pan',
    activeOffsetY: -10,
    failOffsetX: [-20, 20],
    onUpdate: (event) => {
      'worklet';
      // Rubber band: the handle lifts a little, then resists.
      handleDrag.value = Math.min(0, event.translationY) * HANDLE_FOLLOW;
    },
    onDeactivate: (event) => {
      'worklet';
      const travel = -event.translationY;
      if (
        travel > ESTIMATED_CARD_HEIGHT * SWIPE_SHARE ||
        event.velocityY < -SWIPE_VELOCITY
      ) {
        scheduleOnRN(show, handleDrag.value);
      } else {
        handleDrag.value = withSpring(0, SPRING);
      }
    },
  });

  const cardPan = usePanGesture({
    testID: 'sheet-card-pan',
    enabled: flying === null,
    activeOffsetY: 10,
    failOffsetX: [-20, 20],
    onUpdate: (event) => {
      'worklet';
      cardY.value = Math.max(0, event.translationY);
    },
    onDeactivate: (event) => {
      'worklet';
      if (
        event.translationY > cardHeight.value * SWIPE_SHARE ||
        event.velocityY > SWIPE_VELOCITY
      ) {
        scheduleOnRN(close);
      } else {
        cardY.value = withSpring(0, SPRING);
      }
    },
  });

  const handleStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: handleDrag.value }],
  }));
  const cardStyle = useAnimatedStyle(() => ({
    opacity: cardOpacity.value,
    transform: [{ translateY: cardY.value }],
  }));
  const ghostStyle = useAnimatedStyle(() => ({
    left: ghostX.value,
    top: ghostY.value,
    width: ghostW.value,
    height: ghostH.value,
    borderRadius: ghostRadius.value,
    opacity: ghostOpacity.value,
  }));

  const cardWidth = Math.min(
    layout.maxContentWidth,
    window.width - insets.left - insets.right - layout.screenPadding * 2,
  );
  const surface = { backgroundColor: theme.surface, borderColor: theme.border };

  return (
    <View style={styles.root}>
      <GestureDetector gesture={handlePan}>
        <Animated.View style={handleStyle}>
          <Pressable
            testID="sheet-handle"
            accessibilityRole="button"
            accessibilityLabel="New goal"
            accessibilityHint="Swipe up or double tap to add a goal"
            onPress={() => show(0)}
            style={({ pressed }) => [
              styles.handle,
              surface,
              { opacity: pressed || open ? 0.7 : 1 },
            ]}
          >
            <View
              style={[styles.grabber, { backgroundColor: theme.textMuted }]}
            />
            <View style={styles.handleRow}>
              <Text style={[styles.handleText, { color: theme.textSecondary }]}>
                New goal
              </Text>
              <Feather name="chevron-up" size={18} color={theme.textMuted} />
            </View>
          </Pressable>
        </Animated.View>
      </GestureDetector>

      <Modal
        visible={open}
        transparent
        animationType="none"
        statusBarTranslucent
        onRequestClose={close}
      >
        <GestureHandlerRootView style={styles.fill}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.overlay}
          >
            <Pressable
              testID="sheet-backdrop"
              accessibilityRole="button"
              accessibilityLabel="Close"
              onPress={close}
              disabled={flying !== null}
              style={StyleSheet.absoluteFill}
            />
            <GestureDetector gesture={cardPan}>
              <Animated.View
                testID="sheet-card"
                onLayout={onCardLayout}
                style={[
                  styles.card,
                  surface,
                  {
                    width: cardWidth,
                    // KeyboardAvoidingView already lifts the card above the
                    // keyboard, which covers the home indicator area.
                    marginBottom: keyboardShown
                      ? CARD_GAP
                      : insets.bottom + CARD_GAP,
                  },
                  // Touches pass through the hidden card during the fly-up.
                  flying ? styles.inert : null,
                  cardStyle,
                ]}
              >
                <View
                  style={[styles.grabber, { backgroundColor: theme.textMuted }]}
                />
                {emptyState ? (
                  <Text
                    accessibilityRole="header"
                    style={[styles.heading, { color: theme.textPrimary }]}
                  >
                    What do you want to pursue?
                  </Text>
                ) : null}
                <CreateForm onCreate={handleCreate} showLabel={!emptyState} />
              </Animated.View>
            </GestureDetector>
          </KeyboardAvoidingView>
          {flying ? (
            <Animated.View
              testID="sheet-ghost"
              style={[styles.ghost, styles.inert, surface, ghostStyle]}
            />
          ) : null}
        </GestureHandlerRootView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
  },
  handle: {
    height: HANDLE_HEIGHT,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  grabber: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    opacity: 0.5,
  },
  handleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  handleText: {
    fontSize: 15,
    fontWeight: '500',
  },
  fill: {
    flex: 1,
  },
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  card: {
    alignSelf: 'center',
    borderRadius: CARD_RADIUS,
    borderWidth: StyleSheet.hairlineWidth,
    padding: CARD_PADDING,
    paddingTop: 10,
    gap: 14,
  },
  heading: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '600',
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  inert: {
    pointerEvents: 'none',
  },
  ghost: {
    position: 'absolute',
    borderWidth: StyleSheet.hairlineWidth,
  },
});
