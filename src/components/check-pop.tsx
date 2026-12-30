import { type ReactNode, useEffect } from 'react';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

const EASE = Easing.inOut(Easing.quad);

/** Gives a check a little pop as it is ticked. */
export function CheckPop({
  done,
  children,
}: {
  done: boolean;
  children: ReactNode;
}) {
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);
  useEffect(() => {
    if (!done || reducedMotion) return;
    scale.value = withSequence(
      withTiming(0.8, { duration: 0 }),
      withTiming(1.15, { duration: 180, easing: EASE }),
      withTiming(1, { duration: 140, easing: EASE }),
    );
  }, [done, reducedMotion, scale]);
  const style = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));
  return <Animated.View style={style}>{children}</Animated.View>;
}
