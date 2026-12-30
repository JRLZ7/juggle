import { startOfDay } from '@/goals/deadline-parse';
import { type Goal, openGoals } from '@/goals/goals';
import { todayBoard } from '@/goals/plan';

/** Juggle goes quiet when it has not been opened for this long. */
const DAYS = 7;

/** When the morning nudge comes, and whether it does. */
export interface NudgeTime {
  on: boolean;
  hour: number;
  minute: number;
}

export const NO_NUDGE: NudgeTime = { on: false, hour: 8, minute: 0 };

export interface Nudge {
  at: Date;
  title: string;
  body: string;
}

/** One nudge for each coming morning that has something planned. */
export function nudgesFor(
  goals: readonly Goal[],
  { on, hour, minute }: NudgeTime,
  now: Date,
): Nudge[] {
  if (!on) return [];
  const open = openGoals(goals);
  const nudges: Nudge[] = [];
  for (let ahead = 0; ahead < DAYS; ahead++) {
    const at = startOfDay(now);
    at.setDate(at.getDate() + ahead);
    at.setHours(hour, minute);
    const { big, today } = todayBoard(open, at);
    if (at <= now || !big) continue;
    const count = today.length + 1;
    nudges.push({
      at,
      title: count === 1 ? '1 step today' : `${count} steps today`,
      body: count === 1 ? big.step.text : `First up: ${big.step.text}`,
    });
  }
  return nudges;
}

/** What was saved, or no nudge when it cannot be read. */
export function readNudge(saved: string | null): NudgeTime {
  try {
    const { on, hour, minute } = JSON.parse(saved ?? '');
    const fits = (value: unknown, below: number) =>
      Number.isInteger(value) && Number(value) >= 0 && Number(value) < below;
    if (typeof on === 'boolean' && fits(hour, 24) && fits(minute, 60)) {
      return { on, hour, minute };
    }
  } catch {
    // Nothing saved yet.
  }
  return NO_NUDGE;
}
