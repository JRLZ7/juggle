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

/** Fields up to this size (square root of the area) show bubbles at base size. */
const BASE_FIELD_SIZE = 400;
const MAX_FIELD_SCALE = 1.6;

/**
 * How much to enlarge bubbles so a roomy field (desktop) is used calmly.
 * Phone-sized fields stay at 1; layoutBubbles still shrinks them if crowded.
 */
export function fieldScale(width: number, height: number): number {
  if (!(width > 0) || !(height > 0)) return 1;
  const size = Math.sqrt(width * height);
  return Math.min(MAX_FIELD_SCALE, Math.max(1, size / BASE_FIELD_SIZE));
}

/** Keeps drifting bubbles and the selection ring inside the field. */
const INSET = BUBBLE_OVERHANG + 1;

/**
 * Clear space between circles. Each side may drift and wear a ring, so two
 * overhangs keep neighbours' circles and rings from ever touching.
 */
const BUBBLE_GAP = BUBBLE_OVERHANG * 2;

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
    const width = size.width - INSET * 2;
    const height = size.height - INSET * 2;
    const scale = fieldScale(width, height);
    const { bubbles, contentHeight } = layoutBubbles(
      goals.map((goal) => ({
        id: goal.id,
        diameter: bubbleDiameter(goal, now) * scale,
      })),
      width,
      height,
      BUBBLE_GAP,
    );
    return {
      scale,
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
            textScale={placed.scale}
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
