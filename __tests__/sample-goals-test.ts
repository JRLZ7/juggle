import {
  isSample,
  MANY_COUNT,
  sampleGoals,
  TYPICAL_COUNT,
  withMissedDeadline,
  withoutSamples,
  withSamples,
} from '@/dev/sample-goals';
import { bucketOf, dueLabel } from '@/goals/due';
import { type Goal, validateGoalText } from '@/goals/goals';
import { todayBoard } from '@/goals/plan';
import { newlyMissed } from '@/goals/priority';
import { localGoalStore } from '@/goals/storage';

const NOW = new Date(2026, 11, 22, 15, 0);

const own: Goal = {
  id: 'mine',
  text: 'My real goal',
  createdAt: NOW.toISOString(),
  deadline: new Date(2026, 11, 23).toISOString(),
  tint: 'teal',
};

describe('sample goals', () => {
  it('makes valid goals that survive saving and loading unchanged', async () => {
    const goals = sampleGoals(MANY_COUNT, NOW);
    expect(goals).toHaveLength(MANY_COUNT);
    expect(new Set(goals.map((goal) => goal.id)).size).toBe(MANY_COUNT);
    for (const goal of goals) {
      expect(validateGoalText(goal.text)).toEqual({
        ok: true,
        text: goal.text,
      });
    }
    await localGoalStore.save(goals);
    expect(await localGoalStore.load()).toEqual(goals);
  });

  it('files every finished step under a milestone that exists', () => {
    const paper = sampleGoals(1, NOW)[0];
    const titles = paper?.history?.map((entry) => entry.milestoneTitle);
    expect(titles?.filter(Boolean)).toHaveLength(3);
  });

  it('spreads steps over missed, today, this week and later', () => {
    const goals = sampleGoals(TYPICAL_COUNT, NOW);
    const labels = goals
      .flatMap((goal) => goal.steps ?? [])
      .map((step) => ({
        bucket: bucketOf(step, NOW),
        label: dueLabel(step, NOW),
      }));
    const todays = labels.filter(({ label }) => label === 'Today');
    expect(todays.length).toBeGreaterThanOrEqual(3);
    expect(
      labels.filter(({ label }) => label?.startsWith('From')),
    ).toHaveLength(1);
    expect(labels.some(({ bucket }) => bucket === 'week')).toBe(true);
    expect(labels.some(({ label }) => label === null)).toBe(true);
    const board = todayBoard(goals, NOW);
    expect(board.ifTime.some((row) => row.step !== null)).toBe(true);
    expect(board.ifTime.some((row) => row.step === null)).toBe(true);
  });

  it('does not set off a missed deadline when added', () => {
    expect(newlyMissed(sampleGoals(MANY_COUNT, NOW), NOW)).toEqual([]);
  });

  it('replaces old samples and keeps real goals', () => {
    const many = withSamples([own], MANY_COUNT, NOW);
    const typical = withSamples(many, TYPICAL_COUNT, NOW);
    expect(typical).toHaveLength(TYPICAL_COUNT + 1);
    expect(typical[0]).toBe(own);
    expect(withoutSamples(typical)).toEqual([own]);
  });

  it('misses one sample deadline, never a real one', () => {
    const goals = withMissedDeadline([own], NOW);
    expect(goals).toContain(own);
    const missed = newlyMissed(goals, NOW);
    expect(missed).toHaveLength(1);
    expect(missed.every(isSample)).toBe(true);
  });
});
