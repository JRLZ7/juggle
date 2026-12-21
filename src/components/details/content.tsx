import Feather from '@expo/vector-icons/Feather';
import Ionicons from '@expo/vector-icons/Ionicons';
import { type RefObject, useEffect, useRef, useState } from 'react';
import {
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

import { menuTriggerProps } from '@/components/goal-menu';
import {
  type Goal,
  type GoalDetails,
  goalProgress,
  type HistoryEntry,
  newGoalId,
  openSteps,
  type Step,
} from '@/goals/goals';
import { planChips } from '@/goals/plan-chips';
import type { Theme } from '@/theme/tokens';

import {
  allDays,
  dayLabel,
  deadlineWords,
  edits,
  type HistoryDay,
  historyDays,
  notesPlaceholder,
} from './model';
import {
  DeadlineEditor,
  DetailInput,
  ItemMenu,
  type MenuAction,
  PageHeader,
  PlanChips,
  SectionHeader,
  Toast,
  type ToastState,
} from './parts';
import { ReorderList } from './reorder-list';

export type DetailsPage = 'main' | 'steps' | 'history';

const STEP_ROW = 44;
const VISIBLE_STEP_ROWS = 5;
const FINISH_MS = 650;
const DAY_CARD_WIDTH = 168;
const DAY_CARD_ENTRIES = 4;
const KEYBOARD_MS = 250;
const PAGE_MS = 260;

type Menu =
  { kind: 'step'; step: Step } | { kind: 'entry'; entry: HistoryEntry } | null;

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
  onClose(): void;
}) {
  const tint = theme.tints[goal.tint];
  // Edits are built from the latest goal, even from a timer.
  const goalRef = useRef(goal);
  goalRef.current = goal;
  const apply = (edit: (latest: Goal) => GoalDetails) => {
    const patch = edit(goalRef.current);
    // Two quick edits before a re-render still build on each other.
    goalRef.current = { ...goalRef.current, ...patch };
    onUpdate(patch);
  };

  const [menu, setMenu] = useState<Menu>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [deadlineOpen, setDeadlineOpen] = useState(initialDeadlineOpen);
  const [finishing, setFinishing] = useState<string[]>([]);
  const [justFinished, setJustFinished] = useState<string | null>(null);
  const [notes, setNotes] = useState(goal.notes ?? '');
  const [dragging, setDragging] = useState(false);
  const [stepsEdit, setStepsEdit] = useState(false);
  // A hairline under the fixed header once content scrolls beneath it.
  const [scrolled, setScrolled] = useState(false);
  const headerHeight = useRef(56);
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
    if (menu) {
      setMenu(null);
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

  // A new page starts at its top.
  const shownPage = useRef(page);
  if (shownPage.current !== page) {
    shownPage.current = page;
    scroll.current?.scrollTo({ y: 0, animated: false });
  }

  const steps = openSteps(goal);
  const stepsList = useRef<ScrollViewInstance>(null);
  const stepCount = useRef(steps.length);
  const progress = goalProgress(goal);
  const chips = planChips(notes, goal.hiddenChips);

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
      const entryId = newGoalId();
      apply((latest) => edits.finishStep(latest, step, entryId));
      setFinishing((ids) => ids.filter((id) => id !== step.id));
      setJustFinished(entryId);
    };
    pending.current.set(step.id, { timer: setTimeout(run, FINISH_MS), run });
  };

  const deleted = (undo: () => void) =>
    setToast({ id: Date.now(), text: 'Deleted.', undo });

  const menuActions = (): MenuAction[] => {
    if (!menu) return [];
    const close = () => setMenu(null);
    if (menu.kind === 'step') {
      const { step } = menu;
      return [
        {
          label: 'Edit text',
          onPress: () => {
            close();
            setEditingId(step.id);
          },
        },
        {
          label: 'Delete',
          danger: true,
          onPress: () => {
            close();
            apply((latest) => edits.removeStep(latest, step.id));
            deleted(() => apply((latest) => edits.restoreStep(latest, step)));
          },
        },
        { label: 'Cancel', onPress: close },
      ];
    }
    const { entry } = menu;
    return [
      {
        label: 'Edit',
        onPress: () => {
          close();
          onPage('history');
          setEditingId(entry.id);
        },
      },
      {
        label: 'Delete',
        danger: true,
        onPress: () => {
          close();
          apply((latest) => edits.removeEntry(latest, entry.id));
          deleted(() => apply((latest) => edits.restoreEntry(latest, entry)));
        },
      },
      { label: 'Cancel', onPress: close },
    ];
  };

  const stepRow = (step: Step) => (
    <StepRow
      key={step.id}
      step={step}
      theme={theme}
      tintText={tint.text}
      done={finishing.includes(step.id)}
      editing={editingId === step.id}
      onFinish={() => finish(step)}
      onMenu={() => setMenu({ kind: 'step', step })}
      onFocus={focusing('steps')}
      onSave={(text) => {
        setEditingId(null);
        if (text && text !== step.text) {
          apply((latest) => edits.editStep(latest, step.id, text));
        }
      }}
    />
  );
  const addStep = (
    <AddStep
      theme={theme}
      tintText={tint.text}
      onFocus={focusing('steps')}
      onAdd={(text) => apply((latest) => edits.addStep(latest, text))}
    />
  );
  const finishedEntry = justFinished
    ? (goal.history ?? []).find((entry) => entry.id === justFinished)
    : undefined;

  const mainHeader = (
    <GestureDetector gesture={headerGesture}>
      <View style={styles.header}>
        <Text
          accessibilityRole="header"
          numberOfLines={2}
          style={[styles.title, { color: theme.textPrimary }]}
        >
          {goal.text}
        </Text>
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

  const main = (
    <>
      <View style={styles.headerMeta} onLayout={track('deadline')}>
        <View style={styles.progressRow}>
          {progress !== null ? (
            <View
              testID="details-progress"
              style={[styles.track, { backgroundColor: tint.fill }]}
            >
              <View
                style={[
                  styles.bar,
                  { width: `${progress * 100}%`, backgroundColor: tint.text },
                ]}
              />
            </View>
          ) : null}
          <Pressable
            testID="details-deadline"
            accessibilityRole="button"
            accessibilityLabel={`${deadlineWords(goal, now)}, change`}
            onPress={() => setDeadlineOpen((open) => !open)}
            hitSlop={8}
            style={({ hovered }) => [
              styles.deadline,
              progress === null && styles.deadlineAlone,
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
      </View>

      <View style={styles.section} onLayout={track('steps')}>
        <SectionHeader
          title="Steps"
          theme={theme}
          testID="steps-see-all"
          onAction={() => onPage('steps')}
        />
        {steps.length > 0 ? (
          <ScrollView
            ref={stepsList}
            testID="steps-list"
            // Past five steps, half a row peeks out so the list reads as
            // scrollable.
            style={
              steps.length > VISIBLE_STEP_ROWS
                ? { maxHeight: STEP_ROW * (VISIBLE_STEP_ROWS - 0.5) }
                : undefined
            }
            onContentSizeChange={() => {
              // A step just added lands at the bottom; keep it in view.
              if (steps.length > stepCount.current) {
                stepsList.current?.scrollToEnd({ animated: true });
              }
              stepCount.current = steps.length;
            }}
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={steps.length > VISIBLE_STEP_ROWS}
          >
            {steps.map(stepRow)}
          </ScrollView>
        ) : null}
        {addStep}
        {finishedEntry ? (
          <HowDidItGo
            key={finishedEntry.id}
            entry={finishedEntry}
            theme={theme}
            onFocus={focusing('steps')}
            onDone={(note) => {
              setJustFinished(null);
              if (note) {
                apply((latest) =>
                  edits.editEntry(latest, finishedEntry.id, { note }),
                );
              }
            }}
          />
        ) : null}
      </View>

      <View style={styles.section}>
        <SectionHeader
          title="History"
          theme={theme}
          testID="history-see-all"
          onAction={() => onPage('history')}
        />
        <HistoryStrip
          goal={goal}
          now={now}
          theme={theme}
          tintText={tint.text}
          onMenu={(entry) => setMenu({ kind: 'entry', entry })}
        />
      </View>

      <View style={styles.section} onLayout={track('notes')}>
        <SectionHeader title="Notes" theme={theme} />
        <View
          style={[styles.notesBox, { backgroundColor: theme.surfaceMuted }]}
        >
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
            onBlur={() => {
              if (notes !== (goal.notes ?? '')) {
                onUpdate({ notes: notes.trim() ? notes : undefined });
              }
            }}
            style={[styles.notes, { color: theme.textPrimary }]}
          />
        </View>
      </View>

      <View style={styles.refine}>
        <Ionicons name="sparkles-outline" size={15} color={theme.textMuted} />
        <Text style={[styles.refineText, { color: theme.textMuted }]}>
          Refine with AI
        </Text>
      </View>
    </>
  );

  const stepsPage = (
    <StepsPage
      steps={steps}
      theme={theme}
      editMode={stepsEdit}
      row={stepRow}
      addStep={addStep}
      onDragging={setDragging}
      onMove={(from, to) => apply((latest) => edits.moveStep(latest, from, to))}
      onDelete={(step) => {
        apply((latest) => edits.removeStep(latest, step.id));
        deleted(() => apply((latest) => edits.restoreStep(latest, step)));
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
      onMenu={(entry) => setMenu({ kind: 'entry', entry })}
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
        title="Steps"
        theme={theme}
        onBack={back}
        right={
          steps.length > 0 ? (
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
                {stepsEdit ? 'Done' : 'Edit'}
              </Text>
            </Pressable>
          ) : null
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
          headerHeight.current = event.nativeEvent.layout.height;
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
          onNaturalHeight(Math.ceil(height + headerHeight.current));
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
      {menu ? (
        <ItemMenu
          title={menu.kind === 'step' ? menu.step.text : menu.entry.text}
          actions={menuActions()}
          theme={theme}
          onClose={() => setMenu(null)}
        />
      ) : null}
      <Toast toast={toast} theme={theme} onDone={() => setToast(null)} />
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
  done,
  editing,
  onFinish,
  onMenu,
  onFocus,
  onSave,
}: {
  step: Step;
  theme: Theme;
  tintText: string;
  done: boolean;
  editing: boolean;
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
          accessibilityHint="Long-press for options"
          {...menuTriggerProps(onMenu)}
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
        </Pressable>
      )}
    </View>
  );
}

function AddStep({
  theme,
  tintText,
  onFocus,
  onAdd,
}: {
  theme: Theme;
  tintText: string;
  onFocus(): void;
  onAdd(text: string): void;
}) {
  const [draft, setDraft] = useState('');
  const input = useRef<TextInputInstance>(null);
  return (
    <View style={styles.stepRow}>
      <Circle done={false} tintText={tintText} dashed />
      <DetailInput
        ref={input}
        testID="step-add-input"
        value={draft}
        onChangeText={setDraft}
        placeholder="What's one small thing to do next?"
        placeholderTextColor={theme.textMuted}
        accessibilityLabel="Add a step"
        // Keep the keyboard up so several steps go in one after another.
        submitBehavior="submit"
        returnKeyType="next"
        onFocus={onFocus}
        onSubmitEditing={(event) => {
          const text = (event.nativeEvent.text ?? draft).trim();
          if (text) onAdd(text);
          setDraft('');
          // Clear the native field too, so fast typing never joins steps.
          input.current?.clear();
        }}
        style={[
          styles.stepText,
          styles.stepInput,
          { color: theme.textPrimary },
        ]}
      />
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
  compact,
  onMenu,
}: {
  entry: HistoryEntry;
  theme: Theme;
  tintText: string;
  compact?: boolean;
  onMenu(): void;
}) {
  return (
    <Pressable
      testID="history-entry"
      accessibilityHint="Long-press for options"
      {...menuTriggerProps(onMenu)}
      style={styles.entry}
    >
      <Feather
        name="check"
        size={compact ? 12 : 14}
        color={tintText}
        style={styles.entryCheck}
      />
      <View style={styles.entryBody}>
        <Text
          numberOfLines={compact ? 2 : undefined}
          style={[
            compact ? styles.entryTextSmall : styles.entryText,
            { color: theme.textPrimary },
          ]}
        >
          {entry.text}
        </Text>
        {entry.note ? (
          <Text
            numberOfLines={compact ? 2 : undefined}
            style={[
              compact ? styles.entryNoteSmall : styles.entryNote,
              { color: theme.textSecondary },
            ]}
          >
            {entry.note}
          </Text>
        ) : null}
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
  const days = historyDays(goal);
  const strip = useRef<ScrollViewInstance>(null);
  const seen = useRef(false);
  if (days.length === 0) {
    return (
      <Text style={[styles.empty, { color: theme.textMuted }]}>
        Finished steps show up here, one card per day.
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
      {days.map((day) => (
        <DayCard
          key={day.key}
          day={day}
          now={now}
          theme={theme}
          tintText={tintText}
          onMenu={onMenu}
        />
      ))}
    </ScrollView>
  );
}

function DayCard({
  day,
  now,
  theme,
  tintText,
  onMenu,
}: {
  day: HistoryDay;
  now: Date;
  theme: Theme;
  tintText: string;
  onMenu(entry: HistoryEntry): void;
}) {
  const shown = day.entries.slice(-DAY_CARD_ENTRIES);
  const more = day.entries.length - shown.length;
  return (
    <View
      testID="history-day"
      style={[styles.dayCard, { backgroundColor: theme.surfaceMuted }]}
    >
      <Text style={[styles.dayLabel, { color: theme.textSecondary }]}>
        {dayLabel(day.key, now)}
      </Text>
      {shown.map((entry) => (
        <EntryLine
          key={entry.id}
          entry={entry}
          theme={theme}
          tintText={tintText}
          compact
          onMenu={() => onMenu(entry)}
        />
      ))}
      {more > 0 ? (
        <Text style={[styles.more, { color: theme.textMuted }]}>
          {more} more
        </Text>
      ) : null}
    </View>
  );
}

function StepsPage({
  steps,
  theme,
  editMode,
  row,
  addStep,
  onDragging,
  onMove,
  onDelete,
}: {
  steps: Step[];
  theme: Theme;
  editMode: boolean;
  row(step: Step): React.ReactNode;
  addStep: React.ReactNode;
  onDragging(dragging: boolean): void;
  onMove(from: number, to: number): void;
  onDelete(step: Step): void;
}) {
  if (editMode) {
    return (
      <>
        <Text style={[styles.pageHint, { color: theme.textMuted }]}>
          Hold and drag to change the order. The top step comes first.
        </Text>
        <ReorderList
          steps={steps}
          theme={theme}
          onDragging={onDragging}
          onMove={onMove}
          onDelete={onDelete}
        />
      </>
    );
  }
  return (
    <View style={styles.section}>
      {steps.length === 0 ? (
        <Text style={[styles.empty, { color: theme.textMuted }]}>
          No open steps. Add one below.
        </Text>
      ) : (
        <View>{steps.map(row)}</View>
      )}
      {addStep}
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
  title: {
    flex: 1,
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '500',
    paddingTop: 4,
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
  track: {
    flex: 1,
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
  deadlineAlone: {
    marginLeft: -6,
    marginRight: 0,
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
  strip: {
    gap: 8,
    alignItems: 'flex-start',
    paddingHorizontal: 20,
  },
  dayCard: {
    width: DAY_CARD_WIDTH,
    borderRadius: 16,
    padding: 12,
    gap: 6,
  },
  dayLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 2,
  },
  more: {
    fontSize: 12,
  },
  entry: {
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
    fontSize: 13,
    lineHeight: 17,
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
    minHeight: 84,
    paddingVertical: 8,
    textAlignVertical: 'top',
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
