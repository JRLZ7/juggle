import { daysUntil, shortDate } from './deadline-parse';
import type { Step } from './goals';

/** When a step is planned: today (or missed), in the next week, or later. */
export type Bucket = 'today' | 'week' | 'later';

export const WEEK_DAYS = 7;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function dueDate(step: Step): Date | null {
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
