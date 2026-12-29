import type { Goal } from '@/goals/goals';
import { canUndo, changeWords, undoChange } from '@/goals/undo-change';

import {
  addNote,
  addPlan,
  changeGoal,
  finishStep,
  logProgress,
  markDone,
  moveStep,
} from '../server/plan';

const LA = 'America/Los_Angeles';
const step = (id: string, more = {}) => ({
  id,
  text: `Step ${id}`,
  createdAt: '2026-12-01T00:00:00.000Z',
  order: 0,
  ...more,
});
const START: Goal = {
  id: 'guitar',
  text: 'Learn guitar',
  createdAt: '2026-12-01T00:00:00.000Z',
  deadline: '2027-02-01T07:59:00.000Z',
  deadlineEarliest: '2027-01-20T07:59:00.000Z',
  tint: 'teal',
  why: 'For the campfire',
  notes: 'Strings: light',
  pinned: true,
  milestones: [{ id: 'm1', title: 'Chords', order: 0 }],
  steps: [
    step('s1', { due: '2026-12-29T07:59:00.000Z', focus: true }),
    step('s2', { order: 1, milestoneId: 'm1' }),
  ],
  history: [{ id: 'h1', text: 'Buy one', doneAt: '2026-12-02T00:00:00.000Z' }],
};
const OTHER: Goal = { ...START, id: 'bike', steps: [], pinned: undefined };

/** Undoes `after` on a goal that `since` changed further. */
const undo = (after: Goal, since: (goal: Goal) => Goal = (goal) => goal) =>
  undoChange([OTHER, since(after)], { before: START, after })[1] as Goal;

const EDITS: [string, (goal: Goal) => Goal][] = [
  [
    'Added 1 milestone, added 2 steps',
    (g) =>
      addPlan(
        g,
        {
          steps: [{ text: 'Tune it' }],
          milestones: [{ title: 'Songs', steps: [{ text: 'Pick one' }] }],
        },
        LA,
      ),
  ],
  ['Added a note', (g) => addNote(g, 'Pick: medium')],
  ['Logged progress', (g) => logProgress(g, { text: 'Played' }, LA)],
  ['Finished 1 step', (g) => finishStep(g, 's1', 'Went well')],
  ['Moved 1 step', (g) => moveStep(g, 's1', null, LA)],
  [
    'Renamed from "Learn guitar", new deadline, new why',
    (g) =>
      changeGoal(g, { name: 'Play', why: 'Fun', deadline: '2027-05-01' }, LA),
  ],
  ['Took off the deadline', (g) => changeGoal(g, { deadline: null }, LA)],
  ['Marked as done', markDone],
];

test.each(EDITS)('%s, and back', (words, edit) => {
  const after = edit(START);
  expect(changeWords({ before: START, after })).toBe(words);
  const back = undo(after);
  expect({
    ...back,
    steps: back.steps?.sort((a, b) => a.order - b.order),
  }).toEqual(START);
});

test('everything at once, and back', () => {
  // A finished step cannot be moved.
  const edits = EDITS.filter(([words]) => words !== 'Moved 1 step');
  const after = edits.reduce((goal, [, edit]) => edit(goal), START);
  const back = undo(after);
  expect({
    ...back,
    steps: back.steps?.sort((a, b) => a.order - b.order),
  }).toEqual(START);
});

test('what the person did since stays', () => {
  const after = addNote(
    addPlan(
      changeGoal(START, { name: 'Play', deadline: null }, LA),
      {
        milestones: [{ title: 'Songs', steps: [{ text: 'A' }, { text: 'B' }] }],
      },
      LA,
    ),
    'From the AI',
  );
  const [a, b] = (after.steps ?? []).slice(-2);
  const back = undo(after, (goal) => ({
    ...goal,
    text: 'Play well',
    notes: `${goal.notes}\nMine`,
    steps: [
      ...(goal.steps ?? []).map((s) =>
        s.id === a?.id ? { ...s, text: 'A, in tune' } : s,
      ),
      step('mine', { order: 9 }),
    ],
  }));
  expect(back.text).toBe('Play well');
  expect(back.deadline).toBe(START.deadline);
  expect(back.deadlineEarliest).toBe(START.deadlineEarliest);
  expect(back.notes).toBe('Strings: light\nMine');
  const texts = back.steps?.map((s) => s.text);
  expect(texts).toEqual(['Step s1', 'Step s2', 'A, in tune', 'Step mine']);
  expect(back.steps?.some((s) => s.id === b?.id)).toBe(false);
  // The step that stays keeps its milestone.
  expect(back.milestones?.map((m) => m.title)).toEqual(['Chords', 'Songs']);
});

test('a new deadline from the person keeps no old day to aim for', () => {
  const after = changeGoal(START, { deadline: null }, LA);
  const mine = '2027-03-01T07:59:00.000Z';
  const back = undo(after, (goal) => ({ ...goal, deadline: mine }));
  expect(back.deadline).toBe(mine);
  expect(back).not.toHaveProperty('deadlineEarliest');
});

test('a finished step the person wrote about stays finished', () => {
  const after = finishStep(START, 's1');
  const back = undo(after, (goal) => ({
    ...goal,
    history: goal.history?.map((entry) =>
      entry.stepId ? { ...entry, note: 'Hard' } : entry,
    ),
  }));
  expect(back.steps?.map((s) => s.id)).toEqual(['s2']);
  expect(back.history).toHaveLength(2);
});

test('a focus picked since is the only one', () => {
  const after = moveStep(START, 's1', null, LA);
  const other = { ...OTHER, steps: [step('b1', { focus: true })] };
  const goals = undoChange([other, after], { before: START, after });
  expect(goals.flatMap((g) => g.steps ?? []).filter((s) => s.focus)).toEqual([
    other.steps[0],
  ]);
});

test('a goal it added goes, unless the person worked on it', () => {
  const change = { before: null, after: START };
  expect(changeWords(change)).toBe('Added with 2 steps');
  expect(undoChange([OTHER, START], change)).toEqual([OTHER]);
  const edited = [OTHER, { ...START, text: 'Mine' }];
  expect(canUndo(edited, change)).toBe(false);
  expect(undoChange(edited, change)).toEqual(edited);
  // One that is gone already is fine.
  expect(undoChange([OTHER], change)).toEqual([OTHER]);
});

test('a deleted goal comes back whole', () => {
  const change = { before: START, after: null };
  expect(changeWords(change)).toBe('Deleted');
  expect(undoChange([OTHER], change)).toEqual([OTHER, START]);
  // Made again already, it is left alone.
  expect(undoChange([START], change)).toEqual([START]);
  // Another focus picked since stays the only one.
  const other = { ...OTHER, steps: [step('b1', { focus: true })] };
  const [, back] = undoChange([other], change);
  expect(back?.steps?.some((s) => s.focus)).toBe(false);
});

test('an edit cannot be taken back once its goal is gone', () => {
  const after = addNote(START, 'Hi');
  expect(canUndo([OTHER], { before: START, after })).toBe(false);
});
