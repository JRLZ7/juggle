import Feather from '@expo/vector-icons/Feather';
import { type RefObject, useRef, useState } from 'react';
import {
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  type TextInputInstance,
  type TextInputKeyPressEvent,
  View,
} from 'react-native';

import {
  describeDeadline,
  parseDeadline,
  shortDeadline,
  whenFromParsed,
} from '@/goals/deadline-parse';
import {
  type GoalWhen,
  goalTextError,
  MAX_GOAL_LENGTH,
  validateGoalText,
} from '@/goals/goals';
import { useTheme } from '@/theme/tokens';

/** Example deadlines, shown until something is typed. */
const EXAMPLES = ['1 week', '2-3 weeks', '3 months'] as const;
const UNREADABLE = 'Try a date like Mar 3, or 2 weeks';

const COUNTER_FROM = 10;

/** Moves to another field on an arrow key; only the web reports those. */
const onArrow =
  (key: 'ArrowUp' | 'ArrowDown', move: () => void) =>
  (event: TextInputKeyPressEvent) => {
    const native = event.nativeEvent as { key: string; isComposing?: boolean };
    if (native.key !== key || native.isComposing) return;
    // Else the cursor jumps to the start or end of the field left behind.
    event.preventDefault();
    move();
  };

/** Horizontal padding of the card this form sits in. */
export const CARD_PADDING = 16;

export function CreateForm({
  onCreate,
  showLabel = true,
  inputRef,
}: {
  onCreate(text: string, when: GoalWhen): void;
  /** Hide the small "New goal" label when a heading already titles the card. */
  showLabel?: boolean;
  inputRef?: RefObject<TextInputInstance | null>;
}) {
  const theme = useTheme();
  const [text, setText] = useState('');
  const [due, setDue] = useState('');
  // Whether the person accepted the guess; it is used either way.
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const [dueFocused, setDueFocused] = useState(false);

  const ownInput = useRef<TextInputInstance>(null);
  const nameInput = inputRef ?? ownInput;
  const dueInput = useRef<TextInputInstance>(null);

  const left = MAX_GOAL_LENGTH - text.length;
  const blank = text.trim().length === 0;
  const showCounter = left <= COUNTER_FROM;

  const now = new Date();
  const guess = parseDeadline(due, now);
  const noDue = due.trim().length === 0;

  const changeDue = (next: string, accepted = false) => {
    setDue(next);
    setConfirmed(accepted);
    if (error) setError(null);
  };

  const submit = () => {
    const result = validateGoalText(text);
    if (!result.ok) {
      setError(goalTextError(result.reason));
      return;
    }
    if (!guess && !noDue) {
      setError(UNREADABLE);
      return;
    }
    onCreate(result.text, whenFromParsed(guess));
    // The web form stays on screen, so adding a goal also leaves it.
    if (Platform.OS === 'web') Keyboard.dismiss();
    setText('');
    setDue('');
    setConfirmed(false);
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
          ref={nameInput}
          testID="create-input"
          value={text}
          onChangeText={(next) => {
            setText(next);
            if (error) setError(null);
          }}
          onSubmitEditing={submit}
          onKeyPress={onArrow('ArrowDown', () => dueInput.current?.focus())}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          maxLength={MAX_GOAL_LENGTH}
          placeholder="Run a half marathon"
          placeholderTextColor={theme.textMuted}
          accessibilityLabel="New goal"
          returnKeyType="done"
          submitBehavior="submit"
          // react-native-web reads the older prop instead of submitBehavior.
          {...(Platform.OS === 'web' ? { blurOnSubmit: false } : null)}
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

      {/* One fixed-height row whatever is typed, so the card never resizes. */}
      <View
        style={[
          styles.dueRow,
          { borderColor: dueFocused ? theme.textMuted : theme.border },
        ]}
      >
        <Feather name="calendar" size={15} color={theme.textMuted} />
        <TextInput
          ref={dueInput}
          testID="create-when"
          value={due}
          onChangeText={(next) => changeDue(next)}
          onFocus={() => setDueFocused(true)}
          onBlur={() => setDueFocused(false)}
          // Return adds the goal, or asks for its name if that is missing.
          onSubmitEditing={() => {
            if (guess && blank) {
              setConfirmed(true);
              nameInput.current?.focus();
            } else submit();
          }}
          onKeyPress={onArrow('ArrowUp', () => nameInput.current?.focus())}
          placeholder="By when?"
          placeholderTextColor={theme.textMuted}
          accessibilityLabel="Deadline, optional"
          accessibilityHint="Type a date like Mar 3, or 2 weeks"
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="done"
          submitBehavior="submit"
          // react-native-web reads the older prop instead of submitBehavior.
          {...(Platform.OS === 'web' ? { blurOnSubmit: false } : null)}
          style={[styles.dueInput, { color: theme.textPrimary }]}
        />
        {noDue ? (
          EXAMPLES.map((example, index) => (
            <Pressable
              key={example}
              testID={`when-chip-${index}`}
              accessibilityRole="button"
              accessibilityLabel={`Deadline in ${example}`}
              onPress={() => changeDue(example, true)}
              hitSlop={{ top: 6, bottom: 6 }}
              style={({ pressed, hovered }) => [
                styles.chip,
                {
                  backgroundColor: theme.surfaceMuted,
                  opacity: pressed || hovered ? 0.7 : 1,
                },
              ]}
            >
              <Text style={[styles.chipText, { color: theme.textSecondary }]}>
                {example}
              </Text>
            </Pressable>
          ))
        ) : guess ? (
          <Pressable
            testID="when-guess"
            accessibilityRole="button"
            accessibilityLabel={
              confirmed
                ? `Deadline ${describeDeadline(guess, now)}, clear`
                : `Use deadline ${describeDeadline(guess, now)}`
            }
            onPress={() => (confirmed ? changeDue('') : setConfirmed(true))}
            hitSlop={{ top: 6, bottom: 6 }}
            style={({ pressed, hovered }) => [
              styles.chip,
              styles.guess,
              confirmed
                ? {
                    backgroundColor: theme.primaryFill,
                    borderColor: theme.primaryFill,
                  }
                : { borderColor: theme.textMuted },
              { opacity: pressed || hovered ? 0.7 : 1 },
            ]}
          >
            <Feather
              name={confirmed ? 'check' : 'corner-down-left'}
              size={12}
              color={confirmed ? theme.onPrimary : theme.textSecondary}
            />
            <Text
              numberOfLines={1}
              style={[
                styles.chipText,
                { color: confirmed ? theme.onPrimary : theme.textPrimary },
              ]}
            >
              {shortDeadline(guess, now)}
            </Text>
          </Pressable>
        ) : (
          <Text style={[styles.hint, { color: theme.textMuted }]}>
            Try Mar 3
          </Text>
        )}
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
  // The input gives way first, so the row fits a 375 pt wide phone.
  dueRow: {
    height: 36,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 10,
    paddingRight: 5,
    gap: 4,
  },
  dueInput: {
    flex: 1,
    minWidth: 0,
    alignSelf: 'stretch',
    paddingVertical: 0,
    paddingLeft: 3,
    fontSize: 13,
    ...Platform.select({ web: { outlineStyle: 'none' } as object }),
  },
  chip: {
    height: 26,
    paddingHorizontal: 6,
    borderRadius: 13,
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  guess: {
    paddingHorizontal: 10,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '500',
  },
  hint: {
    fontSize: 12,
    paddingRight: 9,
  },
});
