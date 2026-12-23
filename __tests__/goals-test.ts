import {
  bubbleDiameter,
  createGoal,
  deadlineFromPreset,
  deleteGoal,
  type Goal,
  goalTextError,
  isOverdue,
  MAX_GOAL_LENGTH,
  matchesQuery,
  NO_DEADLINE,
  newGoalId,
  rankGoals,
  renameGoal,
  TINT_ORDER,
  validateGoalText,
} from '@/goals/goals';

const NOW = new Date(2026, 5, 15, 12, 0, 0);
const DAY = 24 * 60 * 60 * 1000;

function daysFromNow(days: number): string {
  return new Date(NOW.getTime() + days * DAY).toISOString();
}

function goal(overrides: Partial<Goal> = {}): Goal {
  return {
    id: 'g1',
    text: 'Learn CUDA basics',
    createdAt: NOW.toISOString(),
    deadline: null,
    tint: 'purple',
    ...overrides,
  };
}

describe('validateGoalText', () => {
  it('rejects blank text', () => {
    expect(validateGoalText('   ')).toEqual({ ok: false, reason: 'empty' });
  });

  it('rejects text over the limit', () => {
    expect(validateGoalText('a'.repeat(MAX_GOAL_LENGTH + 1))).toEqual({
      ok: false,
      reason: 'too-long',
    });
  });

  it('accepts text at exactly the limit', () => {
    const text = 'a'.repeat(MAX_GOAL_LENGTH);
    expect(validateGoalText(text)).toEqual({ ok: true, text });
  });

  it('trims and collapses whitespace', () => {
    expect(validateGoalText('  Learn   CUDA ')).toEqual({
      ok: true,
      text: 'Learn CUDA',
    });
  });
});

describe('isOverdue', () => {
  it('is false without a deadline', () => {
    expect(isOverdue(goal(), NOW)).toBe(false);
  });

  it('is true for a past deadline and false for a future one', () => {
    expect(isOverdue(goal({ deadline: daysFromNow(-1) }), NOW)).toBe(true);
    expect(isOverdue(goal({ deadline: daysFromNow(1) }), NOW)).toBe(false);
  });

  it('is false for an invalid deadline', () => {
    expect(isOverdue(goal({ deadline: 'nope' }), NOW)).toBe(false);
  });
});

describe('rankGoals', () => {
  it('orders overdue, soonest deadline, then undated newest first', () => {
    const overdue = goal({ id: 'overdue', deadline: daysFromNow(-3) });
    const soon = goal({ id: 'soon', deadline: daysFromNow(2) });
    const later = goal({ id: 'later', deadline: daysFromNow(30) });
    const newest = goal({ id: 'newest', createdAt: daysFromNow(0) });
    const oldest = goal({ id: 'oldest', createdAt: daysFromNow(-7) });
    const ranked = rankGoals([oldest, later, newest, soon, overdue], NOW);
    expect(ranked.map((g) => g.id)).toEqual([
      'overdue',
      'soon',
      'later',
      'newest',
      'oldest',
    ]);
  });

  it('treats an invalid deadline as no deadline and does not mutate input', () => {
    const bad = goal({
      id: 'bad',
      deadline: 'nope',
      createdAt: daysFromNow(-1),
    });
    const soon = goal({ id: 'soon', deadline: daysFromNow(2) });
    const input = [bad, soon];
    expect(rankGoals(input, NOW).map((g) => g.id)).toEqual(['soon', 'bad']);
    expect(input.map((g) => g.id)).toEqual(['bad', 'soon']);
  });

  it('is stable for equal keys', () => {
    const a = goal({ id: 'a' });
    const b = goal({ id: 'b' });
    expect(rankGoals([a, b], NOW).map((g) => g.id)).toEqual(['a', 'b']);
  });
});

describe('deadlineFromPreset', () => {
  it('returns null for none', () => {
    expect(deadlineFromPreset('none', NOW)).toBeNull();
  });

  it('clamps one month to the end of a shorter month', () => {
    expect(deadlineFromPreset('1m', new Date(2026, 0, 31))).toEqual(
      new Date(2026, 1, 28),
    );
  });

  it('adds seven calendar days across a year boundary', () => {
    expect(deadlineFromPreset('1w', new Date(2026, 11, 28))).toEqual(
      new Date(2027, 0, 4),
    );
  });

  it('adds three months', () => {
    expect(deadlineFromPreset('3m', new Date(2026, 10, 30))).toEqual(
      new Date(2027, 1, 28),
    );
  });
});

describe('createGoal', () => {
  it('cycles tints by existing count', () => {
    const existing = Array.from({ length: 7 }, (_, i) => goal({ id: `e${i}` }));
    const created = createGoal('Ship it', NO_DEADLINE, existing, NOW, 'new');
    expect(created.tint).toBe('teal');
    expect(created.tint).toBe(TINT_ORDER[1]);
    expect(created).toMatchObject({
      id: 'new',
      text: 'Ship it',
      createdAt: NOW.toISOString(),
      deadline: null,
    });
  });

  it('stores the deadline and the start of a range', () => {
    const when = {
      deadline: new Date(2026, 5, 29).toISOString(),
      deadlineEarliest: new Date(2026, 5, 22).toISOString(),
    };
    const created = createGoal('Ship it', when, [], NOW, 'new');
    expect(created).toMatchObject(when);
  });

  it('leaves the range start out when there is none', () => {
    const created = createGoal('Ship it', NO_DEADLINE, [], NOW, 'new');
    expect(created).not.toHaveProperty('deadlineEarliest');
  });
});

describe('matchesQuery', () => {
  it('matches case-insensitively with every word as a substring', () => {
    expect(matchesQuery(goal(), 'cuda  LEARN')).toBe(true);
  });

  it('fails when any word is missing', () => {
    expect(matchesQuery(goal(), 'cuda go')).toBe(false);
  });

  it('matches everything for a blank query', () => {
    expect(matchesQuery(goal(), '  ')).toBe(true);
  });
});

describe('bubbleDiameter', () => {
  it('is 84 without a deadline', () => {
    expect(bubbleDiameter(goal(), NOW)).toBe(84);
  });

  it('is 128 when overdue', () => {
    expect(bubbleDiameter(goal({ deadline: daysFromNow(-1) }), NOW)).toBe(128);
  });

  it('shrinks linearly to 80 at 90 days', () => {
    expect(bubbleDiameter(goal({ deadline: daysFromNow(90) }), NOW)).toBe(80);
    expect(bubbleDiameter(goal({ deadline: daysFromNow(45) }), NOW)).toBe(104);
    expect(bubbleDiameter(goal({ deadline: daysFromNow(400) }), NOW)).toBe(80);
  });

  it('treats an invalid deadline as none', () => {
    const d = bubbleDiameter(goal({ deadline: 'nope' }), NOW);
    expect(d).toBe(84);
    expect(Number.isNaN(d)).toBe(false);
  });
});

describe('renameGoal and deleteGoal', () => {
  const a = goal({ id: 'a', text: 'A' });
  const b = goal({ id: 'b', text: 'B' });

  it('renames without mutating', () => {
    const input = [a, b];
    const out = renameGoal(input, 'a', 'Z');
    expect(out.map((g) => g.text)).toEqual(['Z', 'B']);
    expect(a.text).toBe('A');
    expect(input[0]).toBe(a);
  });

  it('deletes without mutating', () => {
    const input = [a, b];
    expect(deleteGoal(input, 'a')).toEqual([b]);
    expect(input).toHaveLength(2);
  });

  it('ignores unknown ids', () => {
    expect(renameGoal([a, b], 'x', 'Z')).toEqual([a, b]);
    expect(deleteGoal([a, b], 'x')).toEqual([a, b]);
  });
});

describe('newGoalId', () => {
  it('returns distinct non-empty ids', () => {
    const ids = new Set(Array.from({ length: 50 }, () => newGoalId()));
    expect(ids.size).toBe(50);
    for (const id of ids) expect(id.length).toBeGreaterThan(0);
  });
});

describe('goalTextError', () => {
  it('words the two rejection reasons', () => {
    expect(goalTextError('empty')).toBe('Type a goal first');
    expect(goalTextError('too-long')).toBe(
      `Keep it to ${MAX_GOAL_LENGTH} characters or fewer`,
    );
  });
});
