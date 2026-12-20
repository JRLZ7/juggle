import { useCallback, useEffect, useRef, useState } from 'react';

import {
  createGoal,
  type DeadlinePreset,
  deleteGoal,
  type Goal,
  newGoalId,
  renameGoal,
} from './goals';
import { type GoalStore, localGoalStore } from './storage';

export function useGoals(store: GoalStore = localGoalStore): {
  goals: Goal[];
  ready: boolean;
  add(text: string, preset: DeadlinePreset): Goal;
  rename(id: string, text: string): void;
  remove(id: string): void;
} {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [ready, setReady] = useState(false);
  // Latest list, updated synchronously so back-to-back calls build on each other.
  const latest = useRef<Goal[]>([]);
  // Serializes saves so an older write never lands after a newer one.
  const saving = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    let cancelled = false;
    store.load().then((loaded) => {
      if (cancelled) return;
      latest.current = loaded;
      setGoals(loaded);
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [store]);

  const commit = useCallback(
    (next: Goal[]) => {
      latest.current = next;
      setGoals(next);
      saving.current = saving.current
        .catch(() => undefined)
        .then(() => store.save(next));
    },
    [store],
  );

  const add = useCallback(
    (text: string, preset: DeadlinePreset): Goal => {
      const goal = createGoal(
        text,
        preset,
        latest.current,
        new Date(),
        newGoalId(),
      );
      commit([...latest.current, goal]);
      return goal;
    },
    [commit],
  );

  const rename = useCallback(
    (id: string, text: string) => commit(renameGoal(latest.current, id, text)),
    [commit],
  );

  const remove = useCallback(
    (id: string) => commit(deleteGoal(latest.current, id)),
    [commit],
  );

  return { goals, ready, add, rename, remove };
}
