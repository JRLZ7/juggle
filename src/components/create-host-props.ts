import type { DeadlinePreset } from '@/goals/goals';

/** Where a new goal's bubble will sit, in window coordinates. */
export interface FlyTarget {
  x: number;
  y: number;
  diameter: number;
}

/** Props of CreateHost, shared by the iPhone and web versions. */
export interface CreateHostProps {
  onCreate(text: string, preset: DeadlinePreset): void;
  emptyState: boolean;
  /**
   * Predicts where the bubble for this text and deadline will be placed, so
   * the iPhone card can fly into it. Undefined when it will not be on the
   * field. The web card does not fly and ignores it.
   */
  flyTarget?(text: string, preset: DeadlinePreset): FlyTarget | undefined;
}
