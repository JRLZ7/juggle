import { nextField, startField } from '@/bubbles/use-leaving';
import type { Goal } from '@/goals/goals';

function goal(id: string, overrides: Partial<Goal> = {}): Goal {
  return {
    id,
    text: id,
    createdAt: '2026-01-01T10:00:00.000Z',
    deadline: null,
    tint: 'purple',
    ...overrides,
  };
}

const [a, b, c] = [goal('a'), goal('b'), goal('c')];
const done = goal('b', { doneAt: '2026-01-02T10:00:00.000Z' });
const ids = (goals: readonly Goal[]) => goals.map(({ id }) => id);

it('keeps the place of a deleted goal while its bubble pops', () => {
  const next = nextField(startField([a, b, c], 0), [a, c], 0);
  expect(next.leaving).toEqual([{ goal: b, why: 'deleted', delay: 0 }]);
  // In the same order, so goals that rank the same do not trade places.
  expect(ids(next.field)).toEqual(['a', 'b', 'c']);
});

it('pops goals deleted together one just after the other', () => {
  const next = nextField(startField([a, b, c], 0), [], 0);
  const delays = next.leaving.map(({ delay }) => delay);
  expect(delays[0]).toBe(0);
  expect(delays[1]).toBeGreaterThan(0);
  expect(delays[2]).toBeGreaterThan(delays[1] ?? 0);
});

it('does not call a done goal deleted', () => {
  const next = nextField(startField([a, b], 0), [a, done], 0);
  expect(next.leaving.map(({ why }) => why)).toEqual(['done']);
});

it('says nothing left when a done goal is deleted later', () => {
  expect(nextField(startField([a, done], 0), [a], 0).leaving).toEqual([]);
});

it('stops the pop of a goal that is brought back', () => {
  const gone = nextField(startField([a, b, c], 0), [a, c], 0);
  const back = nextField(gone, [a, c, b], 0);
  expect(back.leaving).toEqual([]);
  expect(ids(back.field)).toEqual(['a', 'b', 'c']);
  expect([...back.returned]).toEqual(['b']);
  // Only the change that brought it back counts.
  expect(nextField(back, [a, c, b], 0).returned.size).toBe(0);
});

it('does not pop goals that are swapped, as when signing out', () => {
  const next = nextField(startField([a, b], 0), [], 1);
  expect(next.leaving).toEqual([]);
  expect(next.field).toEqual([]);
});

it('does not pop anything as the first goals load', () => {
  expect(nextField(startField([], 0), [a, b], 0).leaving).toEqual([]);
});
