import Feather from '@expo/vector-icons/Feather';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { type Goal, isOverdue } from '@/goals/goals';
import { layout, useTheme } from '@/theme/tokens';

import { menuTriggerProps } from './goal-menu';

function deadlineLabel(goal: Goal, now: Date): string {
  if (goal.deadline === null) return 'No deadline';
  const date = new Date(goal.deadline);
  if (Number.isNaN(date.getTime())) return 'No deadline';
  if (isOverdue(goal, now)) return 'Overdue';
  return `Due ${date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
}

const PILL_HEIGHT = 32;

/**
 * A quiet "N more goals" pill that opens a list of the goals not shown as
 * bubbles. Its row is kept even when nothing is hidden, so the pill coming
 * and going never resizes the bubble field (which would move every bubble).
 */
export function MoreGoals({
  goals,
  now,
  open,
  onOpenChange,
  selectedId,
  onSelect,
  onOpenMenu,
}: {
  goals: readonly Goal[];
  now: Date;
  open: boolean;
  onOpenChange(open: boolean): void;
  selectedId: string | null;
  onSelect(id: string): void;
  onOpenMenu(id: string): void;
}) {
  const theme = useTheme();
  if (goals.length === 0) return <View style={styles.root} />;

  return (
    <View style={styles.root}>
      {open ? (
        <View
          style={[
            styles.list,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <ScrollView contentContainerStyle={styles.listContent}>
            {goals.map((goal) => {
              const tint = theme.tints[goal.tint];
              return (
                <Pressable
                  key={goal.id}
                  testID={`more-goal-${goal.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={goal.text}
                  accessibilityState={{ selected: goal.id === selectedId }}
                  {...menuTriggerProps(
                    () => onOpenMenu(goal.id),
                    () => {
                      onSelect(goal.id);
                      onOpenChange(false);
                    },
                  )}
                  style={({ pressed, hovered }) => [
                    styles.row,
                    (pressed || hovered || goal.id === selectedId) && {
                      backgroundColor: theme.surfaceMuted,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.dot,
                      { backgroundColor: tint.fill, borderColor: tint.text },
                    ]}
                  />
                  <Text
                    numberOfLines={1}
                    style={[styles.rowText, { color: theme.textPrimary }]}
                  >
                    {goal.text}
                  </Text>
                  <Text style={[styles.rowMeta, { color: theme.textMuted }]}>
                    {deadlineLabel(goal, now)}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}
      <Pressable
        testID="more-goals"
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => onOpenChange(!open)}
        style={({ pressed, hovered }) => [
          styles.pill,
          {
            borderColor: theme.border,
            backgroundColor:
              pressed || hovered || open ? theme.surfaceMuted : 'transparent',
          },
        ]}
      >
        <Text style={[styles.pillText, { color: theme.textSecondary }]}>
          {goals.length} more {goals.length === 1 ? 'goal' : 'goals'}
        </Text>
        <Feather
          name={open ? 'chevron-down' : 'chevron-up'}
          size={14}
          color={theme.textMuted}
        />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    height: PILL_HEIGHT,
    alignItems: 'center',
    alignSelf: 'stretch',
  },
  list: {
    position: 'absolute',
    bottom: 44,
    width: '100%',
    maxWidth: layout.maxContentWidth,
    maxHeight: 280,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    zIndex: 2,
    boxShadow: '0 8px 28px rgba(0, 0, 0, 0.10)',
  },
  listContent: {
    padding: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 14,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: StyleSheet.hairlineWidth,
  },
  rowText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
  },
  rowMeta: {
    fontSize: 12,
  },
  pill: {
    height: PILL_HEIGHT,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pillText: {
    fontSize: 13,
    fontWeight: '500',
  },
});
