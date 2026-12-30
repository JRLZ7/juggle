import Feather from '@expo/vector-icons/Feather';
import { router, useLocalSearchParams } from 'expo-router';
import {
  type ComponentRef,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  type TextInputInstance,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AI_PLACES, type AiAsk, type AiPlace, messageFor } from '@/ai/ask';
import { openAi } from '@/ai/open-ai';
import { useAiPlace } from '@/ai/use-ai-place';
import { useLeaving } from '@/bubbles/use-leaving';
import { nearestRest, nextCell } from '@/bubbles/watch';
import { type Plan, takeBack } from '@/commands/commands';
import { AccountButton, AccountCard } from '@/components/account-card';
import { AskAiCard } from '@/components/ask-ai-card';
import { bubbleFontSize } from '@/components/bubble';
import { CommandBar } from '@/components/command-bar';
import { confettiIfSeen } from '@/components/confetti';
import { CreateHost } from '@/components/create-host';
import type { FlyTarget } from '@/components/create-host-props';
import { edits } from '@/components/details/model';
import { type BubbleOrigin, GoalDetailsCard } from '@/components/goal-details';
import { GoalMenu } from '@/components/goal-menu';
import { MatchStepper } from '@/components/match-stepper';
import { MissedCard } from '@/components/missed-card';
import { NudgeCard } from '@/components/nudge-card';
import { INDICATOR_HEIGHT, type Page, PageFlip } from '@/components/page-flip';
import { PanelToggle } from '@/components/panel-toggle';
import { QuietButton } from '@/components/quiet-button';
import { SearchBar } from '@/components/search-bar';
import { SelectionBar } from '@/components/selection-bar';
import { ShortcutsCard, type ShortcutsView } from '@/components/shortcuts-card';
import { type RowOrigin, Taskboard, todayTitle } from '@/components/taskboard';
import { Toast, type ToastState } from '@/components/toast';
import {
  bubbleOnScreen,
  type Frame,
  layoutWatch,
  offsetToCenter,
  type WatchBubble,
  WatchField,
} from '@/components/watch-field';
import {
  createGoal,
  doneGoals,
  finishGoal,
  type Goal,
  type GoalWhen,
  matchesQuery,
  newGoalId,
  openGoals,
  type Step,
  updateGoal,
} from '@/goals/goals';
import { setFocusStep, todayBoard, undoFinishGoal } from '@/goals/plan';
import { newlyMissed, rankByPriority, setFocus } from '@/goals/priority';
import { useKeyboardTop } from '@/hooks/use-keyboard-top';
import { useNow } from '@/hooks/use-now';
import { useTodayPanel } from '@/hooks/use-today-panel';
import {
  PANEL_WIDTH,
  SELECT_WIDTH,
  SHOW_TODAY_WIDTH,
  useTodaySlide,
} from '@/hooks/use-today-slide';
import { useNudge } from '@/nudge/use-nudge';
import {
  hasKeyboard,
  isTyping,
  leaveField,
  useShortcuts,
} from '@/shortcuts/use-shortcuts';
import { useSyncedGoals } from '@/sync/use-synced-goals';
import { DURATION, GLIDE_ON } from '@/theme/motion';
import { layout, useTheme } from '@/theme/tokens';
import { useWidget } from '@/widget/use-widget';

// Loaded only in development, so sample data stays out of release builds.
const DevTools = __DEV__
  ? (require('@/dev/dev-tools') as typeof import('@/dev/dev-tools')).DevTools
  : null;

const MIDDLE_MARGIN = 12;
/** Space kept between the field and the keyboard while searching. */
const KEYBOARD_GAP = 12;
/** Stand-in id for a goal that is about to be created. */
const PREVIEW_ID = 'preview';
/** Windows at least this wide show the taskboard beside the field. */
export const WIDE_LAYOUT = 900;
/** Room kept clear of the folded page corner beside the search bar. */
const CORNER_ROOM = 44;
/** How far the toast's top sits above the bottom of the field. */
const TOAST_LIFT = 48;
/** A bubble shrunk below this by the fisheye is brought to the center. */
const VISIBLE_SCALE = 0.85;
/** The missed-deadline burst: optional pan, the pop, then the reshuffle. */
const PAN_FIRST_MS = 380;
const BURST_MS = 820;
const RESHUFFLE_MS = 560;
/**
 * An opened goal's card starts to grow just before its bubble reaches the
 * middle, so the two moves run together. What is left by then is too small to
 * see.
 */
const GROW_AFTER_MS = DURATION.toMiddle * 0.93;
/** After this long, the field has settled on the bubble it was sent to. */
const SETTLE_MS = 700;
const SPRING = { damping: 24, stiffness: 170, mass: 1 } as const;

const NO_FRAME: Frame = { x: 0, y: 0, width: 0, height: 0 };

function sameFrame(a: Frame, b: Frame): boolean {
  return (
    a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
  );
}

/** Still drawn while it leaves, but out of reach of presses, keys and readers. */
function unreachable(leaving: boolean) {
  return {
    pointerEvents: leaving ? ('none' as const) : ('auto' as const),
    accessibilityElementsHidden: leaving,
    importantForAccessibility: leaving
      ? ('no-hide-descendants' as const)
      : ('auto' as const),
    // Only the web knows this one.
    ...Platform.select({ web: { inert: leaving } as object }),
  };
}

interface Burst {
  ids: string[];
  /** Layout time held from just before the deadline, until the reshuffle. */
  frozenAt: number;
  delay: number;
}

export default function HomeScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const wide = window.width >= WIDE_LAYOUT;
  const reducedMotion = useReducedMotion();
  const now = useNow();
  // Read before the goals, so a hidden Today does not flash as they appear.
  const today = useTodayPanel();
  const panelOpen = wide && today.open;
  const showToday = () => today.setOpen(true);
  const {
    goals,
    ready,
    add,
    rename,
    remove,
    update,
    missed,
    replace,
    saved,
    account,
    aiNews,
    swaps,
  } = useSyncedGoals();
  useWidget({ goals, ready, replace, saved });
  const nudge = useNudge(goals, ready);
  const [nudgeOpen, setNudgeOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState<'account' | 'ai' | null>(null);
  const [asking, setAsking] = useState<AiAsk | 'menu' | null>(null);
  const [aiPlace, setAiPlace] = useAiPlace();
  const [shortcutsView, setShortcutsView] = useState<ShortcutsView | null>(
    null,
  );
  const [commandsOpen, setCommandsOpen] = useState(false);
  const createInput = useRef<TextInputInstance>(null);
  const searchInput = useRef<TextInputInstance>(null);
  const bigDone = useRef<ComponentRef<typeof View>>(null);
  // Done goals leave the field and the plan, and wait at the end of Today.
  const active = useMemo(() => openGoals(goals), [goals]);
  const finished = useMemo(() => doneGoals(goals), [goals]);
  const side = useTodaySlide(
    today.slide,
    window.width,
    insets,
    active.length > 0,
  );
  const { field, leaving, returned } = useLeaving(goals, swaps, reducedMotion);
  const [query, setQuery] = useState('');
  const [menuId, setMenuId] = useState<string | null>(null);
  const [page, setPage] = useState<Page>('goals');
  // The goal whose details card is open (or closing), and where it grew from.
  const [details, setDetails] = useState<{
    id: string;
    origin: BubbleOrigin;
    /** Opened from its bubble, not from a row of Today. */
    fromBubble: boolean;
    /** Its bubble was moving to the middle just before. */
    glided?: boolean;
    deadline: boolean;
  } | null>(null);
  const cardFocus = useSharedValue(0);
  const offsetX = useSharedValue(0);
  const offsetY = useSharedValue(0);
  const [searchFocused, setSearchFocused] = useState(false);
  const keyboardTop = useKeyboardTop();
  const [middleFrame, setMiddleFrame] = useState<Frame>(NO_FRAME);
  // The bubble field in window coordinates. Beside Today its width is known,
  // and where the slide will end counts, not each step on the way there.
  const [measured, setMeasured] = useState<Frame>(NO_FRAME);
  const measuredRef = useRef(measured);
  const goalsAt = panelOpen ? side.into : side.out;
  const fieldFrame = useMemo(
    () =>
      wide ? { ...measured, x: goalsAt.left, width: goalsAt.width } : measured,
    [wide, measured, goalsAt],
  );
  // The bubbles keep their arrangement whether Today is in or out.
  const gridWidth = wide ? side.into.width : fieldFrame.width;
  const fieldSize = useMemo(
    () => ({ ...fieldFrame, gridWidth }),
    [fieldFrame, gridWidth],
  );
  const [restingBottom, setRestingBottom] = useState<number | null>(null);
  const [burst, setBurst] = useState<Burst | null>(null);
  const [notices, setNotices] = useState<string[]>([]);
  // The goals picked in select mode; null outside it.
  const [selection, setSelection] = useState<string[] | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const openAsk = (ask: AiAsk, place: AiPlace) => {
    setAsking(null);
    openAi(place, messageFor(ask));
    // The card of an open goal would cover it.
    if (details) return;
    setToast({
      id: Date.now(),
      text: `Opening ${AI_PLACES[place].name}. Press send there.`,
    });
  };
  /** Without an account, there is nothing an AI app could reach. */
  const askAi = account
    ? (ask: AiAsk | 'menu') => {
        if (!account.signedIn) setAccountOpen('account');
        else if (ask !== 'menu' && aiPlace) openAsk(ask, aiPlace);
        else setAsking(ask);
      }
    : undefined;
  const undoAi = useRef(account?.undo);
  undoAi.current = account?.undo;
  useEffect(() => {
    const [first] = aiNews;
    if (!first) return;
    const names = new Set(aiNews.map(({ goal }) => goal.id));
    const what =
      names.size === 1 ? `"${first.goal.text}"` : `${names.size} goals`;
    const did = aiNews.every(({ before }) => !before)
      ? 'added'
      : aiNews.every(({ after }) => !after)
        ? 'deleted'
        : 'changed';
    setToast({
      id: Date.now(),
      text: `AI ${did} ${what}`,
      undo: async () => {
        if (await undoAi.current?.(aiNews)) {
          setToast({
            id: Date.now(),
            text: 'Could not undo that. Try again in AI apps.',
          });
        }
      },
    });
  }, [aiNews]);

  // Deadlines that just passed hold the layout as it was a moment before,
  // so their bubbles burst in place and the field reshuffles afterwards.
  const pendingMissed = useMemo(
    () => (ready && !burst ? newlyMissed(active, now) : []),
    [ready, burst, active, now],
  );
  const firstMissed = pendingMissed[0]?.deadline;
  const frozenTime =
    burst?.frozenAt ??
    (firstMissed ? new Date(firstMissed).getTime() - 1 : null);
  const layoutNow = useMemo(
    () => (frozenTime === null ? now : new Date(frozenTime)),
    [frozenTime, now],
  );

  // A bubble that is popping keeps its place a moment longer, but nothing
  // else counts it anymore.
  const ranked = useMemo(
    () => rankByPriority(field, layoutNow),
    [field, layoutNow],
  );
  const fieldLayout = useMemo(() => {
    const all = layoutWatch(ranked, fieldSize, layoutNow);
    return {
      ...all,
      bubbles: all.bubbles.filter(({ goal }) => active.includes(goal)),
    };
  }, [ranked, active, fieldSize, layoutNow]);
  const board = useMemo(
    () => todayBoard(active, layoutNow),
    [active, layoutNow],
  );

  const panTo = useCallback(
    (target: { x: number; y: number }) => {
      if (reducedMotion) {
        offsetX.value = withTiming(target.x, { duration: 150 });
        offsetY.value = withTiming(target.y, { duration: 150 });
        return;
      }
      offsetX.value = withSpring(target.x, SPRING);
      offsetY.value = withSpring(target.y, SPRING);
    },
    [offsetX, offsetY, reducedMotion],
  );
  const recenter = useCallback(() => panTo({ x: 0, y: 0 }), [panTo]);

  // Start a burst for deadlines that passed, once the field has a size.
  const fieldReady = fieldFrame.width > 0 && fieldFrame.height > 0;
  const layoutRef = useRef(fieldLayout);
  layoutRef.current = fieldLayout;
  useEffect(() => {
    if (!fieldReady || pendingMissed.length === 0 || frozenTime === null)
      return;
    const ids = pendingMissed.map((goal) => goal.id);
    const current = layoutRef.current;
    const first = current.bubbles.find((b) => b.id === ids[0]);
    let delay = 0;
    if (first) {
      const spot = bubbleOnScreen(current, first, offsetX.value, offsetY.value);
      if (spot.scale < VISIBLE_SCALE) {
        panTo(offsetToCenter(current, first));
        delay = reducedMotion ? 0 : PAN_FIRST_MS;
      }
    }
    setBurst({ ids, frozenAt: frozenTime, delay });
    // Stored at once, so each missed deadline bursts only once.
    missed(ids);
  }, [
    fieldReady,
    pendingMissed,
    frozenTime,
    missed,
    panTo,
    offsetX,
    offsetY,
    reducedMotion,
  ]);

  // After the burst the field reshuffles, then the notice shows. The
  // notice timer outlives the burst state, so only unmounting cancels it.
  const noticeTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => {
    const timers = noticeTimers.current;
    return () => {
      for (const timer of timers) clearTimeout(timer);
    };
  }, []);
  useEffect(() => {
    if (!burst) return;
    const total = burst.delay + BURST_MS;
    const reshuffle = setTimeout(() => {
      setBurst(null);
      recenter();
      noticeTimers.current.push(
        setTimeout(
          () => setNotices((list) => [...list, ...burst.ids]),
          reducedMotion ? 0 : RESHUFFLE_MS,
        ),
      );
    }, total);
    return () => clearTimeout(reshuffle);
  }, [burst, recenter, reducedMotion]);

  // Searching brings the best match to the center, and stepping goes on to
  // the others, most important first.
  const words = query.trim();
  const matches = useMemo(
    () =>
      words
        ? fieldLayout.bubbles.filter((b) => matchesQuery(b.goal, words))
        : [],
    [fieldLayout, words],
  );
  const [matchId, setMatchId] = useState<string | null>(null);
  // Ahead of the state, so presses faster than the screen draws all count.
  const matchRef = useRef<string | null>(null);
  const indexOfMatch = (id: string | null) =>
    Math.max(
      0,
      matches.findIndex((b) => b.id === id),
    );
  const matchIndex = indexOfMatch(matchId);
  const goToMatch = useCallback(
    (match: WatchBubble) => {
      matchRef.current = match.id;
      setMatchId(match.id);
      panTo(offsetToCenter(layoutRef.current, match));
    },
    [panTo],
  );
  const stepMatch = (by: 1 | -1) => {
    const from = indexOfMatch(matchRef.current);
    const next = matches[(from + by + matches.length) % matches.length];
    if (next) goToMatch(next);
  };
  /** The same as pressing the match: opens it, or picks it while selecting. */
  const openMatch = () => {
    const match = matches[indexOfMatch(matchRef.current)];
    if (!match) return;
    if (selecting) {
      onToggleSelected(match.id);
      return;
    }
    Keyboard.dismiss();
    openDetails(match.id);
  };
  const searched = useRef(false);
  useEffect(() => {
    if (!words) {
      if (searched.current) recenter();
      searched.current = false;
      matchRef.current = null;
      return;
    }
    const match = layoutRef.current.bubbles.find((b) =>
      matchesQuery(b.goal, words),
    );
    if (!match) return;
    searched.current = true;
    goToMatch(match);
  }, [words, goToMatch, recenter]);

  // A new field size (the keyboard, a rotation) rearranges the bubbles. The
  // match stays in the middle; without one, the nearest bubble takes it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only on resize
  useEffect(() => {
    if (!fieldReady) return;
    const current = layoutRef.current;
    const match = current.bubbles.find((b) => b.id === matchRef.current);
    panTo(
      match
        ? offsetToCenter(current, match)
        : nearestRest(current.bubbles, offsetX.value, offsetY.value),
    );
  }, [gridWidth, fieldFrame.height]);

  /** Where a new goal will sit, and the pan that brings it into view. */
  const placeNew = (goal: Goal, list: readonly Goal[]) => {
    const next = layoutWatch(
      rankByPriority([...list, goal], layoutNow),
      fieldSize,
      layoutNow,
    );
    const bubble = next.bubbles.find((b) => b.id === goal.id);
    if (!bubble) return null;
    let pan = { x: offsetX.value, y: offsetY.value };
    if (bubbleOnScreen(next, bubble, pan.x, pan.y).scale < VISIBLE_SCALE) {
      pan = offsetToCenter(next, bubble);
    }
    const spot = bubbleOnScreen(next, bubble, pan.x, pan.y);
    return { bubble, pan, spot };
  };

  const onCreate = (text: string, when: GoalWhen) => {
    showNew(add(text, when));
  };
  /** Pans to a goal just added, if it is not in view. */
  const showNew = (goal: Goal) => {
    const placed = placeNew(goal, active);
    if (
      placed &&
      (placed.pan.x !== offsetX.value || placed.pan.y !== offsetY.value)
    ) {
      panTo(placed.pan);
    }
  };

  const flyTarget = (text: string, when: GoalWhen): FlyTarget | undefined => {
    const preview = createGoal(text, when, goals, now, PREVIEW_ID);
    const placed = placeNew(preview, active);
    if (!placed) return undefined;
    return {
      x: fieldFrame.x + placed.spot.x,
      y: fieldFrame.y + placed.spot.y,
      diameter: fieldLayout.diameter * placed.spot.scale,
    };
  };

  // Window position of a bubble on the field, for the card to grow from.
  const originOf = (
    id: string,
    pan = { x: offsetX.value, y: offsetY.value },
  ): BubbleOrigin | null => {
    if (!wide && page !== 'goals') return null;
    const bubble = fieldLayout.bubbles.find((b) => b.id === id);
    if (!bubble) return null;
    const spot = bubbleOnScreen(fieldLayout, bubble, pan.x, pan.y);
    if (spot.scale < 0.05) return null;
    return {
      x: fieldFrame.x + spot.x,
      y: fieldFrame.y + spot.y,
      diameter: fieldLayout.diameter * spot.scale,
      fontSize: bubbleFontSize(fieldLayout.diameter) * spot.scale,
    };
  };
  const originRef = useRef(originOf);
  originRef.current = originOf;
  const windowRef = useRef(window);
  windowRef.current = window;

  // The bubble on its way to the middle, from a key or from being opened.
  const headingTo = useRef<{ id: string; at: number } | null>(null);
  /** Brings a goal's bubble to the middle, and says where it will be. */
  const centerOn = useCallback(
    (id: string): BubbleOrigin | null => {
      const current = layoutRef.current;
      const bubble = current.bubbles.find((b) => b.id === id);
      if (!bubble) return null;
      const pan = offsetToCenter(current, bubble);
      headingTo.current = { id, at: Date.now() };
      panTo(pan);
      return originRef.current(id, pan);
    },
    [panTo],
  );

  // A goal whose bubble is gliding to the middle, to open once it is there.
  const opening = useRef<{
    id: string;
    timer: ReturnType<typeof setTimeout>;
  } | null>(null);
  const cancelOpening = useCallback(() => {
    clearTimeout(opening.current?.timer);
    opening.current = null;
  }, []);
  useEffect(() => cancelOpening, [cancelOpening]);

  const openDetails = useCallback(
    (id: string, from?: RowOrigin | null, deadline = false) => {
      if (opening.current?.id === id) return;
      cancelOpening();
      // Else the bubble that was clicked has an outline once the card closes.
      leaveField();
      const small = (x: number, y: number): BubbleOrigin => ({
        x,
        y,
        diameter: 24,
      });
      if (from) {
        const origin = small(from.x, from.y);
        setDetails({ id, origin, fromBubble: false, deadline });
        return;
      }
      const current = layoutRef.current;
      const bubble = current.bubbles.find((b) => b.id === id);
      const pan = bubble && offsetToCenter(current, bubble);
      const open = (glided = false) => {
        opening.current = null;
        const { width, height } = windowRef.current;
        const origin =
          (pan && originRef.current(id, pan)) ?? small(width / 2, height / 2);
        setDetails({ id, origin, fromBubble: true, glided, deadline });
      };
      const waits =
        pan &&
        !reducedMotion &&
        originRef.current(id) !== null &&
        Math.hypot(pan.x - offsetX.value, pan.y - offsetY.value) > 1;
      if (!waits) {
        open();
        centerOn(id);
        return;
      }
      headingTo.current = { id, at: Date.now() };
      const glide = { duration: DURATION.toMiddle, easing: GLIDE_ON };
      offsetX.value = withTiming(pan.x, glide);
      offsetY.value = withTiming(pan.y, glide);
      opening.current = {
        id,
        timer: setTimeout(() => open(true), GROW_AFTER_MS),
      };
    },
    [cancelOpening, centerOn, offsetX, offsetY, reducedMotion],
  );

  // The widget opens the goal of the step it shows.
  const { goal: asked } = useLocalSearchParams<{ goal?: string }>();
  useEffect(() => {
    if (!asked || !ready || !fieldReady) return;
    router.setParams({ goal: undefined });
    if (goals.some(({ id }) => id === asked)) openDetails(asked);
  }, [asked, ready, fieldReady, goals, openDetails]);

  /** The card shrinks back into its bubble, in the middle of the field. */
  const onClosing = () => {
    if (!details?.fromBubble) return;
    const origin = centerOn(details.id);
    if (origin) setDetails({ ...details, origin });
  };

  const onSelectBubble = useCallback(
    (id: string) => openDetails(id),
    [openDetails],
  );

  const onFinishTask = (goal: Goal, step: Step, text = 'Finished.') => {
    const entryId = newGoalId();
    // Two steps of one goal can be ticked at once, so start from the latest.
    replace((list) => {
      const latest = list.find((g) => g.id === goal.id);
      return latest
        ? updateGoal(list, goal.id, edits.finishStep(latest, step, entryId))
        : [...list];
    });
    setToast({
      id: Date.now(),
      text,
      undo: () =>
        replace((list) => {
          const latest = list.find((g) => g.id === goal.id);
          if (!latest) return [...list];
          const back = updateGoal(
            list,
            goal.id,
            edits.undoFinish(latest, step, entryId),
          );
          // Takes the focus back from a step picked in the meantime.
          return step.focus ? setFocusStep(back, step.id, new Date()) : back;
        }),
    });
  };

  const onFocusStep = (stepId: string | null) =>
    replace((list) => setFocusStep(list, stepId, new Date()));

  const onGoalDone = (id: string) =>
    replace((list) => finishGoal(list, id, new Date()));
  const onReopenGoal = (id: string, before?: Goal) =>
    replace((list) => undoFinishGoal(list, id, new Date(), before));

  const selecting = selection !== null;
  const createHidden = selecting || commandsOpen;
  const selected = active.filter((goal) => selection?.includes(goal.id));
  const selectedIds = selected.map((goal) => goal.id);
  const allFocused = selected.every((goal) => goal.pinned);
  const onToggleSelected = useCallback((id: string) => {
    setSelection((current) => {
      if (!current) return [id];
      return current.includes(id)
        ? current.filter((entry) => entry !== id)
        : [...current, id];
    });
  }, []);
  const onToggleFocus = (ids: readonly string[], on: boolean) => {
    replace((list) => setFocus(list, ids, on));
    if (on) recenter();
  };
  const onDeleteSelected = () => {
    const count = selected.length;
    const ids = new Set(selectedIds);
    replace((list) => list.filter((goal) => !ids.has(goal.id)));
    setNotices((list) => list.filter((id) => !ids.has(id)));
    setSelection(null);
    setToast({
      id: Date.now(),
      text: count === 1 ? 'Deleted 1 goal.' : `Deleted ${count} goals.`,
      undo: () => replace((list) => [...list, ...selected]),
    });
  };
  const onFieldFrame = useCallback(
    (frame: Frame) => {
      const next = wide ? { ...frame, x: 0, width: 0 } : frame;
      if (sameFrame(measuredRef.current, next)) return;
      measuredRef.current = next;
      setMeasured(next);
    },
    [wide],
  );

  const menuGoal = goals.find((goal) => goal.id === menuId) ?? null;
  const onDelete = (id: string) => {
    remove(id);
    setMenuId((current) => (current === id ? null : current));
    setDetails((current) => (current?.id === id ? null : current));
    setNotices((list) => list.filter((entry) => entry !== id));
  };
  const onCommand = (plan: Plan) => {
    let before: readonly Goal[] = [];
    let after: Goal[] = [];
    replace((list) => {
      before = list;
      after = plan.run(list, new Date());
      return after;
    });
    const added = after.find((goal) => !before.some((g) => g.id === goal.id));
    if (added) showNew(added);
    const gone = before.filter((goal) => !after.some((g) => g.id === goal.id));
    if (gone.some((goal) => goal.id === details?.id)) setDetails(null);
    return () => replace((list) => takeBack(list, before, after));
  };
  const detailsGoal = details
    ? (goals.find((goal) => goal.id === details.id) ?? null)
    : null;
  const noticeGoal =
    notices.length > 0
      ? (active.find((goal) => goal.id === notices[0]) ?? null)
      : null;
  // A notice for a goal deleted meanwhile is skipped.
  useEffect(() => {
    if (notices.length > 0 && !noticeGoal) setNotices((list) => list.slice(1));
  }, [notices, noticeGoal]);

  // While typing a search, the field shrinks to the space above the keyboard
  // so matches stay visible.
  const overlap =
    searchFocused && keyboardTop !== null && restingBottom !== null
      ? restingBottom - keyboardTop
      : 0;
  const keyboardInset = overlap > 0 ? overlap + KEYBOARD_GAP : 0;

  /** The bubble in the middle, or on its way there. */
  const middleBubble = () => {
    const { bubbles } = fieldLayout;
    const sent = headingTo.current;
    if (sent && Date.now() - sent.at < SETTLE_MS) {
      const bubble = bubbles.find((b) => b.id === sent.id);
      if (bubble) return bubble;
    }
    const rest = nearestRest(bubbles, offsetX.value, offsetY.value);
    return bubbles.find((b) => b.x + rest.x === 0 && b.y + rest.y === 0);
  };
  const move = (dx: number, dy: number) => () => {
    // Enter then opens the bubble, not a button pressed before.
    leaveField();
    if (words) {
      if (matches.length > 1) stepMatch(dx + dy > 0 ? 1 : -1);
      return;
    }
    const from = middleBubble();
    const next = from && nextCell(fieldLayout.bubbles, from, dx, dy);
    if (next) centerOn(next.id);
  };
  /** Types in a field of the goals page, showing it first if need be. */
  const typeIn = (field: typeof createInput) => {
    cancelOpening();
    if (!wide) setPage('goals');
    field.current?.focus();
    // A hidden field only takes the keyboard once it shows.
    if (!isTyping()) setTimeout(() => field.current?.focus(), 0);
  };
  const onGoals = wide || page === 'goals';
  useShortcuts({
    '/': () => {
      cancelOpening();
      leaveField();
      setCommandsOpen(true);
    },
    settings: () => setShortcutsView('settings'),
    help: () => setShortcutsView('help'),
    // An open goal has its own.
    ...(details
      ? null
      : {
          'new-goal': () => {
            setSelection(null);
            typeIn(createInput);
          },
          search: () => typeIn(searchInput),
          today: wide
            ? panelOpen
              ? () => today.setOpen(false)
              : showToday
            : () => setPage(onGoals ? 'today' : 'goals'),
          finish:
            board.big && !selecting
              ? () => {
                  if (!board.big) return;
                  const { goal, step } = board.big;
                  confettiIfSeen(bigDone.current, goal.tint);
                  // Today may be hidden, so it says which step it was.
                  onFinishTask(goal, step, `Finished "${step.text}"`);
                }
              : undefined,
          undo: toast?.undo
            ? () => {
                toast.undo?.();
                setToast(null);
              }
            : undefined,
          select:
            onGoals && active.length > 0
              ? () => setSelection(selecting ? null : [])
              : undefined,
          Escape: () => {
            if (opening.current) cancelOpening();
            else if (isTyping()) {
              leaveField();
              if (searchFocused) setQuery('');
            } else if (selecting) setSelection(null);
            else setQuery('');
          },
          ...(onGoals && {
            ArrowUp: move(0, -1),
            ArrowDown: move(0, 1),
            ArrowLeft: move(-1, 0),
            ArrowRight: move(1, 0),
            Enter: () => {
              if (words) {
                openMatch();
                return;
              }
              const bubble = middleBubble();
              if (!bubble) return;
              if (selecting) onToggleSelected(bubble.id);
              else openDetails(bubble.id);
            },
          }),
        }),
  });

  const rootStyle = [styles.root, { backgroundColor: theme.background }];
  if (!ready) return <View style={rootStyle} />;

  const selectButton =
    active.length > 0 ? (
      <Pressable
        testID="select-toggle"
        accessibilityRole="button"
        accessibilityLabel={selecting ? 'Done selecting' : 'Select goals'}
        onPress={() => setSelection(selecting ? null : [])}
        style={({ pressed }) => [
          styles.select,
          wide ? styles.selectWide : styles.selectNarrow,
          {
            backgroundColor: selecting ? theme.primaryFill : theme.surface,
            borderColor: selecting ? theme.primaryFill : theme.border,
            opacity: pressed ? 0.7 : 1,
          },
        ]}
      >
        {wide ? (
          <Text
            style={[
              styles.selectText,
              { color: selecting ? theme.onPrimary : theme.textPrimary },
            ]}
          >
            {selecting ? 'Done' : 'Select'}
          </Text>
        ) : (
          <Feather
            name={selecting ? 'x' : 'check-circle'}
            size={18}
            color={selecting ? theme.onPrimary : theme.textSecondary}
          />
        )}
      </Pressable>
    ) : null;

  const goalsColumn = (
    <Animated.View
      style={[
        styles.column,
        {
          paddingTop: insets.top + 16,
          paddingBottom: wide
            ? insets.bottom + 24
            : insets.bottom + INDICATOR_HEIGHT + 16,
          paddingLeft: insets.left + layout.screenPadding,
          paddingRight: insets.right + layout.screenPadding,
        },
        wide && side.goalsStyle,
      ]}
    >
      <View
        style={[styles.search, wide ? styles.searchWide : styles.searchNarrow]}
      >
        <Animated.View style={wide ? side.searchStyle : styles.searchBar}>
          <SearchBar
            inputRef={searchInput}
            value={query}
            onChange={setQuery}
            onFocusChange={setSearchFocused}
            onStep={matches.length > 1 ? stepMatch : undefined}
            onOpen={matches.length > 0 ? openMatch : undefined}
          />
        </Animated.View>
        {wide ? (
          <Animated.View style={[styles.beside, side.selectStyle]}>
            {selectButton}
          </Animated.View>
        ) : (
          selectButton
        )}
        {wide && (!panelOpen || today.moving) ? (
          <Animated.View
            {...unreachable(panelOpen)}
            style={[styles.beside, styles.showSpot, side.showStyle]}
          >
            <Pressable
              testID="today-show"
              accessibilityRole="button"
              accessibilityLabel={`Show ${todayTitle(board)}`}
              onPress={showToday}
              style={({ pressed }) => [
                styles.select,
                styles.showToday,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              <Text style={[styles.selectText, { color: theme.textPrimary }]}>
                {todayTitle(board)}
              </Text>
            </Pressable>
          </Animated.View>
        ) : null}
      </View>
      <View
        testID="home-middle"
        // While a goal's card is open (or opening, when its dimmed backdrop
        // is still too faint for iOS to catch touches), the field behind it
        // ignores presses.
        pointerEvents={details ? 'none' : 'auto'}
        style={[
          styles.middle,
          {
            marginBottom: MIDDLE_MARGIN + keyboardInset,
            // On a phone the bubbles use the full width.
            marginHorizontal: wide ? 0 : -layout.screenPadding,
          },
        ]}
        onLayout={(event) => {
          const frame = event.nativeEvent.layout;
          // Only the width changes while Today slides, on every frame, and
          // even setting the same state again can draw the screen again.
          if (
            frame.y !== middleFrame.y ||
            frame.height !== middleFrame.height
          ) {
            setMiddleFrame(frame);
          }
          if (keyboardInset === 0) setRestingBottom(frame.y + frame.height);
        }}
      >
        <WatchField
          layout={fieldLayout}
          resize={
            wide
              ? {
                  progress: today.slide,
                  from: side.out.width,
                  to: side.into.width,
                }
              : undefined
          }
          offsetX={offsetX}
          offsetY={offsetY}
          query={query}
          onSelect={onSelectBubble}
          onOpenMenu={setMenuId}
          onFrame={onFieldFrame}
          onRecenter={recenter}
          focus={cardFocus}
          focusedId={detailsGoal ? detailsGoal.id : null}
          focusLifted={details?.fromBubble}
          leaving={leaving}
          returned={returned}
          bursting={burst?.ids}
          burstDelay={burst?.delay}
          selecting={selecting}
          selectedIds={selectedIds}
          onToggle={onToggleSelected}
        />
        {matches.length > 1 ? (
          <MatchStepper
            index={matchIndex}
            count={matches.length}
            onStep={stepMatch}
          />
        ) : null}
        {DevTools ? <DevTools goals={goals} onReplace={replace} /> : null}
      </View>
      <View>
        {/* Hidden, not removed, under another bar: the field keeps its size. */}
        <View
          pointerEvents={createHidden ? 'none' : 'auto'}
          accessibilityElementsHidden={createHidden}
          importantForAccessibility={
            createHidden ? 'no-hide-descendants' : 'auto'
          }
          style={createHidden ? styles.hidden : null}
        >
          <CreateHost
            onCreate={onCreate}
            // Taller, so it waits until the last goal has popped in place.
            emptyState={active.length === 0 && leaving.length === 0}
            onSetUp={askAi && (() => askAi({ kind: 'setup' }))}
            flyTarget={flyTarget}
            inputRef={createInput}
          />
        </View>
        {selecting ? (
          <View pointerEvents="box-none" style={styles.selection}>
            <SelectionBar
              count={selected.length}
              allFocused={allFocused}
              onToggleFocus={() => {
                onToggleFocus(selectedIds, !allFocused);
                setSelection(null);
              }}
              onDelete={onDeleteSelected}
            />
          </View>
        ) : null}
      </View>
    </Animated.View>
  );

  const taskboard = (
    <Taskboard
      board={board}
      done={finished}
      now={layoutNow}
      onFinish={onFinishTask}
      onFocus={onFocusStep}
      onOpen={openDetails}
      bigDoneRef={bigDone}
      footer={
        account || nudge || Platform.OS === 'web' ? (
          <View style={styles.footer}>
            {account ? (
              <AccountButton
                account={account}
                onPress={() => setAccountOpen('account')}
              />
            ) : null}
            {askAi ? (
              <QuietButton
                testID="ask-ai-open"
                icon="message-circle"
                text="Plan with AI"
                onPress={() => askAi('menu')}
              />
            ) : null}
            {nudge ? (
              <QuietButton
                testID="nudge-open"
                icon="bell"
                text="Morning nudge"
                onPress={() => setNudgeOpen(true)}
              />
            ) : null}
            {/* Commands and shortcuts, which need a keyboard. */}
            {hasKeyboard() ? (
              <>
                <QuietButton
                  testID="commands-open"
                  icon="terminal"
                  text="Commands"
                  onPress={() => setCommandsOpen(true)}
                />
                <QuietButton
                  testID="settings-open"
                  icon="settings"
                  text="Settings"
                  onPress={() => setShortcutsView('settings')}
                />
              </>
            ) : null}
          </View>
        ) : null
      }
      // Beside the goals, the title lines up with the search bar and Select.
      insetTop={insets.top + (wide ? 27 : 20)}
      insetBottom={wide ? insets.bottom : insets.bottom + INDICATOR_HEIGHT + 64}
    />
  );

  return (
    <View style={rootStyle}>
      {wide ? (
        <View style={styles.row}>
          {goalsColumn}
          {/* Hidden, not removed, so its folds and a step being ticked stay. It
              keeps its size too, or its rows would fly in as it opens. */}
          <Animated.View
            testID="taskboard-panel"
            {...unreachable(!panelOpen)}
            style={[
              styles.panel,
              {
                backgroundColor: theme.surface,
                borderColor: theme.border,
                paddingRight: insets.right,
              },
              side.panelStyle,
              !panelOpen && !today.moving && styles.hidden,
            ]}
          >
            {taskboard}
          </Animated.View>
          <PanelToggle
            open={panelOpen}
            slide={today.slide}
            right={side.toggleRight}
            onPress={panelOpen ? () => today.setOpen(false) : showToday}
          />
        </View>
      ) : (
        <PageFlip
          page={page}
          onPageChange={setPage}
          insetTop={insets.top}
          insetBottom={insets.bottom}
          goals={goalsColumn}
          today={taskboard}
        />
      )}
      <Animated.View
        pointerEvents="box-none"
        style={[StyleSheet.absoluteFill, wide && side.overGoalsStyle]}
      >
        <Toast
          toast={toast}
          theme={theme}
          testID="home"
          style={{
            bottom: undefined,
            top: middleFrame.y + middleFrame.height - TOAST_LIFT,
          }}
          onDone={() => setToast(null)}
        />
        {noticeGoal ? (
          <View
            pointerEvents="box-none"
            style={[
              styles.notice,
              { top: Math.max(insets.top, middleFrame.y) + 72 },
            ]}
          >
            <MissedCard
              key={noticeGoal.id}
              goal={noticeGoal}
              onNewDeadline={() => {
                setNotices((list) => list.slice(1));
                openDetails(noticeGoal.id, null, true);
              }}
              onDismiss={() => setNotices((list) => list.slice(1))}
            />
          </View>
        ) : null}
      </Animated.View>
      {details && detailsGoal ? (
        <GoalDetailsCard
          key={details.id}
          goal={detailsGoal}
          origin={details.origin}
          glided={details.glided}
          reservedRight={panelOpen ? PANEL_WIDTH : 0}
          focus={cardFocus}
          now={now}
          openDeadline={details.deadline}
          onUpdate={update}
          onFocusStep={onFocusStep}
          onToggleFocus={() =>
            replace((list) =>
              setFocus(
                list,
                [detailsGoal.id],
                !list.find((goal) => goal.id === detailsGoal.id)?.pinned,
              ),
            )
          }
          onDone={() => onGoalDone(detailsGoal.id)}
          onReopen={(before) => onReopenGoal(detailsGoal.id, before)}
          onRefine={
            askAi && (() => askAi({ kind: 'refine', goal: detailsGoal.text }))
          }
          onClosing={onClosing}
          onClosed={() => {
            setDetails(null);
            // A search that led here has done its job. The goal stays in the
            // middle.
            searched.current = false;
            setQuery('');
          }}
        />
      ) : null}
      {commandsOpen ? (
        <CommandBar
          goals={goals}
          openId={detailsGoal && !detailsGoal.doneAt ? detailsGoal.id : null}
          now={now}
          bottom={insets.bottom + 24}
          // In line with the bubbles, and with the card of an open goal.
          right={panelOpen ? PANEL_WIDTH : 0}
          onRun={onCommand}
          onAsk={askAi}
          onClose={(last) => {
            setCommandsOpen(false);
            // Its Undo stays around a little, for the shortcut too.
            if (last && !details) setToast({ id: Date.now(), ...last });
          }}
        />
      ) : null}
      {account ? (
        <AccountCard
          account={account}
          goals={goals}
          open={accountOpen !== null}
          startAtAi={accountOpen === 'ai'}
          onClose={() => setAccountOpen(null)}
        />
      ) : null}
      {nudge ? (
        <NudgeCard
          nudge={nudge}
          open={nudgeOpen}
          onClose={() => setNudgeOpen(false)}
        />
      ) : null}
      <AskAiCard
        asking={asking}
        place={aiPlace}
        onPlace={setAiPlace}
        onAsk={openAsk}
        onConnect={() => {
          setAsking(null);
          setAccountOpen('ai');
        }}
        onClose={() => setAsking(null)}
      />
      <ShortcutsCard
        view={shortcutsView}
        onView={setShortcutsView}
        onClose={() => setShortcutsView(null)}
      />
      <GoalMenu
        goal={menuGoal}
        onRename={rename}
        onDelete={onDelete}
        onToggleFocus={(id) => {
          const target = goals.find((goal) => goal.id === id);
          onToggleFocus([id], !target?.pinned);
        }}
        onClose={() => setMenuId(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  // Clipped, as Today waits outside. Not `hidden`: focus could scroll that.
  row: {
    flex: 1,
    ...Platform.select({
      web: { overflow: 'clip' } as object,
      default: { overflow: 'hidden' },
    }),
  },
  column: {
    flex: 1,
  },
  panel: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    width: PANEL_WIDTH,
    borderLeftWidth: StyleSheet.hairlineWidth,
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  searchNarrow: {
    paddingRight: CORNER_ROOM,
  },
  // The bar's place is set to the point, and the buttons sit beside it.
  searchWide: {
    justifyContent: 'flex-start',
  },
  searchBar: {
    flex: 1,
    maxWidth: layout.maxContentWidth,
  },
  select: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  selectNarrow: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  selectWide: {
    width: SELECT_WIDTH,
    height: 44,
    borderRadius: 22,
  },
  beside: {
    position: 'absolute',
    top: 4,
  },
  showSpot: {
    right: 0,
  },
  showToday: {
    width: SHOW_TODAY_WIDTH,
    height: 44,
    borderRadius: 22,
  },
  selectText: {
    fontSize: 15,
    fontWeight: '600',
  },
  hidden: {
    opacity: 0,
    // Takes what is inside out of the tab order too.
    ...Platform.select({ web: { visibility: 'hidden' } as object }),
  },
  footer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  selection: {
    ...StyleSheet.absoluteFill,
    maxWidth: layout.maxContentWidth,
    width: '100%',
    marginHorizontal: 'auto',
    justifyContent: 'flex-end',
  },
  middle: {
    flex: 1,
    marginTop: MIDDLE_MARGIN,
  },
  notice: {
    position: 'absolute',
    left: 0,
    right: 0,
    paddingHorizontal: layout.screenPadding,
  },
});
