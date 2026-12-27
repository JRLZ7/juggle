import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Goal } from './goals';
import { readGoals } from './read';

export const STORAGE_KEY = 'juggle.goals.v1';

/** Where goals are kept on the device. */
export interface GoalStore {
  load(): Promise<Goal[]>;
  save(goals: readonly Goal[]): Promise<void>;
}

export const localGoalStore: GoalStore = {
  async load() {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (raw === null) return [];
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return readGoals(parsed);
    } catch {
      return [];
    }
  },
  async save(goals) {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(goals));
  },
};
