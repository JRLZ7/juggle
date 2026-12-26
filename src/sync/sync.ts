import type { Goal } from '@/goals/goals';
import { readGoals } from '@/goals/storage';

/** What this device knows about the copy in the cloud. */
export interface SyncState {
  /** Whose cloud this is about; null before the first sign-in. */
  userId: string | null;
  /** The `edited_at` each goal had when it was last sent or received. */
  versions: Record<string, string>;
  /** Changes made here and not sent yet. */
  edits: Record<string, { at: string; deleted?: true }>;
}

/** A goal in the cloud, without its contents. */
export interface CloudVersion {
  id: string;
  edited_at: string;
  deleted: boolean;
}

export interface CloudGoal extends CloudVersion {
  /** Null once deleted. */
  body: unknown;
}

/** The cloud, for the person who is signed in. */
export interface Cloud {
  versions(): Promise<CloudVersion[]>;
  goals(ids: string[]): Promise<CloudGoal[]>;
  /** Returns what was kept: a goal with a newer change there is left out. */
  send(goals: CloudGoal[]): Promise<{ id: string; edited_at: string }[]>;
}

/** The goals on this device and what is known about them, read and set together. */
export interface Device {
  read(): { goals: readonly Goal[]; state: SyncState };
  write(goals: Goal[] | null, state: SyncState): void;
}

export const noSync = (userId: string | null = null): SyncState => ({
  userId,
  versions: {},
  edits: {},
});

/** Notes which goals were changed, added or deleted here. */
export function recordEdits(
  state: SyncState,
  before: readonly Goal[],
  after: readonly Goal[],
  now: Date,
): SyncState {
  const edits = { ...state.edits };
  const old = new Map(before.map((goal) => [goal.id, goal]));
  const at = (id: string) => {
    const seen = Date.parse(state.versions[id] ?? '');
    // Later than the version it builds on, even if this clock runs behind.
    const time = Math.max(now.getTime(), Number.isNaN(seen) ? 0 : seen + 1);
    return new Date(time).toISOString();
  };
  for (const goal of after) {
    if (old.get(goal.id) !== goal) edits[goal.id] = { at: at(goal.id) };
    old.delete(goal.id);
  }
  for (const id of old.keys()) edits[id] = { at: at(id), deleted: true };
  return { ...state, edits };
}

/** Whether the cloud's version of a goal should replace the one here. */
function wanted(
  cloud: CloudVersion,
  goals: readonly Goal[],
  { versions, edits }: SyncState,
): boolean {
  const edit = edits[cloud.id];
  if (edit && Date.parse(edit.at) > Date.parse(cloud.edited_at)) return false;
  const here = goals.some((goal) => goal.id === cloud.id);
  if (cloud.deleted) return here || edit !== undefined;
  // One that is missing here without being deleted comes back.
  return !here || versions[cloud.id] !== cloud.edited_at;
}

/** Takes in goals from the cloud, except where this device has newer ones. */
function receive(
  incoming: readonly CloudGoal[],
  goals: readonly Goal[],
  state: SyncState,
): { goals: Goal[]; state: SyncState } {
  let next = [...goals];
  const versions = { ...state.versions };
  const edits = { ...state.edits };
  for (const cloud of incoming) {
    if (!wanted(cloud, goals, state)) continue;
    const { id } = cloud;
    if (cloud.deleted) {
      next = next.filter((goal) => goal.id !== id);
    } else {
      const goal = readGoals([cloud.body])[0];
      if (goal?.id !== id) continue;
      next = next.some((g) => g.id === id)
        ? next.map((g) => (g.id === id ? goal : g))
        : [...next, goal];
    }
    versions[id] = cloud.edited_at;
    delete edits[id];
  }
  return { goals: next, state: { ...state, versions, edits } };
}

/** Everything the cloud does not have yet. */
function unsent(
  goals: readonly Goal[],
  { versions, edits }: SyncState,
  now: Date,
): CloudGoal[] {
  const changed = goals
    .filter(({ id }) => edits[id] || versions[id] === undefined)
    .map((goal) => ({
      id: goal.id,
      body: goal,
      edited_at: edits[goal.id]?.at ?? now.toISOString(),
      deleted: false,
    }));
  const here = new Set(goals.map((goal) => goal.id));
  const deleted = Object.entries(edits)
    // One the cloud never had needs no word of its deletion.
    .filter(([id, edit]) => edit.deleted && !here.has(id) && versions[id])
    .map(([id, edit]) => ({
      id,
      body: null,
      edited_at: edit.at,
      deleted: true,
    }));
  return [...changed, ...deleted];
}

/**
 * Brings this device and the cloud together: the newest change to each goal
 * wins. Safe to stop anywhere and run again, and to edit goals meanwhile.
 */
export async function syncGoals(cloud: Cloud, device: Device): Promise<void> {
  const versions = await cloud.versions();
  const start = device.read();
  const ids = versions
    .filter((version) => wanted(version, start.goals, start.state))
    .map(({ id }) => id);
  if (ids.length > 0) {
    const incoming = await cloud.goals(ids);
    // Read again: goals may have changed here while waiting.
    const { goals, state } = device.read();
    const next = receive(incoming, goals, state);
    device.write(next.goals, next.state);
  }

  const { goals, state } = device.read();
  const sending = unsent(goals, state, new Date());
  if (sending.length === 0) return;
  const kept = await cloud.send(sending);
  const latest = device.read().state;
  const next = {
    ...latest,
    versions: { ...latest.versions },
    edits: { ...latest.edits },
  };
  for (const { id, edited_at } of kept) {
    next.versions[id] = edited_at;
    const sent = sending.find((goal) => goal.id === id);
    // An edit made while sending still has to go.
    if (next.edits[id]?.at === sent?.edited_at) delete next.edits[id];
  }
  device.write(null, next);
}

/** Whether anything here has not reached the cloud. */
export function hasUnsent({ goals, state }: ReturnType<Device['read']>) {
  return unsent(goals, state, new Date()).length > 0;
}
