import { shortDate } from '@/goals/deadline-parse';
import {
  type Goal,
  type GoalDetails,
  type HistoryEntry,
  isOverdue,
  newGoalId,
  openSteps,
  type Step,
} from '@/goals/goals';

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

/** The notes prompt that fits where the goal is right now. */
export function notesPlaceholder(goal: Goal, now: Date): string {
  if (isOverdue(goal, now)) return 'What got in the way? A sentence is plenty.';
  const history = goal.history ?? [];
  if (history.length > 0) {
    const last = Math.max(...history.map((e) => new Date(e.doneAt).getTime()));
    if (now.getTime() - last >= QUIET_DAYS * DAY_MS) {
      return 'What would make the next step easier?';
    }
  }
  return "When will you start? Try: on Saturday morning, I'll...";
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
export const edits = {
  addStep(goal: Goal, text: string): GoalDetails {
    const steps = goal.steps ?? [];
    const order = steps.reduce((max, s) => Math.max(max, s.order), -1) + 1;
    return {
      steps: [
        ...steps,
        { id: newGoalId(), text, createdAt: new Date().toISOString(), order },
      ],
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
  moveStep(goal: Goal, from: number, to: number): GoalDetails {
    const list = openSteps(goal);
    const [moved] = list.splice(from, 1);
    if (!moved) return {};
    list.splice(to, 0, moved);
    return { steps: list.map((s, order) => ({ ...s, order })) };
  },
  finishStep(goal: Goal, step: Step, entryId: string): GoalDetails {
    return {
      steps: (goal.steps ?? []).filter((s) => s.id !== step.id),
      history: [
        ...(goal.history ?? []),
        {
          id: entryId,
          text: step.text,
          doneAt: new Date().toISOString(),
          stepId: step.id,
        },
      ],
    };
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
