/**
 * What a person can do without reaching for the mouse. Keys use this list
 * today; anything else that runs actions by name can share it.
 */
export const ACTIONS = [
  { id: 'new-goal', name: 'New goal', where: 'anywhere', key: 'N' },
  { id: 'search', name: 'Search', where: 'anywhere', key: 'F' },
  { id: 'today', name: 'Show or hide Today', where: 'anywhere', key: 'Tab' },
  { id: 'finish', name: 'Finish the next step', where: 'anywhere', key: 'D' },
  { id: 'undo', name: 'Undo', where: 'anywhere', key: 'U' },
  { id: 'select', name: 'Select goals', where: 'anywhere', key: 'X' },
  { id: 'settings', name: 'Settings', where: 'anywhere', key: ',' },
  { id: 'help', name: 'Show shortcuts', where: 'anywhere', key: '?' },
  { id: 'plan', name: 'Plan', where: 'goal', key: '1' },
  { id: 'history', name: 'History', where: 'goal', key: '2' },
  { id: 'notes', name: 'Notes', where: 'goal', key: '3' },
  { id: 'add-step', name: 'Add a step', where: 'goal', key: 'A' },
  { id: 'focus', name: 'Focus or unfocus the goal', where: 'goal', key: 'P' },
] as const;

export type ActionId = (typeof ACTIONS)[number]['id'];

/** The key of each action, or null for none. */
export type Keys = Record<ActionId, string | null>;

export const defaultKeys = Object.fromEntries(
  ACTIONS.map(({ id, key }) => [id, key]),
) as Keys;

/** Keys that always do the same thing. */
export type FixedKey =
  | 'ArrowUp'
  | 'ArrowDown'
  | 'ArrowLeft'
  | 'ArrowRight'
  | 'Enter'
  | 'Escape'
  | typeof COMMAND_KEY;

/** Opens the command bar, where every command starts with it. */
const COMMAND_KEY = '/';

/**
 * A pressed key as it is stored and shown, like "N", "?" or "Tab". Null when
 * it cannot be a shortcut: other keys with a name (Enter), space, and "/".
 */
export function keyName(key: string): string | null {
  if (key === 'Tab') return key;
  if ([...key].length !== 1 || !key.trim() || key === COMMAND_KEY) return null;
  return key.toUpperCase();
}

export function actionName(id: ActionId): string {
  return ACTIONS.find((action) => action.id === id)?.name ?? id;
}

/** The action a key belongs to. */
export function actionFor(keys: Keys, key: string): ActionId | null {
  const name = keyName(key);
  if (!name) return null;
  return ACTIONS.find(({ id }) => keys[id] === name)?.id ?? null;
}

/**
 * Gives an action a key (null for none). An action that had the key gets
 * this one's old key in return, so no key ever does two things.
 */
export function assignKey(keys: Keys, id: ActionId, key: string | null): Keys {
  const owner = key === null ? null : actionFor(keys, key);
  const next = { ...keys, [id]: key };
  if (owner && owner !== id) next[owner] = keys[id];
  return next;
}

/** The keys that differ from how they come, so new defaults reach the rest. */
export function changedKeys(keys: Keys): Partial<Keys> {
  return Object.fromEntries(
    ACTIONS.filter(({ id }) => keys[id] !== defaultKeys[id]).map(({ id }) => [
      id,
      keys[id],
    ]),
  );
}

/** Saved keys, with anything missing or unreadable left as it comes. */
export function readKeys(saved: string | null): Keys {
  let stored: unknown;
  try {
    stored = JSON.parse(saved ?? '');
  } catch {
    return defaultKeys;
  }
  if (typeof stored !== 'object' || stored === null) return defaultKeys;
  let keys = defaultKeys;
  for (const { id } of ACTIONS) {
    const key = (stored as Record<string, unknown>)[id];
    if (key === null) keys = { ...keys, [id]: null };
    else if (typeof key === 'string' && keyName(key) === key) {
      keys = assignKey(keys, id, key);
    }
  }
  return keys;
}
