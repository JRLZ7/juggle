import type { Goal } from '@/goals/goals';
import {
  lastActivity,
  markMissed,
  newlyMissed,
  priorityScore,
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

describe('priorityScore', () => {
  it('ranks sooner deadlines higher and overdue highest', () => {
    const overdue = priorityScore(goal('a', { deadline: at(-1) }), NOW);
    const soon = priorityScore(goal('b', { deadline: at(1) }), NOW);
    const later = priorityScore(goal('c', { deadline: at(30) }), NOW);
    const undated = priorityScore(goal('d'), NOW);
    expect(overdue).toBeGreaterThan(soon);
    expect(soon).toBeGreaterThan(later);
    expect(later).toBeGreaterThan(undated);
  });

  it('lifts recent work among similar deadlines, but not past a much sooner one', () => {
    const worked = goal('worked', {
      deadline: at(10),
      history: [{ id: 'h', text: 'Did it', doneAt: at(0) }],
    });
    const idle = goal('idle', { deadline: at(9) });
    const urgent = goal('urgent', { deadline: at(1) });
    expect(ids(rankByPriority([idle, urgent, worked], NOW))).toEqual([
      'urgent',
      'worked',
      'idle',
    ]);
  });
});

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
