import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/tokens';

/** A page of its own that says one thing, in a card in the middle. */
export function CardPage({
  testID,
  title,
  about,
  problem,
  children,
}: {
  testID: string;
  title: string;
  about?: string | null;
  problem?: string | null;
  children?: ReactNode;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.page, { backgroundColor: theme.background }]}>
      <View
        testID={testID}
        style={[
          styles.card,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <View style={styles.words}>
          <Text
            accessibilityRole="header"
            style={[styles.title, { color: theme.textPrimary }]}
          >
            {title}
          </Text>
          {about ? (
            <Text style={[styles.about, { color: theme.textSecondary }]}>
              {about}
            </Text>
          ) : null}
          {problem ? (
            <Text
              testID={`${testID}-problem`}
              accessibilityRole="alert"
              style={[styles.about, { color: theme.danger }]}
            >
              {problem}
            </Text>
          ) : null}
        </View>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 20,
    gap: 18,
    boxShadow: '0 12px 40px rgba(0, 0, 0, 0.08)',
  },
  words: { gap: 6 },
  title: { fontSize: 18, lineHeight: 24, fontWeight: '600' },
  about: { fontSize: 15, lineHeight: 21 },
});
