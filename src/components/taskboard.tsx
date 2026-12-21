import Feather from '@expo/vector-icons/Feather';
import { useEffect, useRef, useState } from 'react';
import {
  type GestureResponderEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import type { Goal, Step } from '@/goals/goals';
import type { Task } from '@/goals/tasks';
import { useTheme } from '@/theme/tokens';

/** How long a ticked circle shows its check before the step moves on. */
const FINISH_MS = 420;
const CIRCLE = 26;
const DOT = 8;

/** Where a row was on screen, for the details card to grow from. */
export interface RowOrigin {
  x: number;
  y: number;
}

/**
 * Today's tasks: the top open step of each goal, in priority order. Tick the
 * circle to finish a step; tap a row to open its goal.
 */
export function Taskboard({
  tasks,
  onFinish,
  onOpen,
  style,
  insetTop = 0,
  insetBottom = 0,
}: {
  tasks: readonly Task[];
  onFinish(goal: Goal, step: Step): void;
  onOpen(goalId: string, origin: RowOrigin | null): void;
  style?: ViewStyle;
  insetTop?: number;
  insetBottom?: number;
}) {
  const theme = useTheme();
  const open = tasks.filter((task) => task.step !== null).length;
  return (
    <View testID="taskboard" style={[styles.root, style]}>
      <View style={[styles.header, { paddingTop: insetTop }]}>
        <Text
          accessibilityRole="header"
          style={[styles.title, { color: theme.textPrimary }]}
        >
          Today
        </Text>
        {tasks.length > 0 ? (
          <Text style={[styles.count, { color: theme.textMuted }]}>
            {open === 1 ? '1 step' : `${open} steps`}
          </Text>
        ) : null}
      </View>
      {tasks.length === 0 ? (
        <Text style={[styles.empty, { color: theme.textSecondary }]}>
          Add a goal and its next step shows up here.
        </Text>
      ) : (
        <ScrollView
          style={styles.list}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: insetBottom + 12 },
          ]}
        >
          {tasks.map((task) => (
            <TaskRow
              key={task.goal.id}
              task={task}
              onFinish={onFinish}
              onOpen={onOpen}
            />
          ))}
        </ScrollView>
      )}
    </View>
  );
}

function TaskRow({
  task,
  onFinish,
  onOpen,
}: {
  task: Task;
  onFinish(goal: Goal, step: Step): void;
  onOpen(goalId: string, origin: RowOrigin | null): void;
}) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const tint = theme.tints[task.goal.tint];
  const { goal, step } = task;
  const [ticked, setTicked] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const done = step !== null && ticked === step.id;

  const finish = () => {
    if (!step || ticked) return;
    if (reducedMotion) {
      onFinish(goal, step);
      return;
    }
    setTicked(step.id);
    timer.current = setTimeout(() => {
      setTicked(null);
      onFinish(goal, step);
    }, FINISH_MS);
  };

  // The card grows from where the row was touched.
  const open = (event: GestureResponderEvent) => {
    const { pageX, pageY } = event.nativeEvent ?? {};
    onOpen(
      goal.id,
      typeof pageX === 'number' && typeof pageY === 'number'
        ? { x: pageX, y: pageY }
        : null,
    );
  };

  return (
    <Pressable
      testID={`task-${goal.id}`}
      accessibilityRole="button"
      accessibilityLabel={
        step ? `${step.text}, ${goal.text}` : `Add a first step, ${goal.text}`
      }
      onPress={open}
      style={({ pressed, hovered }) => [
        styles.row,
        {
          backgroundColor:
            pressed || hovered ? theme.surfaceMuted : 'transparent',
        },
      ]}
    >
      {step ? (
        <Pressable
          testID={`task-finish-${goal.id}`}
          accessibilityRole="checkbox"
          accessibilityLabel={`Finish ${step.text}`}
          accessibilityState={{ checked: done }}
          hitSlop={10}
          onPress={finish}
          style={[
            styles.circle,
            {
              borderColor: done ? tint.text : theme.textMuted,
              backgroundColor: done ? tint.text : 'transparent',
            },
          ]}
        >
          {done ? (
            <Feather name="check" size={15} color={theme.surface} />
          ) : null}
        </Pressable>
      ) : (
        <View
          style={[
            styles.circle,
            styles.addCircle,
            { borderColor: theme.border },
          ]}
        >
          <Feather name="plus" size={14} color={theme.textMuted} />
        </View>
      )}
      <View style={styles.text}>
        <Text
          numberOfLines={2}
          style={[
            styles.step,
            {
              color: step ? theme.textPrimary : theme.textMuted,
              textDecorationLine: done ? 'line-through' : 'none',
              opacity: done ? 0.6 : 1,
            },
          ]}
        >
          {step ? step.text : 'Add a first step'}
        </Text>
        <View style={styles.goalLine}>
          <View style={[styles.dot, { backgroundColor: tint.text }]} />
          <Text
            numberOfLines={1}
            style={[styles.goal, { color: theme.textSecondary }]}
          >
            {goal.text}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  title: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '600',
    letterSpacing: -0.3,
  },
  count: {
    fontSize: 13,
  },
  empty: {
    fontSize: 15,
    lineHeight: 21,
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 8,
    paddingTop: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 14,
  },
  circle: {
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: CIRCLE / 2,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  addCircle: {
    borderStyle: 'dashed',
  },
  text: {
    flex: 1,
    gap: 4,
  },
  step: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '500',
  },
  goalLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
  },
  goal: {
    flexShrink: 1,
    fontSize: 13,
    lineHeight: 18,
  },
});
