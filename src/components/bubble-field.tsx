import { useState } from 'react';
import {
  type LayoutChangeEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import type { SharedValue } from 'react-native-reanimated';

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

export interface FieldBubble {
  id: string;
  /** Center in field coordinates. */
  x: number;
  y: number;
  diameter: number;
  goal: Goal;
  overdue: boolean;
}

export interface FieldLayout {
  /** How much bubbles were enlarged for a roomy field. */
  scale: number;
  contentHeight: number;
  bubbles: FieldBubble[];
}

/**
 * Places goals (in layout order) in a field of the given size. Pass the
 * field's previous layout to keep bubbles that stay exactly where they were.
 */
export function layoutField(
  goals: readonly Goal[],
  size: { width: number; height: number },
  now: Date,
  previous?: FieldLayout,
): FieldLayout {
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
    previous?.bubbles.map((b) => ({
      id: b.id,
      x: b.x - INSET,
      y: b.y - INSET,
      diameter: b.diameter,
    })),
  );
  return {
    scale,
    contentHeight: contentHeight + INSET * 2,
    bubbles: bubbles.flatMap((bubble) => {
      const goal = byId.get(bubble.id);
      return goal
        ? [
            {
              ...bubble,
              x: bubble.x + INSET,
              y: bubble.y + INSET,
              goal,
              overdue: isOverdue(goal, now),
            },
          ]
        : [];
    }),
  };
}

export interface Frame {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Draws a layout from layoutField. The field reports its frame so the screen
 * can lay bubbles out for its size; tapping empty space calls
 * onBackgroundPress.
 */
export function BubbleField({
  layout,
  query,
  selectedId,
  onSelect,
  onOpenMenu,
  onBackgroundPress,
  onFrame,
  focus,
  focusedId = null,
  onScroll,
}: {
  layout: FieldLayout;
  query: string;
  selectedId: string | null;
  /** 0 to 1 while a details card opens from the bubble with focusedId. */
  focus?: SharedValue<number>;
  focusedId?: string | null;
  /** Reports how far the field is scrolled, so a card can grow in place. */
  onScroll?(offset: number): void;
  onSelect(id: string): void;
  onOpenMenu(id: string): void;
  onBackgroundPress(): void;
  onFrame(frame: Frame): void;
}) {
  const [height, setHeight] = useState(0);

  const onLayout = (event: LayoutChangeEvent) => {
    const frame = event.nativeEvent.layout;
    setHeight(frame.height);
    onFrame(frame);
  };

  const scrolls = layout.contentHeight > height + 0.5;
  const focused = layout.bubbles.find((b) => b.id === focusedId);
  const focusCenter = focused
    ? { x: focused.x, y: focused.y, id: focused.id }
    : null;

  return (
    <View testID="bubble-field" style={styles.field} onLayout={onLayout}>
      <ScrollView
        style={StyleSheet.absoluteFill}
        contentContainerStyle={{
          height: Math.max(layout.contentHeight, height),
        }}
        scrollEnabled={scrolls}
        showsVerticalScrollIndicator={scrolls}
        scrollEventThrottle={32}
        onScroll={
          onScroll
            ? (event) => onScroll(event.nativeEvent.contentOffset.y)
            : undefined
        }
      >
        {/* Behind the bubbles, so only taps on empty space reach it. */}
        <Pressable
          testID="field-background"
          accessible={false}
          focusable={false}
          importantForAccessibility="no"
          onPress={onBackgroundPress}
          style={[StyleSheet.absoluteFill, styles.background]}
        />
        {layout.bubbles.map((bubble, index) => (
          <Bubble
            key={bubble.id}
            goal={bubble.goal}
            x={bubble.x}
            y={bubble.y}
            diameter={bubble.diameter}
            index={index}
            matches={matchesQuery(bubble.goal, query)}
            selected={bubble.id === selectedId}
            overdue={bubble.overdue}
            textScale={layout.scale}
            focus={focus}
            focusCenter={focusCenter}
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
  background: {
    // A plain arrow: empty space is not a button.
    cursor: 'auto',
  },
});
