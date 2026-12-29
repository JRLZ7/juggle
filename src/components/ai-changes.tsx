import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { Goal } from '@/goals/goals';
import { canUndo, changeWords } from '@/goals/undo-change';
import type { AiChange } from '@/sync/ai-apps';
import { useTheme } from '@/theme/tokens';

import { dayKey, dayLabel } from './details/model';
import { ActionButton } from './goal-menu';

/** "Just now", "5 min ago", "2 hr ago", "Yesterday", "Dec 18". */
function whenWords(at: Date, now: Date): string {
  const minutes = Math.floor((now.getTime() - at.getTime()) / 60_000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  const day = dayLabel(dayKey(at), now);
  return day === 'Today' ? `${Math.floor(minutes / 60)} hr ago` : day;
}

/** What AI apps did lately, each with a way to take it back. */
export function AiChanges({
  changes,
  goals,
  nameOf,
  onUndo,
  onBack,
}: {
  changes: readonly AiChange[];
  goals: readonly Goal[];
  /** The name of an app, by its id. */
  nameOf(clientId: string): string;
  /** Resolves to a message for the person, or null when it worked. */
  onUndo(change: AiChange): Promise<string | null>;
  onBack(): void;
}) {
  const theme = useTheme();
  const [undoing, setUndoing] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const now = new Date();
  const here = (change: AiChange) =>
    goals.find((goal) => goal.id === change.goal.id);
  const nameNow = (change: AiChange) => here(change)?.text ?? change.goal.text;

  const undo = async (change: AiChange) => {
    if (undoing !== null) return;
    setUndoing(change.id);
    setProblem(null);
    setProblem(await onUndo(change));
    setUndoing(null);
  };

  return (
    <>
      <View style={styles.words}>
        <Text
          accessibilityRole="header"
          style={[styles.title, { color: theme.textPrimary }]}
        >
          Recent changes
        </Text>
        <Text style={[styles.about, { color: theme.textSecondary }]}>
          {changes.length > 0
            ? 'What AI apps did in the last 30 days. Undo keeps anything you did since.'
            : 'Nothing left to undo.'}
        </Text>
        {problem ? (
          <Text
            testID="ai-undo-problem"
            accessibilityRole="alert"
            style={[styles.about, { color: theme.danger }]}
          >
            {problem}
          </Text>
        ) : null}
      </View>

      {changes.length > 0 ? (
        <ScrollView style={styles.list}>
          {changes.map((change, index) => (
            <View
              key={change.id}
              testID={`ai-change-row-${change.id}`}
              style={[
                styles.row,
                index > 0 && {
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderColor: theme.border,
                },
                undoing === change.id && styles.busy,
              ]}
            >
              <View style={styles.what}>
                <Text
                  numberOfLines={1}
                  style={[styles.name, { color: theme.textPrimary }]}
                >
                  {nameNow(change)}
                </Text>
                <Text style={[styles.hint, { color: theme.textPrimary }]}>
                  {changeWords(change)}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[styles.hint, { color: theme.textSecondary }]}
                >
                  {nameOf(change.clientId)} · {whenWords(change.at, now)}
                </Text>
              </View>
              {canUndo(goals, change) ? (
                <Pressable
                  testID={`ai-undo-${change.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={`Undo the change to ${nameNow(change)}`}
                  hitSlop={12}
                  onPress={() => undo(change)}
                >
                  <Text style={[styles.undo, { color: theme.textPrimary }]}>
                    Undo
                  </Text>
                </Pressable>
              ) : (
                // Undoing would delete a goal the person worked on, or there
                // is no goal to change back.
                <Text style={[styles.hint, { color: theme.textSecondary }]}>
                  {here(change) ? 'Edited since' : 'Deleted since'}
                </Text>
              )}
            </View>
          ))}
        </ScrollView>
      ) : null}
      <ActionButton testID="ai-changes-back" label="Back" onPress={onBack} />
    </>
  );
}

const styles = StyleSheet.create({
  words: { gap: 6 },
  title: { fontSize: 18, lineHeight: 24, fontWeight: '600' },
  about: { fontSize: 15, lineHeight: 21 },
  list: { maxHeight: 320, flexGrow: 0 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingVertical: 12,
  },
  busy: { opacity: 0.5 },
  what: { flex: 1, gap: 2 },
  name: { fontSize: 15, lineHeight: 21, fontWeight: '600' },
  hint: { fontSize: 13, lineHeight: 18 },
  undo: { fontSize: 14, lineHeight: 20, fontWeight: '600' },
});
