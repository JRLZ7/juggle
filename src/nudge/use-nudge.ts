import type { Goal } from '@/goals/goals';

import type { NudgeTime } from './nudges';

export interface NudgeSetting {
  time: NudgeTime;
  /** Resolves to false when the person does not allow notifications. */
  change(next: NudgeTime): Promise<boolean>;
}

/** Only the iPhone app nudges; null everywhere else. */
export function useNudge(
  _goals: readonly Goal[],
  _ready: boolean,
): NudgeSetting | null {
  return null;
}
