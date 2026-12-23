import type { Goal } from './goals';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Urgency of a goal whose deadline has passed: above any upcoming one. */
const OVERDUE_URGENCY = 1.2;
/** Urgency of a goal without a deadline: below any dated one. */
const UNDATED_URGENCY = 0.03;
/** Days until urgency halves: a deadline this far away scores 0.5. */
const URGENCY_HALF_DAYS = 7;
/** Points urgency is worth at most (a deadline due now). */
const URGENCY_POINTS = 100;
/**
 * Points recent work is worth at most. Small next to urgency, so it only
 * reorders goals whose deadlines are close together (a few days apart).
 */
const RECENCY_POINTS = 12;
/** Days for the recency bonus to fall to about a third. */
const RECENCY_DAYS = 5;

function time(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const value = new Date(iso).getTime();
  return Number.isNaN(value) ? null : value;
}

function createdTime(goal: Goal): number {
  return time(goal.createdAt) ?? 0;
}

/**
 * When the goal was last worked on: the newest finished step, added step or,
 * failing those, when it was made.
 */
export function lastActivity(goal: Goal): number {
  let latest = createdTime(goal);
  for (const entry of goal.history ?? []) {
    latest = Math.max(latest, time(entry.doneAt) ?? 0);
  }
  for (const step of goal.steps ?? []) {
    latest = Math.max(latest, time(step.createdAt) ?? 0);
  }
  return latest;
}

/** 0 to 1.2: how soon the deadline is. Overdue is highest. */
export function deadlineUrgency(goal: Goal, now: Date): number {
  const deadline = time(goal.deadline);
  if (deadline === null) return UNDATED_URGENCY;
  const daysLeft = (deadline - now.getTime()) / DAY_MS;
  if (daysLeft < 0) return OVERDUE_URGENCY;
  return 1 / (1 + daysLeft / URGENCY_HALF_DAYS);
}

/** 0 to 1: how recently the goal was worked on. */
export function recency(goal: Goal, now: Date): number {
  const days = Math.max(0, (now.getTime() - lastActivity(goal)) / DAY_MS);
  return Math.exp(-days / RECENCY_DAYS);
}

/**
 * How much a goal wants attention now. Deadline urgency leads; recent work
 * lifts a goal among others with similar deadlines. Focus is handled by
 * rankByPriority, not here.
 */
export function priorityScore(goal: Goal, now: Date): number {
  return (
    deadlineUrgency(goal, now) * URGENCY_POINTS +
    recency(goal, now) * RECENCY_POINTS
  );
}

/**
 * Goals from most to least wanting attention: focused goals first, then the
 * rest, each by score, ties to the oldest goal.
 */
export function rankByPriority(goals: readonly Goal[], now: Date): Goal[] {
  const scored = goals.map((goal) => ({
    goal,
    pinned: goal.pinned === true,
    score: priorityScore(goal, now),
    created: createdTime(goal),
  }));
  scored.sort(
    (a, b) =>
      Number(b.pinned) - Number(a.pinned) ||
      b.score - a.score ||
      a.created - b.created,
  );
  return scored.map((entry) => entry.goal);
}

/**
 * Focuses exactly these goals (unfocusing any others), or unfocuses these.
 */
export function setFocus(
  goals: readonly Goal[],
  ids: string | readonly string[],
  on: boolean,
): Goal[] {
  const chosen = new Set(typeof ids === 'string' ? [ids] : ids);
  return goals.map((goal) => {
    const pinned = on
      ? chosen.has(goal.id)
      : goal.pinned === true && !chosen.has(goal.id);
    if (pinned === (goal.pinned === true)) return goal;
    const next = { ...goal };
    if (pinned) next.pinned = true;
    else delete next.pinned;
    return next;
  });
}

/**
 * Goals whose deadline has passed and has not been marked as missed yet, in
 * the order they were missed.
 */
export function newlyMissed(goals: readonly Goal[], now: Date): Goal[] {
  return goals
    .filter((goal) => {
      const deadline = time(goal.deadline);
      return (
        deadline !== null &&
        deadline < now.getTime() &&
        goal.missedDeadline !== goal.deadline
      );
    })
    .sort((a, b) => (time(a.deadline) ?? 0) - (time(b.deadline) ?? 0));
}

/** Records that each goal's current deadline was missed, so it shows once. */
export function markMissed(goals: readonly Goal[], ids: string[]): Goal[] {
  return goals.map((goal) =>
    ids.includes(goal.id) && goal.deadline !== null
      ? { ...goal, missedDeadline: goal.deadline }
      : goal,
  );
}
