import { useMemo, useState } from 'react';
import {
  type LayoutChangeEvent,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { layoutBubbles } from '@/bubbles/layout';
import {
  bubbleDiameter,
  type Goal,
  isOverdue,
  matchesQuery,
} from '@/goals/goals';

import { BUBBLE_OVERHANG, Bubble } from './bubble';

/** How many of the most relevant goals float as bubbles. */
export const VISIBLE_BUBBLES = { native: 8, web: 12 } as const;

/** Keeps drifting bubbles and the selection ring inside the field. */
const INSET = BUBBLE_OVERHANG + 1;

export function BubbleField({
  goals,
  query,
  selectedId,
  onSelect,
  onOpenMenu,
}: {
  goals: readonly Goal[];
  query: string;
  selectedId: string | null;
  onSelect(id: string): void;
  onOpenMenu(id: string): void;
}) {
  const [size, setSize] = useState({ width: 0, height: 0 });

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize((prev) =>
      prev.width === width && prev.height === height ? prev : { width, height },
    );
  };

  const placed = useMemo(() => {
    const now = new Date();
    const byId = new Map(goals.map((goal) => [goal.id, goal]));
    const { bubbles, contentHeight } = layoutBubbles(
      goals.map((goal) => ({
        id: goal.id,
        diameter: bubbleDiameter(goal, now),
      })),
      size.width - INSET * 2,
      size.height - INSET * 2,
    );
    return {
      contentHeight: contentHeight + INSET * 2,
      bubbles: bubbles.flatMap((bubble) => {
        const goal = byId.get(bubble.id);
        return goal ? [{ ...bubble, goal, overdue: isOverdue(goal, now) }] : [];
      }),
    };
  }, [goals, size]);

  const scrolls = placed.contentHeight > size.height + 0.5;

  return (
    <View testID="bubble-field" style={styles.field} onLayout={onLayout}>
      <ScrollView
        style={StyleSheet.absoluteFill}
        contentContainerStyle={{
          height: Math.max(placed.contentHeight, size.height),
        }}
        scrollEnabled={scrolls}
        showsVerticalScrollIndicator={scrolls}
      >
        {placed.bubbles.map((bubble, index) => (
          <Bubble
            key={bubble.id}
            goal={bubble.goal}
            x={bubble.x + INSET}
            y={bubble.y + INSET}
            diameter={bubble.diameter}
            index={index}
            matches={matchesQuery(bubble.goal, query)}
            selected={bubble.id === selectedId}
            overdue={bubble.overdue}
            onSelect={onSelect}
            onOpenMenu={onOpenMenu}
          />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    flex: 1,
    alignSelf: 'stretch',
  },
});
