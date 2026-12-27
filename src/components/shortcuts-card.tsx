import { type ReactNode, useEffect, useRef, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  ACTIONS,
  type ActionId,
  actionFor,
  actionName,
  assignKey,
  changedKeys,
  defaultKeys,
  type Keys,
  keyName,
} from '@/shortcuts/actions';
import { setKeys, useKeys } from '@/shortcuts/use-keys';
import { useTheme } from '@/theme/tokens';

import { ActionButton } from './goal-menu';

/** `help` lists the shortcuts, `settings` changes them. */
export type ShortcutsView = 'help' | 'settings';

const GROUPS = [
  { where: 'anywhere', title: 'Anywhere' },
  { where: 'goal', title: 'In an open goal' },
  { where: 'typing', title: 'In a text box' },
] as const;
const FIXED = [
  { where: 'anywhere', name: 'Type a command', keys: ['/'] },
  { where: 'anywhere', name: 'Move between goals', keys: ['←', '↑', '↓', '→'] },
  { where: 'anywhere', name: 'Open the goal in the middle', keys: ['Enter'] },
  { where: 'anywhere', name: 'Close or go back', keys: ['Esc'] },
  { where: 'goal', name: 'Move between tabs', keys: ['←', '→'] },
  { where: 'typing', name: 'New goal: name and date', keys: ['↑', '↓'] },
  { where: 'typing', name: 'Search: move between matches', keys: ['↑', '↓'] },
];

/** Keys that only change what another key does. */
const MODIFIERS = ['Shift', 'CapsLock', 'Meta', 'Control', 'Alt', 'Fn'];

/** The keyboard shortcuts, to look up or to change. */
export function ShortcutsCard({
  view,
  onView,
  onClose,
}: {
  view: ShortcutsView | null;
  onView(view: ShortcutsView): void;
  onClose(): void;
}) {
  // The Escape that stops a change is not also one that closes the card.
  const escaped = useRef(false);
  return (
    <Modal
      transparent
      visible={view !== null}
      animationType="fade"
      onRequestClose={() => {
        if (escaped.current) escaped.current = false;
        else onClose();
      }}
    >
      {view ? (
        <Card
          key={view}
          view={view}
          onView={onView}
          onClose={onClose}
          onEscape={() => {
            escaped.current = true;
          }}
        />
      ) : null}
    </Modal>
  );
}

function Card({
  view,
  onView,
  onClose,
  onEscape,
}: {
  view: ShortcutsView;
  onView(view: ShortcutsView): void;
  onClose(): void;
  onEscape(): void;
}) {
  const theme = useTheme();
  const keys = useKeys();
  const changing = view === 'settings';
  // The action waiting for its new key, and what is in the way of one.
  const [editing, setEditing] = useState<ActionId | null>(null);
  const [taken, setTaken] = useState<string | null>(null);
  const [refused, setRefused] = useState(false);
  const edit = (id: ActionId | null) => {
    setEditing(id);
    setTaken(null);
    setRefused(false);
  };
  const save = (next: Keys) => {
    setKeys(next);
    edit(null);
  };

  const onKey = (event: KeyboardEvent) => {
    if (!editing || MODIFIERS.includes(event.key)) return;
    // Tab can be a key too. Once there is something to answer, or with Shift,
    // it reaches the buttons, and Enter or space presses them.
    const onButton = document.activeElement?.closest(
      '[data-testid="key-options"]',
    );
    if (event.key === 'Tab' && (event.shiftKey || taken || refused || onButton))
      return;
    if (onButton && (event.key === 'Enter' || event.key === ' ')) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') {
      onEscape();
      edit(null);
      return;
    }
    const name = keyName(event.key);
    if (!name || event.metaKey || event.ctrlKey || event.altKey) {
      setTaken(null);
      setRefused(true);
      return;
    }
    const owner = actionFor(keys, name);
    if (owner && owner !== editing) {
      setRefused(false);
      setTaken(name);
      return;
    }
    save(assignKey(keys, editing, name));
  };
  const keyRef = useRef(onKey);
  keyRef.current = onKey;
  useEffect(() => {
    if (!editing) return;
    const listen = (event: KeyboardEvent) => keyRef.current(event);
    document.addEventListener('keydown', listen, true);
    return () => document.removeEventListener('keydown', listen, true);
  }, [editing]);

  const owner = taken ? actionFor(keys, taken) : null;
  const changed = Object.keys(changedKeys(keys)).length > 0;

  return (
    <View style={styles.overlay}>
      <Pressable
        testID="shortcuts-backdrop"
        accessibilityLabel="Close"
        onPress={onClose}
        style={[StyleSheet.absoluteFill, styles.backdrop]}
      />
      <View
        testID="shortcuts-card"
        style={[
          styles.card,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <View style={styles.header}>
          <Text
            accessibilityRole="header"
            style={[styles.title, { color: theme.textPrimary }]}
          >
            {changing ? 'Settings' : 'Keyboard shortcuts'}
          </Text>
          {changing ? (
            <Text style={[styles.about, { color: theme.textSecondary }]}>
              Click a shortcut, then press its new key. Shortcuts are saved on
              this device.
            </Text>
          ) : null}
        </View>
        <ScrollView
          style={[styles.list, { borderColor: theme.border }]}
          contentContainerStyle={styles.listContent}
        >
          {GROUPS.map(({ where, title }) => (
            <View key={where} style={styles.group}>
              <Text
                accessibilityRole="header"
                style={[styles.groupTitle, { color: theme.textMuted }]}
              >
                {title}
              </Text>
              {ACTIONS.filter((action) => action.where === where).map(
                ({ id, name }) => (
                  <View key={id}>
                    <Row name={name}>
                      {changing ? (
                        <Pressable
                          testID={`key-${id}`}
                          accessibilityRole="button"
                          accessibilityLabel={`${name}, ${keys[id] ?? 'no key'}, change`}
                          onPress={() => edit(editing === id ? null : id)}
                          style={({ pressed, hovered }) => [
                            styles.change,
                            (pressed || (hovered && editing !== id)) && {
                              opacity: 0.6,
                            },
                          ]}
                        >
                          <KeyCap
                            text={
                              editing === id ? 'Press a key' : (keys[id] ?? '–')
                            }
                            active={editing === id}
                          />
                        </Pressable>
                      ) : (
                        <KeyCap text={keys[id] ?? '–'} />
                      )}
                    </Row>
                    {editing === id ? (
                      <View testID="key-options" style={styles.options}>
                        <Text
                          accessibilityRole="alert"
                          style={[
                            styles.hint,
                            {
                              color: refused
                                ? theme.danger
                                : theme.textSecondary,
                            },
                          ]}
                        >
                          {owner
                            ? `${taken} is used by "${actionName(owner)}".`
                            : refused
                              ? 'That key can’t be a shortcut. Try a letter or a number.'
                              : ''}
                        </Text>
                        {taken && owner ? (
                          <TextButton
                            testID="key-swap"
                            label="Swap"
                            onPress={() => save(assignKey(keys, id, taken))}
                          />
                        ) : keys[id] ? (
                          <TextButton
                            testID="key-clear"
                            label="No key"
                            onPress={() => save(assignKey(keys, id, null))}
                          />
                        ) : null}
                        <TextButton
                          testID="key-cancel"
                          label="Cancel"
                          onPress={() => edit(null)}
                        />
                      </View>
                    ) : null}
                  </View>
                ),
              )}
              {FIXED.filter((fixed) => fixed.where === where).map(
                ({ name, keys: fixed }) => (
                  <Row key={name} name={name}>
                    {fixed.map((key) => (
                      <KeyCap key={key} text={key} quiet={changing} />
                    ))}
                  </Row>
                ),
              )}
            </View>
          ))}
        </ScrollView>
        <View style={styles.actions}>
          {changing ? (
            changed ? (
              <ActionButton
                testID="shortcuts-reset"
                label="Reset all shortcuts"
                onPress={() => save(defaultKeys)}
              />
            ) : null
          ) : (
            <ActionButton
              testID="shortcuts-change"
              label="Change shortcuts"
              onPress={() => onView('settings')}
            />
          )}
          <ActionButton
            testID="shortcuts-done"
            label="Done"
            filled
            onPress={onClose}
          />
        </View>
      </View>
    </View>
  );
}

function Row({ name, children }: { name: string; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={styles.row}>
      <Text style={[styles.name, { color: theme.textPrimary }]}>{name}</Text>
      <View style={styles.keys}>{children}</View>
    </View>
  );
}

function KeyCap({
  text,
  active = false,
  quiet = false,
}: {
  text: string;
  /** Waiting for a new key. */
  active?: boolean;
  /** Cannot be changed. */
  quiet?: boolean;
}) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.cap,
        {
          backgroundColor: active
            ? theme.primaryFill
            : quiet
              ? 'transparent'
              : theme.surfaceMuted,
          borderColor: active ? theme.primaryFill : theme.border,
        },
      ]}
    >
      <Text
        style={[
          styles.capText,
          {
            color: active
              ? theme.onPrimary
              : quiet
                ? theme.textMuted
                : theme.textPrimary,
          },
        ]}
      >
        {text}
      </Text>
    </View>
  );
}

function TextButton({
  testID,
  label,
  onPress,
}: {
  testID: string;
  label: string;
  onPress(): void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={8}
      style={({ pressed, hovered }) => [
        (pressed || hovered) && { opacity: 0.6 },
      ]}
    >
      <Text style={[styles.textButton, { color: theme.textPrimary }]}>
        {label}
      </Text>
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
    // It gets the keyboard when the card opens, which would outline it.
    ...Platform.select({ web: { outlineStyle: 'none' } as object }),
  },
  card: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '100%',
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    boxShadow: '0 12px 40px rgba(0, 0, 0, 0.18)',
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 14,
    gap: 6,
  },
  title: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '600',
  },
  about: {
    fontSize: 14,
    lineHeight: 20,
  },
  list: {
    flexShrink: 1,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    gap: 18,
  },
  group: {
    gap: 2,
  },
  groupTitle: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  row: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  name: {
    flexShrink: 1,
    fontSize: 15,
    lineHeight: 20,
  },
  keys: {
    flexDirection: 'row',
    gap: 4,
  },
  change: {
    borderRadius: 8,
  },
  cap: {
    minWidth: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  capText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  options: {
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingBottom: 6,
  },
  hint: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  textButton: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  actions: {
    padding: 16,
    gap: 8,
  },
});
