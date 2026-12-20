import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { localGoalStore } from '@/goals/storage';
import { useGoals } from '@/goals/use-goals';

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
      first.result.current.add('Learn CUDA', '1w');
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
      id = result.current.add('Old name', 'none').id;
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
      result.current.add('One', 'none');
      result.current.add('Two', 'none');
    });
    expect(result.current.goals.map((g) => g.text)).toEqual(['One', 'Two']);
    expect((await localGoalStore.load()).map((g) => g.text)).toEqual([
      'One',
      'Two',
    ]);
  });
});
