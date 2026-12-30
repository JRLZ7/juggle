import Feather from '@expo/vector-icons/Feather';
import { Pressable, StyleSheet } from 'react-native';
import Animated, {
  type SharedValue,
  useAnimatedStyle,
} from 'react-native-reanimated';

import { useTheme } from '@/theme/tokens';

export const PANEL_TOGGLE = 28;

/**
 * A round arrow halfway down the edge of Today, on a wide window. It points
 * the way Today will go: off to the right, or back in.
 */
export function PanelToggle({
  open,
  slide,
  right,
  onPress,
}: {
  open: boolean;
  /** 0 to 1 as Today slides in; the arrow rides along and turns around. */
  slide: SharedValue<number>;
  /** Distance from the window's right side, with Today out and in. */
  right: { out: number; into: number };
  onPress(): void;
}) {
  const theme = useTheme();
  const rideStyle = useAnimatedStyle(
    () => ({
      transform: [{ translateX: (right.out - right.into) * slide.value }],
    }),
    [right.out, right.into],
  );
  const turnStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${180 * slide.value}deg` }],
  }));
  return (
    <Animated.View style={[styles.spot, { right: right.out }, rideStyle]}>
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
            backgroundColor:
              pressed || hovered ? theme.surfaceMuted : theme.surface,
            borderColor: theme.border,
          },
        ]}
      >
        {({ hovered }) => (
          <Animated.View style={turnStyle}>
            <Feather
              name="chevron-left"
              size={16}
              color={hovered ? theme.textPrimary : theme.textSecondary}
            />
          </Animated.View>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  spot: {
    position: 'absolute',
    top: '50%',
    marginTop: -PANEL_TOGGLE / 2,
  },
  circle: {
    width: PANEL_TOGGLE,
    height: PANEL_TOGGLE,
    borderRadius: PANEL_TOGGLE / 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
