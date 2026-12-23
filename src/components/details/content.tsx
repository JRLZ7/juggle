import Feather from '@expo/vector-icons/Feather';
import Ionicons from '@expo/vector-icons/Ionicons';
import { type RefObject, useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  type TextInputInstance,
  View,
} from 'react-native';
import { GestureDetector, type PanGesture } from 'react-native-gesture-handler';
import Animated, { FadeIn, SlideInRight } from 'react-native-reanimated';

import { BigStepCard } from '@/components/big-step';
import { menuTriggerProps, PANEL_PRESS_MS } from '@/components/goal-menu';
import { Toast, type ToastState } from '@/components/toast';
import { shortDate } from '@/goals/deadline-parse';
import {
  finishedSteps,
  type Goal,
  type GoalDetails,
  goalProgress,
  type HistoryEntry,
  type Milestone,
  newGoalId,
  openSteps,
  type Step,
} from '@/goals/goals';
import { type Bucket, dueLabel, goalBigStep, goalPlan } from '@/goals/plan';
import { planChips } from '@/goals/plan-chips';
import { parseStep } from '@/goals/step-parse';
import type { Theme } from '@/theme/tokens';

import {
  allDays,
  dayKey,
  dayLabel,
  dayWord,
  deadlineWords,
  edits,
  historyEntries,
  type LayoutGroup,
  milestoneStatus,
  milestoneStatusWords,
  notesPlaceholder,
  progressWords,
  type StepGroup,
  stepGroups,
  timeElapsed,
  whyReminder,
} from './model';
import {
  DeadlineEditor,
  DetailInput,
  PageHeader,
  PlanChips,
  SectionHeader,
} from './parts';
import { ReorderList } from './reorder-list';
import { type PanelTarget, ResourceBadge, StepPanel } from './step-panel';
import { type DetailsTab, Tabs } from './tabs';

export type DetailsPage = 'main' | 'steps' | 'history';

const STEP_ROW = 44;
const FINISH_MS = 650;
const TILE_WIDTH = 176;
const TILE_HEIGHT = 200;
/** Later shows this many steps until it is opened up. */
const LATER_SHOWN = 3;
const BUCKETS: { key: Bucket; title: string }[] = [
  { key: 'today', title: 'Today' },
  { key: 'week', title: 'This week' },
  { key: 'later', title: 'Later' },
];
const KEYBOARD_MS = 250;
const PAGE_MS = 260;
/** The card grows to at least this while a step's panel is open. */
const PANEL_MIN_HEIGHT = 560;
/** A change that lands this soon after a submit may still hold its text. */
const SUBMIT_ECHO_MS = 1000;

type Panel = { kind: 'step' | 'entry'; id: string } | null;

export function DetailsContent({
  goal,
  theme,
  now,
  initialDeadlineOpen = false,
  page,
  onPage,
  keyboardTop,
  headerGesture,
  escapeRef,
  onNaturalHeight,
  onUpdate,
  onFocusStep: focusStep,
  onDone,
  onReopen,
  onClose,
}: {
  goal: Goal;
  theme: Theme;
  now: Date;
  initialDeadlineOpen?: boolean;
  page: DetailsPage;
  onPage(page: DetailsPage): void;
  keyboardTop: number | null;
  headerGesture: PanGesture;
  /** Set to a handler that undoes one level (menu, page) on Escape. */
  escapeRef: RefObject<(() => boolean) | null>;
  onNaturalHeight(height: number): void;
  onUpdate(patch: GoalDetails): void;
  /** Makes a step the one focus across all goals; null clears it. */
  onFocusStep?(stepId: string | null): void;
  onDone(): void;
  /** Opens a done goal again; `before` is how it was, if known. */
  onReopen(before?: Goal): void;
  onClose(): void;
}) {
  const tint = theme.tints[goal.tint];
  const done = Boolean(goal.doneAt);
  // A done goal is out of the plan, so none of its steps can be the focus.
  const onFocusStep = done ? undefined : focusStep;
  // The goal just before it was marked as done, to undo exactly that.
  const beforeDone = useRef<Goal | undefined>(undefined);
  // Edits are built from the latest goal, even from a timer.
  const goalRef = useRef(goal);
  goalRef.current = goal;
  const apply = (edit: (latest: Goal) => GoalDetails) => {
    const patch = edit(goalRef.current);
    // Two quick edits before a re-render still build on each other.
    goalRef.current = { ...goalRef.current, ...patch };
    onUpdate(patch);
  };

  const [panel, setPanel] = useState<Panel>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [deadlineOpen, setDeadlineOpen] = useState(initialDeadlineOpen);
  const [finishing, setFinishing] = useState<string[]>([]);
  const [justFinished, setJustFinished] = useState<string | null>(null);
  const [notes, setNotes] = useState(goal.notes ?? '');
  const [dragging, setDragging] = useState(false);
  const [stepsEdit, setStepsEdit] = useState(false);
  const [tab, setTab] = useState<DetailsTab>('plan');
  const [laterOpen, setLaterOpen] = useState(false);
  // Steps added since the card opened always show, even far down Later.
  const openedAt = useRef(Date.now());
  // A hairline under the fixed header once content scrolls beneath it.
  const [scrolled, setScrolled] = useState(false);
  const [headerHeight, setHeaderHeight] = useState(56);
  const [footerHeight, setFooterHeight] = useState(0);
  // Steps ticked but not yet moved to history. Leaving the card finishes
  // them at once, so a quick close never loses one.
  const pending = useRef(
    new Map<string, { timer: ReturnType<typeof setTimeout>; run(): void }>(),
  );
  useEffect(() => {
    const map = pending.current;
    return () => {
      for (const { timer, run } of map.values()) {
        clearTimeout(timer);
        run();
      }
      map.clear();
    };
  }, []);

  escapeRef.current = () => {
    if (panel) {
      setPanel(null);
      return true;
    }
    if (editingId) {
      setEditingId(null);
      return true;
    }
    if (deadlineOpen) {
      setDeadlineOpen(false);
      return true;
    }
    if (stepsEdit) {
      setStepsEdit(false);
      return true;
    }
    if (page !== 'main') {
      onPage('main');
      return true;
    }
    return false;
  };

  // Scroll the section being edited just above the keyboard.
  const scroll = useRef<ScrollViewInstance>(null);
  const editing = useRef<string | null>(null);
  const sections = useRef<Record<string, { y: number; height: number }>>({});
  const viewportRef = useRef(0);
  const [viewport, setViewport] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const reveal = () => {
    const section = editing.current && sections.current[editing.current];
    if (!section) return;
    const y = section.y + section.height + 12 - viewportRef.current;
    if (y > 0) scroll.current?.scrollTo({ y, animated: true });
  };
  const revealRef = useRef(reveal);
  revealRef.current = reveal;
  useEffect(() => {
    if (keyboardTop === null) return;
    const timer = setTimeout(() => revealRef.current(), KEYBOARD_MS + 40);
    return () => clearTimeout(timer);
  }, [keyboardTop]);
  const focusing = (section: string) => () => {
    editing.current = section;
    if (keyboardTop !== null) reveal();
  };
  const track =
    (section: string) =>
    (event: { nativeEvent: { layout: { y: number; height: number } } }) => {
      sections.current[section] = event.nativeEvent.layout;
    };

  // A step just added scrolls into view once its row is laid out.
  const justAdded = useRef<string | null>(null);
  const revealAdded = () => {
    const section = justAdded.current;
    if (!section) return;
    justAdded.current = null;
    editing.current = section;
    setTimeout(() => {
      revealRef.current();
      editing.current = null;
    }, 60);
  };

  // A new page starts at its top.
  const shownPage = useRef(page);
  if (shownPage.current !== page) {
    shownPage.current = page;
    scroll.current?.scrollTo({ y: 0, animated: false });
  }

  const plan = goalPlan(goal, now);
  const big = done ? null : goalBigStep(goal, now);
  const hasSteps = big !== null;
  const groups = stepGroups(goal);
  const status = milestoneStatus(goal);
  const milestoneGroups = groups.filter((g) => g.milestone !== null);
  const currentGroup =
    status?.current != null ? milestoneGroups[status.current - 1] : undefined;
  const progress = goalProgress(goal);
  // Every step is finished: ask what's next, or if this is it.
  const allFinished =
    !done && openSteps(goal).length === 0 && finishedSteps(goal).length > 0;
  const elapsed = done ? null : timeElapsed(goal, now);
  const chips = planChips(notes, goal.hiddenChips);
  const why = whyReminder(goal, now);

  // The card reports its height; an open panel needs room to breathe.
  const [scrollContent, setScrollContent] = useState<number | null>(null);
  const naturalRef = useRef(onNaturalHeight);
  naturalRef.current = onNaturalHeight;
  const onPlan = page === 'main' && tab === 'plan';
  const footerShown = onPlan && !done;
  const planHeight = useRef(0);
  useEffect(() => {
    if (scrollContent === null) return;
    const natural = Math.ceil(
      scrollContent + headerHeight + (footerShown ? footerHeight : 0),
    );
    if (onPlan) planHeight.current = natural;
    // History and Notes keep Plan's height, so the tabs stay put under the
    // finger when switching.
    const floor = panel
      ? PANEL_MIN_HEIGHT
      : page === 'main' && !onPlan
        ? planHeight.current
        : 0;
    naturalRef.current(Math.max(natural, floor));
  }, [
    scrollContent,
    headerHeight,
    footerHeight,
    footerShown,
    onPlan,
    page,
    panel,
  ]);

  const saveNotes = () => {
    if (notes !== (goal.notes ?? '')) {
      onUpdate({ notes: notes.trim() ? notes : undefined });
    }
  };
  /** Closes the keyboard first: it belongs to a field behind the panel. */
  const openPanel = (next: NonNullable<Panel>) => {
    Keyboard.dismiss();
    setPanel(next);
  };
  const switchTab = (next: DetailsTab) => {
    // Leaving the notes field by a tab may not blur it first on iPhone.
    if (tab === 'notes') saveNotes();
    Keyboard.dismiss();
    setTab(next);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };

  const markDone = () => {
    Keyboard.dismiss();
    beforeDone.current = goalRef.current;
    setJustFinished(null);
    setToast(null);
    onDone();
    scroll.current?.scrollTo({ y: 0, animated: false });
  };
  const reopen = () => {
    onReopen(beforeDone.current);
    beforeDone.current = undefined;
  };

  /** Moves a step to history, with Undo and a chance to say how it went. */
  const complete = (step: Step) => {
    const entryId = newGoalId();
    apply((latest) => edits.finishStep(latest, step, entryId));
    setJustFinished(entryId);
    setToast({
      id: Date.now(),
      text: 'Finished.',
      undo: () => {
        apply((latest) => edits.undoFinish(latest, step, entryId));
        setJustFinished((id) => (id === entryId ? null : id));
        // Another step may have become the focus since.
        if (step.focus) onFocusStep?.(step.id);
      },
    });
  };
  const finish = (step: Step) => {
    const waiting = pending.current.get(step.id);
    if (waiting) {
      // A second tap before it moves takes the tick back.
      clearTimeout(waiting.timer);
      pending.current.delete(step.id);
      setFinishing((ids) => ids.filter((id) => id !== step.id));
      return;
    }
    setFinishing((ids) => [...ids, step.id]);
    const run = () => {
      pending.current.delete(step.id);
      setFinishing((ids) => ids.filter((id) => id !== step.id));
      complete(step);
    };
    pending.current.set(step.id, { timer: setTimeout(run, FINISH_MS), run });
  };

  const deleted = (undo: () => void) =>
    setToast({ id: Date.now(), text: 'Deleted.', undo });

  const panelTarget: PanelTarget | null = (() => {
    if (!panel) return null;
    if (panel.kind === 'step') {
      const step = (goal.steps ?? []).find((s) => s.id === panel.id);
      return step ? { kind: 'step', step } : null;
    }
    const entry = (goal.history ?? []).find((e) => e.id === panel.id);
    return entry ? { kind: 'entry', entry } : null;
  })();

  const panelView = panelTarget ? (
    <StepPanel
      target={panelTarget}
      goal={goal}
      theme={theme}
      tintText={tint.text}
      tintFill={tint.fill}
      now={now}
      onClose={() => setPanel(null)}
      onDue={(due) => {
        if (panelTarget.kind !== 'step') return;
        const { id } = panelTarget.step;
        apply((latest) => edits.setDue(latest, id, due));
      }}
      onFocus={
        onFocusStep &&
        panelTarget.kind === 'step' &&
        !(big?.chosen && big.step.id === panelTarget.step.id)
          ? () => {
              setPanel(null);
              onFocusStep(panelTarget.step.id);
            }
          : undefined
      }
      onResources={(resources) =>
        apply((latest) =>
          edits.setResources(
            latest,
            {
              kind: panelTarget.kind,
              id:
                panelTarget.kind === 'step'
                  ? panelTarget.step.id
                  : panelTarget.entry.id,
            },
            resources,
          ),
        )
      }
      onEdit={() => {
        setPanel(null);
        if (panelTarget.kind === 'step') {
          setEditingId(panelTarget.step.id);
        } else {
          onPage('history');
          setEditingId(panelTarget.entry.id);
        }
      }}
      onMove={(milestoneId) => {
        setPanel(null);
        if (panelTarget.kind !== 'step') return;
        const { id } = panelTarget.step;
        apply((latest) => edits.moveStepTo(latest, id, milestoneId));
      }}
      onDelete={() => {
        setPanel(null);
        if (panelTarget.kind === 'step') {
          const { step } = panelTarget;
          apply((latest) => edits.removeStep(latest, step.id));
          deleted(() => apply((latest) => edits.restoreStep(latest, step)));
        } else {
          const { entry } = panelTarget;
          apply((latest) => edits.removeEntry(latest, entry.id));
          deleted(() => apply((latest) => edits.restoreEntry(latest, entry)));
        }
      }}
    />
  ) : null;

  const stepRow = (step: Step, bucket?: Bucket) => {
    const label = dueLabel(step, now);
    return (
      <StepRow
        key={step.id}
        step={step}
        theme={theme}
        tintText={tint.text}
        tintFill={tint.fill}
        done={finishing.includes(step.id)}
        editing={editingId === step.id}
        // The plan is grouped by day, so rows name their milestone there.
        milestone={
          bucket
            ? goal.milestones?.find((m) => m.id === step.milestoneId)?.title
            : undefined
        }
        due={bucket === 'today' && label === 'Today' ? null : label}
        missed={label?.startsWith('From ') ?? false}
        onFocusStep={
          bucket === 'today' && onFocusStep
            ? () => onFocusStep(step.id)
            : undefined
        }
        onFinish={() => finish(step)}
        onMenu={() => openPanel({ kind: 'step', id: step.id })}
        onFocus={focusing(bucket ?? 'steps')}
        onSave={(raw) => {
          setEditingId(null);
          if (!raw || raw === step.text) return;
          // A day typed at the end is picked up, unless it was already part
          // of the step's words.
          const typed = parseStep(raw, now);
          const { due } = typed;
          if (due && typed.phrase !== parseStep(step.text, now).phrase) {
            apply((latest) => edits.editStep(latest, step.id, typed.text));
            apply((latest) => edits.setDue(latest, step.id, due));
          } else {
            apply((latest) => edits.editStep(latest, step.id, raw));
          }
        }}
      />
    );
  };
  const addStep = (milestoneId: string | null = null, compact = false) => (
    <AddStep
      key={milestoneId ?? 'loose'}
      theme={theme}
      tintText={tint.text}
      tintFill={tint.fill}
      now={now}
      compact={compact}
      placeholder={
        compact
          ? 'Add a step'
          : hasSteps
            ? 'Add a step, like: call mentor fri'
            : allFinished
              ? 'Add the next step'
              : "What's one small thing to do next?"
      }
      onFocus={focusing('add')}
      onAdd={(text, due) => {
        apply((latest) => edits.addStep(latest, text, milestoneId, due));
        const after = goalRef.current;
        const added = after.steps?.at(-1);
        const now = new Date();
        justAdded.current =
          goalBigStep(after, now)?.step.id === added?.id
            ? 'big'
            : (BUCKETS.find(({ key }) =>
                goalPlan(after, now)[key].some((s) => s.id === added?.id),
              )?.key ?? null);
      }}
    />
  );
  const stepGroupsView = (list: StepGroup[], withAdd: boolean) =>
    list.map((group) => (
      <View key={group.milestone?.id ?? 'loose'}>
        {group.milestone ? (
          <MilestoneHeading
            group={group}
            milestone={group.milestone}
            current={group.milestone.id === currentGroup?.milestone?.id}
            theme={theme}
            tintText={tint.text}
          />
        ) : null}
        {group.steps.map((step) => stepRow(step))}
        {withAdd && group.milestone ? addStep(group.milestone.id, true) : null}
      </View>
    ));
  const finishedEntry = justFinished
    ? (goal.history ?? []).find((entry) => entry.id === justFinished)
    : undefined;

  const mainHeader = (
    <GestureDetector gesture={headerGesture}>
      <View style={styles.header}>
        <View style={styles.titleBlock}>
          <Text
            accessibilityRole="header"
            numberOfLines={2}
            style={[styles.title, { color: theme.textPrimary }]}
          >
            {goal.text}
          </Text>
          <WhyLine
            key={goal.id}
            value={goal.why ?? ''}
            theme={theme}
            onSave={(text) => onUpdate({ why: text || undefined })}
          />
        </View>
        <Pressable
          testID="details-close"
          accessibilityRole="button"
          accessibilityLabel="Close"
          onPress={onClose}
          hitSlop={8}
          style={({ pressed, hovered }) => [
            styles.closeButton,
            (pressed || hovered) && { backgroundColor: theme.surfaceMuted },
          ]}
        >
          <Feather name="chevron-down" size={22} color={theme.textSecondary} />
        </Pressable>
      </View>
    </GestureDetector>
  );

  const planGroups = BUCKETS.map(({ key, title }) => {
    const all = plan[key].filter((step) => step.id !== big?.step.id);
    const rows =
      key === 'later' && !laterOpen
        ? all.filter(
            (step, index) =>
              index < LATER_SHOWN ||
              Date.parse(step.createdAt) >= openedAt.current,
          )
        : all;
    return { key, title, rows, hidden: all.length - rows.length };
  }).filter((group) => group.rows.length > 0);
  const leftOver = done ? openSteps(goal) : [];
  const groupsShown = !done
    ? planGroups
    : leftOver.length > 0
      ? [
          {
            key: 'later' as const,
            title: 'Left unfinished',
            rows: leftOver,
            hidden: 0,
          },
        ]
      : [];
  const editPlan = {
    theme,
    testID: 'steps-see-all',
    actionLabel: 'Edit plan',
    icon: null,
    onAction: () => onPage('steps'),
  };

  const planTab = (
    <>
      {big ? (
        <View onLayout={track('big')}>
          {editingId === big.step.id ? (
            <View style={[styles.bigEdit, { backgroundColor: tint.fill }]}>
              {stepRow(big.step)}
            </View>
          ) : (
            <BigStepCard
              goal={goal}
              step={big.step}
              chosen={big.chosen}
              now={now}
              onFinish={() => complete(big.step)}
              onOpen={() => openPanel({ kind: 'step', id: big.step.id })}
              onClearFocus={onFocusStep ? () => onFocusStep(null) : undefined}
            />
          )}
        </View>
      ) : null}
      {done ? (
        <DoneCard
          title="Goal done"
          line={`Finished ${shortDate(new Date(goal.doneAt ?? ''), now, false)}`}
          action="Open it again"
          testID="goal-reopen"
          tint={tint}
          onPress={reopen}
        />
      ) : null}
      {allFinished ? (
        <DoneCard
          title="What's next, or is it done?"
          line="Add the next step below, or call it done."
          action="Mark goal as done"
          testID="goal-done"
          tint={tint}
          onPress={markDone}
        />
      ) : null}
      {finishedEntry ? (
        <View onLayout={track('how')}>
          <HowDidItGo
            key={finishedEntry.id}
            entry={finishedEntry}
            theme={theme}
            onFocus={focusing('how')}
            onDone={(note) => {
              setJustFinished(null);
              if (note) {
                apply((latest) =>
                  edits.editEntry(latest, finishedEntry.id, { note }),
                );
              }
            }}
          />
        </View>
      ) : null}
      {groupsShown.length === 0 && !done ? (
        <SectionHeader
          title={big || allFinished ? 'Nothing else planned' : 'No steps yet'}
          {...editPlan}
        />
      ) : null}
      {groupsShown.map(({ key, title, rows, hidden }, index) => (
        <View key={key} testID={`plan-${key}`} onLayout={track(key)}>
          <SectionHeader
            title={title}
            theme={theme}
            {...(index === 0 && !done ? editPlan : null)}
          />
          {rows.map((step) => stepRow(step, key))}
          {hidden > 0 ? (
            <Pressable
              testID="later-more"
              accessibilityRole="button"
              onPress={() => setLaterOpen(true)}
              style={({ pressed, hovered }) => [
                styles.more,
                (pressed || hovered) && styles.entryActive,
              ]}
            >
              <Text style={[styles.moreText, { color: theme.textSecondary }]}>
                {hidden} more
              </Text>
              <Feather
                name="chevron-down"
                size={14}
                color={theme.textSecondary}
              />
            </Pressable>
          ) : null}
        </View>
      ))}
      {done ? null : (
        <View style={styles.planActions}>
          <View style={styles.refine}>
            <Ionicons
              name="sparkles-outline"
              size={15}
              color={theme.textMuted}
            />
            <Text style={[styles.refineText, { color: theme.textMuted }]}>
              Refine with AI
            </Text>
          </View>
          {allFinished ? null : (
            <Pressable
              testID="goal-done"
              accessibilityRole="button"
              onPress={markDone}
              hitSlop={12}
              style={({ pressed }) => [
                styles.refine,
                { opacity: pressed ? 0.6 : 1 },
              ]}
            >
              <Feather
                name="check-circle"
                size={14}
                color={theme.textSecondary}
              />
              <Text style={[styles.refineText, { color: theme.textSecondary }]}>
                Mark goal as done
              </Text>
            </Pressable>
          )}
        </View>
      )}
    </>
  );

  const finishedCount = goal.history?.length ?? 0;
  const historyTab = (
    <View style={styles.section}>
      <SectionHeader
        title={
          finishedCount === 0
            ? 'Nothing finished yet'
            : `${finishedCount} finished`
        }
        theme={theme}
        testID="history-see-all"
        icon={null}
        onAction={() => onPage('history')}
      />
      <HistoryStrip
        goal={goal}
        now={now}
        theme={theme}
        tintText={tint.text}
        onMenu={(entry) => openPanel({ kind: 'entry', id: entry.id })}
      />
    </View>
  );

  const notesTab = (
    <View style={styles.notesTab} onLayout={track('notes')}>
      {why ? (
        <View
          testID="why-reminder"
          style={[styles.whyReminder, { borderColor: tint.text }]}
        >
          <Text style={[styles.whyLabel, { color: theme.textMuted }]}>
            Your why
          </Text>
          <Text style={[styles.whyText, { color: theme.textSecondary }]}>
            {why}
          </Text>
        </View>
      ) : null}
      <PlanChips
        chips={chips}
        theme={theme}
        tintText={tint.text}
        tintFill={tint.fill}
        onHide={(key) =>
          apply((latest) => ({
            hiddenChips: [...(latest.hiddenChips ?? []), key],
          }))
        }
      />
      <View style={[styles.notesBox, { backgroundColor: theme.surfaceMuted }]}>
        <DetailInput
          testID="details-notes"
          value={notes}
          onChangeText={setNotes}
          multiline
          submitBehavior="newline"
          returnKeyType="default"
          placeholder={notesPlaceholder(goal, now)}
          placeholderTextColor={theme.textMuted}
          accessibilityLabel="Notes"
          onFocus={focusing('notes')}
          onBlur={saveNotes}
          style={[styles.notes, { color: theme.textPrimary }]}
        />
      </View>
    </View>
  );

  const main = (
    <>
      <View style={styles.headerMeta} onLayout={track('deadline')}>
        <View style={styles.progressRow}>
          <View
            testID="details-progress"
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel={progressWords(progress, elapsed)}
            style={styles.trackWrap}
          >
            <View
              style={[
                styles.track,
                {
                  // Neutral until there are steps to make progress on, and
                  // in the dark, where the tint would read as a full bar.
                  backgroundColor:
                    progress === null || theme.dark ? theme.border : tint.fill,
                },
              ]}
            >
              <View
                style={[
                  styles.bar,
                  {
                    width: `${(progress ?? 0) * 100}%`,
                    backgroundColor: tint.text,
                  },
                ]}
              />
            </View>
            {elapsed === null ? null : (
              <View
                testID="details-time-marker"
                pointerEvents="none"
                style={[
                  styles.timeMarker,
                  { left: `${elapsed * 100}%`, backgroundColor: theme.danger },
                ]}
              />
            )}
          </View>
          <Pressable
            testID="details-deadline"
            accessibilityRole="button"
            accessibilityLabel={`${deadlineWords(goal, now)}, change`}
            onPress={() => setDeadlineOpen((open) => !open)}
            hitSlop={8}
            style={({ hovered }) => [
              styles.deadline,
              hovered && { backgroundColor: theme.surfaceMuted },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[styles.meta, { color: theme.textMuted }]}
            >
              {deadlineWords(goal, now)}
            </Text>
            <Feather
              name={deadlineOpen ? 'chevron-up' : 'chevron-down'}
              size={13}
              color={theme.textMuted}
            />
          </Pressable>
        </View>
        {status ? (
          <Text
            testID="milestone-status"
            numberOfLines={1}
            style={[styles.status, { color: theme.textSecondary }]}
          >
            {milestoneStatusWords(status)}
            {currentGroup?.milestone ? (
              <Text style={{ color: theme.textMuted }}>
                {` · ${currentGroup.milestone.title}`}
              </Text>
            ) : null}
          </Text>
        ) : null}
        {deadlineOpen ? (
          <DeadlineEditor
            theme={theme}
            tintText={tint.text}
            tintFill={tint.fill}
            now={now}
            onFocus={focusing('deadline')}
            onSave={(patch) => {
              onUpdate(patch);
              setDeadlineOpen(false);
            }}
          />
        ) : null}
      </View>

      <Tabs theme={theme} tab={tab} onTab={switchTab} />

      {tab === 'plan' ? planTab : tab === 'history' ? historyTab : notesTab}
    </>
  );

  const stepsPage = (
    <StepsPage
      goal={goal}
      theme={theme}
      tintText={tint.text}
      editMode={stepsEdit}
      groupsView={stepGroupsView(groups, true)}
      addStep={addStep()}
      onDragging={setDragging}
      onArrange={(layout) => apply((latest) => edits.arrange(latest, layout))}
      onDeleteStep={(step) => {
        apply((latest) => edits.removeStep(latest, step.id));
        deleted(() => apply((latest) => edits.restoreStep(latest, step)));
      }}
      onAddMilestone={(title) =>
        apply((latest) => edits.addMilestone(latest, title))
      }
      onRenameMilestone={(id, title) =>
        apply((latest) => edits.renameMilestone(latest, id, title))
      }
      onDeleteMilestone={(milestone) => {
        const stepIds = (goalRef.current.steps ?? [])
          .filter((s) => s.milestoneId === milestone.id)
          .map((s) => s.id);
        apply((latest) => edits.removeMilestone(latest, milestone.id));
        deleted(() =>
          apply((latest) => edits.restoreMilestone(latest, milestone, stepIds)),
        );
      }}
    />
  );

  const historyPage = (
    <HistoryPage
      goal={goal}
      now={now}
      theme={theme}
      tintText={tint.text}
      editingId={editingId}
      onMenu={(entry) => openPanel({ kind: 'entry', id: entry.id })}
      onAdd={(day, text, note) =>
        apply((latest) => edits.addEntry(latest, text, note, day))
      }
      onEdit={(id, patch) => {
        setEditingId(null);
        if (patch) apply((latest) => edits.editEntry(latest, id, patch));
      }}
    />
  );

  const back = () => {
    setStepsEdit(false);
    onPage('main');
  };
  const header =
    page === 'main' ? (
      mainHeader
    ) : page === 'steps' ? (
      <PageHeader
        title="Plan"
        theme={theme}
        onBack={back}
        right={
          <Pressable
            testID="steps-edit"
            accessibilityRole="button"
            onPress={() => setStepsEdit((on) => !on)}
            hitSlop={8}
            style={styles.textButton}
          >
            <Text
              style={[
                styles.textButtonLabel,
                { color: theme.textPrimary },
                stepsEdit && styles.textButtonStrong,
              ]}
            >
              {stepsEdit ? 'Done' : 'Arrange'}
            </Text>
          </Pressable>
        }
      />
    ) : (
      <PageHeader title="History" theme={theme} onBack={back} />
    );
  const entering =
    page === 'main' ? FadeIn.duration(PAGE_MS) : SlideInRight.duration(PAGE_MS);

  return (
    <View style={styles.root}>
      {/* The header stays put while the rest scrolls under it. */}
      <Animated.View
        key={`header-${page}`}
        entering={entering}
        style={[
          styles.headerBar,
          { borderColor: scrolled ? theme.border : 'transparent' },
        ]}
        onLayout={(event) => {
          setHeaderHeight(event.nativeEvent.layout.height);
        }}
      >
        {header}
      </Animated.View>
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        scrollEnabled={!dragging && contentHeight > viewport + 1}
        onLayout={(event) => {
          viewportRef.current = event.nativeEvent.layout.height;
          setViewport(event.nativeEvent.layout.height);
        }}
        onContentSizeChange={(_, height) => {
          setContentHeight(height);
          setScrollContent(height);
          revealAdded();
        }}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={32}
        onScroll={(event) => {
          const next = event.nativeEvent.contentOffset.y > 2;
          if (next !== scrolled) setScrolled(next);
        }}
      >
        <Animated.View key={page} entering={entering} style={styles.page}>
          {page === 'main' ? main : page === 'steps' ? stepsPage : historyPage}
        </Animated.View>
      </ScrollView>
      {footerShown ? (
        // Pinned, so adding a step is always one tap away.
        <View
          onLayout={(event) => setFooterHeight(event.nativeEvent.layout.height)}
          style={[
            styles.footer,
            {
              borderColor:
                contentHeight > viewport + 1 ? theme.border : 'transparent',
            },
          ]}
        >
          {addStep()}
        </View>
      ) : null}
      {panelView}
      <Toast
        toast={toast}
        theme={theme}
        // With the keyboard up, the bottom of the card is where the field
        // being typed in sits.
        style={
          keyboardTop === null
            ? footerShown && { bottom: footerHeight + 6 }
            : { top: headerHeight + 8, bottom: 'auto' }
        }
        onDone={() => setToast(null)}
      />
    </View>
  );
}

function Circle({
  done,
  tintText,
  checkColor,
  dashed = false,
}: {
  done: boolean;
  tintText: string;
  checkColor?: string;
  dashed?: boolean;
}) {
  return (
    <View
      style={[
        styles.circle,
        { borderColor: tintText },
        dashed && styles.circleDashed,
        done && { backgroundColor: tintText },
      ]}
    >
      {done ? <Feather name="check" size={13} color={checkColor} /> : null}
    </View>
  );
}

function StepRow({
  step,
  theme,
  tintText,
  tintFill,
  done,
  editing,
  milestone,
  due,
  missed,
  onFocusStep,
  onFinish,
  onMenu,
  onFocus,
  onSave,
}: {
  step: Step;
  theme: Theme;
  tintText: string;
  tintFill: string;
  done: boolean;
  editing: boolean;
  /** A small label under the text. */
  milestone?: string;
  /** The day, as a pill on the right. */
  due: string | null;
  missed: boolean;
  onFocusStep?(): void;
  onFinish(): void;
  onMenu(): void;
  onFocus(): void;
  onSave(text: string): void;
}) {
  const [draft, setDraft] = useState(step.text);
  const saved = useRef(false);
  return (
    <View testID="step-row" style={styles.stepRow}>
      <Pressable
        testID="step-check"
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done }}
        accessibilityLabel={`Finish ${step.text}`}
        onPress={onFinish}
        hitSlop={10}
      >
        <Circle done={done} tintText={tintText} checkColor={theme.surface} />
      </Pressable>
      {editing ? (
        <DetailInput
          testID="step-edit-input"
          value={draft}
          onChangeText={setDraft}
          autoFocus
          selectTextOnFocus
          onFocus={() => {
            saved.current = false;
            onFocus();
          }}
          onSubmitEditing={(event) => {
            saved.current = true;
            onSave((event.nativeEvent.text ?? draft).trim());
          }}
          onBlur={() => {
            if (!saved.current) onSave(draft.trim());
          }}
          style={[
            styles.stepText,
            styles.stepInput,
            { color: theme.textPrimary },
          ]}
        />
      ) : (
        <Pressable
          style={styles.stepTextWrap}
          accessibilityRole="button"
          accessibilityHint="Opens its day, resources and options"
          {...menuTriggerProps(onMenu, onMenu, PANEL_PRESS_MS)}
        >
          <Text
            style={[
              styles.stepText,
              { color: theme.textPrimary },
              done && styles.struck,
            ]}
          >
            {step.text}
          </Text>
          {milestone ? (
            <Text
              testID="step-milestone"
              numberOfLines={1}
              style={[styles.stepMilestone, { color: theme.textMuted }]}
            >
              {milestone}
            </Text>
          ) : null}
        </Pressable>
      )}
      <ResourceBadge
        count={step.resources?.length ?? 0}
        theme={theme}
        onPress={onMenu}
      />
      {due ? (
        <View
          testID="step-due"
          style={[
            styles.due,
            { backgroundColor: missed ? theme.surfaceMuted : tintFill },
          ]}
        >
          <Text
            style={[
              styles.dueText,
              { color: missed ? theme.textSecondary : tintText },
            ]}
          >
            {due}
          </Text>
        </View>
      ) : null}
      {onFocusStep ? (
        <Pressable
          testID="step-focus"
          accessibilityRole="button"
          accessibilityLabel="Make this the focus"
          onPress={onFocusStep}
          hitSlop={8}
          style={({ pressed, hovered }) => [
            styles.focusButton,
            (pressed || hovered) && { backgroundColor: theme.surfaceMuted },
          ]}
        >
          <Feather name="target" size={17} color={theme.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** A milestone heading over its steps, with how many are done. */
function MilestoneHeading({
  group,
  milestone,
  current,
  theme,
  tintText,
}: {
  group: StepGroup;
  milestone: Milestone;
  current: boolean;
  theme: Theme;
  tintText: string;
}) {
  const complete = group.total > 0 && group.steps.length === 0;
  return (
    <View testID="milestone-heading" style={styles.milestone}>
      <Feather
        name={complete ? 'check-circle' : 'flag'}
        size={13}
        color={complete || current ? tintText : theme.textMuted}
      />
      <Text
        numberOfLines={1}
        style={[
          styles.milestoneTitle,
          { color: complete ? theme.textMuted : theme.textPrimary },
        ]}
      >
        {milestone.title}
      </Text>
      <Text
        testID="milestone-count"
        style={[styles.milestoneCount, { color: theme.textMuted }]}
      >
        {group.total === 0 ? 'No steps yet' : `${group.done} of ${group.total}`}
      </Text>
    </View>
  );
}

const webFitText = Platform.select({
  web: { fieldSizing: 'content' } as object,
});

/** The goal's why: one quiet line under the title, edited in place. */
function WhyLine({
  value,
  theme,
  onSave,
}: {
  value: string;
  theme: Theme;
  onSave(text: string): void;
}) {
  const [draft, setDraft] = useState(value);
  const input = useRef<TextInputInstance>(null);
  const [focused, setFocused] = useState(false);
  // An empty line looks like a field, so it is plain that you can fill it in.
  const prompt = draft === '' || focused;
  const field = (
    <DetailInput
      ref={input}
      testID="details-why"
      value={draft}
      onChangeText={setDraft}
      multiline
      scrollEnabled={false}
      placeholder="Why does this matter to you?"
      placeholderTextColor={theme.textSecondary}
      accessibilityLabel="Why this goal matters"
      onKeyPress={(event) => {
        // Return finishes the line on web too, where a multiline field
        // would add a new line.
        const native = event.nativeEvent as {
          key?: string;
          shiftKey?: boolean;
        };
        if (
          Platform.OS === 'web' &&
          native.key === 'Enter' &&
          !native.shiftKey
        ) {
          (event as { preventDefault?: () => void }).preventDefault?.();
          input.current?.blur();
        }
      }}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        const text = draft.trim().replace(/\s+/g, ' ');
        setDraft(text);
        if (text !== value) onSave(text);
      }}
      // A web text area is two lines tall unless told to fit its text.
      {...(Platform.OS === 'web' ? { rows: 1 } : null)}
      style={[styles.why, webFitText, { color: theme.textSecondary }]}
    />
  );
  return (
    <Pressable
      testID="details-why-box"
      accessible={false}
      focusable={false}
      onPress={() => input.current?.focus()}
      style={({ hovered }) => [
        styles.whyBox,
        prompt && { backgroundColor: theme.surfaceMuted },
        focused && { borderColor: theme.textMuted },
        hovered && !prompt && { backgroundColor: theme.surfaceMuted },
      ]}
    >
      {prompt ? (
        <Feather name="edit-3" size={13} color={theme.textSecondary} />
      ) : null}
      {field}
    </Pressable>
  );
}

/** A calm message about the whole goal, with one thing to do about it. */
function DoneCard({
  title,
  line,
  action,
  testID,
  tint,
  onPress,
}: {
  title: string;
  line: string;
  action: string;
  testID: string;
  tint: { fill: string; text: string };
  onPress(): void;
}) {
  return (
    <View
      testID={`${testID}-card`}
      style={[styles.doneCard, { backgroundColor: tint.fill }]}
    >
      <View style={styles.doneWords}>
        <Text style={[styles.doneTitle, { color: tint.text }]}>{title}</Text>
        <Text style={[styles.doneLine, { color: tint.text }]}>{line}</Text>
      </View>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [
          styles.doneButton,
          { backgroundColor: tint.text, opacity: pressed ? 0.7 : 1 },
        ]}
      >
        <Text style={[styles.doneButtonText, { color: tint.fill }]}>
          {action}
        </Text>
      </Pressable>
    </View>
  );
}

function AddStep({
  theme,
  tintText,
  tintFill,
  now,
  compact = false,
  placeholder,
  onFocus,
  onAdd,
}: {
  theme: Theme;
  tintText: string;
  tintFill: string;
  now: Date;
  /** A plain row under a milestone, instead of a filled field. */
  compact?: boolean;
  placeholder: string;
  onFocus(): void;
  onAdd(text: string, due: string | null): void;
}) {
  const [draft, setDraft] = useState('');
  // The text whose day was turned down; typing more looks for a day again.
  const [plain, setPlain] = useState<string | null>(null);
  const read = (text: string) =>
    text.trim() === plain
      ? { text: text.trim(), due: null }
      : parseStep(text, now);
  const { due } = read(draft);
  const input = useRef<TextInputInstance>(null);
  // Typing fast right after Return can beat the field's clear: the native
  // field still holds the text already sent, and later events (the next
  // change, even the next submit) carry it as a prefix. `stale` is that
  // leftover; it is cut from what comes next until the field moves on.
  const stale = useRef<{ text: string; at: number } | null>(null);
  const fresh = (raw: string) => {
    const left = stale.current;
    if (
      left &&
      Date.now() - left.at < SUBMIT_ECHO_MS &&
      raw.startsWith(left.text)
    ) {
      return raw.slice(left.text.length);
    }
    stale.current = null;
    return raw;
  };
  const submit = (raw: string) => {
    const step = read(fresh(raw));
    if (step.text) onAdd(step.text, step.due);
    setPlain(null);
    stale.current = raw ? { text: raw, at: Date.now() } : null;
    setDraft('');
    input.current?.clear();
  };
  return (
    <View
      style={[
        styles.stepRow,
        compact
          ? styles.addCompact
          : [styles.addBox, { backgroundColor: theme.surfaceMuted }],
      ]}
    >
      {compact ? (
        <Circle done={false} tintText={tintText} dashed />
      ) : (
        <Feather name="plus" size={18} color={theme.textSecondary} />
      )}
      <DetailInput
        ref={input}
        testID={compact ? 'step-add-milestone-input' : 'step-add-input'}
        value={draft}
        onChangeText={(text) => setDraft(fresh(text))}
        placeholder={placeholder}
        placeholderTextColor={theme.textMuted}
        accessibilityLabel={
          compact ? 'Add a step to this milestone' : 'Add a step'
        }
        // Keep the keyboard up so several steps go in one after another.
        submitBehavior="submit"
        returnKeyType="next"
        onFocus={onFocus}
        // Read the field as it is at submit time, not the last render.
        onSubmitEditing={(event) => submit(event.nativeEvent.text ?? draft)}
        style={[
          styles.stepText,
          styles.stepInput,
          compact && styles.stepInputCompact,
          { color: theme.textPrimary },
        ]}
      />
      {due ? (
        <Pressable
          testID="step-add-due"
          accessibilityRole="button"
          accessibilityLabel={`Planned for ${dayWord(due, now)}, remove`}
          onPress={() => {
            setPlain(draft.trim());
            input.current?.focus();
          }}
          hitSlop={8}
          style={({ pressed }) => [
            styles.due,
            { backgroundColor: tintFill, opacity: pressed ? 0.6 : 1 },
          ]}
        >
          <Text style={[styles.dueText, { color: tintText }]}>
            {dayWord(due, now)}
          </Text>
          <Feather name="x" size={12} color={tintText} />
        </Pressable>
      ) : null}
    </View>
  );
}

function HowDidItGo({
  entry,
  theme,
  onFocus,
  onDone,
}: {
  entry: HistoryEntry;
  theme: Theme;
  onFocus(): void;
  onDone(note: string): void;
}) {
  const [draft, setDraft] = useState('');
  const done = useRef(false);
  const finish = (text: string) => {
    if (done.current) return;
    done.current = true;
    onDone(text.trim());
  };
  return (
    <Animated.View
      entering={FadeIn.duration(200)}
      style={[styles.howBox, { backgroundColor: theme.surfaceMuted }]}
    >
      <Text
        numberOfLines={1}
        style={[styles.howLabel, { color: theme.textMuted }]}
      >
        Finished: {entry.text}
      </Text>
      <DetailInput
        testID="how-input"
        value={draft}
        onChangeText={setDraft}
        placeholder="How did it go? (optional)"
        placeholderTextColor={theme.textMuted}
        onFocus={onFocus}
        onSubmitEditing={(event) => finish(event.nativeEvent.text ?? draft)}
        onBlur={() => {
          if (draft.trim()) finish(draft);
        }}
        style={[styles.howInput, { color: theme.textPrimary }]}
      />
    </Animated.View>
  );
}

function EntryLine({
  entry,
  theme,
  tintText,
  day,
  onMenu,
}: {
  entry: HistoryEntry;
  theme: Theme;
  tintText: string;
  /** Shown as a tile under this day label, instead of a plain row. */
  day?: string;
  onMenu(): void;
}) {
  const tile = day !== undefined;
  return (
    <Pressable
      testID="history-entry"
      accessibilityRole="button"
      accessibilityHint="Opens its details"
      {...menuTriggerProps(onMenu, onMenu, PANEL_PRESS_MS)}
      style={({ pressed, hovered }) => [
        styles.entry,
        tile && styles.tile,
        tile && { backgroundColor: theme.surfaceMuted },
        (pressed || hovered) && styles.entryActive,
      ]}
    >
      {tile ? (
        <Text style={[styles.dayLabel, { color: theme.textSecondary }]}>
          {day}
        </Text>
      ) : null}
      <View style={styles.entryRow}>
        <Feather
          name="check"
          size={tile ? 12 : 14}
          color={tintText}
          style={styles.entryCheck}
        />
        <View style={styles.entryBody}>
          <Text
            numberOfLines={tile ? 4 : undefined}
            style={[
              tile ? styles.entryTextSmall : styles.entryText,
              { color: theme.textPrimary },
            ]}
          >
            {entry.text}
          </Text>
          {entry.note ? (
            <Text
              numberOfLines={tile ? 2 : undefined}
              style={[
                tile ? styles.entryNoteSmall : styles.entryNote,
                { color: theme.textSecondary },
              ]}
            >
              {entry.note}
            </Text>
          ) : null}
          {entry.milestoneTitle || entry.resources?.length ? (
            <View style={styles.entryMeta}>
              {entry.milestoneTitle ? (
                <Text
                  testID="entry-milestone"
                  numberOfLines={1}
                  style={[styles.entryMilestone, { color: theme.textMuted }]}
                >
                  {entry.milestoneTitle}
                </Text>
              ) : null}
              {entry.resources?.length ? (
                <View style={styles.entryLinks}>
                  <Feather name="link-2" size={11} color={theme.textMuted} />
                  <Text
                    style={[styles.entryMilestone, { color: theme.textMuted }]}
                  >
                    {entry.resources.length}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

function HistoryStrip({
  goal,
  now,
  theme,
  tintText,
  onMenu,
}: {
  goal: Goal;
  now: Date;
  theme: Theme;
  tintText: string;
  onMenu(entry: HistoryEntry): void;
}) {
  const entries = historyEntries(goal);
  const strip = useRef<ScrollViewInstance>(null);
  const seen = useRef(false);
  if (entries.length === 0) {
    return (
      <Text style={[styles.empty, { color: theme.textMuted }]}>
        Finish a step and it shows up here, newest on the right.
      </Text>
    );
  }
  return (
    <ScrollView
      ref={strip}
      testID="history-strip"
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.stripScroll}
      contentContainerStyle={styles.strip}
      // Newest is on the right, so start there.
      onContentSizeChange={() => {
        strip.current?.scrollToEnd({ animated: seen.current });
        seen.current = true;
      }}
    >
      {entries.map((entry) => (
        <EntryLine
          key={entry.id}
          entry={entry}
          theme={theme}
          tintText={tintText}
          day={dayLabel(dayKey(new Date(entry.doneAt)), now)}
          onMenu={() => onMenu(entry)}
        />
      ))}
    </ScrollView>
  );
}

function StepsPage({
  goal,
  theme,
  tintText,
  editMode,
  groupsView,
  addStep,
  onDragging,
  onArrange,
  onDeleteStep,
  onAddMilestone,
  onRenameMilestone,
  onDeleteMilestone,
}: {
  goal: Goal;
  theme: Theme;
  tintText: string;
  editMode: boolean;
  groupsView: React.ReactNode;
  addStep: React.ReactNode;
  onDragging(dragging: boolean): void;
  onArrange(layout: LayoutGroup[]): void;
  onDeleteStep(step: Step): void;
  onAddMilestone(title: string): void;
  onRenameMilestone(id: string, title: string): void;
  onDeleteMilestone(milestone: Milestone): void;
}) {
  if (editMode) {
    const groups = stepGroups(goal, { withUngrouped: true });
    const empty =
      groups.every((g) => g.steps.length === 0) && groups.length < 2;
    return (
      <>
        <Text style={[styles.pageHint, { color: theme.textMuted }]}>
          {groups.length > 1
            ? 'Hold and drag to change the order, or to move a step to another milestone. Tap a milestone to rename it.'
            : 'Hold and drag to change the order. Milestones group steps into chapters.'}
        </Text>
        {empty ? null : (
          <ReorderList
            groups={groups}
            theme={theme}
            tintText={tintText}
            onDragging={onDragging}
            onArrange={onArrange}
            onDeleteStep={onDeleteStep}
            onRenameMilestone={onRenameMilestone}
            onDeleteMilestone={onDeleteMilestone}
          />
        )}
        <AddMilestone theme={theme} onAdd={onAddMilestone} />
      </>
    );
  }
  const nothing =
    (goal.steps ?? []).length === 0 && (goal.milestones ?? []).length === 0;
  return (
    <View style={styles.section}>
      {addStep}
      {nothing ? (
        <Text style={[styles.empty, { color: theme.textMuted }]}>
          No open steps yet. Tap Arrange to group steps into milestones.
        </Text>
      ) : (
        <View>{groupsView}</View>
      )}
    </View>
  );
}

function AddMilestone({
  theme,
  onAdd,
}: {
  theme: Theme;
  onAdd(title: string): void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const input = useRef<TextInputInstance>(null);
  if (!open) {
    return (
      <Pressable
        testID="milestone-add"
        accessibilityRole="button"
        accessibilityLabel="Add a milestone"
        onPress={() => setOpen(true)}
        hitSlop={6}
        style={({ pressed, hovered }) => [
          styles.addMilestone,
          { borderColor: theme.border },
          (pressed || hovered) && { backgroundColor: theme.surfaceMuted },
        ]}
      >
        <Feather name="plus" size={15} color={theme.textSecondary} />
        <Text style={[styles.addMilestoneText, { color: theme.textSecondary }]}>
          Add a milestone
        </Text>
      </Pressable>
    );
  }
  return (
    <View
      style={[styles.milestoneForm, { backgroundColor: theme.surfaceMuted }]}
    >
      <Feather name="flag" size={14} color={theme.textMuted} />
      <DetailInput
        ref={input}
        testID="milestone-add-input"
        value={draft}
        onChangeText={setDraft}
        autoFocus
        placeholder="Name it, like: Learn the math"
        placeholderTextColor={theme.textMuted}
        accessibilityLabel="Milestone name"
        submitBehavior="submit"
        onSubmitEditing={(event) => {
          const title = (event.nativeEvent.text ?? draft).trim();
          if (title) onAdd(title);
          setDraft('');
          input.current?.clear();
        }}
        onBlur={() => {
          const title = draft.trim();
          if (title) onAdd(title);
          setDraft('');
          setOpen(false);
        }}
        style={[
          styles.formInput,
          styles.milestoneInput,
          { color: theme.textPrimary },
        ]}
      />
    </View>
  );
}

function HistoryPage({
  goal,
  now,
  theme,
  tintText,
  editingId,
  onMenu,
  onAdd,
  onEdit,
}: {
  goal: Goal;
  now: Date;
  theme: Theme;
  tintText: string;
  editingId: string | null;
  onMenu(entry: HistoryEntry): void;
  onAdd(day: string, text: string, note: string): void;
  onEdit(id: string, patch: { text: string; note: string } | null): void;
}) {
  const [adding, setAdding] = useState<string | null>(null);
  const days = allDays(goal, now);
  return (
    <View style={styles.days}>
      {days.map((day) => (
        <View
          key={day.key}
          testID={`history-page-day-${day.key}`}
          style={[styles.dayRow, { borderColor: theme.border }]}
        >
          <View style={styles.dayRowHeader}>
            <Text style={[styles.dayRowLabel, { color: theme.textPrimary }]}>
              {dayLabel(day.key, now)}
            </Text>
            <Pressable
              testID="history-add"
              accessibilityRole="button"
              accessibilityLabel={`Add a finished step on ${dayLabel(day.key, now)}`}
              onPress={() => setAdding(adding === day.key ? null : day.key)}
              hitSlop={8}
              style={({ pressed, hovered }) => [
                styles.addButton,
                (pressed || hovered) && {
                  backgroundColor: theme.surfaceMuted,
                },
              ]}
            >
              <Feather name="plus" size={13} color={theme.textSecondary} />
              <Text style={[styles.addText, { color: theme.textSecondary }]}>
                Add
              </Text>
            </Pressable>
          </View>
          {day.entries.length === 0 && adding !== day.key ? (
            <Text style={[styles.nothing, { color: theme.textMuted }]}>
              Nothing logged
            </Text>
          ) : null}
          {day.entries.map((entry) =>
            editingId === entry.id ? (
              <EntryForm
                key={entry.id}
                theme={theme}
                initial={entry}
                onDone={(result) => onEdit(entry.id, result)}
              />
            ) : (
              <EntryLine
                key={entry.id}
                entry={entry}
                theme={theme}
                tintText={tintText}
                onMenu={() => onMenu(entry)}
              />
            ),
          )}
          {adding === day.key ? (
            <EntryForm
              theme={theme}
              onDone={(result) => {
                setAdding(null);
                if (result) onAdd(day.key, result.text, result.note);
              }}
            />
          ) : null}
        </View>
      ))}
    </View>
  );
}

/** Text and an optional note, for logging or editing a finished step. */
function EntryForm({
  theme,
  initial,
  onDone,
}: {
  theme: Theme;
  initial?: HistoryEntry;
  onDone(result: { text: string; note: string } | null): void;
}) {
  const [text, setText] = useState(initial?.text ?? '');
  const [note, setNote] = useState(initial?.note ?? '');
  const save = (latestText = text, latestNote = note) => {
    const clean = latestText.trim();
    onDone(clean ? { text: clean, note: latestNote.trim() } : null);
  };
  return (
    <View
      testID="entry-form"
      style={[styles.entryForm, { backgroundColor: theme.surfaceMuted }]}
    >
      <DetailInput
        testID="entry-text-input"
        value={text}
        onChangeText={setText}
        autoFocus
        placeholder="What did you finish?"
        placeholderTextColor={theme.textMuted}
        submitBehavior="submit"
        onSubmitEditing={(event) => save(event.nativeEvent.text ?? text)}
        style={[styles.formInput, { color: theme.textPrimary }]}
      />
      <View style={[styles.rule, { backgroundColor: theme.border }]} />
      <DetailInput
        testID="entry-note-input"
        value={note}
        onChangeText={setNote}
        placeholder="How did it go? (optional)"
        placeholderTextColor={theme.textMuted}
        submitBehavior="submit"
        onSubmitEditing={(event) => save(text, event.nativeEvent.text ?? note)}
        style={[styles.formInput, { color: theme.textPrimary }]}
      />
      <View style={styles.formActions}>
        <Pressable
          accessibilityRole="button"
          onPress={() => onDone(null)}
          hitSlop={6}
          style={styles.textButton}
        >
          <Text style={[styles.textButtonLabel, { color: theme.textMuted }]}>
            Cancel
          </Text>
        </Pressable>
        <Pressable
          testID="entry-save"
          accessibilityRole="button"
          onPress={() => save()}
          hitSlop={6}
          style={styles.textButton}
        >
          <Text
            style={[
              styles.textButtonLabel,
              styles.textButtonStrong,
              { color: theme.textPrimary },
            ]}
          >
            Save
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  headerBar: {
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 20,
  },
  page: {
    gap: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  titleBlock: {
    flex: 1,
    gap: 4,
  },
  title: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '500',
    paddingTop: 4,
  },
  // The text lines up with the title; the box reaches out around it.
  whyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginLeft: -10,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: 14,
  },
  why: {
    flex: 1,
    fontSize: 14,
    lineHeight: 19,
    paddingVertical: 2,
    paddingHorizontal: 0,
    maxHeight: 62,
  },
  status: {
    fontSize: 12,
    marginTop: -6,
  },
  whyReminder: {
    borderLeftWidth: 2,
    paddingLeft: 10,
    paddingVertical: 2,
    gap: 1,
    marginBottom: 4,
  },
  whyLabel: {
    fontSize: 12,
  },
  whyText: {
    fontSize: 14,
    lineHeight: 19,
  },
  milestone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingTop: 10,
    paddingBottom: 2,
  },
  milestoneTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  milestoneCount: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  addCompact: {
    minHeight: 38,
  },
  stepInputCompact: {
    fontSize: 14,
    paddingVertical: 8,
  },
  entryMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  entryMilestone: {
    fontSize: 11,
    lineHeight: 15,
    flexShrink: 1,
  },
  entryLinks: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  addMilestone: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  addMilestoneText: {
    fontSize: 14,
    fontWeight: '500',
  },
  milestoneForm: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 14,
    paddingHorizontal: 14,
  },
  milestoneInput: {
    flex: 1,
  },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -6,
  },
  headerMeta: {
    gap: 12,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  // Taller than the bar, so the time marker can stick out of it.
  trackWrap: {
    flex: 1,
    minWidth: 72,
    height: 16,
    justifyContent: 'center',
  },
  timeMarker: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 2,
    marginLeft: -1,
    borderRadius: 1,
  },
  track: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  bar: {
    height: '100%',
    borderRadius: 3,
  },
  deadline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 3,
    marginRight: -6,
    borderRadius: 10,
    flexShrink: 1,
  },
  meta: {
    fontSize: 13,
    flexShrink: 1,
  },
  section: {
    gap: 6,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: STEP_ROW,
  },
  circle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBox: {
    borderRadius: 14,
    paddingHorizontal: 14,
    gap: 10,
  },
  bigEdit: {
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  stepMilestone: {
    fontSize: 12,
    lineHeight: 16,
    marginTop: 1,
  },
  due: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 24,
    paddingHorizontal: 9,
    borderRadius: 12,
  },
  dueText: {
    fontSize: 12,
    fontWeight: '500',
  },
  focusButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    marginRight: -8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  more: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    paddingLeft: 34,
    minHeight: 36,
  },
  moreText: {
    fontSize: 14,
  },
  notesTab: {
    gap: 12,
  },
  circleDashed: {
    opacity: 0.35,
    borderStyle: 'dashed',
  },
  stepTextWrap: {
    flex: 1,
    paddingVertical: 11,
  },
  stepText: {
    fontSize: 15,
    lineHeight: 20,
  },
  stepInput: {
    flex: 1,
    paddingVertical: 11,
  },
  struck: {
    textDecorationLine: 'line-through',
    opacity: 0.5,
  },
  howBox: {
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingTop: 10,
    marginTop: 4,
  },
  howLabel: {
    fontSize: 12,
  },
  howInput: {
    fontSize: 15,
    minHeight: 40,
    paddingVertical: 8,
  },
  empty: {
    fontSize: 14,
    lineHeight: 20,
  },
  // The strip runs to the card's edges, so cards slide out of view there.
  stripScroll: {
    marginHorizontal: -20,
  },
  // Tiles share one height, so the row reads as even tiles instead
  // of a ragged edge with a gap under the short ones.
  strip: {
    gap: 8,
    alignItems: 'stretch',
    paddingHorizontal: 20,
  },
  tile: {
    width: TILE_WIDTH,
    minHeight: TILE_HEIGHT,
    borderRadius: 16,
    padding: 12,
  },
  dayLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 2,
  },
  entry: {
    gap: 6,
  },
  entryActive: {
    opacity: 0.7,
  },
  entryRow: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'flex-start',
  },
  entryCheck: {
    marginTop: 3,
  },
  entryBody: {
    flex: 1,
    gap: 2,
  },
  entryText: {
    fontSize: 15,
    lineHeight: 20,
  },
  entryTextSmall: {
    fontSize: 14,
    lineHeight: 19,
  },
  entryNote: {
    fontSize: 14,
    lineHeight: 19,
  },
  entryNoteSmall: {
    fontSize: 12,
    lineHeight: 16,
  },
  notesBox: {
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  notes: {
    fontSize: 15,
    lineHeight: 21,
    minHeight: 220,
    paddingVertical: 8,
    textAlignVertical: 'top',
  },
  // The same shape as the big step it takes the place of.
  doneCard: {
    borderRadius: 18,
    padding: 16,
    gap: 14,
  },
  doneWords: {
    gap: 4,
  },
  doneTitle: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '500',
  },
  doneLine: {
    fontSize: 14,
    lineHeight: 20,
    opacity: 0.8,
  },
  doneButton: {
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  planActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    columnGap: 24,
    rowGap: 12,
  },
  refine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  refineText: {
    fontSize: 13,
  },
  textButton: {
    paddingVertical: 4,
    paddingHorizontal: 4,
  },
  textButtonLabel: {
    fontSize: 15,
  },
  textButtonStrong: {
    fontWeight: '600',
  },
  pageHint: {
    fontSize: 13,
  },
  days: {
    marginTop: -12,
  },
  dayRow: {
    paddingVertical: 12,
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  dayRowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dayRowLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginRight: -8,
    borderRadius: 12,
  },
  addText: {
    fontSize: 13,
    fontWeight: '500',
  },
  nothing: {
    fontSize: 13,
  },
  entryForm: {
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingTop: 4,
    paddingBottom: 6,
  },
  formInput: {
    fontSize: 15,
    minHeight: 40,
    paddingVertical: 8,
  },
  rule: {
    height: StyleSheet.hairlineWidth,
  },
  formActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    paddingTop: 2,
  },
});
