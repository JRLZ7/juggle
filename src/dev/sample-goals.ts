import {
  type Goal,
  type HistoryEntry,
  type Milestone,
  type Step,
  TINT_ORDER,
} from '@/goals/goals';
import type { Resource } from '@/goals/resources';

/** Marks goals made by the dev tools, so they never touch real ones. */
const SAMPLE_PREFIX = 'sample-';

/** How long ago "Miss a deadline" sets it: longer than one clock tick. */
const MISSED_AGO_MS = 2 * 60_000;

/** A link, or a name alone for a placeholder. */
type SampleResource = { title?: string; url?: string };
/** Text, or text with the day to do it (days from now) and its resources. */
type SampleStep =
  string | { text: string; day?: number; links?: SampleResource[] };

interface SampleDone {
  text: string;
  daysAgo: number;
  note?: string;
  /** Title of its milestone. */
  in?: string;
}

interface Sample {
  text: string;
  /** Days since it was made. */
  age: number;
  /** Days until the deadline (negative is past), or a range of days. */
  due?: number | [earliest: number, latest: number];
  why?: string;
  notes?: string;
  /** Steps outside any milestone. */
  steps?: SampleStep[];
  milestones?: { title: string; steps: SampleStep[] }[];
  done?: SampleDone[];
}

/** Goals in every state worth looking at, the most telling ones first. */
const SAMPLES: readonly Sample[] = [
  {
    // Milestones, links, placeholders and a busy history.
    text: 'Calabi-Yau ML paper',
    age: 40,
    due: 24,
    why: 'I want to do real research before college.',
    notes:
      'Work on this right after dinner.\nIf I get stuck on the math for 20 minutes, write the question down and move on.',
    milestones: [
      {
        title: 'Learn the math',
        steps: [
          {
            text: 'Read the deep learning paper',
            day: 0,
            links: [
              { url: 'https://arxiv.org/abs/1708.07907' },
              { title: 'Reading notes' },
            ],
          },
          { text: 'Work one example by hand', day: 2 },
        ],
      },
      {
        title: 'Run a baseline',
        steps: [
          { text: 'Download the CICY dataset', day: 4 },
          'Train a small network',
          {
            text: 'Call mentor about results',
            day: 12,
            links: [{ title: 'Meeting notes' }],
          },
        ],
      },
      {
        title: 'Write it up',
        steps: [
          { text: 'Draft the introduction', links: [{ title: 'Draft doc' }] },
        ],
      },
    ],
    done: [
      { text: 'Pick a topic', daysAgo: 21, note: 'Geometry plus ML won.' },
      {
        text: 'Watch a manifolds lecture',
        daysAgo: 9,
        in: 'Learn the math',
        note: 'Charts finally make sense.',
      },
      {
        text: 'Email a professor',
        daysAgo: 4,
        note: 'She replied the same day!',
      },
      { text: 'Learn what a CICY is', daysAgo: 1, in: 'Learn the math' },
      { text: 'Skim two survey papers', daysAgo: 1, in: 'Learn the math' },
    ],
  },
  {
    // Due very soon: the biggest bubble.
    text: 'College essay draft',
    age: 18,
    due: 2,
    why: 'It is the one part that sounds like me.',
    steps: [
      { text: 'Rewrite the opening', day: 0, links: [{ title: 'Draft doc' }] },
      { text: 'Cut it to 650 words', day: 0 },
      { text: 'Ask Maya to read it', day: 1 },
    ],
    done: [
      { text: 'List ten story ideas', daysAgo: 12 },
      { text: 'Write a messy first draft', daysAgo: 3, note: '900 words.' },
    ],
  },
  {
    // No steps yet: the empty card.
    text: 'Start a coding club',
    age: 1,
  },
  {
    // Already missed, so "Your why" shows. It does not burst.
    text: 'Science fair poster',
    age: 30,
    due: -3,
    why: 'I promised my team we would finish.',
    // The first one was missed.
    steps: [{ text: 'Print the graphs', day: -2 }, 'Write the conclusion'],
    done: [{ text: 'Collect all the data', daysAgo: 8 }],
  },
  {
    // A range for a deadline.
    text: 'Learn CUDA basics',
    age: 14,
    due: [14, 21],
    steps: [
      {
        text: 'Read chapter 1',
        day: 3,
        links: [{ url: 'https://docs.nvidia.com/cuda/' }],
      },
      { text: 'Write a vector add', day: 8 },
      'Time it against the CPU',
    ],
    done: [{ text: 'Get GPU access', daysAgo: 6 }],
  },
  {
    // A long list of steps, for scrolling.
    text: 'Run a half marathon',
    age: 35,
    due: 75,
    why: 'To prove I can stick with something hard.',
    notes: 'Tuesday, Thursday and Saturday mornings.',
    milestones: [
      {
        title: 'Run 5 km',
        steps: [
          { text: 'Run 4 km easy', day: 1 },
          { text: 'Run 5 km without stopping', day: 5 },
        ],
      },
      {
        title: 'Run 10 km',
        steps: ['Run 7 km', 'Run 8 km', 'Try a hill day', 'Run 10 km'],
      },
      {
        title: 'Race day',
        steps: ['Sign up for the race', 'Run 16 km', 'Rest for a week'],
      },
    ],
    done: [
      { text: 'Buy proper shoes', daysAgo: 28 },
      { text: 'Run 2 km', daysAgo: 16, in: 'Run 5 km' },
      { text: 'Run 3 km', daysAgo: 5, in: 'Run 5 km', note: 'Legs felt good.' },
    ],
  },
  {
    text: 'AP Physics final',
    age: 10,
    due: 6,
    steps: [
      { text: 'Redo the momentum problems', day: 0 },
      {
        text: 'Make a formula sheet',
        day: 2,
        links: [{ title: 'Formula sheet' }],
      },
      { text: 'Take a practice test', day: 4 },
    ],
    // A gold day, and both greens.
    done: [
      { text: 'Review unit 1', daysAgo: 6 },
      ...Array.from({ length: 10 }, (_, i) => ({
        text: `Solve practice problem ${i + 1}`,
        daysAgo: 4,
      })),
      { text: 'Review unit 2', daysAgo: 2 },
      { text: 'Watch the waves lecture', daysAgo: 2 },
      { text: 'Review unit 3', daysAgo: 1 },
      { text: 'Redo quiz 3', daysAgo: 1 },
      { text: 'Ask about question 7', daysAgo: 1 },
      { text: 'Fix old homework', daysAgo: 1 },
      { text: 'Make flashcards', daysAgo: 1 },
      { text: 'Quiz myself', daysAgo: 1 },
    ],
  },
  {
    // Untouched for weeks, with no deadline.
    text: 'Learn guitar',
    age: 60,
    why: 'Playing with friends looks fun.',
    steps: ['Learn the G chord', 'Play one full song'],
    done: [{ text: 'Tune the guitar', daysAgo: 45 }],
  },
  {
    text: 'Summer internship',
    age: 12,
    due: 40,
    steps: [
      { text: 'Update my resume', links: [{ title: 'Resume' }] },
      'List ten places to apply',
      'Ask for a reference',
    ],
  },
  {
    // Every step finished.
    text: 'Fix my bike',
    age: 9,
    due: 12,
    done: [
      { text: 'Order a new chain', daysAgo: 7 },
      { text: 'Put the chain on', daysAgo: 1 },
    ],
  },
  {
    // The longest name that fits.
    text: 'Volunteer at the food bank now',
    age: 5,
    due: 30,
    steps: ['Fill in the sign-up form'],
  },
  {
    // Over a year of history, for the Year view.
    text: 'Read 40 books',
    age: 420,
    due: 100,
    steps: ['Finish the current book', 'Pick the next one'],
    done: Array.from({ length: 30 }, (_, i) => ({
      text: `Finish book ${i + 1}`,
      // Slow and busy spells, a few on the same day.
      daysAgo: Math.round(400 - i * 13 - (i % 5) * 4 + (i % 3) * 6),
    })),
  },
];

/** Plain goals that only fill the field. */
const FILLERS: readonly string[] = [
  'Learn Spanish',
  'Build a portfolio site',
  'Save for a laptop',
  'Cook five dinners',
  'Get a driver license',
  'Start a podcast',
  'Learn to swim',
  'Debate tournament',
  'Clean out my room',
  'Launch my app',
  'Chess rating 1200',
  'Plan the spring trip',
  'Calculus review',
  'Photo project',
  'Sleep by 11',
  'Write a short story',
  'Robotics qualifier',
  'Learn touch typing',
];

export const TYPICAL_COUNT = SAMPLES.length;
export const MANY_COUNT = SAMPLES.length + FILLERS.length;

function shiftDays(now: Date, days: number): Date {
  const date = new Date(now.getTime());
  date.setDate(date.getDate() + days);
  return date;
}

/** The end of a day, like a deadline typed in the app. */
function dueDay(now: Date, days: number): string {
  const date = shiftDays(now, days);
  date.setHours(23, 59, 0, 0);
  return date.toISOString();
}

function buildGoal(sample: Sample, index: number, now: Date): Goal {
  const id = `${SAMPLE_PREFIX}${index}`;
  const createdAt = shiftDays(now, -sample.age).toISOString();
  const goal: Goal = {
    id,
    text: sample.text,
    createdAt,
    deadline: null,
    tint: TINT_ORDER[index % TINT_ORDER.length] ?? 'purple',
  };

  if (sample.due !== undefined) {
    const [earliest, latest] = Array.isArray(sample.due)
      ? sample.due
      : [null, sample.due];
    goal.deadline = dueDay(now, latest);
    if (earliest !== null) goal.deadlineEarliest = dueDay(now, earliest);
    // Seen already, so adding samples does not set off a burst.
    if (latest < 0) goal.missedDeadline = goal.deadline;
  }
  if (sample.why) goal.why = sample.why;
  if (sample.notes) goal.notes = sample.notes;

  const steps: Step[] = [];
  const addSteps = (list: readonly SampleStep[], milestoneId?: string) => {
    list.forEach((item, order) => {
      const {
        text,
        day,
        links = [],
      }: Exclude<SampleStep, string> = typeof item === 'string'
        ? { text: item }
        : item;
      const stepId = `${id}-s${steps.length}`;
      const step: Step = { id: stepId, text, createdAt, order };
      if (milestoneId) step.milestoneId = milestoneId;
      if (day !== undefined) step.due = dueDay(now, day);
      if (links.length > 0) {
        step.resources = links.map(
          (link, i): Resource => ({ id: `${stepId}-r${i}`, ...link }),
        );
      }
      steps.push(step);
    });
  };

  const milestones = (sample.milestones ?? []).map(
    ({ title }, order): Milestone => ({ id: `${id}-m${order}`, title, order }),
  );
  addSteps(sample.steps ?? []);
  sample.milestones?.forEach((milestone, order) => {
    addSteps(milestone.steps, `${id}-m${order}`);
  });
  if (milestones.length > 0) goal.milestones = milestones;
  if (steps.length > 0) goal.steps = steps;

  if (sample.done) {
    goal.history = sample.done.map((done, i): HistoryEntry => {
      const entry: HistoryEntry = {
        id: `${id}-h${i}`,
        text: done.text,
        doneAt: shiftDays(now, -done.daysAgo).toISOString(),
        addedAt: createdAt,
      };
      if (done.note) entry.note = done.note;
      const milestone = milestones.find(({ title }) => title === done.in);
      if (milestone) {
        entry.milestoneId = milestone.id;
        entry.milestoneTitle = milestone.title;
      }
      return entry;
    });
  }
  return goal;
}

/** Sample goals with dates relative to now. */
export function sampleGoals(count: number, now: Date): Goal[] {
  const fillers = FILLERS.map((text, i): Sample => {
    const filler: Sample = { text, age: 3 + i * 2 };
    // Every third one has no deadline; the rest spread over four months.
    if (i % 3 !== 0) filler.due = 5 + i * 7;
    if (i % 2 === 0) filler.steps = ['Spend ten minutes on it'];
    return filler;
  });
  return [...SAMPLES, ...fillers]
    .slice(0, count)
    .map((sample, i) => buildGoal(sample, i, now));
}

export function isSample(goal: Goal): boolean {
  return goal.id.startsWith(SAMPLE_PREFIX);
}

export function withoutSamples(goals: readonly Goal[]): Goal[] {
  return goals.filter((goal) => !isSample(goal));
}

/** Swaps any sample goals for a fresh set, leaving real goals alone. */
export function withSamples(
  goals: readonly Goal[],
  count: number,
  now: Date,
): Goal[] {
  return [...withoutSamples(goals), ...sampleGoals(count, now)];
}

/**
 * Makes the next upcoming sample goal miss its deadline, so its bubble
 * bursts. Adds the usual samples first when none has a deadline ahead.
 */
export function withMissedDeadline(goals: readonly Goal[], now: Date): Goal[] {
  const next = (list: readonly Goal[]) =>
    list
      .filter(
        (goal) =>
          isSample(goal) &&
          goal.deadline !== null &&
          new Date(goal.deadline) > now,
      )
      .sort((a, b) => (a.deadline ?? '').localeCompare(b.deadline ?? ''))[0];

  const list = next(goals) ? goals : withSamples(goals, TYPICAL_COUNT, now);
  const target = next(list);
  return list.map((goal) => {
    if (goal !== target) return goal;
    const { deadlineEarliest: _earliest, ...rest } = goal;
    return {
      ...rest,
      deadline: new Date(now.getTime() - MISSED_AGO_MS).toISOString(),
    };
  });
}
