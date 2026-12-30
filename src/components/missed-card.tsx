import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import type { Goal } from '@/goals/goals';
import { DURATION, GLIDE } from '@/theme/motion';
import { useTheme } from '@/theme/tokens';

/**
 * A calm note that a goal's deadline passed. Progress is never touched; the
 * person can set a new deadline or leave it for now.
 */
export function MissedCard({
  goal,
  onNewDeadline,
  onDismiss,
}: {
  goal: Goal;
  onNewDeadline(): void;
  onDismiss(): void;
}) {
  const theme = useTheme();
  const tint = theme.tints[goal.tint];
  const reducedMotion = useReducedMotion();
  const shown = useSharedValue(reducedMotion ? 1 : 0);

  useEffect(() => {
    shown.value = withTiming(1, {
      duration: reducedMotion ? 150 : DURATION.medium,
      easing: GLIDE,
    });
  }, [shown, reducedMotion]);

  const style = useAnimatedStyle(() => ({
    opacity: shown.value,
    transform: [{ translateY: (1 - shown.value) * -16 }],
  }));

  return (
    <Animated.View
      testID="missed-card"
      accessibilityRole="alert"
      style={[
        styles.card,
        { backgroundColor: theme.surface, borderColor: theme.border },
        style,
      ]}
    >
      <View style={styles.goalLine}>
        <View style={[styles.dot, { backgroundColor: tint.line }]} />
        <Text
          numberOfLines={1}
          style={[styles.goal, { color: theme.textSecondary }]}
        >
          {goal.text}
        </Text>
      </View>
      <Text style={[styles.title, { color: theme.textPrimary }]}>
        This deadline passed. The goal is still yours.
      </Text>
      <View style={styles.actions}>
        <Pressable
          testID="missed-new-deadline"
          accessibilityRole="button"
          onPress={onNewDeadline}
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: theme.primaryFill, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <Text style={[styles.buttonText, { color: theme.onPrimary }]}>
            Set a new deadline
          </Text>
        </Pressable>
        <Pressable
          testID="missed-not-now"
          accessibilityRole="button"
          onPress={onDismiss}
          style={({ pressed }) => [
            styles.button,
            styles.quiet,
            {
              backgroundColor: theme.surfaceMuted,
              opacity: pressed ? 0.7 : 1,
            },
          ]}
        >
          <Text
            numberOfLines={1}
            style={[styles.buttonText, { color: theme.textPrimary }]}
          >
            Not now
          </Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    gap: 10,
    boxShadow: '0 12px 40px rgba(0, 0, 0, 0.16)',
  },
  goalLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  goal: {
    flexShrink: 1,
    fontSize: 13,
    fontWeight: '500',
  },
  title: {
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '600',
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  button: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  quiet: {
    flex: 0,
    flexShrink: 0,
    minWidth: 104,
    paddingHorizontal: 20,
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '600',
  },
});
