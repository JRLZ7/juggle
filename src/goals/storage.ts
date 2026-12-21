import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  type Goal,
  type HistoryEntry,
  type Step,
  TINT_ORDER,
  type TintName,
} from './goals';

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

function isStep(value: unknown): value is Step {
  if (typeof value !== 'object' || value === null) return false;
  const step = value as Record<string, unknown>;
  return (
    typeof step.id === 'string' &&
    typeof step.text === 'string' &&
    typeof step.createdAt === 'string' &&
    typeof step.order === 'number' &&
    Number.isFinite(step.order)
  );
}

function isEntry(value: unknown): value is HistoryEntry {
  if (typeof value !== 'object' || value === null) return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.id === 'string' &&
    typeof entry.text === 'string' &&
    typeof entry.doneAt === 'string' &&
    (entry.note === undefined || typeof entry.note === 'string') &&
    (entry.stepId === undefined || typeof entry.stepId === 'string')
  );
}

const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() ? value.trim() : undefined;

/**
 * Keeps the detail fields of the right shape and moves fields from the
 * first details spike (one next step, one update, when and obstacle rows,
 * a progress share) into steps, history and notes.
 */
function cleanGoal(goal: Goal): Goal {
  const entry = goal as unknown as Record<string, unknown>;
  const {
    progress: _progress,
    nextStep,
    lastUpdate,
    when,
    obstacle,
    ...rest
  } = entry;
  const clean = rest as unknown as Goal;

  const steps = Array.isArray(entry.steps) ? entry.steps.filter(isStep) : [];
  const oldStep = text(nextStep);
  if (oldStep && !Array.isArray(entry.steps)) {
    steps.push({
      id: `${goal.id}-s0`,
      text: oldStep,
      createdAt: goal.createdAt,
      order: 0,
    });
  }
  if (steps.length > 0) clean.steps = steps;
  else delete clean.steps;

  const history = Array.isArray(entry.history)
    ? entry.history.filter(isEntry)
    : [];
  const update = lastUpdate as Record<string, unknown> | undefined;
  if (
    !Array.isArray(entry.history) &&
    typeof update === 'object' &&
    update !== null &&
    text(update.text) &&
    typeof update.at === 'string'
  ) {
    history.push({
      id: `${goal.id}-h0`,
      text: 'Update',
      note: text(update.text),
      doneAt: update.at,
    });
  }
  if (history.length > 0) clean.history = history;
  else delete clean.history;

  let notes = typeof entry.notes === 'string' ? entry.notes : '';
  if (typeof entry.notes !== 'string') {
    const lines = [
      text(when) ? `When: ${text(when)}` : null,
      text(obstacle) ? `Might get in the way: ${text(obstacle)}` : null,
    ].filter(Boolean);
    notes = lines.join('\n');
  }
  if (notes) clean.notes = notes;
  else delete clean.notes;

  if (Array.isArray(entry.hiddenChips)) {
    clean.hiddenChips = entry.hiddenChips.filter(
      (key): key is string => typeof key === 'string',
    );
  } else {
    delete clean.hiddenChips;
  }
  if (typeof entry.deadlineEarliest !== 'string') delete clean.deadlineEarliest;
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
