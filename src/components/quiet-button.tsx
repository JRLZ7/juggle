import Feather from '@expo/vector-icons/Feather';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { useTheme } from '@/theme/tokens';

/** A small line with an icon, for what rests at the end of Today. */
export function QuietButton({
  testID,
  icon,
  text,
  onPress,
}: {
  testID: string;
  icon: ComponentProps<typeof Feather>['name'];
  text: string;
  onPress(): void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed, hovered }) => [
        styles.button,
        (pressed || hovered) && { opacity: 0.7 },
      ]}
    >
      <Feather name={icon} size={15} color={theme.textSecondary} />
      <Text style={[styles.text, { color: theme.textSecondary }]}>{text}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 12,
  },
  text: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
});
