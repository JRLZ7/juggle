import { useCallback, useEffect, useRef, useState } from 'react';

import {
  createGoal,
  deleteGoal,
  type Goal,
  type GoalDetails,
  type GoalWhen,
  newGoalId,
  renameGoal,
  updateGoal,
} from './goals';
import { markMissed } from './priority';
import { type GoalStore, localGoalStore } from './storage';

export function useGoals(
  store: GoalStore = localGoalStore,
  /** Hears of every change made here, before it is saved. */
  onEdit?: (before: readonly Goal[], after: readonly Goal[]) => void,
): {
  goals: Goal[];
  ready: boolean;
  add(text: string, when: GoalWhen): Goal;
  rename(id: string, text: string): void;
  remove(id: string): void;
  update(id: string, patch: GoalDetails): void;
  missed(ids: string[]): void;
  /** Edits the whole list at once, for changes to several goals. */
  replace(change: (goals: readonly Goal[]) => Goal[]): void;
  /** Sets goals that came from another device, which is not an edit. */
  receive(goals: Goal[]): void;
  /** The latest goals, even before the screen shows them. */
  current(): readonly Goal[];
  /** Done once everything so far is saved on the device. */
  saved(): Promise<void>;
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

  const receive = useCallback(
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
  const current = useCallback(() => latest.current, []);
  const saved = useCallback(() => saving.current, []);

  const commit = useCallback(
    (next: Goal[]) => {
      onEdit?.(latest.current, next);
      receive(next);
    },
    [onEdit, receive],
  );

  const assertLoaded = useCallback(() => {
    if (!loaded.current) throw new Error('Goals are still loading');
  }, []);

  const add = useCallback(
    (text: string, when: GoalWhen): Goal => {
      assertLoaded();
      const goal = createGoal(
        text,
        when,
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
    missed,
    replace,
    receive,
    current,
    saved,
  };
}
