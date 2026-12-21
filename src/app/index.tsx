import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { bubbleFontSize } from '@/components/bubble';
import {
  BubbleField,
  type FieldLayout,
  type Frame,
  layoutField,
  VISIBLE_BUBBLES,
} from '@/components/bubble-field';
import { CreateHost } from '@/components/create-host';
import type { FlyTarget } from '@/components/create-host-props';
import { type BubbleOrigin, GoalDetailsCard } from '@/components/goal-details';
import { GoalMenu } from '@/components/goal-menu';
import { MoreGoals } from '@/components/more-goals';
import { SearchBar } from '@/components/search-bar';
import { createGoal, type DeadlinePreset } from '@/goals/goals';
import { useGoals } from '@/goals/use-goals';
import { visibleGoals } from '@/goals/visible';
import { useKeyboardTop } from '@/hooks/use-keyboard-top';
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

export default function HomeScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const now = useNow();
  const { goals, ready, add, rename, remove, update } = useGoals();
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  // The goal whose details card is open (or closing), and the bubble it
  // grew from. Opening a goal also selects it, which keeps a goal picked
  // from the hidden list on the field while its card is open.
  const [details, setDetails] = useState<{
    id: string;
    origin: BubbleOrigin;
  } | null>(null);
  const [pendingOpen, setPendingOpen] = useState<string | null>(null);
  const focus = useSharedValue(0);
  const fieldScroll = useRef(0);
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

  // Window position of a bubble on the field, for the card to grow from.
  const originOf = (id: string): BubbleOrigin | null => {
    const bubble = fieldLayout.bubbles.find((b) => b.id === id);
    if (!bubble) return null;
    return {
      x: middleFrame.x + fieldFrame.x + bubble.x,
      y: middleFrame.y + fieldFrame.y + bubble.y - fieldScroll.current,
      diameter: bubble.diameter,
      fontSize: bubbleFontSize(bubble.diameter, fieldLayout.scale),
    };
  };
  const originRef = useRef(originOf);
  originRef.current = originOf;

  const openDetails = useCallback((id: string) => {
    const origin = originRef.current(id);
    if (!origin) return;
    setSelectedId(id);
    setMoreOpen(false);
    setDetails({ id, origin });
  }, []);

  // A goal picked from the hidden list opens once its bubble is placed.
  useEffect(() => {
    if (!pendingOpen) return;
    if (fieldLayout.bubbles.some((b) => b.id === pendingOpen)) {
      setPendingOpen(null);
      openDetails(pendingOpen);
    }
  }, [pendingOpen, fieldLayout, openDetails]);

  const onPickHidden = useCallback((id: string) => {
    setSelectedId(id);
    setPendingOpen(id);
  }, []);

  const onSelectBubble = openDetails;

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
    setDetails((current) => (current?.id === id ? null : current));
  };
  const detailsGoal = details
    ? (goals.find((goal) => goal.id === details.id) ?? null)
    : null;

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
        // While a goal's card is open (or opening, when its dimmed backdrop
        // is still too faint for iOS to catch touches), the field behind it
        // ignores presses.
        pointerEvents={details ? 'none' : 'auto'}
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
          focus={focus}
          focusedId={detailsGoal ? detailsGoal.id : null}
          onScroll={(offset) => {
            fieldScroll.current = offset;
          }}
        />
        <MoreGoals
          goals={hidden}
          now={now}
          open={moreOpen}
          onOpenChange={setMoreOpen}
          selectedId={selectedId}
          onSelect={onPickHidden}
          onOpenMenu={setMenuId}
        />
      </View>
      <CreateHost
        onCreate={onCreate}
        emptyState={goals.length === 0}
        flyTarget={flyTarget}
      />
      {details && detailsGoal ? (
        <GoalDetailsCard
          key={details.id}
          goal={detailsGoal}
          origin={details.origin}
          focus={focus}
          now={now}
          onUpdate={update}
          onClosed={() => setDetails(null)}
        />
      ) : null}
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
