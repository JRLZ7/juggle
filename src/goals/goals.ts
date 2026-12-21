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

export interface Goal {
  id: string;
  text: string;
  createdAt: string;
  deadline: string | null;
  tint: TintName;
  /** Share done, 0 to 1. Missing on goals saved before details existed. */
  progress?: number;
  /** The one small thing to do next. */
  nextStep?: string;
  /** When and where the next step happens. */
  when?: string;
  /** One thing that might get in the way. */
  obstacle?: string;
  /** The latest note, so picking the goal back up is easy. */
  lastUpdate?: { text: string; at: string };
}

/** The editable details of a goal. */
export type GoalDetails = Pick<
  Goal,
  'progress' | 'nextStep' | 'when' | 'obstacle' | 'lastUpdate'
>;

export function updateGoal(
  goals: readonly Goal[],
  id: string,
  patch: GoalDetails,
): Goal[] {
  return goals.map((goal) => (goal.id === id ? { ...goal, ...patch } : goal));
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

export function createGoal(
  text: string,
  preset: DeadlinePreset,
  existing: readonly Goal[],
  now: Date,
  id: string,
): Goal {
  const deadline = deadlineFromPreset(preset, now);
  return {
    id,
    text,
    createdAt: now.toISOString(),
    deadline: deadline === null ? null : deadline.toISOString(),
    tint: TINT_ORDER[existing.length % TINT_ORDER.length] ?? 'purple',
  };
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
