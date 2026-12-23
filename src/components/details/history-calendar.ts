import type { Goal } from '@/goals/goals';
import type { HistoryColors } from '@/theme/tokens';

import { dayFromKey, dayKey, historyDays } from './model';

export type HistoryView = 'day' | 'week' | 'month' | 'year';
/** The views drawn as blocks, one per day. */
export type BlockView = Exclude<HistoryView, 'day'>;

/** The first and last day of a goal, as day keys (see dayKey). */
export interface DayRange {
  first: string;
  last: string;
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
/** Weeks start on Sunday. */
export const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export const monthName = (month: number) => MONTHS[month] ?? '';
const monthShort = (month: number) => monthName(month).slice(0, 3);

/** Noon, so a clock change never moves it to another day. */
const dayAt = (year: number, month: number, day: number) =>
  new Date(year, month, day, 12);

const validKey = (iso: string | null | undefined): string | null => {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : dayKey(date);
};

/**
 * From the day the goal was made to its last day: the day it was finished,
 * or else its deadline, or today once that has passed. Steps logged outside
 * of that stretch it.
 */
export function goalRange(goal: Goal, now: Date): DayRange {
  const today = dayKey(now);
  const logged = historyDays(goal).map((day) => day.key);
  const starts = [validKey(goal.createdAt) ?? today, ...logged];
  const finished = validKey(goal.doneAt);
  const ends = finished
    ? [finished]
    : [today, validKey(goal.deadline) ?? today];
  // Day keys sort by date.
  const first = starts.sort()[0] ?? today;
  const last = [first, ...ends, ...logged].sort().at(-1) ?? today;
  return { first, last };
}

/** The first and last day of the week, month or year a day is in. */
export function periodOf(view: BlockView, key: string): DayRange {
  const date = dayFromKey(key);
  const [year, month, day] = [
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  ];
  if (view === 'week') {
    const sunday = day - date.getDay();
    return {
      first: dayKey(dayAt(year, month, sunday)),
      last: dayKey(dayAt(year, month, sunday + 6)),
    };
  }
  if (view === 'month') {
    return {
      first: dayKey(dayAt(year, month, 1)),
      // Day 0 of the next month is the last of this one, leap years included.
      last: dayKey(dayAt(year, month + 1, 0)),
    };
  }
  return {
    first: dayKey(dayAt(year, 0, 1)),
    last: dayKey(dayAt(year, 11, 31)),
  };
}

/** The period before (-1) or after (1), or null when the goal has no day in it. */
export function nextPeriod(
  view: BlockView,
  key: string,
  step: -1 | 1,
  range: DayRange,
): DayRange | null {
  const { first, last } = periodOf(view, key);
  const edge = dayFromKey(step < 0 ? first : last);
  edge.setDate(edge.getDate() + step);
  const period = periodOf(view, dayKey(edge));
  return period.last < range.first || period.first > range.last ? null : period;
}

/** "Dec 20 to 26", "Dec 27 to Jan 2", "December 2026", "2026". */
export function periodTitle(view: BlockView, key: string): string {
  const { first, last } = periodOf(view, key);
  const from = dayFromKey(first);
  const to = dayFromKey(last);
  if (view === 'year') return `${from.getFullYear()}`;
  if (view === 'month') {
    return `${monthName(from.getMonth())} ${from.getFullYear()}`;
  }
  const start = `${monthShort(from.getMonth())} ${from.getDate()}`;
  return from.getMonth() === to.getMonth()
    ? `${start} to ${to.getDate()}`
    : `${start} to ${monthShort(to.getMonth())} ${to.getDate()}`;
}

/**
 * The days of a week or month as rows of seven, Sunday first. Spots that
 * belong to another month are null.
 */
export function weekRows(
  view: 'week' | 'month',
  key: string,
): (string | null)[][] {
  const { first, last } = periodOf(view, key);
  const cells: (string | null)[] = Array(dayFromKey(first).getDay()).fill(null);
  const cursor = dayFromKey(first);
  while (dayKey(cursor) <= last) {
    cells.push(dayKey(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  while (cells.length % 7 !== 0) cells.push(null);
  const rows: (string | null)[][] = [];
  for (let at = 0; at < cells.length; at += 7) {
    rows.push(cells.slice(at, at + 7));
  }
  return rows;
}

/** The first day of each month of a day's year. */
export function monthsOfYear(key: string): string[] {
  const year = dayFromKey(key).getFullYear();
  return MONTHS.map((_, month) => dayKey(dayAt(year, month, 1)));
}

/** How many things were finished on each day that has any. */
export function dayCounts(goal: Goal): Map<string, number> {
  return new Map(historyDays(goal).map((day) => [day.key, day.entries.length]));
}

export function countIn(
  counts: ReadonlyMap<string, number>,
  { first, last }: DayRange,
): number {
  let total = 0;
  for (const [key, count] of counts) {
    if (key >= first && key <= last) total += count;
  }
  return total;
}

/**
 * The day to open a period on: the last one with something finished, else
 * today, else the last day the goal had in it.
 */
export function openingDay(
  period: DayRange,
  counts: ReadonlyMap<string, number>,
  range: DayRange,
  today: string,
): string {
  const active = [...counts.keys()]
    .filter((key) => key >= period.first && key <= period.last)
    .sort()
    .at(-1);
  if (active) return active;
  if (today >= period.first && today <= period.last) return today;
  // Days ahead have nothing to show, so start at the front of those.
  if (period.first > today) return period.first;
  return [period.last, range.last].sort()[0] ?? today;
}

/** Outside the goal, still to come, or passed with this many finished. */
export type BlockState = 'outside' | 'ahead' | { count: number };

export function blockState(
  key: string,
  counts: ReadonlyMap<string, number>,
  range: DayRange,
  today: string,
): BlockState {
  if (key < range.first || key > range.last) return 'outside';
  const count = counts.get(key) ?? 0;
  return key > today && count === 0 ? 'ahead' : { count };
}

/**
 * How a day's count is colored. Few steps apart on purpose: three is already
 * a great day, and ten is rare enough to turn gold.
 */
export function blockLevel(count: number): keyof HistoryColors {
  if (count >= 10) return 'tenUp';
  if (count >= 3) return 'threeUp';
  if (count === 2) return 'two';
  return count === 1 ? 'one' : 'none';
}
