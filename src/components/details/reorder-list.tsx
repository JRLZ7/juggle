import Feather from '@expo/vector-icons/Feather';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  type SharedValue,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { Step } from '@/goals/goals';
import type { Theme } from '@/theme/tokens';

const ROW = 52;
const HOLD_MS = 250;
const SHIFT_MS = 160;

/**
 * Steps in edit mode: hold a row (or grab its handle) and drag it to a new
 * place. Rows have one fixed height so the drop slot is simple to work out.
 */
export function ReorderList({
  steps,
  theme,
  onDragging,
  onMove,
  onDelete,
}: {
  steps: Step[];
  theme: Theme;
  onDragging(dragging: boolean): void;
  onMove(from: number, to: number): void;
  onDelete(step: Step): void;
}) {
  const active = useSharedValue(-1);
  const target = useSharedValue(-1);
  const offset = useSharedValue(0);

  const drop = (from: number, to: number) => {
    onDragging(false);
    if (from !== to) onMove(from, to);
    // Rows render in their new order now; let them sit there unshifted.
    active.value = -1;
    target.value = -1;
    offset.value = 0;
  };

  return (
    <View testID="reorder-list" style={{ height: steps.length * ROW }}>
      {steps.map((step, index) => (
        <ReorderRow
          key={step.id}
          step={step}
          index={index}
          count={steps.length}
          theme={theme}
          active={active}
          target={target}
          offset={offset}
          onStart={() => onDragging(true)}
          onDrop={drop}
          onDelete={() => onDelete(step)}
        />
      ))}
    </View>
  );
}

function ReorderRow({
  step,
  index,
  count,
  theme,
  active,
  target,
  offset,
  onStart,
  onDrop,
  onDelete,
}: {
  step: Step;
  index: number;
  count: number;
  theme: Theme;
  active: SharedValue<number>;
  target: SharedValue<number>;
  offset: SharedValue<number>;
  onStart(): void;
  onDrop(from: number, to: number): void;
  onDelete(): void;
}) {
  const onActivate = () => {
    'worklet';
    active.value = index;
    target.value = index;
    offset.value = 0;
    scheduleOnRN(onStart);
  };
  const onUpdate = (event: { translationY: number }) => {
    'worklet';
    offset.value = event.translationY;
    target.value = Math.max(
      0,
      Math.min(count - 1, Math.round(index + event.translationY / ROW)),
    );
  };
  const onDeactivate = () => {
    'worklet';
    scheduleOnRN(onDrop, index, target.value);
  };
  // Hold anywhere on the row, or drag the handle straight away.
  const hold = usePanGesture({
    activateAfterLongPress: HOLD_MS,
    onActivate,
    onUpdate,
    onDeactivate,
  });
  const handle = usePanGesture({
    minDistance: 2,
    onActivate,
    onUpdate,
    onDeactivate,
  });

  // Other rows slide out of the way; set once per change so each slide
  // runs to the end instead of restarting every frame.
  const shift = useSharedValue(0);
  useAnimatedReaction(
    () => {
      const a = active.value;
      const t = target.value;
      if (a < 0 || a === index) return 0;
      if (a < index && index <= t) return -ROW;
      if (t <= index && index < a) return ROW;
      return 0;
    },
    (next, previous) => {
      if (next === previous) return;
      shift.value =
        active.value >= 0 ? withTiming(next, { duration: SHIFT_MS }) : next;
    },
    [index],
  );

  const style = useAnimatedStyle(() => {
    if (active.value === index) {
      return {
        zIndex: 10,
        borderRadius: 10,
        transform: [{ translateY: offset.value }, { scale: 1.02 }],
        boxShadow: '0 6px 18px rgba(0, 0, 0, 0.16)',
      };
    }
    return {
      zIndex: 0,
      borderRadius: 0,
      transform: [{ translateY: shift.value }, { scale: 1 }],
      boxShadow: '0 0 0 rgba(0, 0, 0, 0)',
    };
  }, [index]);

  return (
    <GestureDetector gesture={hold}>
      <Animated.View
        testID="reorder-row"
        style={[
          styles.row,
          {
            top: index * ROW,
            backgroundColor: theme.surface,
            borderColor: theme.border,
          },
          style,
        ]}
      >
        <Pressable
          testID="reorder-delete"
          accessibilityRole="button"
          accessibilityLabel={`Delete ${step.text}`}
          onPress={onDelete}
          hitSlop={8}
        >
          <Feather name="minus-circle" size={20} color={theme.danger} />
        </Pressable>
        <Text
          numberOfLines={1}
          style={[styles.text, { color: theme.textPrimary }]}
        >
          {step.text}
        </Text>
        <GestureDetector gesture={handle}>
          <View
            testID="reorder-handle"
            accessibilityLabel={`Move ${step.text}`}
            style={styles.handle}
          >
            <Feather name="menu" size={18} color={theme.textMuted} />
          </View>
        </GestureDetector>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  row: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: ROW,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  text: {
    flex: 1,
    fontSize: 15,
  },
  handle: {
    width: 40,
    height: ROW,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -8,
    cursor: 'grab',
  },
});
