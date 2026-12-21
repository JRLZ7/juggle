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

/** Drops optional detail fields of the wrong shape, keeping the goal. */
function cleanGoal(goal: Goal): Goal {
  const clean: Goal = { ...goal };
  const entry = goal as unknown as Record<string, unknown>;
  if (typeof entry.progress !== 'number' || !Number.isFinite(entry.progress)) {
    delete clean.progress;
  } else {
    clean.progress = Math.min(1, Math.max(0, entry.progress));
  }
  for (const key of ['nextStep', 'when', 'obstacle'] as const) {
    if (typeof entry[key] !== 'string') delete clean[key];
  }
  const update = entry.lastUpdate as Record<string, unknown> | undefined;
  if (
    typeof update !== 'object' ||
    update === null ||
    typeof update.text !== 'string' ||
    typeof update.at !== 'string'
  ) {
    delete clean.lastUpdate;
  }
  return clean;
}

export const localGoalStore: GoalStore = {
  async load() {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (raw === null) return [];
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(isGoal).map(cleanGoal);
    } catch {
      return [];
    }
  },
  async save(goals) {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(goals));
  },
};
