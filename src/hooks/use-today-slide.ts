import { useMemo } from 'react';
import { type SharedValue, useAnimatedStyle } from 'react-native-reanimated';

import { PANEL_TOGGLE } from '@/components/panel-toggle';
import { layout } from '@/theme/tokens';

/** Width of Today beside the bubbles. */
export const PANEL_WIDTH = 340;
/** Between the window's side and the arrow that brings Today back. */
const TOGGLE_INSET = 8;
/** The Select button, and the room it needs beside a centered search bar. */
export const SELECT_WIDTH = 80;
const SELECT_GAP = 10;
const SELECT_ROOM = SELECT_WIDTH + 16;
/** The button that brings Today back, and the room it needs. */
export const SHOW_TODAY_WIDTH = 104;
const SHOW_TODAY_ROOM = SHOW_TODAY_WIDTH + 10;

interface Side {
  /** From the window's sides to the goals. */
  left: number;
  right: number;
  /** Width left for the goals. */
  width: number;
  barLeft: number;
  barWidth: number;
  /** From the right side of the goals to the Select button. */
  selectRight: number;
}

/** Where things on the goals side of a wide window sit, Today in or out. */
function goalsSide(
  open: boolean,
  windowWidth: number,
  insets: { left: number; right: number },
  hasSelect: boolean,
): Side {
  // With Today out, both sides leave room for the arrow that brings it back,
  // so it never covers a bubble.
  const padding = open ? layout.screenPadding : PANEL_TOGGLE + TOGGLE_INSET * 2;
  const left = insets.left + padding;
  const right = (open ? PANEL_WIDTH : insets.right) + padding;
  const width = windowWidth - left - right;
  // The search bar stays centered when there is room for the buttons beside
  // it. With Today out there always is, if it narrows a little.
  const showRoom = open ? 0 : SHOW_TODAY_ROOM;
  const searchRoom = width - (SELECT_ROOM + showRoom) * 2;
  const beside = { left, right, width };
  if (!open || searchRoom >= layout.maxContentWidth) {
    const barWidth = Math.min(layout.maxContentWidth, searchRoom);
    const barLeft = (width - barWidth) / 2;
    return { ...beside, barLeft, barWidth, selectRight: showRoom };
  }
  // Else the two are centered together.
  const select = hasSelect ? SELECT_GAP + SELECT_WIDTH : 0;
  const barWidth = Math.min(layout.maxContentWidth, width - select);
  const barLeft = (width - select - barWidth) / 2;
  return { ...beside, barLeft, barWidth, selectRight: barLeft };
}

function between(from: number, to: number, progress: number): number {
  'worklet';
  return from + (to - from) * progress;
}

/**
 * Moves Today in and out beside the goals on a wide window, as `slide` goes
 * from 0 to 1. Every part follows that one value, without drawing the screen
 * again, so they cannot drift apart.
 */
export function useTodaySlide(
  slide: SharedValue<number>,
  windowWidth: number,
  insets: { left: number; right: number },
  hasSelect: boolean,
) {
  const { left, right } = insets;
  const [out, into] = useMemo(() => {
    const side = (open: boolean) =>
      goalsSide(open, windowWidth, { left, right }, hasSelect);
    return [side(false), side(true)];
  }, [windowWidth, left, right, hasSelect]);

  const panelStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: PANEL_WIDTH * (1 - slide.value) }],
  }));
  const goalsStyle = useAnimatedStyle(
    () => ({
      paddingLeft: between(out.left, into.left, slide.value),
      paddingRight: between(out.right, into.right, slide.value),
    }),
    [out, into],
  );
  const searchStyle = useAnimatedStyle(
    () => ({
      marginLeft: between(out.barLeft, into.barLeft, slide.value),
      width: between(out.barWidth, into.barWidth, slide.value),
    }),
    [out, into],
  );
  const selectStyle = useAnimatedStyle(
    () => ({ right: between(out.selectRight, into.selectRight, slide.value) }),
    [out, into],
  );
  // Slips under the panel ahead of the Select button, which takes its place.
  const showStyle = useAnimatedStyle(() => ({
    opacity: Math.max(0, 1 - slide.value * 1.5),
    transform: [{ translateX: SHOW_TODAY_ROOM * slide.value }],
  }));
  /** For what floats over the middle of the goals. */
  const overGoalsStyle = useAnimatedStyle(() => ({
    right: PANEL_WIDTH * slide.value,
  }));

  return {
    out,
    into,
    /** The arrow, centered on the panel's edge, clear of bubbles and steps. */
    toggleRight: {
      out: right + TOGGLE_INSET,
      into: PANEL_WIDTH - PANEL_TOGGLE / 2,
    },
    panelStyle,
    goalsStyle,
    searchStyle,
    selectStyle,
    showStyle,
    overGoalsStyle,
  };
}
