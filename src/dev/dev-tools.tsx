import Feather from '@expo/vector-icons/Feather';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import type { Goal } from '@/goals/goals';
import {
  type ForcedScheme,
  forceScheme,
  useForcedScheme,
  useTheme,
} from '@/theme/tokens';
import {
  isSample,
  MANY_COUNT,
  TYPICAL_COUNT,
  withMissedDeadline,
  withoutSamples,
  withSamples,
} from './sample-goals';

const FEW_COUNT = 5;
const LOOKS: { scheme: ForcedScheme; label: string }[] = [
  { scheme: null, label: 'System' },
  { scheme: 'light', label: 'Light' },
  { scheme: 'dark', label: 'Dark' },
];

// A reload forgets the look chosen here, but the iPhone itself may not.
forceScheme(null);

/**
 * A wrench button that opens tools for trying the app with sample goals.
 * Only for development builds: render it behind `__DEV__`.
 */
export function DevTools({
  goals,
  onReplace,
}: {
  goals: readonly Goal[];
  onReplace(change: (goals: readonly Goal[]) => Goal[]): void;
}) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const samples = goals.filter(isSample).length;

  const run = (change: (goals: readonly Goal[]) => Goal[]) => () => {
    setOpen(false);
    onReplace(change);
  };
  const fill = (count: number) =>
    run((list) => withSamples(list, count, new Date()));

  return (
    <>
      <Pressable
        testID="dev-tools"
        accessibilityRole="button"
        accessibilityLabel="Dev tools"
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.trigger,
          {
            backgroundColor: theme.surface,
            borderColor: theme.border,
            opacity: pressed ? 0.7 : 1,
          },
        ]}
      >
        <Feather name="tool" size={17} color={theme.textSecondary} />
      </Pressable>
      <Modal
        transparent
        visible={open}
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <View style={styles.overlay}>
          <Pressable
            testID="dev-tools-backdrop"
            accessibilityLabel="Close dev tools"
            onPress={() => setOpen(false)}
            style={[StyleSheet.absoluteFill, styles.backdrop]}
          />
          <View
            testID="dev-tools-card"
            style={[
              styles.card,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={styles.heading}>
              <Text style={[styles.title, { color: theme.textPrimary }]}>
                Dev tools
              </Text>
              <Text style={[styles.hint, { color: theme.textSecondary }]}>
                Your own goals are never changed.
              </Text>
            </View>
            <LookPicker />
            <ToolButton
              testID="dev-few"
              label={`Fill with ${FEW_COUNT} sample goals`}
              onPress={fill(FEW_COUNT)}
            />
            <ToolButton
              testID="dev-typical"
              label={`Fill with ${TYPICAL_COUNT} sample goals`}
              onPress={fill(TYPICAL_COUNT)}
            />
            <ToolButton
              testID="dev-many"
              label={`Fill with ${MANY_COUNT} sample goals`}
              onPress={fill(MANY_COUNT)}
            />
            <ToolButton
              testID="dev-miss"
              label="Miss a deadline"
              onPress={run((list) => withMissedDeadline(list, new Date()))}
            />
            <ToolButton
              testID="dev-remove"
              label="Remove sample goals"
              disabled={samples === 0}
              onPress={run(withoutSamples)}
            />
          </View>
        </View>
      </Modal>
    </>
  );
}

/** Light or dark. The card stays open, to flip between them. */
function LookPicker() {
  const theme = useTheme();
  const forced = useForcedScheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="Light or dark"
      style={[styles.looks, { backgroundColor: theme.surfaceMuted }]}
    >
      {LOOKS.map(({ scheme, label }) => {
        const chosen = scheme === forced;
        return (
          <Pressable
            key={label}
            testID={`dev-look-${label.toLowerCase()}`}
            accessibilityRole="radio"
            aria-checked={chosen}
            onPress={() => forceScheme(scheme)}
            style={[
              styles.look,
              chosen && {
                backgroundColor: theme.dark ? theme.border : theme.surface,
              },
            ]}
          >
            <Text
              style={[
                styles.lookText,
                { color: chosen ? theme.textPrimary : theme.textSecondary },
              ]}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function ToolButton({
  testID,
  label,
  onPress,
  disabled = false,
}: {
  testID: string;
  label: string;
  onPress(): void;
  disabled?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: theme.surfaceMuted,
          opacity: disabled ? 0.4 : pressed ? 0.7 : 1,
        },
      ]}
    >
      <Text style={[styles.buttonText, { color: theme.textPrimary }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Mirrors the field's recenter button in the opposite corner.
  trigger: {
    position: 'absolute',
    left: 16,
    bottom: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
    gap: 10,
    boxShadow: '0 12px 40px rgba(0, 0, 0, 0.18)',
  },
  heading: {
    gap: 4,
    marginBottom: 6,
  },
  title: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '600',
    textAlign: 'center',
  },
  hint: {
    fontSize: 13,
    textAlign: 'center',
  },
  looks: {
    flexDirection: 'row',
    height: 48,
    padding: 4,
    borderRadius: 24,
  },
  look: {
    flex: 1,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lookText: {
    fontSize: 15,
    fontWeight: '500',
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
