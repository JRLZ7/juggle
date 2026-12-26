import { nextCell, spiralCells } from '@/bubbles/watch';
import {
  ACTIONS,
  actionFor,
  assignKey,
  changedKeys,
  defaultKeys,
  keyName,
  readKeys,
} from '@/shortcuts/actions';

describe('shortcut keys', () => {
  it('starts with a different key for every action', () => {
    const keys = ACTIONS.map(({ key }) => key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const key of keys) expect(keyName(key)).toBe(key);
  });

  it('reads letters the same with or without caps lock', () => {
    expect(actionFor(defaultKeys, 'n')).toBe('new-goal');
    expect(actionFor(defaultKeys, 'N')).toBe('new-goal');
    expect(actionFor(defaultKeys, 'q')).toBeNull();
  });

  it('refuses keys that already mean something', () => {
    for (const key of ['Enter', 'Escape', 'ArrowUp', ' ', '/']) {
      expect(keyName(key)).toBeNull();
    }
  });

  it('swaps with the action that had the key', () => {
    const keys = assignKey(defaultKeys, 'new-goal', 'F');
    expect(keys['new-goal']).toBe('F');
    expect(keys.search).toBe('N');
  });

  it('can leave an action without a key', () => {
    const keys = assignKey(defaultKeys, 'finish', null);
    expect(actionFor(keys, 'd')).toBeNull();
    // Taking a key from another action then leaves that one without.
    expect(assignKey(keys, 'finish', 'N')['new-goal']).toBeNull();
  });

  it('reads back what was saved and ignores what it cannot use', () => {
    const keys = assignKey(
      assignKey(defaultKeys, 'finish', null),
      'search',
      'N',
    );
    expect(readKeys(JSON.stringify(keys))).toEqual(keys);
    // Only the changes are saved.
    expect(changedKeys(keys)).toEqual({
      finish: null,
      search: 'N',
      'new-goal': 'F',
    });
    expect(readKeys(JSON.stringify(changedKeys(keys)))).toEqual(keys);
    expect(readKeys(null)).toEqual(defaultKeys);
    expect(readKeys('oops')).toEqual(defaultKeys);
    expect(readKeys('{"search":"Enter","gone":"Q","undo":7}')).toEqual(
      defaultKeys,
    );
  });

  it('keeps every key to one action when an old save clashes', () => {
    const keys = readKeys('{"search":"N"}');
    expect(keys.search).toBe('N');
    expect(keys['new-goal']).toBe('F');
  });
});

describe('moving between bubbles', () => {
  const cells = spiralCells(19, 100, 1000, 1000);
  const middle = { x: 0, y: 0 };

  it('goes to the neighbour on that side', () => {
    expect(nextCell(cells, middle, 1, 0)).toMatchObject({ x: 100, y: 0 });
    expect(nextCell(cells, middle, -1, 0)).toMatchObject({ x: -100, y: 0 });
    expect(nextCell(cells, middle, 0, 1)?.y).toBeCloseTo(86.6, 0);
    expect(nextCell(cells, middle, 0, -1)?.y).toBeCloseTo(-86.6, 0);
  });

  it('stops at the edge', () => {
    expect(nextCell([middle], middle, 1, 0)).toBeNull();
  });

  it('reaches every bubble, however many there are', () => {
    for (let count = 1; count <= 19; count += 1) {
      const some = spiralCells(count, 100, 1000, 1000);
      const first = some[0];
      if (!first) throw new Error('No cells');
      const seen = new Set([first]);
      const queue = [first];
      for (const cell of queue) {
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const next = nextCell(some, cell, dx, dy);
          if (next && !seen.has(next)) {
            seen.add(next);
            queue.push(next);
          }
        }
      }
      expect(seen.size).toBe(count);
    }
  });
});
