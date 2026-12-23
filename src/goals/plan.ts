import { daysUntil, endOfDay, shortDate } from './deadline-parse';
import {
  finishedSteps,
  type Goal,
  openSteps,
  reopenGoal,
  type Step,
} from './goals';
import { rankByPriority } from './priority';

/** When a step is planned: today (or missed), in the next week, or later. */
export type Bucket = 'today' | 'week' | 'later';

const WEEK_DAYS = 7;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function dueDate(step: Step): Date | null {
  if (!step.due) return null;
  const date = new Date(step.due);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function bucketOf(step: Step, now: Date): Bucket {
  const due = dueDate(step);
  if (!due) return 'later';
  const days = daysUntil(due, now);
  if (days <= 0) return 'today';
  return days < WEEK_DAYS ? 'week' : 'later';
}

/** "Today", "Tomorrow", "Fri", "Jan 9"; "From Fri" once missed; or null. */
export function dueLabel(step: Step, now: Date): string | null {
  const due = dueDate(step);
  if (!due) return null;
  const days = daysUntil(due, now);
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days === -1) return 'From yesterday';
  const day =
    Math.abs(days) < WEEK_DAYS
      ? (WEEKDAYS[due.getDay()] ?? '')
      : shortDate(due, now, false);
  return days < 0 ? `From ${day}` : day;
}

/** Dated steps by day, then undated ones; ties keep the person's order. */
function inPlanOrder(steps: Step[]): Step[] {
  const time = (step: Step) =>
    dueDate(step)?.getTime() ?? Number.POSITIVE_INFINITY;
  return [...steps].sort((a, b) => {
    const [x, y] = [time(a), time(b)];
    return x === y ? 0 : x - y;
  });
}

/** A goal's open steps by when they are planned. */
export function goalPlan(goal: Goal, now: Date): Record<Bucket, Step[]> {
  const plan: Record<Bucket, Step[]> = { today: [], week: [], later: [] };
  for (const step of inPlanOrder(openSteps(goal))) {
    plan[bucketOf(step, now)].push(step);
  }
  return plan;
}

/** The step shown big, and whether the person picked it. */
export interface BigStep {
  step: Step;
  chosen: boolean;
}

/** A goal's big step: the focus step if it is here, else what comes next. */
export function goalBigStep(goal: Goal, now: Date): BigStep | null {
  const { today, week, later } = goalPlan(goal, now);
  const focus = today.find((step) => step.focus);
  if (focus) return { step: focus, chosen: true };
  const next = today[0] ?? week[0] ?? later[0];
  return next ? { step: next, chosen: false } : null;
}

export interface BoardRow {
  goal: Goal;
  /** Null when the goal has no open steps. */
  step: Step | null;
}

export interface TodayBoard {
  /** Today's one step shown big, left out of the lists below. */
  big: { goal: Goal; step: Step; chosen: boolean } | null;
  /** Everything planned for today or missed, by goal priority. */
  today: BoardRow[];
  /** The next step of each goal with nothing planned for today. */
  ifTime: BoardRow[];
}

export function todayBoard(goals: readonly Goal[], now: Date): TodayBoard {
  const today: { goal: Goal; step: Step }[] = [];
  const ifTime: BoardRow[] = [];
  for (const goal of rankByPriority(goals, now)) {
    const plan = goalPlan(goal, now);
    if (plan.today.length > 0) {
      today.push(...plan.today.map((step) => ({ goal, step })));
    } else {
      ifTime.push({ goal, step: plan.week[0] ?? plan.later[0] ?? null });
    }
  }
  const focus = today.find((row) => row.step.focus);
  // Only a step for today is shown big, never one borrowed from another day.
  const next = focus ?? today[0];
  return {
    big: next ? { ...next, chosen: next === focus } : null,
    today: today.filter((row) => row !== next),
    ifTime,
  };
}

function isToday(iso: string | undefined, now: Date): boolean {
  return !!iso && daysUntil(new Date(iso), now) === 0;
}

/** Whether a step or a whole goal was finished today. */
export function finishedToday(goals: readonly Goal[], now: Date): boolean {
  return goals.some(
    (goal) =>
      isToday(goal.doneAt, now) ||
      finishedSteps(goal).some((entry) => isToday(entry.doneAt, now)),
  );
}

/** A goal's steps for one day. */
export interface DayCount {
  done: number;
  total: number;
}

/**
 * A goal's day so far: steps finished today, planned or not, out of those
 * and what is still planned for today or missed.
 */
export function todayCount(goal: Goal, now: Date): DayCount {
  const done = finishedSteps(goal).filter((entry) =>
    isToday(entry.doneAt, now),
  ).length;
  return { done, total: done + goalPlan(goal, now).today.length };
}

/** Share of the day that is done, 0 to 1. A day without steps is at 0. */
export function dayProgress({ done, total }: DayCount): number {
  return total > 0 ? done / total : 0;
}

/** Steps for spare time that belong under one title. */
export interface SpareSection {
  key: 'unplanned' | 'tomorrow' | 'week' | 'next-week' | 'later';
  title: string;
  rows: BoardRow[];
}

function spareKey({ step }: BoardRow, now: Date): SpareSection['key'] {
  if (!step) return 'unplanned';
  const due = dueDate(step);
  if (!due) return 'later';
  const days = daysUntil(due, now);
  if (days <= 1) return 'tomorrow';
  if (days < WEEK_DAYS) return 'week';
  return days < WEEK_DAYS * 2 ? 'next-week' : 'later';
}

/** Rows for spare time by when they are planned, without empty sections. */
export function spareSections(
  rows: readonly BoardRow[],
  now: Date,
): SpareSection[] {
  const sections: SpareSection[] = [
    { key: 'unplanned', title: 'Needs a next step', rows: [] },
    { key: 'tomorrow', title: 'Tomorrow', rows: [] },
    { key: 'week', title: 'This week', rows: [] },
    { key: 'next-week', title: 'Next week', rows: [] },
    { key: 'later', title: 'Later', rows: [] },
  ];
  const time = ({ step }: BoardRow) =>
    (step && dueDate(step)?.getTime()) ?? Number.MAX_VALUE;
  // Sooner first; ties keep the order of the goals.
  for (const row of [...rows].sort((a, b) => time(a) - time(b))) {
    const key = spareKey(row, now);
    sections.find((section) => section.key === key)?.rows.push(row);
  }
  return sections.filter((section) => section.rows.length > 0);
}

/**
 * Makes one step the focus, taking it from any other step in any goal; null
 * clears it. A step planned for another day moves to today, since that is
 * when it will be done.
 */
export function setFocusStep(
  goals: readonly Goal[],
  stepId: string | null,
  now: Date,
): Goal[] {
  return goals.map((goal) => {
    if (!goal.steps?.some((s) => s.focus || s.id === stepId)) return goal;
    return {
      ...goal,
      steps: goal.steps.map((step) => {
        if (step.id === stepId) {
          const due =
            bucketOf(step, now) === 'today'
              ? step.due
              : endOfDay(now).toISOString();
          return { ...step, due, focus: true };
        }
        if (!step.focus) return step;
        const { focus: _focus, ...rest } = step;
        return rest;
      }),
    };
  });
}

/**
 * Takes back marking a goal as done, giving it the focus it had before.
 * `before` is the goal as it was, when that is still known.
 */
export function undoFinishGoal(
  goals: readonly Goal[],
  id: string,
  now: Date,
  before?: Goal,
): Goal[] {
  const back = reopenGoal(goals, id).map((goal) =>
    goal.id === id && before?.pinned ? { ...goal, pinned: true } : goal,
  );
  const focus = before?.steps?.find((step) => step.focus);
  return focus ? setFocusStep(back, focus.id, now) : back;
}
