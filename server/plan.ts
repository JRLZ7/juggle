import { edits, stepGroups } from '@/components/details/model';
import {
  createGoal,
  finishedSteps,
  finishGoal,
  type Goal,
  type HistoryEntry,
  newGoalId,
  openSteps,
  type Step,
} from '@/goals/goals';

import { dayIn, endOfDayIn, noonIn } from './days';

/** How many finished steps an AI gets with a goal: the newest ones. */
const HISTORY = 50;

export interface NewStep {
  text: string;
  /** "2027-01-14" */
  day?: string;
}

export interface NewPlan {
  /** Steps outside any milestone. */
  steps?: NewStep[];
  milestones?: { title: string; steps?: NewStep[] }[];
}

const stepView = (step: Step, zone: string) => ({
  id: step.id,
  text: step.text,
  day: dayIn(step.due, zone),
  ...(step.focus && { focus: true }),
});

/** A goal in short, to choose from a list. */
export function goalSummary(goal: Goal, zone: string) {
  const steps = openSteps(goal);
  return {
    id: goal.id,
    name: goal.text,
    deadline: dayIn(goal.deadline, zone),
    ...(goal.why && { why: goal.why }),
    ...(goal.pinned && { focused: true }),
    ...(goal.doneAt && { done_on: dayIn(goal.doneAt, zone) }),
    open_steps: steps.length,
    finished_steps: finishedSteps(goal).length,
    next_step: steps[0]?.text ?? null,
  };
}

/** Everything about a goal, its newest progress first. */
export function goalView(goal: Goal, zone: string) {
  const groups = stepGroups(goal);
  const history = [...(goal.history ?? [])].sort(
    (a, b) => Date.parse(b.doneAt) - Date.parse(a.doneAt),
  );
  return {
    ...goalSummary(goal, zone),
    created_on: dayIn(goal.createdAt, zone),
    ...(goal.deadlineEarliest && {
      aim_for: dayIn(goal.deadlineEarliest, zone),
    }),
    notes: goal.notes ?? '',
    steps: groups
      .filter((group) => group.milestone === null)
      .flatMap((group) => group.steps.map((step) => stepView(step, zone))),
    milestones: groups.flatMap(({ milestone, steps, done }) =>
      milestone
        ? {
            title: milestone.title,
            finished_steps: done,
            steps: steps.map((step) => stepView(step, zone)),
          }
        : [],
    ),
    history: history.slice(0, HISTORY).map((entry) => ({
      text: entry.text,
      day: dayIn(entry.doneAt, zone),
      ...(entry.note && { note: entry.note }),
    })),
  };
}

/** A goal's open steps, and what was finished lately. */
export function recentView(goal: Goal, zone: string, since: Date) {
  const { notes: _notes, history, ...view } = goalView(goal, zone);
  const first = dayIn(since.toISOString(), zone) ?? '';
  return {
    ...view,
    history: history.filter(({ day }) => (day ?? '') >= first),
  };
}

const alike = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

/** Adds steps, under milestones that are there already or new. */
export function addPlan(goal: Goal, plan: NewPlan, zone: string): Goal {
  let next = goal;
  const apply = (patch: Partial<Goal>) => {
    next = { ...next, ...patch };
  };
  const addSteps = (steps: readonly NewStep[] = [], milestoneId?: string) => {
    for (const { text, day } of steps) {
      const due = day ? endOfDayIn(day, zone) : null;
      apply(edits.addStep(next, text, milestoneId, due));
    }
  };
  addSteps(plan.steps);
  for (const { title, steps } of plan.milestones ?? []) {
    const known = next.milestones?.find((m) => alike(m.title, title));
    const id = known?.id ?? newGoalId();
    if (!known) apply(edits.addMilestone(next, title, id));
    addSteps(steps, id);
  }
  return next;
}

export function newGoal(
  input: NewPlan & {
    name: string;
    deadline?: string;
    why?: string;
    notes?: string;
  },
  existing: readonly Goal[],
  zone: string,
): Goal {
  const deadline = input.deadline ? endOfDayIn(input.deadline, zone) : null;
  const goal = createGoal(
    input.name,
    { deadline },
    existing,
    new Date(),
    newGoalId(),
  );
  if (input.why) goal.why = input.why;
  if (input.notes) goal.notes = input.notes;
  return addPlan(goal, input, zone);
}

/** Adds under what is there, which stays exactly as it was. */
export function addNote(goal: Goal, note: string): Goal {
  const notes = goal.notes ?? '';
  const gap = notes === '' || notes.endsWith('\n') ? '' : '\n';
  return { ...goal, notes: `${notes}${gap}${note}` };
}

/** Changes what is given; a null deadline takes it off. */
export function changeGoal(
  goal: Goal,
  change: { name?: string; why?: string; deadline?: string | null },
  zone: string,
): Goal {
  const next = { ...goal };
  if (change.name !== undefined) next.text = change.name;
  if (change.why !== undefined) next.why = change.why;
  if (change.deadline !== undefined) {
    next.deadline = change.deadline ? endOfDayIn(change.deadline, zone) : null;
    // The day to aim for belonged to the old deadline.
    delete next.deadlineEarliest;
  }
  return next;
}

function openStep(goal: Goal, id: string): Step {
  const step = goal.steps?.find((entry) => entry.id === id);
  if (!step) {
    throw new Error('That step is not in the plan (it may be finished).');
  }
  return step;
}

export function finishStep(goal: Goal, id: string, note?: string): Goal {
  const step = openStep(goal, id);
  const entryId = newGoalId();
  const { steps, history } = edits.finishStep(goal, step, entryId);
  return {
    ...goal,
    steps,
    history: history?.map((entry) =>
      note && entry.id === entryId
        ? { ...entry, note: entry.note ? `${entry.note}\n${note}` : note }
        : entry,
    ),
  };
}

/** Plans a step for a day, or for later with null. */
export function moveStep(
  goal: Goal,
  id: string,
  day: string | null,
  zone: string,
): Goal {
  openStep(goal, id);
  const today = dayIn(new Date().toISOString(), zone);
  return {
    ...goal,
    steps: goal.steps?.map((step) => {
      if (step.id !== id) return step;
      const { due: _due, focus, ...rest } = step;
      if (!day) return rest;
      const next: Step = { ...rest, due: endOfDayIn(day, zone) };
      // Only a step for today can be the focus.
      if (focus && today && day <= today) next.focus = true;
      return next;
    }),
  };
}

/** Notes something the person already did that was not in the plan. */
export function logProgress(
  goal: Goal,
  { text, day, note }: { text: string; day?: string; note?: string },
  zone: string,
): Goal {
  const now = new Date().toISOString();
  const today = dayIn(now, zone);
  if (day && today && day > today) {
    throw new Error('That day has not come yet. Add a step for it instead.');
  }
  const entry: HistoryEntry = {
    id: newGoalId(),
    text,
    doneAt: !day || day === today ? now : noonIn(day, zone),
    ...(note && { note }),
  };
  return { ...goal, history: [...(goal.history ?? []), entry] };
}

export function markDone(goal: Goal): Goal {
  return finishGoal([goal], goal.id, new Date())[0] ?? goal;
}
