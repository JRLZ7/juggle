import { useEffect, useRef, useState } from 'react';
import {
  Pressable,
  type StyleProp,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { useKeys } from '@/shortcuts/use-keys';
import { hasKeyboard } from '@/shortcuts/use-shortcuts';
import { DURATION, GLIDE } from '@/theme/motion';
import { type Theme, withOpacity } from '@/theme/tokens';

/** Once it is fully there. */
const TOAST_MS = 4000;
/** How far it slides up as it appears. */
const SLIDE = 14;

export interface ToastState {
  id: number;
  text: string;
  /** Missing when there is nothing to undo. */
  undo?(): void;
}

/** A short message, mostly with an Undo button, that goes away by itself. */
export function Toast({
  toast,
  theme,
  testID = 'details',
  style,
  onDone,
}: {
  toast: ToastState | null;
  theme: Theme;
  /** Prefix of the test ids: `<testID>-toast` and `<testID>-undo`. */
  testID?: string;
  /** Where the toast sits; the bottom of its parent by default. */
  style?: StyleProp<ViewStyle>;
  onDone(): void;
}) {
  const undoKey = useKeys().undo;
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(
      () => doneRef.current(),
      DURATION.short + TOAST_MS,
    );
    return () => clearTimeout(timer);
  }, [toast]);

  // The last one stays drawn while it slides away.
  const [drawn, setDrawn] = useState(toast);
  if (toast && toast !== drawn) setDrawn(toast);
  const leaving = toast === null;
  const shown = useSharedValue(0);
  useEffect(() => {
    const glide = { duration: DURATION.short, easing: GLIDE };
    shown.value = leaving
      ? withTiming(0, glide, (finished) => {
          'worklet';
          if (finished) scheduleOnRN(setDrawn, null);
        })
      : withTiming(1, glide);
  }, [leaving, shown]);
  const slide = useAnimatedStyle(() => ({
    opacity: shown.value,
    transform: [{ translateY: (1 - shown.value) * SLIDE }],
  }));

  const current = toast ?? drawn;
  if (!current) return null;
  return (
    <View
      aria-hidden={leaving}
      pointerEvents={leaving ? 'none' : 'box-none'}
      style={[styles.wrap, style]}
    >
      <Animated.View
        testID={`${testID}-toast`}
        accessibilityRole="alert"
        style={[styles.toast, { backgroundColor: theme.primaryFill }, slide]}
      >
        <Text
          numberOfLines={1}
          style={[styles.text, { color: theme.onPrimary }]}
        >
          {current.text}
        </Text>
        {current.undo ? (
          <Pressable
            testID={`${testID}-undo`}
            accessibilityRole="button"
            onPress={() => {
              current.undo?.();
              onDone();
            }}
            hitSlop={10}
            style={styles.undoButton}
          >
            <Text style={[styles.undo, { color: theme.onPrimary }]}>Undo</Text>
            {undoKey && hasKeyboard() ? (
              <View
                testID={`${testID}-undo-key`}
                style={[
                  styles.key,
                  { backgroundColor: withOpacity(theme.onPrimary, 0.18) },
                ]}
              >
                <Text style={[styles.keyText, { color: theme.onPrimary }]}>
                  {undoKey}
                </Text>
              </View>
            ) : null}
          </Pressable>
        ) : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 16,
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  toast: {
    maxWidth: 420,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    boxShadow: '0 6px 20px rgba(0, 0, 0, 0.2)',
  },
  text: {
    flexShrink: 1,
    fontSize: 14,
  },
  undoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  key: {
    minWidth: 20,
    height: 20,
    borderRadius: 6,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
  },
  undo: {
    fontSize: 14,
    fontWeight: '700',
  },
});
