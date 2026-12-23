import {
  blockLevel,
  blockState,
  countIn,
  dayCounts,
  goalRange,
  monthsOfYear,
  nextPeriod,
  openingDay,
  periodOf,
  periodTitle,
  weekRows,
} from '@/components/details/history-calendar';
import type { Goal } from '@/goals/goals';

const NOW = new Date(2026, 11, 23, 12);
const at = (year: number, month: number, day: number) =>
  new Date(year, month - 1, day, 12).toISOString();

const goal: Goal = {
  id: 'g',
  text: 'Learn guitar',
  createdAt: at(2026, 11, 10),
  deadline: at(2027, 1, 14),
  tint: 'purple',
  history: [
    { id: 'a', text: 'a', doneAt: at(2026, 11, 12) },
    { id: 'b', text: 'b', doneAt: at(2026, 12, 20) },
    { id: 'c', text: 'c', doneAt: at(2026, 12, 20) },
  ],
};

describe('goalRange', () => {
  it('runs from the day it was made to its deadline', () => {
    expect(goalRange(goal, NOW)).toEqual({
      first: '2026-11-10',
      last: '2027-01-14',
    });
  });

  it('runs to today once overdue, or without a deadline', () => {
    const last = (deadline: string | null) =>
      goalRange({ ...goal, deadline }, NOW).last;
    expect(last(at(2026, 12, 1))).toBe('2026-12-23');
    expect(last(null)).toBe('2026-12-23');
    expect(last('soon')).toBe('2026-12-23');
  });

  it('ends the day a goal was marked as done', () => {
    expect(goalRange({ ...goal, doneAt: at(2026, 12, 21) }, NOW).last).toBe(
      '2026-12-21',
    );
  });

  it('stretches to steps logged before the goal was made', () => {
    const early = { id: 'e', text: 'e', doneAt: at(2026, 10, 2) };
    expect(goalRange({ ...goal, history: [early] }, NOW).first).toBe(
      '2026-10-02',
    );
  });
});

describe('weekRows', () => {
  const lengths = (key: string) =>
    weekRows('month', key).map((row) => row.filter(Boolean).length);

  it('fits each month, leap years included', () => {
    // February 2026 starts on a Sunday and is exactly four weeks.
    expect(lengths('2026-02-10')).toEqual([7, 7, 7, 7]);
    expect(lengths('2028-02-10')).toEqual([5, 7, 7, 7, 3]);
    // Six rows: May 2027 starts on a Saturday.
    expect(lengths('2027-05-01')).toEqual([1, 7, 7, 7, 7, 2]);
  });

  it('puts days under their weekday', () => {
    expect(weekRows('month', '2026-12-23')[0]).toEqual([
      null,
      null,
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
    ]);
  });

  it('keeps a week whole across a new year', () => {
    expect(weekRows('week', '2027-01-01')).toEqual([
      [
        '2026-12-27',
        '2026-12-28',
        '2026-12-29',
        '2026-12-30',
        '2026-12-31',
        '2027-01-01',
        '2027-01-02',
      ],
    ]);
  });
});

it('names periods', () => {
  expect(periodTitle('week', '2026-12-23')).toBe('Dec 20 to 26');
  expect(periodTitle('week', '2027-01-01')).toBe('Dec 27 to Jan 2');
  expect(periodTitle('month', '2026-12-23')).toBe('December 2026');
  expect(periodTitle('year', '2026-12-23')).toBe('2026');
});

it('lists the twelve months of a year', () => {
  const months = monthsOfYear('2026-12-23');
  expect(months).toHaveLength(12);
  expect(months[0]).toBe('2026-01-01');
  expect(months[11]).toBe('2026-12-01');
});

describe('nextPeriod', () => {
  const range = goalRange(goal, NOW);

  it('stays between the first and last year of the goal', () => {
    expect(nextPeriod('year', '2026-12-23', -1, range)).toBeNull();
    expect(nextPeriod('year', '2026-12-23', 1, range)?.first).toBe(
      '2027-01-01',
    );
    expect(nextPeriod('year', '2027-01-01', 1, range)).toBeNull();
  });

  it('does the same for months and weeks', () => {
    expect(nextPeriod('month', '2026-12-31', -1, range)?.first).toBe(
      '2026-11-01',
    );
    expect(nextPeriod('month', '2026-11-30', -1, range)).toBeNull();
    expect(nextPeriod('week', '2026-11-10', -1, range)).toBeNull();
  });
});

it('opens a period on its last day with something finished', () => {
  const counts = dayCounts(goal);
  const range = goalRange(goal, NOW);
  const open = (view: 'week' | 'month', key: string) =>
    openingDay(periodOf(view, key), counts, range, '2026-12-23');
  expect(open('month', '2026-12-01')).toBe('2026-12-20');
  expect(open('month', '2027-01-01')).toBe('2027-01-01');
  expect(open('week', '2026-12-01')).toBe('2026-12-05');
  expect(countIn(counts, periodOf('month', '2026-12-01'))).toBe(2);
});

it('tells days passed, ahead and outside the goal apart', () => {
  const counts = dayCounts(goal);
  const range = goalRange(goal, NOW);
  const state = (key: string) => blockState(key, counts, range, '2026-12-23');
  expect(state('2026-11-09')).toBe('outside');
  expect(state('2026-12-20')).toEqual({ count: 2 });
  expect(state('2026-12-23')).toEqual({ count: 0 });
  expect(state('2026-12-24')).toBe('ahead');
  expect(state('2027-01-15')).toBe('outside');
});

it('has one green each for 1, 2 and 3 or more, and gold from 10', () => {
  expect([0, 1, 2, 3, 5, 9, 10, 14].map(blockLevel)).toEqual([
    'none',
    'one',
    'two',
    'threeUp',
    'threeUp',
    'threeUp',
    'tenUp',
    'tenUp',
  ]);
});
