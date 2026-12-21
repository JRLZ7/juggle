import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Goal } from '@/goals/goals';
import { localGoalStore, STORAGE_KEY } from '@/goals/storage';

const valid: Goal = {
  id: 'a',
  text: 'Learn CUDA',
  createdAt: '2026-06-15T12:00:00.000Z',
  deadline: null,
  tint: 'purple',
};

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('localGoalStore', () => {
  it('loads an empty list when nothing is saved', async () => {
    expect(await localGoalStore.load()).toEqual([]);
  });

  it('round-trips saved goals', async () => {
    const goals: Goal[] = [
      valid,
      { ...valid, id: 'b', deadline: '2026-07-01T00:00:00.000Z', tint: 'teal' },
    ];
    await localGoalStore.save(goals);
    expect(await localGoalStore.load()).toEqual(goals);
  });

  it('loads an empty list for unparsable data', async () => {
    await AsyncStorage.setItem(STORAGE_KEY, 'not json');
    expect(await localGoalStore.load()).toEqual([]);
  });

  it('loads an empty list for wrong-shaped data', async () => {
    await AsyncStorage.setItem(STORAGE_KEY, '{"a":1}');
    expect(await localGoalStore.load()).toEqual([]);
  });

  it('drops only invalid entries', async () => {
    await AsyncStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([
        valid,
        { ...valid, id: 'bad', tint: 'green' },
        { ...valid, id: 5 },
        { ...valid, deadline: 3 },
        null,
        'x',
      ]),
    );
    expect(await localGoalStore.load()).toEqual([valid]);
  });

  it('keeps steps, history, notes and hidden chips', async () => {
    const goal: Goal = {
      ...valid,
      deadline: '2027-01-11T06:59:00.000Z',
      deadlineEarliest: '2027-01-04T06:59:00.000Z',
      steps: [{ id: 's1', text: 'Read', createdAt: valid.createdAt, order: 0 }],
      history: [
        { id: 'h1', text: 'Set up', note: 'Easy', doneAt: valid.createdAt },
      ],
      notes: 'Saturday at the library',
      hiddenChips: ['place:library'],
    };
    await localGoalStore.save([goal]);
    expect(await localGoalStore.load()).toEqual([goal]);
  });

  it('keeps milestones, the why and step resources', async () => {
    const resources = [
      { id: 'r1', url: 'https://arxiv.org/abs/1' },
      { id: 'r2', title: 'Meeting notes' },
    ];
    const goal: Goal = {
      ...valid,
      why: 'I want to do real research',
      milestones: [{ id: 'm1', title: 'Learn the math', order: 0 }],
      steps: [
        {
          id: 's1',
          text: 'Read',
          createdAt: valid.createdAt,
          order: 0,
          milestoneId: 'm1',
          resources,
        },
      ],
      history: [
        {
          id: 'h1',
          text: 'Set up',
          doneAt: valid.createdAt,
          stepId: 's0',
          addedAt: valid.createdAt,
          milestoneId: 'm1',
          milestoneTitle: 'Learn the math',
          resources,
        },
      ],
    };
    await localGoalStore.save([goal]);
    expect(await localGoalStore.load()).toEqual([goal]);
  });

  it('drops malformed milestones and resources', async () => {
    await AsyncStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([
        {
          ...valid,
          why: '  ',
          milestones: [{ id: 'm1', title: 'Ok', order: 0 }, { id: 'm2' }],
          steps: [
            {
              id: 's1',
              text: 'Read',
              createdAt: valid.createdAt,
              order: 0,
              resources: [{ id: 'r1' }, { id: 'r2', url: 'https://a.com' }],
            },
          ],
        },
      ]),
    );
    const [goal] = await localGoalStore.load();
    expect(goal?.why).toBeUndefined();
    expect(goal?.milestones).toEqual([{ id: 'm1', title: 'Ok', order: 0 }]);
    expect(goal?.steps?.[0]?.resources).toEqual([
      { id: 'r2', url: 'https://a.com' },
    ]);
  });

  it('marks an already moved update so it does not count as a step', async () => {
    await AsyncStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([
        {
          ...valid,
          history: [{ id: 'a-h0', text: 'Update', note: 'Hi', doneAt: 'x' }],
        },
      ]),
    );
    const [goal] = await localGoalStore.load();
    expect(goal?.history?.[0]?.kind).toBe('update');
  });

  it('moves fields from the first details spike into steps, history and notes', async () => {
    await AsyncStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([
        {
          ...valid,
          progress: 0.3,
          nextStep: 'Read chapter 1',
          when: 'Saturday morning',
          obstacle: 'Tired after work',
          lastUpdate: { text: 'Got the toolkit installed', at: 'x' },
        },
      ]),
    );
    const [goal] = await localGoalStore.load();
    expect(goal).toEqual({
      ...valid,
      steps: [
        {
          id: 'a-s0',
          text: 'Read chapter 1',
          createdAt: valid.createdAt,
          order: 0,
        },
      ],
      history: [
        {
          id: 'a-h0',
          text: 'Update',
          note: 'Got the toolkit installed',
          doneAt: 'x',
          kind: 'update',
        },
      ],
      notes: 'When: Saturday morning\nMight get in the way: Tired after work',
    });
  });
});
