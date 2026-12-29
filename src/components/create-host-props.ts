import type { RefObject } from 'react';
import type { TextInputInstance } from 'react-native';

import type { GoalWhen } from '@/goals/goals';

/** Where a new goal's bubble will sit, in window coordinates. */
export interface FlyTarget {
  x: number;
  y: number;
  diameter: number;
}

/** Props of CreateHost, shared by the iPhone and web versions. */
export interface CreateHostProps {
  onCreate(text: string, when: GoalWhen): void;
  emptyState: boolean;
  /** Asks the person's AI app to set up goals. Only the web card offers it. */
  onSetUp?(): void;
  /** The goal field, for shortcuts to type in. Only the web card sets it. */
  inputRef?: RefObject<TextInputInstance | null>;
  /**
   * Predicts where the bubble for this text and deadline will be placed, so
   * the iPhone card can fly into it. Undefined when it will not be on the
   * field. The web card does not fly and ignores it.
   */
  flyTarget?(text: string, when: GoalWhen): FlyTarget | undefined;
}
