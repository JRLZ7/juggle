import { endOfDay } from '@/goals/deadline-parse';
import type { Goal, Step } from '@/goals/goals';
import { applyTicks, widgetProps } from '@/widget/next-steps';

const NOW = new Date(2026, 11, 23, 12, 0);
const day = (offset: number) =>
  endOfDay(new Date(2026, 11, 23 + offset)).toISOString();

function goal(id: string, due: Record<string, number | undefined>): Goal {
  return {
    id,
    text: id,
    createdAt: day(-10),
    deadline: null,
    tint: 'teal',
    steps: Object.entries(due).map(([name, offset], order): Step => {
      const step: Step = { id: name, text: name, createdAt: day(-5), order };
      if (offset !== undefined) step.due = day(offset);
      return step;
    }),
  };
}
const ids = (steps: { id: string }[] | undefined) => steps?.map((s) => s.id);

describe('what the widget shows', () => {
  it('has each day ready, with what was missed carried over', () => {
    const { days } = widgetProps([goal('run', { a: 0, b: 1, c: 3 })], NOW);
    expect(days).toHaveLength(7);
    expect(ids(days[0]?.steps)).toEqual(['a']);
    expect(ids(days[1]?.steps)).toEqual(['a', 'b']);
    expect(ids(days[3]?.steps)).toEqual(['a', 'b', 'c']);
    expect(new Date(days[1]?.from ?? 0)).toEqual(new Date(2026, 11, 24));
  });

  it('offers a step for spare time when nothing is planned', () => {
    const { days } = widgetProps([goal('run', { a: undefined })], NOW);
    expect(days[0]).toMatchObject({ spare: true, done: 0 });
    expect(ids(days[0]?.steps)).toEqual(['a']);
  });

  it('counts what was finished today, and leaves out finished goals', () => {
    const run = applyTicks(
      [goal('run', { a: 0, b: 0 })],
      [{ stepId: 'a', goalId: 'run', at: NOW.getTime() }],
    );
    const old = { ...goal('old', { z: 0 }), doneAt: day(-1) };
    const { days } = widgetProps([...run, old], NOW);
    expect(days[0]?.done).toBe(1);
    expect(ids(days[0]?.steps)).toEqual(['b']);
    expect(days[1]?.done).toBe(0);
  });
});

describe('ticks from the widget', () => {
  const tick = { stepId: 'a', goalId: 'run', at: NOW.getTime() - 5000 };

  it('finish the step when it was ticked, and only once', () => {
    const once = applyTicks([goal('run', { a: 0, b: 0 })], [tick]);
    expect(ids(once[0]?.steps)).toEqual(['b']);
    expect(once[0]?.history).toMatchObject([
      { text: 'a', stepId: 'a', doneAt: new Date(tick.at).toISOString() },
    ]);
    expect(applyTicks(once, [tick, tick])).toEqual(once);
  });

  it('ignore what is gone by now', () => {
    const goals = [goal('run', { b: 0 })];
    expect(applyTicks(goals, [tick, { ...tick, goalId: 'gone' }])).toEqual(
      goals,
    );
  });
});
