import { StyleSheet, Text, View } from 'react-native';

import type { Goal } from '@/goals/goals';
import { type DayCount, dayProgress } from '@/goals/plan';
import { useTheme } from '@/theme/tokens';

import { ProgressRing } from './progress-ring';

/** Size of the line under the label, as a share of the label's. */
const CAPTION_SHARE = 0.85;
/** Share of the diameter the label may use, so short words stay whole. */
const TEXT_WIDTH_RATIO = 0.82;

/**
 * What a bubble shows: its circle, name and caption. The card of an opened
 * goal starts and ends with the same face, so the two swap unseen.
 */
export function BubbleFace({
  goal,
  size,
  fontSize,
  overdue,
  today,
  selected = false,
  countTestID,
}: {
  goal: Goal;
  /** The bubble's diameter. */
  size: number;
  /** The label's. */
  fontSize: number;
  overdue: boolean;
  /** Its steps for today, counted under its name. */
  today: DayCount;
  selected?: boolean;
  countTestID?: string;
}) {
  const theme = useTheme();
  const tint = theme.tints[goal.tint];
  const captionSize = fontSize * CAPTION_SHARE;
  const status = overdue ? 'Overdue' : goal.pinned ? 'Focus' : null;
  const count = today.total > 0 ? `${today.done}/${today.total}` : null;
  return (
    <View style={[styles.face, { width: size, height: size }]}>
      <ProgressRing
        size={size}
        color={tint.line}
        fill={selected ? tint.fill : theme.surface}
        progress={dayProgress(today)}
      />
      <Text
        // A caption takes the room of the third line.
        numberOfLines={status || count ? 2 : 3}
        style={[
          styles.label,
          {
            color: selected ? tint.text : theme.textPrimary,
            maxWidth: size * TEXT_WIDTH_RATIO,
            fontSize,
            lineHeight: Math.round(fontSize * 1.3),
          },
        ]}
      >
        {goal.text}
      </Text>
      {status || count ? (
        <Text
          numberOfLines={1}
          style={[
            styles.caption,
            {
              color: selected ? tint.text : theme.textSecondary,
              fontSize: captionSize,
              lineHeight: Math.round(captionSize * 1.3),
            },
          ]}
        >
          {status ? (
            <Text style={overdue && !selected ? { color: theme.danger } : null}>
              {status}
            </Text>
          ) : null}
          {status && count ? ' · ' : null}
          {count ? <Text testID={countTestID}>{count}</Text> : null}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  face: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 6,
  },
  label: {
    fontWeight: '500',
    textAlign: 'center',
  },
  caption: {
    marginTop: 4,
    fontWeight: '500',
  },
});
