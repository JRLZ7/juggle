import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  type PressableProps,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  type Goal,
  goalTextError,
  MAX_GOAL_LENGTH,
  validateGoalText,
} from '@/goals/goals';
import { useTheme } from '@/theme/tokens';

/** How long a press must last on a bubble or list row to open its menu. */
export const LONG_PRESS_MS = 450;

/** A step's panel takes a deliberate hold, about a second. */
export const PANEL_PRESS_MS = 800;

/** A click this soon after a right-click belongs to it (Mac Ctrl+click). */
const CLICK_AFTER_MENU_MS = 700;
let lastMenuAt = 0;

export type PressLike = {
  nativeEvent?: { metaKey?: boolean; ctrlKey?: boolean; shiftKey?: boolean };
};

/**
 * Props that open a menu: long-press (iPhone, touch browsers), right-click
 * and Cmd+click or Ctrl+click (web). A plain press calls `press`.
 *
 * On a Mac, Ctrl+click fires `contextmenu` and then a normal click, so a
 * click right after a right-click is dropped instead of also pressing.
 * react-native-web's Pressable passes `onContextMenu` through, but React
 * Native's types do not list it.
 */
export function menuTriggerProps(
  open: () => void,
  press?: (event?: PressLike) => void,
  delayLongPress = LONG_PRESS_MS,
): PressableProps {
  const props = {
    delayLongPress,
    onLongPress: open,
    onContextMenu: (event: { preventDefault?: () => void }) => {
      event.preventDefault?.();
      lastMenuAt = Date.now();
      open();
    },
    onPress: (event?: PressLike) => {
      const native = event?.nativeEvent;
      const recent =
        Platform.OS === 'web' && Date.now() - lastMenuAt < CLICK_AFTER_MENU_MS;
      if (native?.metaKey || native?.ctrlKey) {
        if (!recent) open();
        return;
      }
      if (!recent) press?.(event);
    },
  };
  return props as PressableProps;
}

type Mode = 'menu' | 'rename' | 'delete';

/** A small centered card to focus, finish, rename or delete a goal, over a dimmed backdrop. */
export function GoalMenu({
  goal,
  onRename,
  onDelete,
  onToggleFocus,
  onDone,
  onClose,
}: {
  goal: Goal | null;
  onRename(id: string, text: string): void;
  onDelete(id: string): void;
  /** Focuses the goal (or unfocuses it); hidden when not given. */
  onToggleFocus?(id: string): void;
  /** Marks the goal as done; hidden when not given. */
  onDone?(id: string): void;
  onClose(): void;
}) {
  return (
    <Modal
      transparent
      visible={goal !== null}
      animationType="fade"
      onRequestClose={onClose}
    >
      {goal ? (
        <MenuCard
          key={goal.id}
          goal={goal}
          onRename={onRename}
          onDelete={onDelete}
          onToggleFocus={onToggleFocus}
          onDone={onDone}
          onClose={onClose}
        />
      ) : null}
    </Modal>
  );
}

function MenuCard({
  goal,
  onRename,
  onDelete,
  onToggleFocus,
  onDone,
  onClose,
}: {
  goal: Goal;
  onRename(id: string, text: string): void;
  onDelete(id: string): void;
  onToggleFocus?(id: string): void;
  /** Marks the goal as done; hidden when not given. */
  onDone?(id: string): void;
  onClose(): void;
}) {
  const theme = useTheme();
  const [mode, setMode] = useState<Mode>('menu');
  const [text, setText] = useState(goal.text);
  const [error, setError] = useState<string | null>(null);

  const save = () => {
    const result = validateGoalText(text);
    if (!result.ok) {
      setError(goalTextError(result.reason));
      return;
    }
    onRename(goal.id, result.text);
    onClose();
  };

  return (
    // Lifts the card above the keyboard while renaming, so Save stays in view
    // on small iPhones.
    <KeyboardAvoidingView
      testID="goal-menu-overlay"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.overlay}
    >
      <Pressable
        testID="goal-menu-backdrop"
        accessibilityLabel="Close menu"
        onPress={onClose}
        style={[StyleSheet.absoluteFill, styles.backdrop]}
      />
      <View
        testID="goal-menu-card"
        style={[
          styles.card,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Text
          numberOfLines={2}
          style={[styles.title, { color: theme.textPrimary }]}
        >
          {goal.text}
        </Text>

        {mode === 'menu' ? (
          <View style={styles.actions}>
            {onToggleFocus ? (
              <ActionButton
                testID="goal-menu-focus"
                label={goal.pinned ? 'Unfocus' : 'Focus'}
                onPress={() => {
                  onToggleFocus(goal.id);
                  onClose();
                }}
              />
            ) : null}
            {onDone ? (
              <ActionButton
                testID="goal-menu-done"
                label="Mark as done"
                onPress={() => {
                  onDone(goal.id);
                  onClose();
                }}
              />
            ) : null}
            <ActionButton
              testID="goal-menu-rename"
              label="Rename"
              onPress={() => setMode('rename')}
            />
            <ActionButton
              testID="goal-menu-delete"
              label="Delete"
              onPress={() => setMode('delete')}
            />
          </View>
        ) : null}

        {mode === 'rename' ? (
          <View style={styles.actions}>
            <TextInput
              testID="rename-input"
              value={text}
              onChangeText={(next) => {
                setText(next);
                if (error) setError(null);
              }}
              onSubmitEditing={save}
              maxLength={MAX_GOAL_LENGTH}
              autoFocus
              selectTextOnFocus
              accessibilityLabel="Goal name"
              returnKeyType="done"
              submitBehavior="submit"
              // react-native-web reads the older prop instead of submitBehavior.
              {...(Platform.OS === 'web' ? { blurOnSubmit: false } : null)}
              placeholderTextColor={theme.textMuted}
              style={[
                styles.input,
                {
                  backgroundColor: theme.surfaceMuted,
                  color: theme.textPrimary,
                },
              ]}
            />
            {error ? (
              <Text
                testID="rename-error"
                accessibilityRole="alert"
                style={[styles.error, { color: theme.danger }]}
              >
                {error}
              </Text>
            ) : null}
            <ActionButton
              testID="rename-save"
              label="Save"
              filled
              onPress={save}
            />
          </View>
        ) : null}

        {mode === 'delete' ? (
          <View style={styles.actions}>
            <Text style={[styles.question, { color: theme.textSecondary }]}>
              Delete this goal?
            </Text>
            <ActionButton
              testID="confirm-delete"
              label="Delete"
              danger
              onPress={() => {
                onDelete(goal.id);
                onClose();
              }}
            />
            <ActionButton
              testID="cancel-delete"
              label="Cancel"
              onPress={onClose}
            />
          </View>
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}

export function ActionButton({
  testID,
  label,
  onPress,
  filled = false,
  danger = false,
}: {
  testID: string;
  label: string;
  onPress(): void;
  filled?: boolean;
  danger?: boolean;
}) {
  const theme = useTheme();
  const background = filled
    ? theme.primaryFill
    : danger
      ? theme.danger
      : theme.surfaceMuted;
  const color = filled || danger ? theme.onPrimary : theme.textPrimary;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: background, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <Text style={[styles.buttonText, { color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  backdrop: {
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  card: {
    width: '100%',
    maxWidth: 320,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 20,
    gap: 16,
    boxShadow: '0 12px 40px rgba(0, 0, 0, 0.18)',
  },
  title: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '600',
    textAlign: 'center',
  },
  actions: {
    gap: 10,
  },
  question: {
    fontSize: 14,
    textAlign: 'center',
  },
  input: {
    height: 48,
    borderRadius: 24,
    paddingHorizontal: 18,
    fontSize: 16,
    ...Platform.select({ web: { outlineStyle: 'none' } as object }),
  },
  error: {
    fontSize: 13,
    paddingHorizontal: 4,
  },
  button: {
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
