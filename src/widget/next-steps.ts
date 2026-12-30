import { edits } from '@/components/details/model';
import { startOfDay } from '@/goals/deadline-parse';
import { type Goal, updateGoal } from '@/goals/goals';
import { todayBoard, todayCount } from '@/goals/plan';
import { darkTheme, lightTheme } from '@/theme/tokens';

/** The widget is right for this long without the app being opened. */
const DAYS = 7;
const STEPS_PER_DAY = 20;

/** A step as the widget shows it. */
export interface WidgetStep {
  id: string;
  goalId: string;
  text: string;
  goal: string;
  /** The goal's color, on light and on dark. */
  light: string;
  dark: string;
}

export interface WidgetDay {
  /** When this day starts, in milliseconds. */
  from: number;
  steps: WidgetStep[];
  /** Steps already finished that day in the app. */
  done: number;
  /** Nothing is planned: the step is one for spare time. */
  spare: boolean;
}

/** A step ticked on the widget, until the app hears of it. */
export interface Tick {
  stepId: string;
  goalId: string;
  at: number;
}

/** All the widget knows. It cannot look anything up by itself. */
export interface WidgetProps {
  days: WidgetDay[];
  ticks: Tick[];
  /** The step the person went on to with the arrow. */
  shown?: string;
}

function widgetDay(goals: readonly Goal[], now: Date): WidgetDay {
  const { big, today, ifTime } = todayBoard(goals, now);
  const planned = big ? [big, ...today] : today;
  const rows = planned.length > 0 ? planned : ifTime.filter((r) => r.step);
  const steps = rows.flatMap(({ goal, step }) =>
    step
      ? [
          {
            id: step.id,
            goalId: goal.id,
            text: step.text,
            goal: goal.text,
            light: lightTheme.tints[goal.tint].line,
            dark: darkTheme.tints[goal.tint].line,
          },
        ]
      : [],
  );
  return {
    from: startOfDay(now).getTime(),
    steps: steps.slice(0, STEPS_PER_DAY),
    done: goals.reduce((sum, goal) => sum + todayCount(goal, now).done, 0),
    spare: planned.length === 0,
  };
}

/** What the widget shows today and on the days after, worked out ahead. */
export function widgetProps(goals: readonly Goal[], now: Date): WidgetProps {
  const open = goals.filter((goal) => !goal.doneAt);
  const days = Array.from({ length: DAYS }, (_, ahead) => {
    if (ahead === 0) return widgetDay(open, now);
    const day = startOfDay(now);
    day.setDate(day.getDate() + ahead);
    return widgetDay(open, day);
  });
  return { days, ticks: [] };
}

/**
 * Finishes the steps that were ticked on the widget, at the time they were.
 * Doing it twice changes nothing, so a tick is never lost or counted double.
 */
export function applyTicks(
  goals: readonly Goal[],
  ticks: readonly Tick[],
): Goal[] {
  let next = [...goals];
  for (const { stepId, goalId, at } of ticks) {
    const goal = next.find(({ id }) => id === goalId);
    const step = goal?.steps?.find(({ id }) => id === stepId);
    if (!goal || !step) continue;
    const entryId = `widget-${stepId}-${at}`;
    const { steps, history } = edits.finishStep(goal, step, entryId);
    const doneAt = new Date(at).toISOString();
    next = updateGoal(next, goalId, {
      steps,
      history: history?.map((entry) =>
        entry.id === entryId ? { ...entry, doneAt } : entry,
      ),
    });
  }
  return next;
}
