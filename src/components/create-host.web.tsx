import { StyleSheet, Text, View } from 'react-native';

import { layout, useTheme } from '@/theme/tokens';

import { CARD_PADDING, CreateForm } from './create-form';
import type { CreateHostProps } from './create-host-props';
import { QuietButton } from './quiet-button';

/** Web: the form sits in a card under the field; nothing flies. */
export function CreateHost({
  onCreate,
  emptyState,
  onSetUp,
  inputRef,
}: CreateHostProps) {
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
        <CreateForm
          onCreate={onCreate}
          showLabel={!emptyState}
          inputRef={inputRef}
        />
      </View>
      {emptyState && onSetUp ? (
        <View style={styles.setUp}>
          <QuietButton
            testID="empty-set-up"
            icon="message-circle"
            text="Or set up your goals with AI"
            onPress={onSetUp}
          />
        </View>
      ) : null}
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
  // The card's own gap is enough for a line this quiet.
  setUp: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: -12,
    marginBottom: -12,
  },
  card: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    padding: CARD_PADDING,
    paddingTop: 14,
  },
});
