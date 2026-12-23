import Feather from '@expo/vector-icons/Feather';
import { Pressable, StyleSheet } from 'react-native';

import { useTheme } from '@/theme/tokens';

export const PANEL_TOGGLE = 28;

/**
 * A round arrow halfway down the edge of Today, on a wide window. It points
 * the way Today will go: off to the right, or back in.
 */
export function PanelToggle({
  open,
  right,
  onPress,
}: {
  open: boolean;
  /** Distance from the window's right side. */
  right: number;
  onPress(): void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      testID={open ? 'today-collapse' : 'today-expand'}
      accessibilityRole="button"
      accessibilityLabel={open ? 'Hide Today' : 'Show Today'}
      aria-expanded={open}
      hitSlop={{ top: 8, bottom: 8, left: 6, right: 4 }}
      onPress={onPress}
      style={({ pressed, hovered }) => [
        styles.circle,
        {
          right,
          backgroundColor:
            pressed || hovered ? theme.surfaceMuted : theme.surface,
          borderColor: theme.border,
        },
      ]}
    >
      {({ hovered }) => (
        <Feather
          name={open ? 'chevron-right' : 'chevron-left'}
          size={16}
          color={hovered ? theme.textPrimary : theme.textSecondary}
        />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  circle: {
    position: 'absolute',
    top: '50%',
    marginTop: -PANEL_TOGGLE / 2,
    width: PANEL_TOGGLE,
    height: PANEL_TOGGLE,
    borderRadius: PANEL_TOGGLE / 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
