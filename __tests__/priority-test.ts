import type { Goal } from '@/goals/goals';
import {
  lastActivity,
  markMissed,
  newlyMissed,
  rankByPriority,
  setFocus,
} from '@/goals/priority';

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-12-21T12:00:00Z');

function at(days: number): string {
  return new Date(NOW.getTime() + days * DAY).toISOString();
}

function goal(id: string, overrides: Partial<Goal> = {}): Goal {
  return {
    id,
    text: id,
    createdAt: at(-30),
    deadline: null,
    tint: 'purple',
    ...overrides,
  };
}

const ids = (goals: Goal[]) => goals.map((g) => g.id);

describe('lastActivity', () => {
  it('uses the newest finished or added step, else when it was made', () => {
    expect(lastActivity(goal('a'))).toBe(new Date(at(-30)).getTime());
    const busy = goal('b', {
      steps: [{ id: 's', text: 'x', createdAt: at(-3), order: 0 }],
      history: [{ id: 'h', text: 'y', doneAt: at(-1) }],
    });
    expect(lastActivity(busy)).toBe(new Date(at(-1)).getTime());
  });
});

describe('rankByPriority', () => {
  it('puts the focused goal first whatever its deadline', () => {
    const goals = [
      goal('late', { deadline: at(-2) }),
      goal('pinned', { pinned: true }),
    ];
    expect(ids(rankByPriority(goals, NOW))).toEqual(['pinned', 'late']);
  });

  const due = (days: number) => ({
    steps: [{ id: 's', text: 'x', createdAt: at(-9), order: 0, due: at(days) }],
  });

  it('puts goals with steps left for today before sooner deadlines', () => {
    const goals = [
      goal('overdue', { deadline: at(-2) }),
      goal('tomorrow', { deadline: at(1), ...due(1) }),
      goal('today', due(0)),
      goal('missed', { deadline: at(40), ...due(-3) }),
      goal('pinned', { pinned: true }),
      goal('today-sooner', { deadline: at(9), ...due(0) }),
    ];
    expect(ids(rankByPriority(goals, NOW))).toEqual([
      'pinned',
      'today-sooner',
      'missed',
      'today',
      'overdue',
      'tomorrow',
    ]);
  });

  it('goes by deadline whatever was worked on, then by the latest work', () => {
    const did = (days: number) => ({
      history: [{ id: 'h', text: 'x', doneAt: at(days) }],
    });
    const goals = [
      goal('idle', did(-9)),
      goal('bad date', { deadline: 'nope', ...did(-20) }),
      goal('worked', did(0)),
      goal('later', { deadline: at(10), ...did(0) }),
      goal('sooner', { deadline: at(9) }),
    ];
    expect(ids(rankByPriority(goals, NOW))).toEqual([
      'sooner',
      'later',
      'worked',
      'idle',
      'bad date',
    ]);
  });

  it('breaks ties toward the oldest goal', () => {
    const goals = [
      goal('newer', { createdAt: at(-1) }),
      goal('older', { createdAt: at(-1.5) }),
    ];
    // Same deadline (none); recency would favour the newer one, so give
    // both the same latest activity.
    const done = { id: 'h', text: 'x', doneAt: at(0) };
    const tied = goals.map((g) => ({ ...g, history: [done] }));
    expect(ids(rankByPriority(tied, NOW))).toEqual(['older', 'newer']);
  });

  it('does not mutate its input', () => {
    const goals = [goal('a'), goal('b', { deadline: at(1) })];
    rankByPriority(goals, NOW);
    expect(ids(goals)).toEqual(['a', 'b']);
  });
});

describe('setFocus', () => {
  it('focuses one goal at a time and unfocuses', () => {
    const goals = [goal('a', { pinned: true }), goal('b')];
    const focused = setFocus(goals, 'b', true);
    expect(focused.map((g) => g.pinned === true)).toEqual([false, true]);
    expect('pinned' in (focused[0] as Goal)).toBe(false);
    const none = setFocus(focused, 'b', false);
    expect(none.some((g) => g.pinned)).toBe(false);
  });

  it('focuses several together, replacing the ones before', () => {
    const goals = [goal('a', { pinned: true }), goal('b'), goal('c')];
    const focused = setFocus(goals, ['b', 'c'], true);
    expect(focused.map((g) => g.pinned === true)).toEqual([false, true, true]);
    // Unfocusing leaves the others focused.
    const one = setFocus(focused, ['b'], false);
    expect(one.map((g) => g.pinned === true)).toEqual([false, false, true]);
  });
});

describe('missed deadlines', () => {
  it('finds each passed deadline once', () => {
    const goals = [
      goal('a', { deadline: at(-1) }),
      goal('b', { deadline: at(-3) }),
      goal('c', { deadline: at(2) }),
    ];
    expect(ids(newlyMissed(goals, NOW))).toEqual(['b', 'a']);
    const marked = markMissed(goals, ['a', 'b']);
    expect(newlyMissed(marked, NOW)).toEqual([]);
  });

  it('notices a new deadline that passes again', () => {
    const marked = markMissed([goal('a', { deadline: at(-5) })], ['a']);
    const moved = marked.map((g) => ({ ...g, deadline: at(-1) }));
    expect(ids(newlyMissed(moved, NOW))).toEqual(['a']);
  });
});
