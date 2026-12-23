import { useCallback, useEffect, useRef, useState } from 'react';

import {
  createGoal,
  type DeadlinePreset,
  deleteGoal,
  type Goal,
  type GoalDetails,
  newGoalId,
  renameGoal,
  updateGoal,
} from './goals';
import { markMissed, setFocus } from './priority';
import { type GoalStore, localGoalStore } from './storage';

export function useGoals(store: GoalStore = localGoalStore): {
  goals: Goal[];
  ready: boolean;
  add(text: string, preset: DeadlinePreset): Goal;
  rename(id: string, text: string): void;
  remove(id: string): void;
  update(id: string, patch: GoalDetails): void;
  focus(id: string, on: boolean): void;
  missed(ids: string[]): void;
  /** Swaps the whole list, for the dev tools. */
  replace(change: (goals: readonly Goal[]) => Goal[]): void;
} {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [ready, setReady] = useState(false);
  // Latest list, updated synchronously so back-to-back calls build on each other.
  const latest = useRef<Goal[]>([]);
  // Serializes saves so an older write never lands after a newer one.
  const saving = useRef<Promise<void>>(Promise.resolve());
  // Mutations before the initial load would overwrite stored goals.
  const loaded = useRef(false);

  useEffect(() => {
    let cancelled = false;
    store
      .load()
      .catch((error: unknown) => {
        console.warn('Could not load goals', error);
        return [] as Goal[];
      })
      .then((initial) => {
        if (cancelled) return;
        latest.current = initial;
        loaded.current = true;
        setGoals(initial);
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
        .then(() => store.save(next))
        .catch((error: unknown) => {
          console.warn('Could not save goals', error);
        });
    },
    [store],
  );

  const assertLoaded = useCallback(() => {
    if (!loaded.current) throw new Error('Goals are still loading');
  }, []);

  const add = useCallback(
    (text: string, preset: DeadlinePreset): Goal => {
      assertLoaded();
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
    [assertLoaded, commit],
  );

  const rename = useCallback(
    (id: string, text: string) => {
      assertLoaded();
      commit(renameGoal(latest.current, id, text));
    },
    [assertLoaded, commit],
  );

  const remove = useCallback(
    (id: string) => {
      assertLoaded();
      commit(deleteGoal(latest.current, id));
    },
    [assertLoaded, commit],
  );

  const update = useCallback(
    (id: string, patch: GoalDetails) => {
      assertLoaded();
      commit(updateGoal(latest.current, id, patch));
    },
    [assertLoaded, commit],
  );

  const focus = useCallback(
    (id: string, on: boolean) => {
      assertLoaded();
      commit(setFocus(latest.current, id, on));
    },
    [assertLoaded, commit],
  );

  const missed = useCallback(
    (ids: string[]) => {
      assertLoaded();
      commit(markMissed(latest.current, ids));
    },
    [assertLoaded, commit],
  );

  const replace = useCallback(
    (change: (goals: readonly Goal[]) => Goal[]) => {
      assertLoaded();
      commit(change(latest.current));
    },
    [assertLoaded, commit],
  );

  return {
    goals,
    ready,
    add,
    rename,
    remove,
    update,
    focus,
    missed,
    replace,
  };
}
