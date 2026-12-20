import AsyncStorage from '@react-native-async-storage/async-storage';

import { type Goal, TINT_ORDER, type TintName } from './goals';

export const STORAGE_KEY = 'juggle.goals.v1';

/** The seam a cloud database replaces later. */
export interface GoalStore {
  load(): Promise<Goal[]>;
  save(goals: readonly Goal[]): Promise<void>;
}

function isGoal(value: unknown): value is Goal {
  if (typeof value !== 'object' || value === null) return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.id === 'string' &&
    typeof entry.text === 'string' &&
    typeof entry.createdAt === 'string' &&
    (typeof entry.deadline === 'string' || entry.deadline === null) &&
    typeof entry.tint === 'string' &&
    TINT_ORDER.includes(entry.tint as TintName)
  );
}

export const localGoalStore: GoalStore = {
  async load() {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (raw === null) return [];
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(isGoal);
    } catch {
      return [];
    }
  },
  async save(goals) {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(goals));
  },
};
