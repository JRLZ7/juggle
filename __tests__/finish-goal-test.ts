import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  doneGoals,
  finishGoal,
  type Goal,
  openGoals,
  reopenGoal,
} from '@/goals/goals';
import { undoFinishGoal } from '@/goals/plan';
import { localGoalStore, STORAGE_KEY } from '@/goals/storage';

const NOW = new Date(2026, 11, 23, 12);

const goal = (id: string, extra: Partial<Goal> = {}): Goal => ({
  id,
  text: id,
  createdAt: NOW.toISOString(),
  deadline: null,
  tint: 'teal',
  ...extra,
});

const step = {
  id: 's',
  text: 'Tune it',
  createdAt: NOW.toISOString(),
  order: 0,
};

it('finishes a goal, keeping its steps but not its focus', () => {
  const goals = [
    goal('a', { pinned: true, steps: [{ ...step, focus: true }] }),
    goal('b'),
  ];
  const next = finishGoal(goals, 'a', NOW);
  expect(next[0]).toEqual(
    goal('a', { steps: [step], doneAt: NOW.toISOString() }),
  );
  expect(openGoals(next).map((g) => g.id)).toEqual(['b']);
  expect(doneGoals(next).map((g) => g.id)).toEqual(['a']);
});

it('opens a done goal again', () => {
  const goals = [goal('a')];
  expect(reopenGoal(finishGoal(goals, 'a', NOW), 'a')).toEqual(goals);
});

it('lists the newest done goal first', () => {
  const at = (day: number) => new Date(2026, 11, day).toISOString();
  const goals = [
    goal('old', { doneAt: at(1) }),
    goal('new', { doneAt: at(9) }),
  ];
  expect(doneGoals(goals).map((g) => g.id)).toEqual(['new', 'old']);
});

it('keeps a saved done date and drops a broken one', async () => {
  const done = goal('a', { doneAt: NOW.toISOString() });
  await AsyncStorage.setItem(
    STORAGE_KEY,
    JSON.stringify([done, { ...goal('b'), doneAt: 'soon' }]),
  );
  expect(await localGoalStore.load()).toEqual([done, goal('b')]);
});

it('undo gives back the focus a goal had', () => {
  const due = NOW.toISOString();
  const before = goal('a', {
    pinned: true,
    steps: [{ ...step, due, focus: true }],
  });
  const undone = undoFinishGoal(
    finishGoal([before], 'a', NOW),
    'a',
    NOW,
    before,
  );
  expect(undone).toEqual([before]);
});
