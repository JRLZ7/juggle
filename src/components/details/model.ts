import { daysUntil, shortDate } from '@/goals/deadline-parse';
import { bucketOf, dueLabel } from '@/goals/due';
import {
  finishedSteps,
  type Goal,
  type GoalDetails,
  type HistoryEntry,
  isOverdue,
  type Milestone,
  newGoalId,
  openSteps,
  type Step,
} from '@/goals/goals';
import type { Resource } from '@/goals/resources';

const DAY_MS = 24 * 60 * 60 * 1000;
const QUIET_DAYS = 7;

/** "Due Jan 14", "Due Jan 14, aim for Jan 7", "Was due Jan 14". */
export function deadlineWords(goal: Goal, now: Date): string {
  if (goal.deadline === null) return 'No deadline';
  const date = new Date(goal.deadline);
  if (Number.isNaN(date.getTime())) return 'No deadline';
  const day = shortDate(date, now, false);
  if (isOverdue(goal, now)) return `Was due ${day}`;
  const earliest = goal.deadlineEarliest
    ? new Date(goal.deadlineEarliest)
    : null;
  if (earliest && !Number.isNaN(earliest.getTime()) && earliest > now) {
    return `Due ${day}, aim for ${shortDate(earliest, now, false)}`;
  }
  return `Due ${day}`;
}

/**
 * Share of the goal's days that have passed, 0 (the day it was made) to 1
 * (its deadline day), or null without a deadline. Moves once a day.
 */
export function timeElapsed(goal: Goal, now: Date): number | null {
  if (goal.deadline === null) return null;
  const start = new Date(goal.createdAt);
  const end = new Date(goal.deadline);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
  if (isOverdue(goal, now)) return 1;
  const total = daysUntil(end, start);
  if (total <= 0) return daysUntil(end, now) <= 0 ? 1 : 0;
  return Math.min(1, Math.max(0, daysUntil(now, start) / total));
}

/** "12 days left", "Due today", "3 days over", or null without a deadline. */
export function daysLeftWords(goal: Goal, now: Date): string | null {
  if (goal.deadline === null) return null;
  const end = new Date(goal.deadline);
  if (Number.isNaN(end.getTime())) return null;
  const left = daysUntil(end, now);
  const days = (count: number) => (count === 1 ? '1 day' : `${count} days`);
  if (isOverdue(goal, now)) {
    return left < 0 ? `${days(-left)} over` : 'Just passed';
  }
  return left <= 0 ? 'Due today' : `${days(left)} left`;
}

/** Finished steps, oldest first; ones without a readable date are left out. */
export function historyEntries(goal: Goal): HistoryEntry[] {
  return historyDays(goal).flatMap((day) => day.entries);
}

/** The notes prompt that fits where the goal is right now. */
export function notesPlaceholder(goal: Goal, now: Date): string {
  if (isOverdue(goal, now)) return 'What got in the way? A sentence is plenty.';
  if (isQuiet(goal, now)) return 'What would make the next step easier?';
  return "When will you start? Try: on Saturday morning, I'll...";
}

/** No step finished for a week or more (counting from the goal's start). */
export function isQuiet(goal: Goal, now: Date): boolean {
  const times = finishedSteps(goal)
    .map((entry) => new Date(entry.doneAt).getTime())
    .filter((time) => !Number.isNaN(time));
  const created = new Date(goal.createdAt).getTime();
  const last = times.length > 0 ? Math.max(...times) : created;
  if (Number.isNaN(last)) return false;
  return now.getTime() - last >= QUIET_DAYS * DAY_MS;
}

/** The goal's why, when it is set and the goal has stalled or slipped. */
export function whyReminder(goal: Goal, now: Date): string | null {
  const why = goal.why?.trim();
  if (!why) return null;
  return isOverdue(goal, now) || isQuiet(goal, now) ? why : null;
}

export function milestonesInOrder(goal: Goal): Milestone[] {
  return [...(goal.milestones ?? [])].sort((a, b) => a.order - b.order);
}

/** Steps under one milestone heading, or the ungrouped ones (milestone null). */
export interface StepGroup {
  milestone: Milestone | null;
  steps: Step[];
  /** Finished steps that belonged to it. */
  done: number;
  /** Finished plus open. */
  total: number;
}

/**
 * Steps grouped under their milestones: the ungrouped ones first (when there
 * are any, or always with `withUngrouped`), then each milestone in order.
 * A step whose milestone is gone counts as ungrouped.
 */
export function stepGroups(
  goal: Goal,
  { withUngrouped = false }: { withUngrouped?: boolean } = {},
): StepGroup[] {
  const milestones = milestonesInOrder(goal);
  const known = new Set(milestones.map((m) => m.id));
  const steps = openSteps(goal);
  const finished = finishedSteps(goal);
  const loose = steps.filter(
    (s) => !s.milestoneId || !known.has(s.milestoneId),
  );
  const groups: StepGroup[] = [];
  if (loose.length > 0 || withUngrouped) {
    groups.push({
      milestone: null,
      steps: loose,
      done: 0,
      total: loose.length,
    });
  }
  for (const milestone of milestones) {
    const own = steps.filter((s) => s.milestoneId === milestone.id);
    const done = finished.filter((e) => e.milestoneId === milestone.id).length;
    groups.push({ milestone, steps: own, done, total: done + own.length });
  }
  return groups;
}

/**
 * Which milestone the goal is on: the first one not yet complete (complete
 * means it has steps and all are finished). `current` is null once every
 * milestone is complete; the whole thing is null without milestones.
 */
export function milestoneStatus(
  goal: Goal,
): { current: number | null; total: number } | null {
  const groups = stepGroups(goal).filter((g) => g.milestone !== null);
  if (groups.length === 0) return null;
  const index = groups.findIndex((g) => g.total === 0 || g.steps.length > 0);
  return { current: index < 0 ? null : index + 1, total: groups.length };
}

export function milestoneStatusWords(status: {
  current: number | null;
  total: number;
}): string {
  if (status.current !== null) {
    return `Milestone ${status.current} of ${status.total}`;
  }
  return status.total === 1 ? 'Milestone done' : 'All milestones done';
}

/** Where a step sits in a milestone layout: by milestone, in order. */
export interface LayoutGroup {
  milestoneId: string | null;
  stepIds: string[];
}

/** Local calendar day key, e.g. "2026-12-21". */
export function dayKey(date: Date): string {
  const m = `${date.getMonth() + 1}`.padStart(2, '0');
  const d = `${date.getDate()}`.padStart(2, '0');
  return `${date.getFullYear()}-${m}-${d}`;
}

export function dayFromKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1, 12, 0, 0, 0);
}

/** "Today", "Yesterday", "Dec 18". */
export function dayLabel(key: string, now: Date): string {
  if (key === dayKey(now)) return 'Today';
  const yesterday = new Date(now.getTime());
  yesterday.setDate(yesterday.getDate() - 1);
  if (key === dayKey(yesterday)) return 'Yesterday';
  return shortDate(dayFromKey(key), now, false);
}

export interface HistoryDay {
  key: string;
  entries: HistoryEntry[];
}

/** Days with something finished, oldest first. */
export function historyDays(goal: Goal): HistoryDay[] {
  const byDay = new Map<string, HistoryEntry[]>();
  const sorted = [...(goal.history ?? [])].sort(
    (a, b) => new Date(a.doneAt).getTime() - new Date(b.doneAt).getTime(),
  );
  for (const entry of sorted) {
    const date = new Date(entry.doneAt);
    if (Number.isNaN(date.getTime())) continue;
    const key = dayKey(date);
    byDay.set(key, [...(byDay.get(key) ?? []), entry]);
  }
  return [...byDay.entries()].map(([key, entries]) => ({ key, entries }));
}

/** Every day from the goal's start (or its earliest entry) to today, newest first. */
export function allDays(goal: Goal, now: Date): HistoryDay[] {
  const filled = new Map(historyDays(goal).map((day) => [day.key, day]));
  const starts = [new Date(goal.createdAt).getTime()];
  for (const entry of goal.history ?? []) {
    starts.push(new Date(entry.doneAt).getTime());
  }
  const first = new Date(
    Math.min(...starts.filter((t) => !Number.isNaN(t)), now.getTime()),
  );
  first.setHours(12, 0, 0, 0);
  const days: HistoryDay[] = [];
  const cursor = new Date(now.getTime());
  cursor.setHours(12, 0, 0, 0);
  while (cursor.getTime() >= first.getTime() - DAY_MS / 2) {
    const key = dayKey(cursor);
    days.push(filled.get(key) ?? { key, entries: [] });
    cursor.setDate(cursor.getDate() - 1);
  }
  return days;
}

/** Patches for the goal's steps and history, built from its latest state. */
/** The short name of a day: "Today", "Fri", "Jan 9". */
export function dayWord(due: string, now: Date): string {
  return (
    dueLabel({ id: '', text: '', createdAt: '', order: 0, due }, now) ?? ''
  );
}

export const edits = {
  addStep(
    goal: Goal,
    text: string,
    milestoneId?: string | null,
    due?: string | null,
  ): GoalDetails {
    const steps = goal.steps ?? [];
    const order = steps.reduce((max, s) => Math.max(max, s.order), -1) + 1;
    const step: Step = {
      id: newGoalId(),
      text,
      createdAt: new Date().toISOString(),
      order,
    };
    if (milestoneId) step.milestoneId = milestoneId;
    if (due) step.due = due;
    return { steps: [...steps, step] };
  },
  /** Plans a step for a day (ISO), or for later with null. */
  setDue(goal: Goal, id: string, due: string | null): GoalDetails {
    return {
      steps: (goal.steps ?? []).map((s) => {
        if (s.id !== id) return s;
        const { due: _due, ...rest } = s;
        const next: Step = due ? { ...rest, due } : rest;
        // Only a step for today can be the focus.
        if (bucketOf(next, new Date()) !== 'today') delete next.focus;
        return next;
      }),
    };
  },
  editStep(goal: Goal, id: string, text: string): GoalDetails {
    return {
      steps: (goal.steps ?? []).map((s) => (s.id === id ? { ...s, text } : s)),
    };
  },
  removeStep(goal: Goal, id: string): GoalDetails {
    return { steps: (goal.steps ?? []).filter((s) => s.id !== id) };
  },
  restoreStep(goal: Goal, step: Step): GoalDetails {
    return { steps: [...(goal.steps ?? []), step] };
  },
  /**
   * Puts milestones and steps in the order of a layout: milestones in the
   * order their groups appear, each step under its group's milestone.
   */
  arrange(goal: Goal, layout: readonly LayoutGroup[]): GoalDetails {
    const byId = new Map((goal.steps ?? []).map((s) => [s.id, s]));
    const placed = new Set<string>();
    const steps: Step[] = [];
    for (const group of layout) {
      for (const id of group.stepIds) {
        const step = byId.get(id);
        if (!step || placed.has(id)) continue;
        placed.add(id);
        const next: Step = { ...step, order: steps.length };
        if (group.milestoneId) next.milestoneId = group.milestoneId;
        else delete next.milestoneId;
        steps.push(next);
      }
    }
    // Anything the layout left out keeps its place after the rest.
    for (const step of openSteps(goal)) {
      if (!placed.has(step.id)) steps.push({ ...step, order: steps.length });
    }
    const ids = layout.map((g) => g.milestoneId);
    const rank = (m: Milestone) => {
      const index = ids.indexOf(m.id);
      return index < 0 ? ids.length : index;
    };
    // A stable sort keeps milestones the layout left out in their order.
    const milestones = milestonesInOrder(goal)
      .sort((a, b) => rank(a) - rank(b))
      .map((m, order) => ({ ...m, order }));
    const patch: GoalDetails = { steps };
    if (milestones.length > 0) patch.milestones = milestones;
    return patch;
  },
  /** Moves a step to the end of a milestone, or of the ungrouped steps. */
  moveStepTo(goal: Goal, id: string, milestoneId: string | null): GoalDetails {
    const layout = stepGroups(goal, { withUngrouped: true }).map((g) => ({
      milestoneId: g.milestone?.id ?? null,
      stepIds: g.steps.map((s) => s.id).filter((s) => s !== id),
    }));
    const target = layout.find((g) => g.milestoneId === milestoneId);
    if (!target) return {};
    target.stepIds.push(id);
    return edits.arrange(goal, layout);
  },
  addMilestone(goal: Goal, title: string, id = newGoalId()): GoalDetails {
    const milestones = goal.milestones ?? [];
    const order = milestones.reduce((max, m) => Math.max(max, m.order), -1) + 1;
    return { milestones: [...milestones, { id, title, order }] };
  },
  renameMilestone(goal: Goal, id: string, title: string): GoalDetails {
    return {
      milestones: (goal.milestones ?? []).map((m) =>
        m.id === id ? { ...m, title } : m,
      ),
    };
  },
  /** Deletes a milestone; its steps stay, ungrouped. */
  removeMilestone(goal: Goal, id: string): GoalDetails {
    const milestones = (goal.milestones ?? []).filter((m) => m.id !== id);
    return {
      milestones: milestones.length > 0 ? milestones : undefined,
      steps: (goal.steps ?? []).map((s) => {
        if (s.milestoneId !== id) return s;
        const { milestoneId: _gone, ...rest } = s;
        return rest;
      }),
    };
  },
  restoreMilestone(
    goal: Goal,
    milestone: Milestone,
    stepIds: readonly string[],
  ): GoalDetails {
    const ids = new Set(stepIds);
    return {
      milestones: [...(goal.milestones ?? []), milestone],
      steps: (goal.steps ?? []).map((s) =>
        ids.has(s.id) ? { ...s, milestoneId: milestone.id } : s,
      ),
    };
  },
  finishStep(goal: Goal, step: Step, entryId: string): GoalDetails {
    const latest = (goal.steps ?? []).find((s) => s.id === step.id) ?? step;
    const milestone = (goal.milestones ?? []).find(
      (m) => m.id === latest.milestoneId,
    );
    const entry: HistoryEntry = {
      id: entryId,
      text: latest.text,
      doneAt: new Date().toISOString(),
      stepId: latest.id,
      addedAt: latest.createdAt,
      order: latest.order,
    };
    if (latest.due) entry.due = latest.due;
    if (latest.note) entry.note = latest.note;
    if (milestone) {
      entry.milestoneId = milestone.id;
      entry.milestoneTitle = milestone.title;
    }
    if (latest.resources?.length) entry.resources = latest.resources;
    return {
      steps: (goal.steps ?? []).filter((s) => s.id !== step.id),
      history: [...(goal.history ?? []), entry],
    };
  },
  /** Takes a finished step back out of history, to where it was. */
  undoFinish(goal: Goal, step: Step, entryId: string): GoalDetails {
    return {
      steps: [...(goal.steps ?? []).filter((s) => s.id !== step.id), step],
      history: (goal.history ?? []).filter((e) => e.id !== entryId),
    };
  },
  /** Makes a finished step open again, back where it was in the plan. */
  unfinish(goal: Goal, entry: HistoryEntry): GoalDetails {
    const steps = goal.steps ?? [];
    const step: Step = {
      id: entry.stepId ?? entry.id,
      text: entry.text,
      createdAt: entry.addedAt ?? entry.doneAt,
      order:
        entry.order ?? steps.reduce((max, s) => Math.max(max, s.order), -1) + 1,
    };
    if (entry.due) step.due = entry.due;
    if (entry.note) step.note = entry.note;
    if (entry.resources?.length) step.resources = entry.resources;
    if (goal.milestones?.some((m) => m.id === entry.milestoneId)) {
      step.milestoneId = entry.milestoneId;
    }
    return edits.undoFinish(goal, step, entry.id);
  },
  /** Replaces the resources of a step or a history entry. */
  setResources(
    goal: Goal,
    target: { kind: 'step' | 'entry'; id: string },
    resources: Resource[],
  ): GoalDetails {
    const apply = <T extends { id: string; resources?: Resource[] }>(
      item: T,
    ): T => {
      if (item.id !== target.id) return item;
      const next: T = { ...item, resources };
      if (resources.length === 0) delete next.resources;
      return next;
    };
    return target.kind === 'step'
      ? { steps: (goal.steps ?? []).map(apply) }
      : { history: (goal.history ?? []).map(apply) };
  },
  addEntry(goal: Goal, text: string, note: string, day: string): GoalDetails {
    const doneAt = day === dayKey(new Date()) ? new Date() : dayFromKey(day);
    const entry: HistoryEntry = {
      id: newGoalId(),
      text,
      doneAt: doneAt.toISOString(),
    };
    if (note) entry.note = note;
    return { history: [...(goal.history ?? []), entry] };
  },
  editEntry(
    goal: Goal,
    id: string,
    patch: { text?: string; note?: string },
  ): GoalDetails {
    return {
      history: (goal.history ?? []).map((e) => {
        if (e.id !== id) return e;
        const next = { ...e, ...patch };
        if (!next.note) delete next.note;
        return next;
      }),
    };
  },
  removeEntry(goal: Goal, id: string): GoalDetails {
    return { history: (goal.history ?? []).filter((e) => e.id !== id) };
  },
  restoreEntry(goal: Goal, entry: HistoryEntry): GoalDetails {
    return { history: [...(goal.history ?? []), entry] };
  },
};
