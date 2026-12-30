import type { Goal } from '@/goals/goals';

export interface WidgetGoals {
  goals: readonly Goal[];
  ready: boolean;
  replace(change: (goals: readonly Goal[]) => Goal[]): void;
  /** Done once the goals are safely on the device. */
  saved(): Promise<void>;
}

/** Only the iPhone app has a widget. */
export function useWidget(_: WidgetGoals): void {}
