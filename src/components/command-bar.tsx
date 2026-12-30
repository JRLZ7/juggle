import { type ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import type { AiAsk } from '@/ai/ask';
import {
  type Picked,
  type Plan,
  readCommand,
  type Suggestion,
} from '@/commands/commands';
import type { Goal } from '@/goals/goals';
import { layout, useTheme } from '@/theme/tokens';

import { confettiFrom } from './confetti';

const START = '/';

/** A command that was run, and how to take it back. */
export interface Ran {
  text: string;
  undo(): void;
}

/**
 * One line to type commands in, over the bottom of the screen. It says what
 * Enter will do before it does it, and stays for the next command. Being a
 * dialog keeps the single-key shortcuts off while it is open.
 */
export function CommandBar({
  goals,
  openId,
  now,
  bottom,
  right,
  onRun,
  onAsk,
  onClose,
}: {
  goals: readonly Goal[];
  /** The goal whose card is open. */
  openId: string | null;
  now: Date;
  /** Room kept clear below it, and beside it. */
  bottom: number;
  right: number;
  /** Does what a plan says, and gives the way back. */
  onRun(plan: Plan): () => void;
  /** Asks the person's AI app; missing when there can be none. */
  onAsk?(ask: AiAsk): void;
  /** `last` is the last command, if it can still be taken back. */
  onClose(last: Ran | null): void;
}) {
  const theme = useTheme();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  // Where it says what was done.
  const line = useRef<ComponentRef<typeof View>>(null);
  const [text, setText] = useState(START);
  const [picked, setPicked] = useState<Picked>({});
  // The suggestion chosen with the arrows; none until one is pressed.
  const [chosen, setChosen] = useState<number | null>(null);
  const [ran, setRan] = useState<Ran | null>(null);

  const ai = onAsk !== undefined;
  const reading = useMemo(
    () => readCommand(text, { goals, now, openId, picked, ai }),
    [text, goals, now, openId, picked, ai],
  );
  const { plan, message, wrong } = reading;
  const untouched = text.trim() === START || !text.trim();
  // Once something ran, it says so instead of listing every command again.
  const suggestions = ran && untouched ? [] : reading.suggestions;
  // Enter runs a command that is ready, unless a suggestion was chosen.
  const marked = chosen ?? (plan ? null : 0);

  // Where typing goes on after the text is changed for the person.
  const cursor = useRef<number | null>(START.length);
  // biome-ignore lint/correctness/useExhaustiveDependencies: after each change
  useEffect(() => {
    const at = cursor.current;
    cursor.current = null;
    if (at === null || Platform.OS !== 'web') return;
    const field = input.current as unknown as HTMLInputElement | null;
    field?.focus();
    field?.setSelectionRange(at, at);
    // A long command scrolls to where it is being typed.
    if (field && at === field.value.length)
      field.scrollLeft = field.scrollWidth;
  }, [text]);

  const type = (next: string) => {
    setText(next);
    setChosen(null);
    if (next.trim() !== START) setRan(null);
  };
  const pick = (suggestion: Suggestion) => {
    cursor.current = suggestion.cursor;
    setPicked(suggestion.picked);
    type(suggestion.value);
    // The same text again does not redraw, so the keyboard comes back here.
    input.current?.focus();
  };
  const submit = () => {
    const suggestion = marked === null ? undefined : suggestions[marked];
    if (suggestion) {
      pick(suggestion);
      return;
    }
    if (!plan) return;
    if (plan.ask) {
      onClose(null);
      onAsk?.(plan.ask);
      return;
    }
    if (plan.finishes) {
      const { tint, what } = plan.finishes;
      confettiFrom(line.current, tint, what);
    }
    const undo = onRun(plan);
    cursor.current = START.length;
    setText(START);
    setPicked({});
    setChosen(null);
    setRan({ text: plan.done, undo });
  };
  const undo = () => {
    if (!ran) return;
    ran.undo();
    setRan(null);
    input.current?.focus();
  };

  const onKey = (event: {
    preventDefault(): void;
    nativeEvent: { key: string; metaKey?: boolean; ctrlKey?: boolean };
  }) => {
    const { key, metaKey, ctrlKey } = event.nativeEvent;
    const count = suggestions.length;
    if (key === 'Escape') {
      event.preventDefault();
      onClose(ran);
    } else if (key === 'Tab') {
      // Tab never leaves the line; it finishes what is being typed.
      event.preventDefault();
      const suggestion = suggestions[marked ?? 0];
      if (suggestion) pick(suggestion);
    } else if ((key === 'ArrowUp' || key === 'ArrowDown') && count > 0) {
      event.preventDefault();
      const by = key === 'ArrowDown' ? 1 : -1;
      const from = marked ?? (by === 1 ? -1 : 0);
      setChosen((from + by + count) % count);
    } else if (key === 'z' && (metaKey || ctrlKey) && ran && untouched) {
      event.preventDefault();
      undo();
    }
  };

  const status = ran && untouched ? ran.text : (plan?.preview ?? message);
  return (
    <View
      testID="command-bar"
      role="dialog"
      aria-modal
      aria-label="Commands"
      style={StyleSheet.absoluteFill}
    >
      <Pressable
        testID="command-backdrop"
        accessibilityLabel="Close commands"
        focusable={false}
        onPress={() => onClose(ran)}
        style={[StyleSheet.absoluteFill, styles.backdrop]}
      />
      <View
        pointerEvents="box-none"
        style={[styles.place, { paddingBottom: bottom, right }]}
      >
        <View
          testID="command-card"
          style={[
            styles.card,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          {suggestions.length > 0 ? (
            <ScrollView
              style={styles.list}
              contentContainerStyle={styles.listContent}
              keyboardShouldPersistTaps="always"
            >
              {suggestions.map((suggestion, index) => (
                <Row
                  key={suggestion.key}
                  suggestion={suggestion}
                  marked={index === marked}
                  onPress={() => pick(suggestion)}
                />
              ))}
            </ScrollView>
          ) : null}
          {status ? (
            <View
              ref={line}
              style={[
                styles.status,
                suggestions.length > 0 && {
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderColor: theme.border,
                },
              ]}
            >
              <Text
                testID="command-status"
                accessibilityLiveRegion="polite"
                numberOfLines={2}
                style={[
                  styles.statusText,
                  {
                    color:
                      wrong || plan?.danger
                        ? theme.danger
                        : plan || (ran && untouched)
                          ? theme.textPrimary
                          : theme.textSecondary,
                  },
                ]}
              >
                {status}
              </Text>
              {ran && untouched ? (
                <Pressable
                  testID="command-undo"
                  accessibilityRole="button"
                  onPress={undo}
                  hitSlop={10}
                  style={({ pressed }) => pressed && styles.pressed}
                >
                  <Text style={[styles.undo, { color: theme.textPrimary }]}>
                    Undo
                  </Text>
                </Pressable>
              ) : plan ? (
                <Text style={[styles.key, { color: theme.textMuted }]}>
                  {chosen === null ? 'Enter' : ''}
                </Text>
              ) : null}
            </View>
          ) : null}
          <TextInput
            ref={input}
            testID="command-input"
            accessibilityLabel="Command"
            value={text}
            onChangeText={type}
            onKeyPress={onKey as never}
            onSubmitEditing={submit}
            autoFocus
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            spellCheck={false}
            submitBehavior="submit"
            // react-native-web reads the older prop instead of submitBehavior.
            {...(Platform.OS === 'web' ? { blurOnSubmit: false } : null)}
            style={[
              styles.input,
              {
                backgroundColor: theme.surfaceMuted,
                color: theme.textPrimary,
              },
            ]}
          />
        </View>
      </View>
    </View>
  );
}

function Row({
  suggestion: { label, detail, goal },
  marked,
  onPress,
}: {
  suggestion: Suggestion;
  marked: boolean;
  onPress(): void;
}) {
  const theme = useTheme();
  const row = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    if (!marked || Platform.OS !== 'web') return;
    const node = row.current as unknown as HTMLElement | null;
    node?.scrollIntoView?.({ block: 'nearest' });
  }, [marked]);
  return (
    <Pressable
      ref={row}
      testID="command-suggestion"
      accessibilityRole="button"
      accessibilityState={{ selected: marked }}
      focusable={false}
      onPress={onPress}
      style={({ hovered }) => [
        styles.row,
        (marked || hovered) && { backgroundColor: theme.surfaceMuted },
      ]}
    >
      {goal ? (
        <View
          style={[styles.dot, { backgroundColor: theme.tints[goal.tint].line }]}
        />
      ) : null}
      <Text
        numberOfLines={1}
        style={[styles.label, { color: theme.textPrimary }]}
      >
        {label}
      </Text>
      <Text
        numberOfLines={1}
        style={[styles.detail, { color: theme.textMuted }]}
      >
        {detail}
      </Text>
      {marked ? (
        <Text style={[styles.key, { color: theme.textMuted }]}>Tab</Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    // Nothing behind it takes clicks until it closes.
    ...Platform.select({ web: { cursor: 'default' } as object }),
  },
  place: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingHorizontal: layout.screenPadding,
    paddingTop: 24,
  },
  card: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    maxHeight: '100%',
    borderRadius: 26,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 8,
    boxShadow: '0 12px 40px rgba(0, 0, 0, 0.18)',
  },
  list: {
    flexGrow: 0,
    flexShrink: 1,
  },
  listContent: {
    paddingBottom: 6,
  },
  row: {
    height: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    borderRadius: 18,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  label: {
    flexShrink: 1,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
  },
  detail: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
  },
  status: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  statusText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
  },
  undo: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '700',
  },
  key: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.6,
  },
  input: {
    height: 44,
    borderRadius: 22,
    paddingHorizontal: 16,
    fontSize: 16,
    ...Platform.select({ web: { outlineStyle: 'none' } as object }),
  },
});
