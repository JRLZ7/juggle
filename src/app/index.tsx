import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  BubbleField,
  type FieldLayout,
  type Frame,
  layoutField,
  VISIBLE_BUBBLES,
} from '@/components/bubble-field';
import { CreateHost } from '@/components/create-host';
import type { FlyTarget } from '@/components/create-host-props';
import { GoalMenu } from '@/components/goal-menu';
import { MoreGoals } from '@/components/more-goals';
import { SearchBar } from '@/components/search-bar';
import { createGoal, type DeadlinePreset } from '@/goals/goals';
import { useGoals } from '@/goals/use-goals';
import { visibleGoals } from '@/goals/visible';
import { useNow } from '@/hooks/use-now';
import { layout, useTheme } from '@/theme/tokens';

const MIDDLE_MARGIN = 12;
/** Space kept between the field and the keyboard while searching. */
const KEYBOARD_GAP = 12;
/** Stand-in id for a goal that is about to be created. */
const PREVIEW_ID = 'preview';

const NO_FRAME: Frame = { x: 0, y: 0, width: 0, height: 0 };

function sameFrame(a: Frame, b: Frame): boolean {
  return (
    a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
  );
}

/** Top edge of the on-screen keyboard (window y), or null while hidden. */
function useKeyboardTop(): number | null {
  const [top, setTop] = useState<number | null>(null);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const shown = Keyboard.addListener(
      ios ? 'keyboardWillShow' : 'keyboardDidShow',
      (event) => setTop(event.endCoordinates.screenY),
    );
    const hidden = Keyboard.addListener(
      ios ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setTop(null),
    );
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  return top;
}

export default function HomeScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const now = useNow();
  const { goals, ready, add, rename, remove } = useGoals();
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const keyboardTop = useKeyboardTop();
  // Frames in window coordinates come from these two: the middle area within
  // the screen, and the bubble field within the middle area.
  const [middleFrame, setMiddleFrame] = useState<Frame>(NO_FRAME);
  const [fieldFrame, setFieldFrame] = useState<Frame>(NO_FRAME);
  // Bottom of the middle area while the keyboard leaves it alone.
  const [restingBottom, setRestingBottom] = useState<number | null>(null);
  const limit =
    Platform.OS === 'web' ? VISIBLE_BUBBLES.web : VISIBLE_BUBBLES.native;

  const { shown, hidden } = useMemo(
    () => visibleGoals(goals, { now, limit, query, selectedId }),
    [goals, now, limit, query, selectedId],
  );

  // The last layout of a field this size, so bubbles that stay keep their
  // spots when goals come and go. A new size lays out afresh.
  const lastLayout = useRef<{
    width: number;
    height: number;
    layout: FieldLayout;
  } | null>(null);
  const fieldLayout = useMemo(() => {
    const { width, height } = fieldFrame;
    const last = lastLayout.current;
    const previous =
      last && last.width === width && last.height === height
        ? last.layout
        : undefined;
    const next = layoutField(shown, { width, height }, now, previous);
    lastLayout.current = { width, height, layout: next };
    return next;
  }, [shown, fieldFrame, now]);

  // Nothing left to list: start closed the next time goals are hidden.
  useEffect(() => {
    if (hidden.length === 0) setMoreOpen(false);
  }, [hidden.length]);

  const onCreate = (text: string, preset: DeadlinePreset) => {
    add(text, preset);
  };

  /** Where the bubble for a goal about to be created will be placed. */
  const flyTarget = (
    text: string,
    preset: DeadlinePreset,
  ): FlyTarget | undefined => {
    const preview = createGoal(text, preset, goals, now, PREVIEW_ID);
    const next = visibleGoals([...goals, preview], {
      now,
      limit,
      query,
      selectedId,
    });
    const placed = layoutField(next.shown, fieldFrame, now, fieldLayout);
    const bubble = placed.bubbles.find((b) => b.id === PREVIEW_ID);
    if (!bubble) return undefined;
    return {
      x: middleFrame.x + fieldFrame.x + bubble.x,
      y: middleFrame.y + fieldFrame.y + bubble.y,
      diameter: bubble.diameter,
    };
  };

  const onSelectBubble = useCallback((id: string) => {
    setSelectedId((current) => (current === id ? null : id));
  }, []);

  // Tapping empty field space clears the selection (releasing a hidden goal
  // shown because it was picked) and closes the hidden list.
  const onBackgroundPress = useCallback(() => {
    setSelectedId(null);
    setMoreOpen(false);
  }, []);

  const onFieldFrame = useCallback((frame: Frame) => {
    setFieldFrame((current) => (sameFrame(current, frame) ? current : frame));
  }, []);

  const menuGoal = goals.find((goal) => goal.id === menuId) ?? null;
  const onDelete = (id: string) => {
    remove(id);
    setMenuId((current) => (current === id ? null : current));
    setSelectedId((current) => (current === id ? null : current));
  };

  // While typing a search, the field shrinks to the space above the keyboard
  // so matches pulled onto it stay visible.
  const overlap =
    searchFocused && keyboardTop !== null && restingBottom !== null
      ? restingBottom - keyboardTop
      : 0;
  const keyboardInset = overlap > 0 ? overlap + KEYBOARD_GAP : 0;

  const rootStyle = [styles.root, { backgroundColor: theme.background }];
  if (!ready) return <View style={rootStyle} />;

  return (
    <View
      style={[
        rootStyle,
        {
          paddingTop: insets.top + 16,
          paddingBottom: insets.bottom + 24,
          paddingLeft: insets.left + layout.screenPadding,
          paddingRight: insets.right + layout.screenPadding,
        },
      ]}
    >
      <View style={styles.search}>
        <SearchBar
          value={query}
          onChange={setQuery}
          onFocusChange={setSearchFocused}
        />
      </View>
      <View
        testID="home-middle"
        style={[styles.middle, { marginBottom: MIDDLE_MARGIN + keyboardInset }]}
        onLayout={(event) => {
          const frame = event.nativeEvent.layout;
          setMiddleFrame((current) =>
            sameFrame(current, frame) ? current : frame,
          );
          if (keyboardInset === 0) setRestingBottom(frame.y + frame.height);
        }}
      >
        <BubbleField
          layout={fieldLayout}
          query={query}
          selectedId={selectedId}
          onSelect={onSelectBubble}
          onOpenMenu={setMenuId}
          onBackgroundPress={onBackgroundPress}
          onFrame={onFieldFrame}
        />
        <MoreGoals
          goals={hidden}
          now={now}
          open={moreOpen}
          onOpenChange={setMoreOpen}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onOpenMenu={setMenuId}
        />
      </View>
      <CreateHost
        onCreate={onCreate}
        emptyState={goals.length === 0}
        flyTarget={flyTarget}
      />
      <GoalMenu
        goal={menuGoal}
        onRename={rename}
        onDelete={onDelete}
        onClose={() => setMenuId(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  search: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
  },
  middle: {
    flex: 1,
    marginTop: MIDDLE_MARGIN,
    gap: 8,
  },
});
