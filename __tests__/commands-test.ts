import {
  type CommandContext,
  readCommand,
  takeBack,
} from '@/commands/commands';
import type { Goal, Step } from '@/goals/goals';

// A Saturday.
const NOW = new Date(2026, 11, 26, 10, 0, 0);

const step = (id: string, text: string, order = 0): Step => ({
  id,
  text,
  order,
  createdAt: NOW.toISOString(),
});
const goal = (id: string, text: string, more: Partial<Goal> = {}): Goal => ({
  id,
  text,
  createdAt: NOW.toISOString(),
  deadline: null,
  tint: 'teal',
  ...more,
});

const GOALS = [
  goal('run', 'Run a half marathon', {
    steps: [step('shoes', 'Buy running shoes'), step('plan', 'Pick a plan', 1)],
    notes: 'Start slow',
  }),
  goal('cuda', 'Learn CUDA basics', { steps: [step('book', 'Buy a book')] }),
  goal('guitar', 'Learn guitar'),
  goal('old', 'Run a mile', { doneAt: NOW.toISOString() }),
];

const context = (more: Partial<CommandContext> = {}): CommandContext => ({
  goals: GOALS,
  now: NOW,
  openId: null,
  picked: {},
  ...more,
});
const read = (input: string, more?: Partial<CommandContext>) =>
  readCommand(input, context(more));
/** The goals after a command that is ready to run. */
const run = (input: string, more?: Partial<CommandContext>) => {
  const { plan, message } = read(input, more);
  if (!plan) throw new Error(`Not ready: ${message}`);
  return plan.run(GOALS, NOW);
};
const find = (goals: Goal[], id: string) => goals.find((g) => g.id === id);
const labels = (input: string, more?: Partial<CommandContext>) =>
  read(input, more).suggestions.map((s) => s.label);
const day = (iso?: string | null) => iso && new Date(iso).toDateString();

describe('finding the command', () => {
  it('lists every command, then the ones that fit', () => {
    expect(labels('/')).toHaveLength(11);
    expect(labels('/de')).toEqual(['/delete']);
    expect(labels('/d')).toEqual(['/done', '/due', '/delete']);
    expect(labels('/add s')).toEqual(['/add step']);
  });

  it('keeps the words when /add does not say what', () => {
    const { suggestions, plan } = read('/add learn to surf');
    expect(plan).toBeUndefined();
    expect(suggestions[0]?.value).toBe('/add goal learn to surf');
  });

  it('says when there is no such command', () => {
    expect(read('/fly away')).toMatchObject({
      message: 'There is no /fly command.',
      wrong: true,
    });
  });
});

describe('adding', () => {
  it('adds a goal with its deadline', () => {
    const added = run('/add goal Learn to surf by june 3').at(-1);
    expect(added?.text).toBe('Learn to surf');
    expect(day(added?.deadline)).toBe('Thu Jun 03 2027');
  });

  it('keeps an @ in a new goal as text, and refuses a long name', () => {
    expect(run('/add goal Dinner @ home').at(-1)?.text).toBe('Dinner @ home');
    expect(read(`/add goal ${'long '.repeat(8)}`).wrong).toBe(true);
  });

  it('adds a step to the goal after the @, on its day', () => {
    const reading = read('/add step stretch well fri @ marathon');
    expect(reading.plan?.preview).toBe(
      'Add "stretch well" to Run a half marathon · Fri',
    );
    const steps = find(
      run('/add step stretch well fri @ marathon'),
      'run',
    )?.steps;
    expect(steps?.at(-1)?.text).toBe('stretch well');
    expect(day(steps?.at(-1)?.due)).toBe('Fri Jan 01 2027');
  });

  it.each([
    '/add step stretch @marathon',
    '/add step stretch @ Run a half marathon',
    '/add step "stretch" @ "run a half marathon"',
    '/ADD  step   stretch  @  half',
  ])('reads %s', (input) => {
    expect(find(run(input), 'run')?.steps?.at(-1)?.text).toBe('stretch');
  });

  it('leaves an @ inside a word alone', () => {
    const steps = find(
      run('/add step email sam@school.com @ guitar'),
      'guitar',
    )?.steps;
    expect(steps?.[0]?.text).toBe('email sam@school.com');
  });

  it('asks for the goal, unless one is open', () => {
    const asked = read('/add step stretch fri');
    expect(asked.plan).toBeUndefined();
    expect(asked.message).toBe('Which goal?');
    expect(asked.suggestions[0]?.value).toBe(
      '/add step stretch fri @ Run a half marathon',
    );
    const steps = find(
      run('/add step stretch', { openId: 'guitar' }),
      'guitar',
    )?.steps;
    expect(steps).toHaveLength(1);
  });

  it('never guesses between goals, or adds to one that is not there', () => {
    expect(read('/add step practice @ learn').plan).toBeUndefined();
    expect(labels('/add step practice @ learn')).toEqual([
      'Learn CUDA basics',
      'Learn guitar',
    ]);
    // Not even to the open goal, and a done goal is not there.
    expect(read('/add step x @ mile', { openId: 'run' })).toMatchObject({
      message: 'No goal matches "mile".',
      wrong: true,
    });
  });

  it('tells goals of the same name apart by the one picked', () => {
    const goals = [goal('a', 'Read'), goal('b', 'Read')];
    expect(read('/add step x @ Read', { goals }).suggestions).toHaveLength(2);
    const picked = read('/add step x @ Read', {
      goals,
      picked: { goalId: 'b' },
    });
    expect(find(picked.plan?.run(goals, NOW) ?? [], 'b')?.steps).toHaveLength(
      1,
    );
  });

  it('adds a milestone, a note under the others, and a why', () => {
    const milestones = find(
      run('/add milestone Base @ half'),
      'run',
    )?.milestones;
    expect(milestones?.[0]?.title).toBe('Base');
    expect(find(run('/add note knee is ok today @ half'), 'run')?.notes).toBe(
      'Start slow\nknee is ok today',
    );
    expect(find(run('/add why for fun @ half'), 'run')?.why).toBe('for fun');
  });

  it('logs something already done, today or yesterday', () => {
    const today = find(run('/log ran 5k @ half'), 'run')?.history?.[0];
    expect(today?.text).toBe('ran 5k');
    const before = find(run('/log ran 5k yesterday @ half'), 'run')
      ?.history?.[0];
    expect(before?.text).toBe('ran 5k');
    expect(day(before?.doneAt)).toBe('Fri Dec 25 2026');
  });
});

describe('changing', () => {
  it('finishes a step by part of its name', () => {
    const run_ = find(run('/done shoes'), 'run');
    expect(run_?.steps?.map((s) => s.id)).toEqual(['plan']);
    expect(run_?.history?.[0]?.text).toBe('Buy running shoes');
  });

  it('asks when several steps fit, and the open goal comes first', () => {
    expect(labels('/done buy')).toEqual(['Buy running shoes', 'Buy a book']);
    expect(find(run('/done buy', { openId: 'cuda' }), 'cuda')?.steps).toEqual(
      [],
    );
    expect(find(run('/done buy @ cuda'), 'cuda')?.steps).toEqual([]);
  });

  it('needs an @ for a whole goal, even an open one', () => {
    expect(read('/done ', { openId: 'run' }).plan).toBeUndefined();
    expect(read('/delete ', { openId: 'run' }).plan).toBeUndefined();
    expect(find(run('/done @ guitar'), 'guitar')?.doneAt).toBeTruthy();
    expect(find(run('/delete @ guitar'), 'guitar')).toBeUndefined();
  });

  it('moves a step to a day, or to later', () => {
    const due = (input: string) =>
      find(run(input), 'run')?.steps?.find((s) => s.id === 'shoes')?.due;
    expect(day(due('/due shoes sunday'))).toBe('Sun Dec 27 2026');
    expect(day(due('/due shoes in 2 weeks @ half'))).toBe('Sat Jan 09 2027');
    expect(due('/due shoes none')).toBeUndefined();
  });

  it('moves the deadline of a goal, or takes it off', () => {
    const deadline = (input: string) => find(run(input), 'guitar')?.deadline;
    expect(day(deadline('/due july 1 @ guitar'))).toBe('Thu Jul 01 2027');
    expect(deadline('/due none @ guitar')).toBeNull();
    expect(find(run('/due 2-3 weeks @ guitar'), 'guitar')).toHaveProperty(
      'deadlineEarliest',
    );
  });

  it('asks for a missing day, and leaves room for it before the @', () => {
    expect(read('/due shoes').message).toMatch(/^When\?/);
    expect(read('/due @ guitar').message).toMatch(/^When\?/);
    const [first] = read('/due buy @ half').suggestions;
    expect(first?.value).toBe('/due Buy running shoes  @ half');
    expect(first?.value.slice(0, first.cursor)).toBe('/due Buy running shoes ');
  });

  it('focuses and renames', () => {
    expect(find(run('/focus @ guitar'), 'guitar')?.pinned).toBe(true);
    expect(
      find(run('/focus shoes'), 'run')?.steps?.find((s) => s.focus)?.id,
    ).toBe('shoes');
    expect(find(run('/rename Play guitar @ guitar'), 'guitar')?.text).toBe(
      'Play guitar',
    );
  });

  it('only shows an example until something is typed', () => {
    expect(read('/rename ').message).toBe('Like: /rename Run a marathon @ run');
    expect(read('/rename ').wrong).toBeFalsy();
  });
});

it.each([
  '/add goal Learn to surf',
  '/add step stretch @ half',
  '/done shoes',
  '/focus shoes',
  '/delete @ guitar',
  '/done @ guitar',
])('takes back %s', (input) => {
  const after = run(input);
  const sorted = (goals: Goal[]) =>
    [...goals].sort((a, b) => a.id.localeCompare(b.id));
  expect(sorted(takeBack(after, GOALS, after))).toEqual(sorted(GOALS));
});

describe('asking an AI', () => {
  const ai = (text: string, more: Partial<CommandContext> = {}) =>
    readCommand(text, context({ ai: true, ...more }));

  test('leads to the AI app and changes nothing here', () => {
    for (const kind of ['setup', 'plan', 'check-in']) {
      const { plan } = ai(`/${kind}`);
      expect(plan?.ask).toEqual({ kind });
      expect(plan?.preview).toContain('Open your AI to');
      expect(plan?.run(GOALS, NOW)).toEqual(GOALS);
    }
    expect(ai('/plan my trip')).toMatchObject({ wrong: true });
  });

  test('refines a goal, with or without an @, or the open one', () => {
    const guitar = { kind: 'refine', goal: 'Learn guitar' };
    expect(ai('/refine guitar').plan?.ask).toEqual(guitar);
    expect(ai('/refine @ guitar').plan?.ask).toEqual(guitar);
    expect(ai('/refine ', { openId: 'guitar' }).plan?.ask).toEqual(guitar);
    expect(ai('/refine learn').message).toBe('Which goal?');
    expect(ai('/refine piano')).toMatchObject({ wrong: true });
  });

  test('is not offered when no AI app can reach the goals', () => {
    expect(readCommand('/setup', context())).toMatchObject({ wrong: true });
    expect(readCommand('/', context()).suggestions).toHaveLength(11);
    expect(ai('/').suggestions).toHaveLength(15);
  });
});
