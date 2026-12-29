import { type Goal, openSteps } from './goals';

/** A goal just before and just after someone else changed it. */
export interface Change {
  /** Null when the change added the goal. */
  before: Goal | null;
  /** Null when the change deleted the goal. */
  after: Goal | null;
}

type Fields = Record<string, unknown>;

/** Whether two saved values are the same, whatever the order of their keys. */
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((key) => same((a as Fields)[key], (b as Fields)[key]));
}

/** Puts back each field that still is as the change left it. */
function takeBack<T extends object>(now: T, before: T, after: T): T {
  const next = { ...now } as Fields;
  const was = before as Fields;
  const became = after as Fields;
  for (const key of new Set([...Object.keys(was), ...Object.keys(became)])) {
    if (same(was[key], became[key]) || !same(next[key], became[key])) continue;
    if (was[key] === undefined) delete next[key];
    else next[key] = was[key];
  }
  return next as T;
}

/** The same for a list, item by item. */
function takeBackItems<T extends { id: string }>(
  now: readonly T[] = [],
  before: readonly T[] = [],
  after: readonly T[] = [],
): T[] {
  const byId = (list: readonly T[]) =>
    new Map(list.map((item) => [item.id, item]));
  const [here, old, changed] = [byId(now), byId(before), byId(after)];
  const kept = now.flatMap((item) => {
    const was = old.get(item.id);
    const became = changed.get(item.id);
    if (was && became) return [takeBack(item, was, became)];
    // Added by the change and untouched since, so it goes.
    return became && same(item, became) ? [] : [item];
  });
  const gone = before.filter(({ id }) => !changed.has(id) && !here.has(id));
  return [...kept, ...gone];
}

/** Takes out the lines the change added, also from above newer ones. */
function takeBackNotes(now = '', before = '', after = ''): string {
  return now.startsWith(after) && after.startsWith(before)
    ? before + now.slice(after.length)
    : now;
}

/** The goal without the change, and with everything done to it since. */
function withoutChange(now: Goal, before: Goal, after: Goal): Goal {
  const next = takeBack(now, before, after);
  const history = takeBackItems(now.history, before.history, after.history);
  // A step whose finish was edited since stays finished.
  const finished = new Set(history.map((entry) => entry.stepId));
  const steps = takeBackItems(now.steps, before.steps, after.steps).filter(
    (step) => !finished.has(step.id),
  );
  const milestones = takeBackItems(
    now.milestones,
    before.milestones,
    after.milestones,
  );
  // One the change added stays while a step that stays is in it.
  for (const milestone of now.milestones ?? []) {
    if (milestones.some(({ id }) => id === milestone.id)) continue;
    if (steps.some((step) => step.milestoneId === milestone.id)) {
      milestones.push(milestone);
    }
  }
  const notes = takeBackNotes(now.notes, before.notes, after.notes);
  // The day to aim for belongs to its deadline.
  if (next.deadline !== before.deadline) {
    if (now.deadlineEarliest) next.deadlineEarliest = now.deadlineEarliest;
    else delete next.deadlineEarliest;
  }
  const details = { history, steps, milestones, notes };
  for (const [key, value] of Object.entries(details)) {
    if (value.length > 0) Object.assign(next, { [key]: value });
    else delete next[key as keyof typeof details];
  }
  return next;
}

/** Whether a change can be taken back without losing the person's own work. */
export function canUndo(goals: readonly Goal[], { before, after }: Change) {
  if (!after) return true;
  const now = goals.find((goal) => goal.id === after.id);
  // Taking back a goal the change added deletes it.
  return now !== undefined && (before !== null || same(now, after));
}

/** There is one focus step, so one picked in another goal since keeps it. */
function withOneFocus(goal: Goal, goals: readonly Goal[]): Goal {
  const taken = goals.some(
    ({ id, steps }) => id !== goal.id && steps?.some((step) => step.focus),
  );
  if (!taken || !goal.steps) return goal;
  return {
    ...goal,
    steps: goal.steps.map(({ focus: _focus, ...step }) => step),
  };
}

/** Takes a change back. What the person did since stays. */
export function undoChange(goals: readonly Goal[], change: Change): Goal[] {
  const { before, after } = change;
  if (!canUndo(goals, change)) return [...goals];
  if (!after) {
    const back = before && !goals.some((goal) => goal.id === before.id);
    return back ? [...goals, withOneFocus(before, goals)] : [...goals];
  }
  if (!before) return goals.filter((goal) => goal.id !== after.id);
  return goals.map((goal) =>
    goal.id === after.id
      ? withOneFocus(withoutChange(goal, before, after), goals)
      : goal,
  );
}

const count = (many: number, one: string) =>
  many === 1 ? `1 ${one}` : `${many} ${one}s`;

/** What a change did, in a few words: "Added 2 steps, new deadline". */
export function changeWords({ before, after }: Change): string {
  if (!after) return 'Deleted';
  const steps = openSteps(after);
  if (!before) {
    return steps.length > 0
      ? `Added with ${count(steps.length, 'step')}`
      : 'Added';
  }
  const old = new Map(before.steps?.map((step) => [step.id, step]));
  const oldHistory = new Set(before.history?.map((entry) => entry.id));
  const done = (after.history ?? []).filter(({ id }) => !oldHistory.has(id));
  const added = steps.filter(({ id }) => !old.has(id)).length;
  const finished = done.filter((entry) => entry.stepId).length;
  const logged = done.length - finished;
  const moved = steps.filter((step) => {
    const was = old.get(step.id);
    return was && was.due !== step.due;
  }).length;
  const oldMilestones = new Set(before.milestones?.map(({ id }) => id));
  const milestones = (after.milestones ?? []).filter(
    ({ id }) => !oldMilestones.has(id),
  ).length;
  const words = [
    after.doneAt && !before.doneAt && 'marked as done',
    after.text !== before.text && `renamed from "${before.text}"`,
    after.deadline !== before.deadline &&
      (after.deadline ? 'new deadline' : 'took off the deadline'),
    after.why !== before.why && 'new why',
    milestones > 0 && `added ${count(milestones, 'milestone')}`,
    added > 0 && `added ${count(added, 'step')}`,
    finished > 0 && `finished ${count(finished, 'step')}`,
    moved > 0 && `moved ${count(moved, 'step')}`,
    logged > 0 && 'logged progress',
    after.notes !== before.notes && 'added a note',
  ]
    .filter(Boolean)
    .join(', ');
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : 'Edited';
}
