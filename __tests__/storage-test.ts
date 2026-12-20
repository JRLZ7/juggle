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
});
