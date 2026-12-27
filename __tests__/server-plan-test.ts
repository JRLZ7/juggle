import type { Goal } from '@/goals/goals';
import { readGoals } from '@/goals/read';

import { dayIn, endOfDayIn, knownZone, noonIn } from '../server/days';
import {
  addNote,
  addPlan,
  changeGoal,
  finishStep,
  goalView,
  logProgress,
  markDone,
  moveStep,
  newGoal,
} from '../server/plan';

const LA = 'America/Los_Angeles';
const PLAN = {
  steps: [{ text: 'Pick a race', day: '2027-01-14' }],
  milestones: [
    { title: 'Build a base', steps: [{ text: 'Run 3k' }] },
    { title: 'Go long' },
  ],
};
const goal = () => newGoal({ name: 'Run a half', ...PLAN }, [], LA);
const first = (of: Goal) => of.steps?.[0]?.id ?? '';

afterEach(() => jest.useRealTimers());

describe('days', () => {
  it.each([
    ['UTC', '2027-01-14T23:59:00.000Z'],
    [LA, '2027-01-15T07:59:00.000Z'],
    ['Pacific/Auckland', '2027-01-14T10:59:00.000Z'],
    ['Asia/Kolkata', '2027-01-14T18:29:00.000Z'],
  ])('ends the day where the person is: %s', (zone, moment) => {
    expect(endOfDayIn('2027-01-14', zone)).toBe(moment);
    expect(dayIn(moment, zone)).toBe('2027-01-14');
    expect(dayIn(noonIn('2027-01-14', zone), zone)).toBe('2027-01-14');
  });

  it('is right on the days the clocks change', () => {
    expect(endOfDayIn('2027-03-14', LA)).toBe('2027-03-15T06:59:00.000Z');
    expect(endOfDayIn('2027-11-07', LA)).toBe('2027-11-08T07:59:00.000Z');
  });

  it('falls back for a zone or a day it cannot read', () => {
    expect(knownZone('Mars/Base')).toBe('UTC');
    expect(dayIn('soon', LA)).toBeNull();
  });
});

describe('planning', () => {
  it('makes a goal the app can read, with its whole plan', () => {
    const made = newGoal(
      { name: 'Run a half', deadline: '2027-06-03', why: 'For fun', ...PLAN },
      [],
      LA,
    );
    expect(readGoals([JSON.parse(JSON.stringify(made))])).toEqual([made]);
    expect(goalView(made, LA)).toMatchObject({
      name: 'Run a half',
      deadline: '2027-06-03',
      why: 'For fun',
      open_steps: 2,
      next_step: 'Pick a race',
      steps: [{ text: 'Pick a race', day: '2027-01-14' }],
      milestones: [
        { title: 'Build a base', steps: [{ text: 'Run 3k', day: null }] },
        { title: 'Go long', steps: [] },
      ],
    });
  });

  it('adds to a milestone that is there instead of making it twice', () => {
    const more = addPlan(
      goal(),
      { milestones: [{ title: 'build a base ', steps: [{ text: 'Run 5k' }] }] },
      LA,
    );
    expect(more.milestones).toHaveLength(2);
    expect(goalView(more, LA).milestones[0]?.steps.map((s) => s.text)).toEqual([
      'Run 3k',
      'Run 5k',
    ]);
  });

  it('adds notes under the ones there', () => {
    expect(addNote(addNote(goal(), 'One'), 'Two').notes).toBe('One\nTwo');
  });

  it('changes only what is given', () => {
    const named = changeGoal(
      { ...goal(), why: 'For fun', deadlineEarliest: 'x' },
      { deadline: null, name: 'Run' },
      LA,
    );
    expect(named).toMatchObject({
      text: 'Run',
      why: 'For fun',
      deadline: null,
    });
    expect(named.deadlineEarliest).toBeUndefined();
    expect(named.steps).toHaveLength(2);
  });
});

describe('progress', () => {
  it('finishes a step with how it went, once', () => {
    const before = goal();
    const after = finishStep(before, first(before), 'Easy');
    expect(after.steps).toHaveLength(1);
    expect(after.history?.[0]).toMatchObject({
      text: 'Pick a race',
      note: 'Easy',
    });
    expect(() => finishStep(after, first(before))).toThrow(/not in the plan/);
  });

  it('keeps the focus on a step moved to today, where the person is', () => {
    // Still the 13th in Los Angeles.
    jest.useFakeTimers({ now: new Date('2027-01-14T05:00:00Z') });
    const start = goal();
    const focused = {
      ...start,
      steps: start.steps?.map((s, i) => (i ? s : { ...s, focus: true })),
    };
    const id = first(focused);
    expect(moveStep(focused, id, '2027-01-13', LA).steps?.[0]?.focus).toBe(
      true,
    );
    expect(
      moveStep(focused, id, '2027-01-14', LA).steps?.[0]?.focus,
    ).toBeUndefined();
    expect(moveStep(focused, id, null, LA).steps?.[0]?.due).toBeUndefined();
  });

  it('logs what was done on a day, but not on one to come', () => {
    jest.useFakeTimers({ now: new Date('2027-01-14T05:00:00Z') });
    const logged = logProgress(goal(), { text: 'Ran', day: '2027-01-10' }, LA);
    expect(goalView(logged, LA).history).toEqual([
      { text: 'Ran', day: '2027-01-10' },
    ]);
    expect(() =>
      logProgress(goal(), { text: 'Ran', day: '2027-01-14' }, LA),
    ).toThrow(/not come yet/);
  });

  it('marks a goal as done and keeps its plan', () => {
    const done = markDone(goal());
    expect(done.doneAt).toBeTruthy();
    expect(done.steps).toHaveLength(2);
  });
});
