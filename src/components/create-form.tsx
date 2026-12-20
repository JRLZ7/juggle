import Feather from '@expo/vector-icons/Feather';
import { useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  type DeadlinePreset,
  MAX_GOAL_LENGTH,
  validateGoalText,
} from '@/goals/goals';
import { useTheme } from '@/theme/tokens';

const CHIPS: readonly { preset: DeadlinePreset; label: string }[] = [
  { preset: 'none', label: 'No deadline' },
  { preset: '1w', label: '1 week' },
  { preset: '1m', label: '1 month' },
  { preset: '3m', label: '3 months' },
];

const COUNTER_FROM = 10;

/** Horizontal padding of the card this form sits in. */
export const CARD_PADDING = 16;

export function CreateForm({
  onCreate,
  showLabel = true,
}: {
  onCreate(text: string, preset: DeadlinePreset): void;
  /** Hide the small "New goal" label when a heading already titles the card. */
  showLabel?: boolean;
}) {
  const theme = useTheme();
  const [text, setText] = useState('');
  const [preset, setPreset] = useState<DeadlinePreset>('none');
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);

  const left = MAX_GOAL_LENGTH - text.length;
  const blank = text.trim().length === 0;
  const showCounter = left <= COUNTER_FROM;

  const submit = () => {
    const result = validateGoalText(text);
    if (!result.ok) {
      setError(
        result.reason === 'empty'
          ? 'Type a goal first'
          : `Keep it under ${MAX_GOAL_LENGTH} characters`,
      );
      return;
    }
    onCreate(result.text, preset);
    setText('');
    setPreset('none');
    setError(null);
  };

  return (
    <View style={styles.root}>
      {showLabel || showCounter ? (
        <View style={styles.header}>
          {showLabel ? (
            <Text style={[styles.label, { color: theme.textSecondary }]}>
              New goal
            </Text>
          ) : (
            <View />
          )}
          {showCounter ? (
            <Text style={[styles.counter, { color: theme.textMuted }]}>
              {left} left
            </Text>
          ) : null}
        </View>
      ) : null}

      <View
        style={[
          styles.inputPill,
          {
            backgroundColor: theme.surfaceMuted,
            borderColor: focused ? theme.textMuted : 'transparent',
          },
        ]}
      >
        <Feather name="star" size={17} color={theme.textMuted} />
        <TextInput
          testID="create-input"
          value={text}
          onChangeText={(next) => {
            setText(next);
            if (error) setError(null);
          }}
          onSubmitEditing={submit}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          maxLength={MAX_GOAL_LENGTH}
          placeholder="Learn CUDA within 2 weeks"
          placeholderTextColor={theme.textMuted}
          accessibilityLabel="New goal"
          returnKeyType="done"
          submitBehavior="submit"
          style={[styles.input, { color: theme.textPrimary }]}
        />
        <Pressable
          testID="create-submit"
          accessibilityRole="button"
          accessibilityLabel="Add goal"
          onPress={submit}
          hitSlop={6}
          style={({ pressed }) => [
            styles.submit,
            {
              backgroundColor: theme.primaryFill,
              opacity: pressed ? 0.7 : blank ? 0.35 : 1,
            },
          ]}
        >
          <Feather name="arrow-up" size={18} color={theme.onPrimary} />
        </Pressable>
      </View>

      {error ? (
        <Text
          testID="create-error"
          accessibilityRole="alert"
          style={[styles.error, { color: theme.danger }]}
        >
          {error}
        </Text>
      ) : null}

      <View style={styles.chips}>
        {CHIPS.map((chip) => {
          const active = chip.preset === preset;
          return (
            <Pressable
              key={chip.preset}
              testID={`chip-${chip.preset}`}
              accessibilityRole="radio"
              accessibilityState={{ selected: active, checked: active }}
              onPress={() => setPreset(chip.preset)}
              style={({ pressed }) => [
                styles.chip,
                active
                  ? {
                      backgroundColor: theme.primaryFill,
                      borderColor: theme.primaryFill,
                    }
                  : { borderColor: theme.border },
                { opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  { color: active ? theme.onPrimary : theme.textSecondary },
                ]}
              >
                {chip.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    paddingHorizontal: 4,
  },
  label: {
    fontSize: 13,
    fontWeight: '500',
  },
  counter: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  inputPill: {
    height: 52,
    borderRadius: 26,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 18,
    paddingRight: 6,
    gap: 10,
  },
  input: {
    flex: 1,
    alignSelf: 'stretch',
    fontSize: 16,
    ...Platform.select({ web: { outlineStyle: 'none' } as object }),
  },
  submit: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  error: {
    fontSize: 13,
    paddingHorizontal: 4,
    marginTop: -4,
  },
  // Sized so all four chips share one row on a 375 pt wide phone; narrower
  // screens wrap.
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    height: 36,
    paddingHorizontal: 8,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '500',
  },
});
