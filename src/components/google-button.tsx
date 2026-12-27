import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text } from 'react-native';

import { useTheme } from '@/theme/tokens';

export function GoogleButton({
  testID,
  onPress,
}: {
  testID: string;
  onPress(): void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: theme.primaryFill, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <Ionicons name="logo-google" size={17} color={theme.onPrimary} />
      <Text style={[styles.text, { color: theme.onPrimary }]}>
        Continue with Google
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    height: 48,
    borderRadius: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  text: {
    fontSize: 16,
    fontWeight: '600',
  },
});
