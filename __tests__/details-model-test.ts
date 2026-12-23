import {
  daysLeftWords,
  edits,
  historyEntries,
  isQuiet,
  milestoneStatus,
  milestoneStatusWords,
  stepGroups,
  timeElapsed,
  whyReminder,
} from '@/components/details/model';
import {
  type Goal,
  type GoalDetails,
  type HistoryEntry,
  type Step,
  updateGoal,
} from '@/goals/goals';

const NOW = new Date('2026-12-21T12:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;

const ago = (days: number) =>
  new Date(NOW.getTime() - days * DAY).toISOString();

function step(id: string, order: number, milestoneId?: string): Step {
  const s: Step = { id, text: id, createdAt: ago(3), order };
  if (milestoneId) s.milestoneId = milestoneId;
  return s;
}

const base: Goal = {
  id: 'g',
  text: 'Calabi-Yau ML',
  createdAt: ago(10),
  deadline: null,
  tint: 'purple',
};

const planned: Goal = {
  ...base,
  milestones: [
    { id: 'm2', title: 'Train a model', order: 1 },
    { id: 'm1', title: 'Learn the math', order: 0 },
    { id: 'm3', title: 'Write it up', order: 2 },
  ],
  steps: [
    step('loose', 0),
    step('a', 1, 'm1'),
    step('b', 2, 'm2'),
    step('c', 3, 'm2'),
    step('lost', 4, 'gone'),
  ],
  history: [
    { id: 'h1', text: 'x', doneAt: ago(1), milestoneId: 'm1' },
    { id: 'h2', text: 'y', doneAt: ago(1), milestoneId: 'm1' },
  ],
};

const apply = (goal: Goal, patch: GoalDetails): Goal =>
  updateGoal([goal], goal.id, patch)[0] as Goal;

describe('stepGroups', () => {
  it('puts loose steps first, then milestones in order, with progress', () => {
    const groups = stepGroups(planned);
    expect(
      groups.map((g) => [
        g.milestone?.id ?? null,
        g.steps.map((s) => s.id),
        g.done,
        g.total,
      ]),
    ).toEqual([
      [null, ['loose', 'lost'], 0, 2],
      ['m1', ['a'], 2, 3],
      ['m2', ['b', 'c'], 0, 2],
      ['m3', [], 0, 0],
    ]);
  });

  it('adds an empty ungrouped group only when asked', () => {
    const goal = { ...planned, steps: [step('a', 0, 'm1')] };
    expect(stepGroups(goal)[0]?.milestone?.id).toBe('m1');
    expect(stepGroups(goal, { withUngrouped: true })[0]?.milestone).toBeNull();
  });
});

describe('milestoneStatus', () => {
  it('is the first milestone with open steps', () => {
    expect(milestoneStatus(planned)).toEqual({ current: 1, total: 3 });
    const later = { ...planned, steps: [step('c', 0, 'm2')] };
    expect(milestoneStatus(later)).toEqual({ current: 2, total: 3 });
  });

  it('counts an empty milestone as not done yet', () => {
    const goal = {
      ...planned,
      steps: [],
      history: [
        { id: 'h1', text: 'x', doneAt: ago(1), milestoneId: 'm1' },
        { id: 'h2', text: 'x', doneAt: ago(1), milestoneId: 'm2' },
      ],
    };
    expect(milestoneStatus(goal)).toEqual({ current: 3, total: 3 });
  });

  it('is null without milestones and words the done state', () => {
    expect(milestoneStatus(base)).toBeNull();
    const done = {
      ...base,
      milestones: [{ id: 'm1', title: 'Only', order: 0 }],
      history: [{ id: 'h', text: 'x', doneAt: ago(1), milestoneId: 'm1' }],
    };
    const status = milestoneStatus(done);
    expect(status).toEqual({ current: null, total: 1 });
    expect(milestoneStatusWords({ current: 2, total: 4 })).toBe(
      'Milestone 2 of 4',
    );
    expect(milestoneStatusWords({ current: null, total: 3 })).toBe(
      'All milestones done',
    );
  });
});

describe('milestone edits', () => {
  it('adds and renames a milestone', () => {
    let goal = apply(base, edits.addMilestone(base, 'Learn', 'm1'));
    goal = apply(goal, edits.addMilestone(goal, 'Build', 'm2'));
    goal = apply(goal, edits.renameMilestone(goal, 'm2', 'Build it'));
    expect(goal.milestones).toEqual([
      { id: 'm1', title: 'Learn', order: 0 },
      { id: 'm2', title: 'Build it', order: 1 },
    ]);
  });

  it('keeps the steps of a deleted milestone, ungrouped, and undoes', () => {
    const removed = apply(planned, edits.removeMilestone(planned, 'm2'));
    expect(removed.milestones?.map((m) => m.id)).toEqual(['m1', 'm3']);
    expect(removed.steps?.find((s) => s.id === 'b')?.milestoneId).toBe(
      undefined,
    );
    expect(stepGroups(removed)[0]?.steps.map((s) => s.id)).toEqual([
      'loose',
      'b',
      'c',
      'lost',
    ]);
    const milestone = planned.milestones?.[0];
    if (!milestone) throw new Error('missing');
    const back = apply(
      removed,
      edits.restoreMilestone(removed, milestone, ['b', 'c']),
    );
    expect(
      stepGroups(back).find((g) => g.milestone?.id === 'm2')?.steps,
    ).toHaveLength(2);
  });

  it('drops the milestones field when the last one goes', () => {
    const goal = { ...base, milestones: [{ id: 'm', title: 'M', order: 0 }] };
    expect('milestones' in apply(goal, edits.removeMilestone(goal, 'm'))).toBe(
      false,
    );
  });

  it('arranges steps and milestones from a layout', () => {
    const goal = apply(
      planned,
      edits.arrange(planned, [
        { milestoneId: null, stepIds: ['c'] },
        { milestoneId: 'm3', stepIds: ['loose'] },
        { milestoneId: 'm1', stepIds: ['b', 'a'] },
        { milestoneId: 'm2', stepIds: [] },
      ]),
    );
    expect(
      stepGroups(goal).map((g) => [
        g.milestone?.id ?? null,
        g.steps.map((s) => s.id),
      ]),
    ).toEqual([
      [null, ['c', 'lost']],
      ['m3', ['loose']],
      ['m1', ['b', 'a']],
      ['m2', []],
    ]);
  });

  it('moves one step to the end of another milestone', () => {
    const goal = apply(planned, edits.moveStepTo(planned, 'loose', 'm2'));
    expect(
      stepGroups(goal)
        .find((g) => g.milestone?.id === 'm2')
        ?.steps.map((s) => s.id),
    ).toEqual(['b', 'c', 'loose']);
    const back = apply(goal, edits.moveStepTo(goal, 'b', null));
    expect(stepGroups(back)[0]?.steps.map((s) => s.id)).toEqual(['lost', 'b']);
  });

  it('adds a step into a milestone', () => {
    const goal = apply(planned, edits.addStep(planned, 'new', 'm3'));
    expect(
      stepGroups(goal)
        .find((g) => g.milestone?.id === 'm3')
        ?.steps.map((s) => s.text),
    ).toEqual(['new']);
  });
});

describe('finishStep', () => {
  it('remembers the milestone, resources and when the step was added', () => {
    const withLinks: Goal = {
      ...planned,
      steps: [
        { ...step('a', 0, 'm1'), resources: [{ id: 'r', title: 'Notes' }] },
      ],
    };
    const goal = apply(
      withLinks,
      edits.finishStep(withLinks, withLinks.steps?.[0] as Step, 'e1'),
    );
    const entry = goal.history?.find((e) => e.id === 'e1');
    expect(entry).toMatchObject({
      text: 'a',
      stepId: 'a',
      addedAt: ago(3),
      milestoneId: 'm1',
      milestoneTitle: 'Learn the math',
      resources: [{ id: 'r', title: 'Notes' }],
    });
    expect(goal.steps).toEqual([]);
  });
});

describe('setResources', () => {
  it('sets and clears resources on a step or an entry', () => {
    const links = [{ id: 'r', url: 'https://a.com' }];
    let goal = apply(
      planned,
      edits.setResources(planned, { kind: 'step', id: 'a' }, links),
    );
    expect(goal.steps?.find((s) => s.id === 'a')?.resources).toEqual(links);
    goal = apply(goal, edits.setResources(goal, { kind: 'step', id: 'a' }, []));
    expect('resources' in (goal.steps?.find((s) => s.id === 'a') ?? {})).toBe(
      false,
    );
    goal = apply(
      goal,
      edits.setResources(goal, { kind: 'entry', id: 'h1' }, links),
    );
    expect(goal.history?.find((e) => e.id === 'h1')?.resources).toEqual(links);
  });
});

describe('why reminder', () => {
  it('shows the why when the deadline passed or a week went quiet', () => {
    const fresh = { ...base, why: 'Real research', createdAt: ago(2) };
    expect(whyReminder(fresh, NOW)).toBeNull();
    expect(whyReminder({ ...fresh, deadline: ago(1) }, NOW)).toBe(
      'Real research',
    );
    expect(whyReminder({ ...fresh, createdAt: ago(8) }, NOW)).toBe(
      'Real research',
    );
    expect(
      whyReminder(
        {
          ...fresh,
          createdAt: ago(30),
          history: [{ id: 'h', text: 'x', doneAt: ago(2) }],
        },
        NOW,
      ),
    ).toBeNull();
  });

  it('stays hidden without a why', () => {
    expect(whyReminder({ ...base, deadline: ago(1) }, NOW)).toBeNull();
  });

  it('ignores carried-over updates when judging quiet', () => {
    expect(
      isQuiet(
        {
          ...base,
          createdAt: ago(30),
          history: [
            { id: 'h', text: 'Update', doneAt: ago(1), kind: 'update' },
          ],
        },
        NOW,
      ),
    ).toBe(true);
  });
});

describe('timeElapsed', () => {
  const due = (createdAt: string, deadline: string | null): Goal => ({
    ...base,
    createdAt,
    deadline,
  });

  it('is null without a deadline or with dates it cannot read', () => {
    expect(timeElapsed(due(ago(10), null), NOW)).toBeNull();
    expect(timeElapsed(due(ago(10), 'soon'), NOW)).toBeNull();
    expect(timeElapsed(due('long ago', ago(-1)), NOW)).toBeNull();
  });

  it('runs from the day the goal was made to its deadline', () => {
    expect(timeElapsed(due(ago(0), ago(-10)), NOW)).toBe(0);
    expect(timeElapsed(due(ago(5), ago(-5)), NOW)).toBe(0.5);
    expect(timeElapsed(due(ago(10), ago(2)), NOW)).toBe(1);
  });

  it('copes with a deadline before the goal was made', () => {
    expect(timeElapsed(due(ago(1), ago(3)), NOW)).toBe(1);
    expect(timeElapsed(due(ago(-3), ago(-1)), NOW)).toBe(0);
  });
});

describe('daysLeftWords', () => {
  const words = (deadline: string | null) =>
    daysLeftWords({ ...base, deadline }, NOW);

  it('counts calendar days to the deadline', () => {
    expect(words(ago(-12))).toBe('12 days left');
    expect(words(ago(-1))).toBe('1 day left');
    expect(words(ago(-0.01))).toBe('Due today');
  });

  it('counts the days since a missed one', () => {
    expect(words(ago(0.01))).toBe('Just passed');
    expect(words(ago(1))).toBe('1 day over');
    expect(words(ago(3))).toBe('3 days over');
  });

  it('is null without a deadline it can read', () => {
    expect(words(null)).toBeNull();
    expect(words('soon')).toBeNull();
  });
});

describe('historyEntries', () => {
  it('lists finished steps oldest first', () => {
    const goal: Goal = {
      ...base,
      history: [
        { id: 'new', text: 'new', doneAt: ago(1) },
        { id: 'old', text: 'old', doneAt: ago(4) },
        { id: 'bad', text: 'bad', doneAt: 'never' },
      ],
    };
    expect(historyEntries(goal).map((entry) => entry.id)).toEqual([
      'old',
      'new',
    ]);
  });
});

describe('undoFinish', () => {
  it('puts a finished step back exactly as it was', () => {
    const target = planned.steps?.[1] as Step;
    const done = apply(planned, edits.finishStep(planned, target, 'e1'));
    expect(done.steps).not.toContainEqual(target);
    const undone = apply(done, edits.undoFinish(done, target, 'e1'));
    expect(stepGroups(undone)).toEqual(stepGroups(planned));
    expect(undone.history).toEqual(planned.history);
  });
});

describe('unfinish', () => {
  const entryOf = (goal: Goal, id: string) =>
    goal.history?.find((e) => e.id === id) as HistoryEntry;

  it('puts a step back in its place, day and milestone', () => {
    const due = new Date(2026, 11, 24).toISOString();
    const goal = apply(planned, edits.setDue(planned, 'b', due));
    const target = goal.steps?.find((s) => s.id === 'b') as Step;
    const done = apply(goal, edits.finishStep(goal, target, 'e1'));
    const back = apply(done, edits.unfinish(done, entryOf(done, 'e1')));
    expect(back.steps).toContainEqual(target);
    expect(stepGroups(back)).toEqual(stepGroups(goal));
    expect(back.history).toEqual(goal.history);
  });

  it('keeps what was written on how it went', () => {
    const target = planned.steps?.[1] as Step;
    let goal = apply(planned, edits.finishStep(planned, target, 'e1'));
    goal = apply(goal, edits.editEntry(goal, 'e1', { note: 'Went well' }));
    goal = apply(goal, edits.unfinish(goal, entryOf(goal, 'e1')));
    const open = goal.steps?.find((s) => s.id === target.id) as Step;
    goal = apply(goal, edits.finishStep(goal, open, 'e2'));
    expect(entryOf(goal, 'e2').note).toBe('Went well');
  });

  it('opens a step added straight to history, without a lost milestone', () => {
    const entry = { id: 'h9', text: 'z', doneAt: ago(1), milestoneId: 'gone' };
    const goal = { ...planned, history: [entry] };
    const back = apply(goal, edits.unfinish(goal, entry));
    expect(back.history).toEqual([]);
    expect(back.steps?.at(-1)).toEqual({
      id: 'h9',
      text: 'z',
      createdAt: entry.doneAt,
      order: 5,
    });
  });
});
