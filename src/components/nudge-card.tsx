import type { NudgeSetting } from '@/nudge/use-nudge';

export interface NudgeCardProps {
  nudge: NudgeSetting;
  open: boolean;
  onClose(): void;
}

/** Only the iPhone app nudges. */
export function NudgeCard(_: NudgeCardProps) {
  return null;
}
