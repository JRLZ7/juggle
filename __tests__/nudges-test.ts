import { endOfDay } from '@/goals/deadline-parse';
import type { Goal } from '@/goals/goals';
import { NO_NUDGE, nudgesFor, readNudge } from '@/nudge/nudges';

const NOW = new Date(2026, 11, 23, 12, 0);
const AT_EIGHT = { on: true, hour: 8, minute: 0 };
const day = (offset: number) =>
  endOfDay(new Date(2026, 11, 23 + offset)).toISOString();
const goal = (due: Record<string, number>): Goal => ({
  id: 'run',
  text: 'run',
  createdAt: day(-10),
  deadline: null,
  tint: 'teal',
  steps: Object.entries(due).map(([id, offset], order) => ({
    id,
    text: id,
    createdAt: day(-5),
    order,
    due: day(offset),
  })),
});

describe('the morning nudge', () => {
  it('starts tomorrow once this morning has passed', () => {
    const nudges = nudgesFor([goal({ 'Run 3 miles': 0 })], AT_EIGHT, NOW);
    expect(nudges[0]).toEqual({
      at: new Date(2026, 11, 24, 8, 0),
      title: '1 step today',
      body: 'Run 3 miles',
    });
    // Nobody is nudged for weeks about an app they stopped opening.
    expect(nudges).toHaveLength(6);
    const early = new Date(2026, 11, 23, 7, 0);
    expect(nudgesFor([goal({ a: 0 })], AT_EIGHT, early)[0]?.at).toEqual(
      new Date(2026, 11, 23, 8, 0),
    );
  });

  it('counts the day, and is quiet when nothing is planned', () => {
    const nudges = nudgesFor([goal({ a: 2, b: 2 })], AT_EIGHT, NOW);
    expect(nudges[0]).toEqual({
      at: new Date(2026, 11, 25, 8, 0),
      title: '2 steps today',
      body: 'First up: a',
    });
    const done = { ...goal({ a: 0 }), doneAt: day(0) };
    expect(nudgesFor([done], AT_EIGHT, NOW)).toEqual([]);
  });

  it('is off until it is turned on', () => {
    expect(nudgesFor([goal({ a: 0 })], NO_NUDGE, NOW)).toEqual([]);
    expect(readNudge(null)).toEqual(NO_NUDGE);
    expect(readNudge('{"on":true,"hour":25,"minute":0}')).toEqual(NO_NUDGE);
    expect(readNudge(JSON.stringify(AT_EIGHT))).toEqual(AT_EIGHT);
  });
});
