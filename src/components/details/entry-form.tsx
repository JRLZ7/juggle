import Feather from '@expo/vector-icons/Feather';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { HistoryEntry } from '@/goals/goals';
import type { Theme } from '@/theme/tokens';

import { DetailInput } from './parts';

/** Opens the form for something finished on a day that already passed. */
export function AddEntryButton({
  day,
  theme,
  onPress,
}: {
  /** How the day reads, like "Yesterday". */
  day: string;
  theme: Theme;
  onPress(): void;
}) {
  return (
    <Pressable
      testID="history-add"
      accessibilityRole="button"
      accessibilityLabel={`Add a finished step on ${day}`}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed, hovered }) => [
        styles.addButton,
        (pressed || hovered) && { backgroundColor: theme.surfaceMuted },
      ]}
    >
      <Feather name="plus" size={13} color={theme.textSecondary} />
      <Text style={[styles.addText, { color: theme.textSecondary }]}>Add</Text>
    </Pressable>
  );
}

/** Text and an optional note, for logging or editing a finished step. */
export function EntryForm({
  theme,
  initial,
  onFocus,
  onDone,
}: {
  theme: Theme;
  initial?: HistoryEntry;
  onFocus?(): void;
  onDone(result: { text: string; note: string } | null): void;
}) {
  const [text, setText] = useState(initial?.text ?? '');
  const [note, setNote] = useState(initial?.note ?? '');
  const save = (latestText = text, latestNote = note) => {
    const clean = latestText.trim();
    onDone(clean ? { text: clean, note: latestNote.trim() } : null);
  };
  return (
    <View
      testID="entry-form"
      style={[styles.entryForm, { backgroundColor: theme.surfaceMuted }]}
    >
      <DetailInput
        testID="entry-text-input"
        value={text}
        onChangeText={setText}
        autoFocus
        placeholder="What did you finish?"
        placeholderTextColor={theme.textMuted}
        submitBehavior="submit"
        onFocus={onFocus}
        onSubmitEditing={(event) => save(event.nativeEvent.text ?? text)}
        style={[styles.formInput, { color: theme.textPrimary }]}
      />
      <View style={[styles.rule, { backgroundColor: theme.border }]} />
      <DetailInput
        testID="entry-note-input"
        value={note}
        onChangeText={setNote}
        placeholder="How did it go? (optional)"
        placeholderTextColor={theme.textMuted}
        submitBehavior="submit"
        onFocus={onFocus}
        onSubmitEditing={(event) => save(text, event.nativeEvent.text ?? note)}
        style={[styles.formInput, { color: theme.textPrimary }]}
      />
      <View style={styles.formActions}>
        <Pressable
          accessibilityRole="button"
          onPress={() => onDone(null)}
          hitSlop={6}
          style={styles.textButton}
        >
          <Text style={[styles.textButtonLabel, { color: theme.textMuted }]}>
            Cancel
          </Text>
        </Pressable>
        <Pressable
          testID="entry-save"
          accessibilityRole="button"
          onPress={() => save()}
          hitSlop={6}
          style={styles.textButton}
        >
          <Text
            style={[
              styles.textButtonLabel,
              styles.textButtonStrong,
              { color: theme.textPrimary },
            ]}
          >
            Save
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginRight: -8,
    borderRadius: 12,
  },
  addText: {
    fontSize: 13,
    fontWeight: '500',
  },
  entryForm: {
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingTop: 4,
    paddingBottom: 6,
  },
  formInput: {
    fontSize: 15,
    minHeight: 40,
    paddingVertical: 8,
  },
  rule: {
    height: StyleSheet.hairlineWidth,
  },
  formActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    paddingTop: 2,
  },
  textButton: {
    paddingVertical: 4,
    paddingHorizontal: 4,
  },
  textButtonLabel: {
    fontSize: 15,
  },
  textButtonStrong: {
    fontWeight: '600',
  },
});
