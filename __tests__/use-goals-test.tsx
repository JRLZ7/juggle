import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { type Goal, type GoalWhen, NO_DEADLINE } from '@/goals/goals';
import { type GoalStore, localGoalStore } from '@/goals/storage';
import { useGoals } from '@/goals/use-goals';

const WHEN: GoalWhen = {
  deadline: new Date(2027, 0, 9, 23, 59).toISOString(),
};

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('useGoals', () => {
  it('becomes ready with an empty list', async () => {
    const { result } = await renderHook(() => useGoals());
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.goals).toEqual([]);
  });

  it('persists an added goal for a fresh hook instance', async () => {
    const first = await renderHook(() => useGoals());
    await waitFor(() => expect(first.result.current.ready).toBe(true));
    await act(async () => {
      first.result.current.add('Learn CUDA', WHEN);
    });
    expect(first.result.current.goals).toHaveLength(1);

    const second = await renderHook(() => useGoals());
    await waitFor(() => expect(second.result.current.ready).toBe(true));
    expect(second.result.current.goals.map((g) => g.text)).toEqual([
      'Learn CUDA',
    ]);
    expect(second.result.current.goals[0]?.deadline).not.toBeNull();
  });

  it('persists a rename and a removal', async () => {
    const { result } = await renderHook(() => useGoals());
    await waitFor(() => expect(result.current.ready).toBe(true));
    let id = '';
    await act(async () => {
      id = result.current.add('Old name', NO_DEADLINE).id;
    });
    await act(async () => {
      result.current.rename(id, 'New name');
    });
    expect((await localGoalStore.load()).map((g) => g.text)).toEqual([
      'New name',
    ]);
    await act(async () => {
      result.current.remove(id);
    });
    expect(result.current.goals).toEqual([]);
    expect(await localGoalStore.load()).toEqual([]);
  });

  it('adds two goals in a row without losing the first', async () => {
    const { result } = await renderHook(() => useGoals());
    await waitFor(() => expect(result.current.ready).toBe(true));
    await act(async () => {
      result.current.add('One', NO_DEADLINE);
      result.current.add('Two', NO_DEADLINE);
    });
    expect(result.current.goals.map((g) => g.text)).toEqual(['One', 'Two']);
    expect((await localGoalStore.load()).map((g) => g.text)).toEqual([
      'One',
      'Two',
    ]);
  });

  it('throws on mutations before ready and keeps stored goals intact', async () => {
    const stored: Goal = {
      id: 's',
      text: 'Stored',
      createdAt: '2026-06-15T12:00:00.000Z',
      deadline: null,
      tint: 'purple',
    };
    let resolveLoad: (goals: Goal[]) => void = () => undefined;
    const save = jest.fn(async () => undefined);
    const store: GoalStore = {
      load: () =>
        new Promise((resolve) => {
          resolveLoad = resolve;
        }),
      save,
    };
    const { result } = await renderHook(() => useGoals(store));
    expect(result.current.ready).toBe(false);
    expect(() => result.current.add('X', NO_DEADLINE)).toThrow(
      'Goals are still loading',
    );
    expect(() => result.current.rename('s', 'Y')).toThrow(
      'Goals are still loading',
    );
    expect(() => result.current.remove('s')).toThrow('Goals are still loading');
    await act(async () => {
      resolveLoad([stored]);
    });
    expect(result.current.goals).toEqual([stored]);
    expect(save).not.toHaveBeenCalled();
  });

  it('becomes ready with an empty list when load rejects', async () => {
    const warn = jest
      .spyOn(console, 'warn')
      .mockImplementation(() => undefined);
    const store: GoalStore = {
      load: () => Promise.reject(new Error('boom')),
      save: async () => undefined,
    };
    const { result } = await renderHook(() => useGoals(store));
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.goals).toEqual([]);
    warn.mockRestore();
  });

  it('keeps working after a failed save', async () => {
    const warn = jest
      .spyOn(console, 'warn')
      .mockImplementation(() => undefined);
    const save = jest
      .fn<Promise<void>, [readonly Goal[]]>()
      .mockRejectedValueOnce(new Error('disk full'))
      .mockResolvedValue(undefined);
    const store: GoalStore = { load: async () => [], save };
    const { result } = await renderHook(() => useGoals(store));
    await waitFor(() => expect(result.current.ready).toBe(true));
    await act(async () => {
      result.current.add('One', NO_DEADLINE);
      result.current.add('Two', NO_DEADLINE);
    });
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
