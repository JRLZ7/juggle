import { bucketOf } from './due';
import { type Goal, openSteps } from './goals';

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

/** Whether a step is still waiting for today, planned or missed earlier. */
function waitsToday(goal: Goal, now: Date): boolean {
  return openSteps(goal).some((step) => bucketOf(step, now) === 'today');
}

/**
 * Goals from the center outward: focused ones, then those with steps left
 * for today, then the rest. Within each, the soonest deadline leads (passed
 * ones first, none last), then the latest work, then the oldest goal.
 */
export function rankByPriority(goals: readonly Goal[], now: Date): Goal[] {
  const ranked = goals.map((goal) => ({
    goal,
    group: goal.pinned ? 0 : waitsToday(goal, now) ? 1 : 2,
    deadline: time(goal.deadline) ?? Number.MAX_VALUE,
    active: lastActivity(goal),
    created: createdTime(goal),
  }));
  ranked.sort(
    (a, b) =>
      a.group - b.group ||
      a.deadline - b.deadline ||
      b.active - a.active ||
      a.created - b.created,
  );
  return ranked.map((entry) => entry.goal);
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
