import type { Resource } from './resources';

export type TintName = 'purple' | 'teal' | 'coral' | 'pink' | 'blue' | 'amber';

export const TINT_ORDER: readonly TintName[] = [
  'purple',
  'teal',
  'coral',
  'pink',
  'blue',
  'amber',
];

export type DeadlinePreset = 'none' | '1w' | '1m' | '3m';

/** A heading that groups steps, like a chapter. */
export interface Milestone {
  id: string;
  title: string;
  /** Lower comes first. */
  order: number;
}

/** Something small to do next, kept in priority order. */
export interface Step {
  id: string;
  text: string;
  createdAt: string;
  /** Lower comes first, within its milestone. */
  order: number;
  /** Missing for a step that sits outside any milestone. */
  milestoneId?: string;
  resources?: Resource[];
  /** The day to do it, ISO (end of that day). Missing means later. */
  due?: string;
  /** The one step to do next, across every goal. */
  focus?: boolean;
}

/** A finished step, with an optional note on how it went. */
export interface HistoryEntry {
  id: string;
  text: string;
  note?: string;
  doneAt: string;
  /** The open step this came from, if any. */
  stepId?: string;
  /** When the step was added, if it came from one. */
  addedAt?: string;
  /** The milestone it belonged to, kept by name too in case it goes. */
  milestoneId?: string;
  milestoneTitle?: string;
  resources?: Resource[];
  /** A note carried over from the first spike, not a finished step. */
  kind?: 'update';
}

export interface Goal {
  id: string;
  text: string;
  createdAt: string;
  /** The deadline (the latest day that still counts), ISO. */
  deadline: string | null;
  /** For a range like "2-3 weeks", the day to aim for, ISO. */
  deadlineEarliest?: string;
  tint: TintName;
  /** Why this goal matters to the person, in their words. */
  why?: string;
  milestones?: Milestone[];
  /** Open steps. Missing on goals saved before details existed. */
  steps?: Step[];
  /** Finished steps, in any order. */
  history?: HistoryEntry[];
  notes?: string;
  /** Plan chips the person tapped away, by chip key. */
  hiddenChips?: string[];
  /** Focused: always first in priority, at the center of the field. */
  pinned?: boolean;
  /** The deadline that passed and was already shown as missed, ISO. */
  missedDeadline?: string;
  /** When the person marked the goal as done, ISO. Missing while it is open. */
  doneAt?: string;
}

/** The editable details of a goal. */
export type GoalDetails = Partial<
  Pick<
    Goal,
    | 'deadline'
    | 'deadlineEarliest'
    | 'why'
    | 'milestones'
    | 'steps'
    | 'history'
    | 'notes'
    | 'hiddenChips'
  >
>;

export function updateGoal(
  goals: readonly Goal[],
  id: string,
  patch: GoalDetails,
): Goal[] {
  return goals.map((goal) => {
    if (goal.id !== id) return goal;
    const next: Goal = { ...goal, ...patch };
    // Clearing an optional field removes it instead of saving undefined.
    for (const key of Object.keys(patch) as (keyof GoalDetails)[]) {
      if (patch[key] === undefined) delete next[key];
    }
    return next;
  });
}

/** Goals still being worked on. */
export function openGoals(goals: readonly Goal[]): Goal[] {
  return goals.filter((goal) => !goal.doneAt);
}

/** Goals marked as done, newest first. */
export function doneGoals(goals: readonly Goal[]): Goal[] {
  return goals
    .filter((goal) => goal.doneAt)
    .sort((a, b) => Date.parse(b.doneAt ?? '') - Date.parse(a.doneAt ?? ''));
}

/**
 * Marks a goal as done. Its steps, history and notes stay, but it lets go of
 * the focus, so opening it again later never makes a second focus step.
 */
export function finishGoal(
  goals: readonly Goal[],
  id: string,
  now: Date,
): Goal[] {
  return goals.map((goal) => {
    if (goal.id !== id) return goal;
    const { pinned: _pinned, ...next } = goal;
    if (next.steps) {
      next.steps = next.steps.map(({ focus: _focus, ...step }) => step);
    }
    return { ...next, doneAt: now.toISOString() };
  });
}

/** Opens a done goal again. */
export function reopenGoal(goals: readonly Goal[], id: string): Goal[] {
  return goals.map((goal) => {
    if (goal.id !== id) return goal;
    const { doneAt: _doneAt, ...next } = goal;
    return next;
  });
}

/** Open steps in priority order. */
export function openSteps(goal: Goal): Step[] {
  return [...(goal.steps ?? [])].sort((a, b) => a.order - b.order);
}

/** History entries that are real finished steps (not carried-over notes). */
export function finishedSteps(goal: Goal): HistoryEntry[] {
  return (goal.history ?? []).filter((entry) => entry.kind !== 'update');
}

/** Share of steps finished, 0 to 1, or null while there are no steps. */
export function goalProgress(goal: Goal): number | null {
  const done = finishedSteps(goal).length;
  const total = done + (goal.steps?.length ?? 0);
  return total === 0 ? null : done / total;
}

export const MAX_GOAL_LENGTH = 30;

const DAY_MS = 24 * 60 * 60 * 1000;
const NO_DEADLINE_DIAMETER = 84;
const MAX_DIAMETER = 128;
const MIN_DIAMETER = 80;
const FAR_DEADLINE_DAYS = 90;

/** Deadline as epoch ms, or null when missing or not a valid date string. */
function deadlineTime(goal: Goal): number | null {
  if (goal.deadline === null) return null;
  const time = new Date(goal.deadline).getTime();
  return Number.isNaN(time) ? null : time;
}

function createdTime(goal: Goal): number {
  const time = new Date(goal.createdAt).getTime();
  return Number.isNaN(time) ? 0 : time;
}

export function isOverdue(goal: Goal, now: Date): boolean {
  const time = deadlineTime(goal);
  return time !== null && time < now.getTime();
}

export function rankGoals(goals: readonly Goal[], now: Date): Goal[] {
  const overdue: Goal[] = [];
  const upcoming: Goal[] = [];
  const undated: Goal[] = [];
  for (const goal of goals) {
    if (deadlineTime(goal) === null) undated.push(goal);
    else if (isOverdue(goal, now)) overdue.push(goal);
    else upcoming.push(goal);
  }
  const byDeadline = (a: Goal, b: Goal) =>
    (deadlineTime(a) ?? 0) - (deadlineTime(b) ?? 0);
  overdue.sort(byDeadline);
  upcoming.sort(byDeadline);
  undated.sort((a, b) => createdTime(b) - createdTime(a));
  return [...overdue, ...upcoming, ...undated];
}

export function validateGoalText(
  raw: string,
): { ok: true; text: string } | { ok: false; reason: 'empty' | 'too-long' } {
  const text = raw.trim().replace(/\s+/g, ' ');
  if (text.length === 0) return { ok: false, reason: 'empty' };
  if (text.length > MAX_GOAL_LENGTH) return { ok: false, reason: 'too-long' };
  return { ok: true, text };
}

/** The message shown under a goal field when its text is rejected. */
export function goalTextError(reason: 'empty' | 'too-long'): string {
  return reason === 'empty'
    ? 'Type a goal first'
    : `Keep it to ${MAX_GOAL_LENGTH} characters or fewer`;
}

function addMonthsClamped(date: Date, months: number): Date {
  const result = new Date(date.getTime());
  const day = result.getDate();
  result.setDate(1);
  result.setMonth(result.getMonth() + months);
  const lastDay = new Date(
    result.getFullYear(),
    result.getMonth() + 1,
    0,
  ).getDate();
  result.setDate(Math.min(day, lastDay));
  return result;
}

export function deadlineFromPreset(
  preset: DeadlinePreset,
  now: Date,
): Date | null {
  switch (preset) {
    case 'none':
      return null;
    case '1w': {
      const result = new Date(now.getTime());
      result.setDate(result.getDate() + 7);
      return result;
    }
    case '1m':
      return addMonthsClamped(now, 1);
    case '3m':
      return addMonthsClamped(now, 3);
  }
}

/** A goal's deadline as saved: plain strings, so it can cross threads. */
export interface GoalWhen {
  /** The deadline (the latest day that still counts), ISO. */
  deadline: string | null;
  /** For a range like "2-3 weeks", the day to aim for, ISO. */
  deadlineEarliest?: string;
}

export const NO_DEADLINE: GoalWhen = { deadline: null };

export function createGoal(
  text: string,
  when: GoalWhen,
  existing: readonly Goal[],
  now: Date,
  id: string,
): Goal {
  const goal: Goal = {
    id,
    text,
    createdAt: now.toISOString(),
    deadline: when.deadline,
    tint: TINT_ORDER[existing.length % TINT_ORDER.length] ?? 'purple',
  };
  if (when.deadline !== null && when.deadlineEarliest) {
    goal.deadlineEarliest = when.deadlineEarliest;
  }
  return goal;
}

export function renameGoal(
  goals: readonly Goal[],
  id: string,
  text: string,
): Goal[] {
  return goals.map((goal) => (goal.id === id ? { ...goal, text } : goal));
}

export function deleteGoal(goals: readonly Goal[], id: string): Goal[] {
  return goals.filter((goal) => goal.id !== id);
}

export function matchesQuery(goal: Goal, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const text = goal.text.toLowerCase();
  return words.every((word) => text.includes(word));
}

export function bubbleDiameter(goal: Goal, now: Date): number {
  const time = deadlineTime(goal);
  if (time === null) return NO_DEADLINE_DIAMETER;
  const daysLeft = (time - now.getTime()) / DAY_MS;
  if (daysLeft <= 0) return MAX_DIAMETER;
  const progress = Math.min(daysLeft, FAR_DEADLINE_DAYS) / FAR_DEADLINE_DAYS;
  return Math.round(MAX_DIAMETER - (MAX_DIAMETER - MIN_DIAMETER) * progress);
}

export function newGoalId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}
