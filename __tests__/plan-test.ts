import { edits } from '@/components/details/model';
import { endOfDay } from '@/goals/deadline-parse';
import { bucketOf, dueLabel } from '@/goals/due';
import type { Goal, Step } from '@/goals/goals';
import {
  dayProgress,
  finishedToday,
  goalBigStep,
  goalPlan,
  setFocusStep,
  spareSections,
  todayBoard,
  todayCount,
} from '@/goals/plan';
import { parseStep } from '@/goals/step-parse';

// A Wednesday.
const NOW = new Date(2026, 11, 23, 12, 0);
const day = (offset: number) =>
  endOfDay(new Date(2026, 11, 23 + offset)).toISOString();

function step(id: string, due?: number, extra: Partial<Step> = {}): Step {
  const base: Step = {
    id,
    text: id,
    createdAt: NOW.toISOString(),
    order: 0,
    ...extra,
  };
  if (due !== undefined) base.due = day(due);
  return base;
}

function goal(id: string, steps: Step[], deadline: number | null = null): Goal {
  return {
    id,
    text: id,
    createdAt: day(-10),
    deadline: deadline === null ? null : day(deadline),
    tint: 'teal',
    steps: steps.map((s, order) => ({ ...s, order })),
  };
}

const ids = (rows: { step: Step | null }[]) => rows.map((r) => r.step?.id);

describe('parseStep', () => {
  it.each([
    ['call mentor fri', 'call mentor', 2],
    ['Call mentor by Friday', 'Call mentor', 2],
    ['Read chapter 1 tomorrow', 'Read chapter 1', 1],
    ['Print it today', 'Print it', 0],
    ['Sign up next week', 'Sign up', 7],
    ['Sign up in 2 weeks', 'Sign up', 14],
    ['Submit the form dec 30', 'Submit the form', 7],
  ])('reads the day in "%s"', (raw, text, offset) => {
    expect(parseStep(raw, NOW)).toMatchObject({ text, due: day(offset) });
  });

  it.each([
    'Rest for a week',
    'Watch the sun',
    'Run 5 km',
    'Plan 2 weeks',
    'Read chapter 3',
    'Friday',
    'Practice every friday',
  ])('leaves "%s" alone', (raw) => {
    expect(parseStep(raw, NOW)).toEqual({ text: raw, due: null, phrase: null });
  });
});

describe('planning', () => {
  it('puts missed steps in today and undated ones in later', () => {
    expect(bucketOf(step('a', -3), NOW)).toBe('today');
    expect(bucketOf(step('a', 0), NOW)).toBe('today');
    expect(bucketOf(step('a', 6), NOW)).toBe('week');
    expect(bucketOf(step('a', 7), NOW)).toBe('later');
    expect(bucketOf(step('a'), NOW)).toBe('later');
    expect(bucketOf(step('a', undefined, { due: 'nope' }), NOW)).toBe('later');
  });

  it('labels days', () => {
    const label = (due?: number) => dueLabel(step('a', due), NOW);
    expect([0, 1, 2, 10, -1, -2, -20, undefined].map(label)).toEqual([
      'Today',
      'Tomorrow',
      'Fri',
      'Jan 2',
      'From yesterday',
      'From Mon',
      'From Dec 3',
      null,
    ]);
  });

  it('orders a plan by day, then by the chosen order', () => {
    const plan = goalPlan(
      goal('g', [
        step('x'),
        step('far', 20),
        step('y'),
        step('b', 0),
        step('a', -1),
      ]),
      NOW,
    );
    expect(plan.today.map((s) => s.id)).toEqual(['a', 'b']);
    expect(plan.later.map((s) => s.id)).toEqual(['far', 'x', 'y']);
  });

  it('shows the focus step big, or else the next one', () => {
    const plain = goal('g', [step('a', 0), step('b', 0)]);
    expect(goalBigStep(plain, NOW)).toMatchObject({
      step: { id: 'a' },
      chosen: false,
    });
    const [focused] = setFocusStep([plain], 'b', NOW);
    expect(goalBigStep(focused as Goal, NOW)).toMatchObject({
      step: { id: 'b' },
      chosen: true,
    });
    expect(goalBigStep(goal('g', []), NOW)).toBeNull();
  });
});

describe('todayBoard', () => {
  const urgent = goal(
    'urgent',
    [step('u1', 0), step('u2', 0), step('u3', 3)],
    1,
  );
  const calm = goal('calm', [step('c1', 4), step('c2')], 40);
  const empty = goal('empty', []);

  it('lists today by priority and offers the rest if there is time', () => {
    const board = todayBoard([empty, calm, urgent], NOW);
    expect(board.big).toMatchObject({ step: { id: 'u1' }, chosen: false });
    expect(ids(board.today)).toEqual(['u2']);
    expect(ids(board.ifTime)).toEqual(['c1', undefined]);
  });

  it('never borrows the big step from another day', () => {
    const board = todayBoard([calm, empty], NOW);
    expect(board.big).toBeNull();
    expect(board.today).toEqual([]);
    expect(ids(board.ifTime)).toEqual(['c1', undefined]);
  });

  it('knows whether something was finished today', () => {
    const did = (offset: number): Goal => ({
      ...calm,
      history: [{ id: 'h', text: 'x', doneAt: day(offset) }],
    });
    expect(finishedToday([calm, did(-1)], NOW)).toBe(false);
    expect(finishedToday([calm, did(0)], NOW)).toBe(true);
    expect(finishedToday([{ ...empty, doneAt: day(-1) }], NOW)).toBe(false);
    expect(finishedToday([{ ...empty, doneAt: day(0) }], NOW)).toBe(true);
  });

  it("counts only today's steps on a goal", () => {
    const did = (id: string, offset: number) => ({
      id,
      text: id,
      doneAt: day(offset),
    });
    const count = (steps: Step[], history: ReturnType<typeof did>[] = []) => {
      const { done, total } = todayCount({ ...empty, steps, history }, NOW);
      return `${done}/${total}`;
    };
    // Nothing for today: other days and earlier work do not count.
    expect(count([])).toBe('0/0');
    expect(count([step('a', 1), step('b')], [did('x', -1)])).toBe('0/0');
    // Missed steps wait along with today's.
    expect(count([step('a', 0), step('b', -2)])).toBe('0/2');
    expect(count([step('a', 0), step('b', 3)], [did('x', 0)])).toBe('1/2');
    // Planned or not, a step finished today counts.
    expect(count([step('b', 3)], [did('x', 0)])).toBe('1/1');
    expect(dayProgress({ done: 1, total: 2 })).toBe(0.5);
    expect(dayProgress({ done: 0, total: 0 })).toBe(0);
  });

  it('sorts spare time by when it is planned', () => {
    const rows = [undefined, 14, 13, 7, 6, 2, 1].map((due, i) => ({
      goal: calm,
      step: step(`s${i}`, due),
    }));
    const sections = spareSections([...rows, { goal: empty, step: null }], NOW);
    expect(sections.map(({ key, rows }) => [key, ids(rows)])).toEqual([
      ['unplanned', [undefined]],
      ['tomorrow', ['s6']],
      ['week', ['s5', 's4']],
      ['next-week', ['s3', 's2']],
      ['later', ['s1', 's0']],
    ]);
    expect(spareSections([], NOW)).toEqual([]);
  });

  it('has one focus step at most, and moves it to today', () => {
    const one = setFocusStep([calm, urgent], 'u2', NOW);
    const two = setFocusStep(one, 'c2', NOW);
    const focused = two.flatMap((g) => g.steps ?? []).filter((s) => s.focus);
    expect(focused).toMatchObject([{ id: 'c2', due: day(0) }]);
    const board = todayBoard(two, NOW);
    expect(board.big).toMatchObject({ step: { id: 'c2' }, chosen: true });
    expect(ids(board.today)).toEqual(['u1', 'u2']);
    const none = setFocusStep(two, null, NOW);
    expect(none.flatMap((g) => g.steps ?? []).some((s) => s.focus)).toBe(false);
  });

  it('is empty without steps', () => {
    expect(todayBoard([], NOW)).toEqual({ big: null, today: [], ifTime: [] });
    expect(todayBoard([empty], NOW).big).toBeNull();
  });
});

it('plans a step for a day and back to later', () => {
  const g = goal('g', [step('a')]);
  const planned = { ...g, ...edits.setDue(g, 'a', day(1)) };
  expect(planned.steps?.[0]?.due).toBe(day(1));
  const later = edits.setDue(planned, 'a', null);
  expect(later.steps?.[0]).not.toHaveProperty('due');
});
