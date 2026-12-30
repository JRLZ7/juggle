import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { DURATION, GLIDE } from '@/theme/motion';
import type { Theme } from '@/theme/tokens';

export type DetailsTab = 'plan' | 'history' | 'notes';

const TABS: { key: DetailsTab; label: string }[] = [
  { key: 'plan', label: 'Plan' },
  { key: 'history', label: 'History' },
  { key: 'notes', label: 'Notes' },
];

/** The tab beside this one, or null past either end. */
export function tabBeside(tab: DetailsTab, by: 1 | -1): DetailsTab | null {
  const index = TABS.findIndex(({ key }) => key === tab);
  return TABS[index + by]?.key ?? null;
}

/** Plan, History and Notes, with a thumb that slides to the open one. */
export function Tabs({
  theme,
  tab,
  onTab,
}: {
  theme: Theme;
  tab: DetailsTab;
  onTab(tab: DetailsTab): void;
}) {
  const reducedMotion = useReducedMotion();
  const index = TABS.findIndex(({ key }) => key === tab);
  const at = useSharedValue(index);
  useEffect(() => {
    at.value = reducedMotion
      ? index
      : withTiming(index, {
          duration: DURATION.short,
          easing: GLIDE,
        });
  }, [at, index, reducedMotion]);
  const thumbStyle = useAnimatedStyle(() => ({
    left: `${(at.value * 100) / TABS.length}%`,
  }));
  return (
    <View style={[styles.track, { backgroundColor: theme.surfaceMuted }]}>
      <View accessibilityRole="tablist" style={styles.row}>
        <Animated.View
          pointerEvents="none"
          style={[
            styles.thumb,
            { backgroundColor: theme.dark ? theme.border : theme.surface },
            thumbStyle,
          ]}
        />
        {TABS.map(({ key, label }) => (
          <Pressable
            key={key}
            testID={`tab-${key}`}
            accessibilityRole="tab"
            aria-selected={key === tab}
            onPress={() => onTab(key)}
            style={styles.tab}
          >
            <Text
              style={[
                styles.label,
                {
                  color: key === tab ? theme.textPrimary : theme.textSecondary,
                },
              ]}
            >
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    borderRadius: 11,
    padding: 2,
  },
  row: {
    flexDirection: 'row',
    height: 32,
  },
  thumb: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: `${100 / TABS.length}%`,
    borderRadius: 9,
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.1)',
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 13,
    fontWeight: '500',
  },
});
