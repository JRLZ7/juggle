import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  type Goal,
  type HistoryEntry,
  type Milestone,
  type Step,
  TINT_ORDER,
  type TintName,
} from './goals';
import type { Resource } from './resources';

export const STORAGE_KEY = 'juggle.goals.v1';

/** Where goals are kept on the device. */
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

const optional = (value: unknown, type: 'string' | 'number' | 'boolean') =>
  value === undefined || typeof value === type;

function isResource(value: unknown): value is Resource {
  if (typeof value !== 'object' || value === null) return false;
  const resource = value as Record<string, unknown>;
  return (
    typeof resource.id === 'string' &&
    optional(resource.title, 'string') &&
    optional(resource.url, 'string') &&
    (typeof resource.title === 'string' || typeof resource.url === 'string')
  );
}

/** Keeps only well-formed resources, dropping the field when none are left. */
function cleanResources<T extends { resources?: Resource[] }>(item: T): T {
  const list = Array.isArray(item.resources)
    ? item.resources.filter(isResource)
    : [];
  const next = { ...item };
  if (list.length > 0) next.resources = list;
  else delete next.resources;
  return next;
}

function isMilestone(value: unknown): value is Milestone {
  if (typeof value !== 'object' || value === null) return false;
  const milestone = value as Record<string, unknown>;
  return (
    typeof milestone.id === 'string' &&
    typeof milestone.title === 'string' &&
    typeof milestone.order === 'number' &&
    Number.isFinite(milestone.order)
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
    Number.isFinite(step.order) &&
    optional(step.milestoneId, 'string') &&
    optional(step.due, 'string') &&
    optional(step.focus, 'boolean') &&
    optional(step.note, 'string')
  );
}

function isEntry(value: unknown): value is HistoryEntry {
  if (typeof value !== 'object' || value === null) return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.id === 'string' &&
    typeof entry.text === 'string' &&
    typeof entry.doneAt === 'string' &&
    optional(entry.note, 'string') &&
    optional(entry.stepId, 'string') &&
    optional(entry.addedAt, 'string') &&
    optional(entry.due, 'string') &&
    optional(entry.order, 'number') &&
    optional(entry.milestoneId, 'string') &&
    optional(entry.milestoneTitle, 'string') &&
    (entry.kind === undefined || entry.kind === 'update')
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

  const milestones = Array.isArray(entry.milestones)
    ? entry.milestones.filter(isMilestone)
    : [];
  if (milestones.length > 0) clean.milestones = milestones;
  else delete clean.milestones;

  const why = text(entry.why);
  if (why) clean.why = why;
  else delete clean.why;

  const steps = Array.isArray(entry.steps)
    ? entry.steps.filter(isStep).map(cleanResources)
    : [];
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
    ? entry.history
        .filter(isEntry)
        .map(cleanResources)
        .map((item) =>
          // Saved before carried-over notes were marked: they do not count
          // as finished steps.
          item.id === `${goal.id}-h0` && item.text === 'Update' && !item.stepId
            ? { ...item, kind: 'update' as const }
            : item,
        )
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
      kind: 'update',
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
  if (
    typeof entry.doneAt !== 'string' ||
    Number.isNaN(Date.parse(entry.doneAt))
  )
    delete clean.doneAt;
  return clean;
}

/** Keeps the well-formed goals of a list that was saved somewhere. */
export function readGoals(saved: readonly unknown[]): Goal[] {
  return saved.filter(isGoal).map(cleanGoal);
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
