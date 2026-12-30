import { router } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import { useTheme } from '@/theme/tokens';

/** Leads to what Juggle keeps, from wherever someone signs in. */
export function PrivacyLink({ onPress }: { onPress?(): void }) {
  const theme = useTheme();
  return (
    <Pressable
      testID="privacy-link"
      accessibilityRole="link"
      onPress={() => {
        onPress?.();
        router.push('/privacy');
      }}
      style={({ pressed, hovered }) => [
        styles.link,
        (pressed || hovered) && { opacity: 0.7 },
      ]}
    >
      <Text style={[styles.text, { color: theme.textSecondary }]}>
        What Juggle keeps about you
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  text: { fontSize: 13, lineHeight: 18, fontWeight: '600' },
});
