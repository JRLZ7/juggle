import type { DeadlinePreset } from '@/goals/goals';

import { CreateSheet } from './create-sheet';

/** iPhone: a swipe-up sheet whose card flies up into the new bubble. */
export function CreateHost({
  onCreate,
  emptyState,
  flyTargetY,
}: {
  onCreate(text: string, preset: DeadlinePreset): void;
  emptyState: boolean;
  /** Window y of the bubble field center. */
  flyTargetY?: number;
}) {
  return (
    <CreateSheet
      onCreate={onCreate}
      emptyState={emptyState}
      flyTargetY={flyTargetY}
    />
  );
}
