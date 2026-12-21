import { type Goal, openSteps, type Step } from './goals';
import { rankByPriority } from './priority';

/** One row of today's taskboard: a goal's top open step, if it has one. */
export interface Task {
  goal: Goal;
  /** Null when the goal has no open steps yet. */
  step: Step | null;
}

/** Today's tasks: the top open step of each goal, in priority order. */
export function todayTasks(goals: readonly Goal[], now: Date): Task[] {
  return rankByPriority(goals, now).map((goal) => ({
    goal,
    step: openSteps(goal)[0] ?? null,
  }));
}
