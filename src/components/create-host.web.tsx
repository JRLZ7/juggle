import { StyleSheet, Text, View } from 'react-native';

import type { DeadlinePreset } from '@/goals/goals';
import { layout, useTheme } from '@/theme/tokens';

import { CARD_PADDING, CreateForm } from './create-form';

export function CreateHost({
  onCreate,
  emptyState,
}: {
  onCreate(text: string, preset: DeadlinePreset): void;
  emptyState: boolean;
}) {
  const theme = useTheme();
  return (
    <View style={styles.root}>
      {emptyState ? (
        <Text
          accessibilityRole="header"
          style={[styles.heading, { color: theme.textPrimary }]}
        >
          What do you want to pursue?
        </Text>
      ) : null}
      <View
        style={[
          styles.card,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <CreateForm onCreate={onCreate} showLabel={!emptyState} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    gap: 20,
  },
  heading: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '600',
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  card: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    padding: CARD_PADDING,
    paddingTop: 14,
  },
});
