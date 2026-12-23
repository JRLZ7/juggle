import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/tokens';

const goalsWord = (count: number) =>
  count === 1 ? '1 goal' : `${count} goals`;

/** What to do with the selected goals. Deleting asks once, in place. */
export function SelectionBar({
  count,
  allFocused,
  onToggleFocus,
  onDelete,
}: {
  count: number;
  /** Every selected goal is focused already, so Focus turns into Unfocus. */
  allFocused: boolean;
  onToggleFocus(): void;
  onDelete(): void;
}) {
  const theme = useTheme();
  const [confirming, setConfirming] = useState(false);
  // Changing the selection takes the question back.
  // biome-ignore lint/correctness/useExhaustiveDependencies: resets on count
  useEffect(() => setConfirming(false), [count]);
  const none = count === 0;

  return (
    <View
      testID="selection-bar"
      style={[
        styles.bar,
        { backgroundColor: theme.surface, borderColor: theme.border },
      ]}
    >
      <Text
        numberOfLines={1}
        accessibilityLiveRegion="polite"
        style={[
          styles.label,
          { color: none ? theme.textSecondary : theme.textPrimary },
        ]}
      >
        {none
          ? 'Tap goals to select them'
          : confirming
            ? `Delete ${goalsWord(count)}?`
            : `${count} selected`}
      </Text>
      {confirming ? (
        <>
          <BarButton
            testID="selection-cancel"
            label="Cancel"
            onPress={() => setConfirming(false)}
          />
          <BarButton
            testID="selection-confirm-delete"
            label="Delete"
            danger
            onPress={onDelete}
          />
        </>
      ) : (
        <>
          <BarButton
            testID="selection-focus"
            label={allFocused && !none ? 'Unfocus' : 'Focus'}
            disabled={none}
            onPress={onToggleFocus}
          />
          <BarButton
            testID="selection-delete"
            label="Delete"
            disabled={none}
            onPress={() => setConfirming(true)}
          />
        </>
      )}
    </View>
  );
}

function BarButton({
  testID,
  label,
  onPress,
  danger = false,
  disabled = false,
}: {
  testID: string;
  label: string;
  onPress(): void;
  danger?: boolean;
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
          backgroundColor: danger ? theme.danger : theme.surfaceMuted,
          opacity: disabled ? 0.4 : pressed ? 0.7 : 1,
        },
      ]}
    >
      <Text
        style={[
          styles.buttonText,
          { color: danger ? theme.onPrimary : theme.textPrimary },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: 60,
    borderRadius: 30,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 20,
    paddingRight: 9,
    boxShadow: '0 6px 20px rgba(0, 0, 0, 0.08)',
  },
  label: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
  },
  button: {
    height: 42,
    borderRadius: 21,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '600',
  },
});
