import Feather from '@expo/vector-icons/Feather';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/tokens';

/** Steps through the goals that match a search, like find on a page. */
export function MatchStepper({
  index,
  count,
  onStep,
}: {
  /** The match in the middle, from 0. */
  index: number;
  count: number;
  onStep(by: 1 | -1): void;
}) {
  const theme = useTheme();
  const arrow = (by: 1 | -1) => (
    <Pressable
      testID={by === 1 ? 'match-next' : 'match-previous'}
      accessibilityRole="button"
      accessibilityLabel={by === 1 ? 'Next match' : 'Previous match'}
      onPress={() => onStep(by)}
      hitSlop={{ top: 8, bottom: 8 }}
      style={({ pressed }) => [styles.arrow, { opacity: pressed ? 0.5 : 1 }]}
    >
      <Feather
        name={by === 1 ? 'chevron-right' : 'chevron-left'}
        size={18}
        color={theme.textSecondary}
      />
    </Pressable>
  );
  return (
    <View pointerEvents="box-none" style={styles.row}>
      <View
        style={[
          styles.pill,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        {arrow(-1)}
        <Text
          testID="match-count"
          accessibilityLiveRegion="polite"
          style={[styles.count, { color: theme.textPrimary }]}
        >
          {index + 1} of {count}
        </Text>
        {arrow(1)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  pill: {
    height: 32,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
  },
  arrow: {
    width: 40,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  count: {
    minWidth: 44,
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
});
