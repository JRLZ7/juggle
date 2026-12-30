import Feather from '@expo/vector-icons/Feather';
import {
  type ComponentRef,
  type ReactNode,
  type Ref,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  type GestureResponderEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import Animated, {
  FadeIn,
  LinearTransition,
  useReducedMotion,
} from 'react-native-reanimated';

import { shortDate } from '@/goals/deadline-parse';
import { dueLabel } from '@/goals/due';
import { finishedSteps, type Goal, type Step } from '@/goals/goals';
import {
  type BoardRow,
  finishedToday,
  spareSections,
  type TodayBoard,
} from '@/goals/plan';
import { DURATION, GLIDE } from '@/theme/motion';
import { useTheme } from '@/theme/tokens';

import { BigStepCard } from './big-step';
import { CheckPop } from './check-pop';
import { confettiFrom } from './confetti';
import { Tumbleweed } from './tumbleweed';

/** How long a ticked circle shows its check before the step moves on. */
const FINISH_MS = 420;
/** Rows gliding to their new places, and new ones fading in. */
const MOVE = LinearTransition.duration(DURATION.short).easing(GLIDE);
const APPEAR = FadeIn.duration(DURATION.short).easing(GLIDE);
const CIRCLE = 26;
const DOT = 8;

/** Where a row was on screen, for the details card to grow from. */
export interface RowOrigin {
  x: number;
  y: number;
}

/** "Today (5)": the steps planned for today, the big one included. */
export function todayTitle({ big, today }: TodayBoard): string {
  const count = today.length + (big ? 1 : 0);
  return count > 0 ? `Today (${count})` : 'Today';
}

/**
 * Today: one step shown big, then the rest planned for today. A next step
 * from each other goal and the goals already done wait folded at the bottom.
 * Tick a circle to finish a step, tap the target to make it the big one, tap
 * a row to open its goal.
 */
export function Taskboard({
  board,
  done = [],
  now,
  onFinish,
  onFocus,
  onOpen,
  bigDoneRef,
  footer,
  style,
  insetTop = 0,
  insetBottom = 0,
}: {
  board: TodayBoard;
  /** Goals marked as done, newest first. */
  done?: readonly Goal[];
  now: Date;
  onFinish(goal: Goal, step: Step): void;
  /** Makes a step the focus; null clears it. */
  onFocus(stepId: string | null): void;
  onOpen(goalId: string, origin: RowOrigin | null): void;
  /** The big step's Done button. */
  bigDoneRef?: Ref<ComponentRef<typeof View>>;
  /** Rests under everything else. */
  footer?: ReactNode;
  style?: ViewStyle;
  insetTop?: number;
  insetBottom?: number;
}) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const { big, today, ifTime } = board;
  const [ifTimeOpen, setIfTimeOpen] = useState(false);
  const [doneOpen, setDoneOpen] = useState(false);
  const free = big === null && today.length === 0;
  // With nothing left for today, every open goal is among the spare ones.
  const allDone =
    free && finishedToday([...ifTime.map(({ goal }) => goal), ...done], now);
  const empty = free && !allDone && ifTime.length === 0;
  const move = reducedMotion ? undefined : MOVE;

  const row = ({ goal, step }: BoardRow, quiet = false) => (
    <Animated.View key={step?.id ?? `add-${goal.id}`} layout={move}>
      {step ? (
        <StepRow
          goal={goal}
          step={step}
          now={now}
          quiet={quiet}
          onFinish={onFinish}
          onFocus={onFocus}
          onOpen={onOpen}
        />
      ) : (
        <AddRow goal={goal} onOpen={onOpen} />
      )}
    </Animated.View>
  );

  return (
    <View testID="taskboard" style={[styles.root, style]}>
      <View style={[styles.header, { paddingTop: insetTop }]}>
        <Text
          testID="today-title"
          accessibilityRole="header"
          style={[styles.title, { color: theme.textPrimary }]}
        >
          {todayTitle(board)}
        </Text>
      </View>
      {empty ? (
        <Text style={[styles.empty, { color: theme.textSecondary }]}>
          Add a goal and its next step shows up here.
        </Text>
      ) : null}
      {empty && done.length === 0 && !footer ? null : (
        <ScrollView
          style={styles.list}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: insetBottom + 12 },
          ]}
        >
          {/* One card that takes on the next step, so there is never a gap. */}
          {big ? (
            <Animated.View
              key="big"
              entering={reducedMotion ? undefined : APPEAR}
              style={styles.big}
            >
              <BigStepCard
                testID="today-big"
                goal={big.goal}
                step={big.step}
                chosen={big.chosen}
                now={now}
                showGoal
                onFinish={() => onFinish(big.goal, big.step)}
                onOpen={(event) =>
                  onOpen(big.goal.id, event ? touchOrigin(event) : null)
                }
                onClearFocus={() => onFocus(null)}
                doneRef={bigDoneRef}
              />
            </Animated.View>
          ) : null}
          {today.map((item) => row(item))}
          {free && !empty ? (
            <View testID="today-free" style={styles.free}>
              {allDone ? (
                <Feather
                  name="check-circle"
                  size={44}
                  // The darker green is hard to see on a dark background.
                  color={theme.history[theme.dark ? 'some' : 'many'].fill}
                />
              ) : (
                <Tumbleweed color={theme.textMuted} />
              )}
              <Text style={[styles.freeText, { color: theme.textSecondary }]}>
                {allDone ? 'All done for today' : 'Nothing planned for today'}
              </Text>
            </View>
          ) : null}
          {ifTime.length > 0 || done.length > 0 || footer ? (
            <View style={styles.bottom}>
              {ifTime.length > 0 ? (
                <Fold
                  testID="if-time"
                  title="If you have time"
                  count={ifTime.length}
                  open={ifTimeOpen}
                  onToggle={() => setIfTimeOpen(!ifTimeOpen)}
                >
                  <Text style={[styles.foldHint, { color: theme.textMuted }]}>
                    Suggestions, not everything that's due
                  </Text>
                  {spareSections(ifTime, now).map(({ key, title, rows }) => (
                    <View key={key} testID={`if-time-${key}`}>
                      <Text
                        accessibilityRole="header"
                        style={[
                          styles.sectionTitle,
                          { color: theme.textMuted },
                        ]}
                      >
                        {title}
                      </Text>
                      {rows.map((item) => row(item, true))}
                    </View>
                  ))}
                </Fold>
              ) : null}
              {done.length > 0 ? (
                <Fold
                  testID="done-goals"
                  title="Goals done"
                  count={done.length}
                  open={doneOpen}
                  onToggle={() => setDoneOpen(!doneOpen)}
                >
                  {done.map((goal) => (
                    <DoneRow
                      key={goal.id}
                      goal={goal}
                      now={now}
                      onOpen={onOpen}
                    />
                  ))}
                </Fold>
              ) : null}
              {footer}
            </View>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

/** Where a row was touched, for the card to grow from. */
function touchOrigin(event: GestureResponderEvent): RowOrigin | null {
  const { pageX, pageY } = event.nativeEvent ?? {};
  return typeof pageX === 'number' && typeof pageY === 'number'
    ? { x: pageX, y: pageY }
    : null;
}

function StepRow({
  goal,
  step,
  now,
  quiet,
  onFinish,
  onFocus,
  onOpen,
}: {
  goal: Goal;
  step: Step;
  now: Date;
  /** Not planned for today, so it steps back. */
  quiet: boolean;
  onFinish(goal: Goal, step: Step): void;
  onFocus(stepId: string): void;
  onOpen(goalId: string, origin: RowOrigin | null): void;
}) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const tint = theme.tints[goal.tint];
  const [done, setDone] = useState(false);
  const circle = useRef<ComponentRef<typeof View>>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const label = dueLabel(step, now);
  // Those two are said by the list the step is in.
  const day = label === 'Today' || label === 'Tomorrow' ? null : label;

  const finish = () => {
    if (done) return;
    if (reducedMotion) {
      onFinish(goal, step);
      return;
    }
    confettiFrom(circle.current, goal.tint);
    setDone(true);
    timer.current = setTimeout(() => {
      setDone(false);
      onFinish(goal, step);
    }, FINISH_MS);
  };

  return (
    <View style={styles.rowWrap}>
      <Pressable
        testID={`task-${step.id}`}
        accessibilityRole="button"
        accessibilityLabel={[step.text, goal.text, day]
          .filter(Boolean)
          .join(', ')}
        onPress={(event) => onOpen(goal.id, touchOrigin(event))}
        style={({ pressed, hovered }) => [
          styles.row,
          {
            backgroundColor:
              pressed || hovered ? theme.surfaceMuted : 'transparent',
          },
        ]}
      >
        <CheckPop done={done}>
          <Pressable
            ref={circle}
            testID={`task-finish-${step.id}`}
            accessibilityRole="checkbox"
            accessibilityLabel={`Finish ${step.text}`}
            aria-checked={done}
            hitSlop={10}
            onPress={finish}
            style={[
              styles.circle,
              {
                borderColor: done
                  ? tint.text
                  : quiet
                    ? theme.border
                    : theme.textMuted,
                backgroundColor: done ? tint.text : 'transparent',
              },
            ]}
          >
            {done ? (
              <Feather name="check" size={15} color={theme.surface} />
            ) : null}
          </Pressable>
        </CheckPop>
        <View style={styles.text}>
          <Text
            numberOfLines={2}
            style={[
              styles.step,
              quiet && styles.stepQuiet,
              {
                color: quiet ? theme.textSecondary : theme.textPrimary,
                textDecorationLine: done ? 'line-through' : 'none',
                opacity: done ? 0.6 : 1,
              },
            ]}
          >
            {step.text}
          </Text>
          <GoalLine goal={goal} day={day} />
        </View>
      </Pressable>
      <Pressable
        testID={`task-focus-${step.id}`}
        accessibilityRole="button"
        accessibilityLabel={`Make this the focus: ${step.text}`}
        onPress={() => onFocus(step.id)}
        style={({ pressed, hovered }) => [
          styles.focus,
          (pressed || hovered) && { backgroundColor: theme.surfaceMuted },
        ]}
      >
        {({ hovered }) => (
          <Feather
            name="target"
            size={17}
            color={hovered ? theme.textPrimary : theme.textMuted}
          />
        )}
      </Pressable>
    </View>
  );
}

function AddRow({
  goal,
  onOpen,
}: {
  goal: Goal;
  onOpen(goalId: string, origin: RowOrigin | null): void;
}) {
  const theme = useTheme();
  const label =
    finishedSteps(goal).length > 0
      ? "What's next, or is it done?"
      : 'Add a first step';
  return (
    <Pressable
      testID={`task-add-${goal.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${goal.text}`}
      onPress={(event) => onOpen(goal.id, touchOrigin(event))}
      style={({ pressed, hovered }) => [
        styles.row,
        {
          backgroundColor:
            pressed || hovered ? theme.surfaceMuted : 'transparent',
        },
      ]}
    >
      <View
        style={[styles.circle, styles.addCircle, { borderColor: theme.border }]}
      >
        <Feather name="plus" size={14} color={theme.textMuted} />
      </View>
      <View style={styles.text}>
        <Text
          style={[styles.step, styles.stepQuiet, { color: theme.textMuted }]}
        >
          {label}
        </Text>
        <GoalLine goal={goal} day={null} />
      </View>
    </Pressable>
  );
}

/** A quiet section of the list that opens and folds away from its title. */
function Fold({
  testID,
  title,
  count,
  open,
  onToggle,
  children,
}: {
  testID: string;
  title: string;
  /** Shown after the title. */
  count: number;
  open: boolean;
  onToggle(): void;
  children: ReactNode;
}) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  return (
    <View testID={testID}>
      {/* Only the title glides: on web a moving section would stretch. */}
      <Animated.View
        layout={reducedMotion ? undefined : MOVE}
        style={styles.foldTitleRow}
      >
        <Pressable
          testID={`${testID}-toggle`}
          accessibilityRole="button"
          accessibilityLabel={`${title}, ${count}`}
          aria-expanded={open}
          onPress={onToggle}
          style={({ pressed }) => [
            styles.foldToggle,
            { opacity: pressed ? 0.6 : 1 },
          ]}
        >
          <Text style={[styles.foldTitle, { color: theme.textSecondary }]}>
            {title}
          </Text>
          <Text style={[styles.foldCount, { color: theme.textMuted }]}>
            ({count})
          </Text>
          <Feather
            name={open ? 'chevron-up' : 'chevron-down'}
            size={15}
            color={theme.textSecondary}
          />
        </Pressable>
      </Animated.View>
      {open ? (
        <Animated.View entering={reducedMotion ? undefined : APPEAR}>
          {children}
        </Animated.View>
      ) : null}
    </View>
  );
}

function DoneRow({
  goal,
  now,
  onOpen,
}: {
  goal: Goal;
  now: Date;
  onOpen(goalId: string, origin: RowOrigin | null): void;
}) {
  const theme = useTheme();
  const tint = theme.tints[goal.tint];
  const day = shortDate(new Date(goal.doneAt ?? ''), now, false);
  return (
    <Pressable
      testID={`done-goal-${goal.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${goal.text}, done ${day}`}
      onPress={(event) => onOpen(goal.id, touchOrigin(event))}
      style={({ pressed, hovered }) => [
        styles.row,
        {
          backgroundColor:
            pressed || hovered ? theme.surfaceMuted : 'transparent',
        },
      ]}
    >
      <View
        style={[
          styles.circle,
          { borderColor: tint.fill, backgroundColor: tint.fill },
        ]}
      >
        <Feather name="check" size={15} color={tint.text} />
      </View>
      <View style={styles.text}>
        <Text
          numberOfLines={2}
          style={[
            styles.step,
            styles.stepQuiet,
            { color: theme.textSecondary },
          ]}
        >
          {goal.text}
        </Text>
        <Text style={[styles.day, { color: theme.textMuted }]}>Done {day}</Text>
      </View>
    </Pressable>
  );
}

function GoalLine({ goal, day }: { goal: Goal; day: string | null }) {
  const theme = useTheme();
  return (
    <View style={styles.goalLine}>
      <View
        style={[styles.dot, { backgroundColor: theme.tints[goal.tint].line }]}
      />
      <Text
        numberOfLines={1}
        style={[styles.goal, { color: theme.textSecondary }]}
      >
        {goal.text}
      </Text>
      {day ? (
        <Text style={[styles.day, { color: theme.textMuted }]}>{day}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  title: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '600',
    letterSpacing: -0.3,
  },
  empty: {
    fontSize: 15,
    lineHeight: 21,
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  list: {
    flex: 1,
  },
  listContent: {
    flexGrow: 1,
    paddingHorizontal: 8,
    paddingTop: 4,
  },
  big: {
    marginHorizontal: 12,
    marginBottom: 8,
  },
  free: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    paddingVertical: 40,
  },
  freeText: {
    fontSize: 15,
    lineHeight: 21,
  },
  foldHint: {
    fontSize: 13,
    lineHeight: 18,
    paddingHorizontal: 12,
    marginTop: -8,
    paddingBottom: 4,
  },
  sectionTitle: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 2,
  },
  // Rests at the bottom of a short list, and follows a long one.
  bottom: {
    marginTop: 'auto',
    paddingTop: 12,
  },
  foldTitleRow: {
    alignItems: 'flex-start',
  },
  foldToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 12,
  },
  foldTitle: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  foldCount: {
    fontSize: 13,
    lineHeight: 18,
  },
  rowWrap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  focus: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 14,
  },
  circle: {
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: CIRCLE / 2,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addCircle: {
    borderStyle: 'dashed',
  },
  text: {
    flex: 1,
    gap: 4,
  },
  step: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '500',
  },
  stepQuiet: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '400',
  },
  goalLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
  },
  goal: {
    flexShrink: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  day: {
    flexShrink: 0,
    fontSize: 13,
    lineHeight: 18,
  },
});
