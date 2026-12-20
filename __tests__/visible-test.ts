import type { Goal } from '@/goals/goals';
import { visibleGoals } from '@/goals/visible';

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date(2026, 11, 20, 12);

/** Undated goal created `age` days before NOW. */
function goal(id: string, age: number, overrides: Partial<Goal> = {}): Goal {
  return {
    id,
    text: `Goal ${id}`,
    createdAt: new Date(NOW.getTime() - age * DAY).toISOString(),
    deadline: null,
    tint: 'purple',
    ...overrides,
  };
}

const ids = (goals: readonly Goal[]) => goals.map((g) => g.id);

describe('visibleGoals', () => {
  const base = { now: NOW, limit: 3, query: '', selectedId: null };

  it('lists shown goals oldest first, whatever their rank', () => {
    const goals = [
      goal('new', 0),
      goal('old', 5),
      goal('due', 1, { deadline: new Date(NOW.getTime() + DAY).toISOString() }),
    ];
    expect(ids(visibleGoals(goals, base).shown)).toEqual(['old', 'due', 'new']);
  });

  it('keeps the order of earlier goals when a newer undated goal is added', () => {
    const goals = [goal('a', 3), goal('b', 2)];
    const before = ids(visibleGoals(goals, base).shown);
    const after = ids(visibleGoals([...goals, goal('c', 0)], base).shown);
    expect(after.slice(0, before.length)).toEqual(before);
  });

  it('uses rank to pick which goals are shown', () => {
    const goals = [goal('a', 4), goal('b', 3), goal('c', 2), goal('d', 1)];
    const { shown, hidden } = visibleGoals(goals, base);
    // Newest undated goals rank first, so the oldest one is hidden.
    expect(ids(shown)).toEqual(['b', 'c', 'd']);
    expect(ids(hidden)).toEqual(['a']);
  });

  it('shows a selected hidden goal last, in place of the least relevant', () => {
    const goals = [goal('a', 4), goal('b', 3), goal('c', 2), goal('d', 1)];
    const { shown, hidden } = visibleGoals(goals, { ...base, selectedId: 'a' });
    expect(ids(shown)).toEqual(['c', 'd', 'a']);
    expect(ids(hidden)).toEqual(['b']);
  });

  it('adds hidden search matches after the shown goals', () => {
    const goals = [goal('a', 4), goal('b', 3), goal('c', 2), goal('d', 1)];
    const { shown, hidden } = visibleGoals(goals, { ...base, query: 'goal a' });
    expect(ids(shown)).toEqual(['b', 'c', 'd', 'a']);
    expect(hidden).toEqual([]);
  });
});
