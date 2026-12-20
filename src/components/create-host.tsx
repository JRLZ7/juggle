import type { CreateHostProps } from './create-host-props';
import { CreateSheet } from './create-sheet';

/** iPhone: a swipe-up sheet whose card flies up into the new bubble. */
export function CreateHost({
  onCreate,
  emptyState,
  flyTarget,
}: CreateHostProps) {
  return (
    <CreateSheet
      onCreate={onCreate}
      emptyState={emptyState}
      flyTarget={flyTarget}
    />
  );
}
