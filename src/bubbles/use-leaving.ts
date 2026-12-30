import { useEffect, useRef, useState } from 'react';

import { type Goal, openGoals } from '@/goals/goals';

/** A deleted goal's bubble swells and is gone in this time. */
export const POP_MS = 320;
/** The ring that spreads from it starts a little before that. */
export const RING_DELAY_MS = 230;
export const RING_MS = 480;
/** A goal that is done fades out instead. */
export const FADE_OUT_MS = 440;
/** Between the pops of goals deleted together, and at most in all. */
const STAGGER_MS = 45;
const MAX_STAGGER_MS = 270;

/** A goal that left the field, whose bubble is still being drawn. */
export interface Leaving {
  goal: Goal;
  why: 'deleted' | 'done';
  /** Wait before it starts, so several do not pop as one. */
  delay: number;
}

interface State {
  goals: readonly Goal[];
  swaps: number;
  /**
   * The goals that take up room: the open ones, and those still popping, so
   * the others wait before they move in.
   */
  field: Goal[];
  /** Bubbles still being drawn. */
  leaving: Leaving[];
  /** Everything that left, to know what comes back. */
  left: ReadonlySet<string>;
  /** Goals the last change brought back. */
  returned: ReadonlySet<string>;
}

const NONE: ReadonlySet<string> = new Set();

export function startField(goals: readonly Goal[], swaps: number): State {
  return {
    goals,
    swaps,
    field: openGoals(goals),
    leaving: [],
    left: NONE,
    returned: NONE,
  };
}

/** What changes on the field when the goals do. */
export function nextField(
  state: State,
  goals: readonly Goal[],
  swaps: number,
): State {
  // Goals swapped for someone else's were not deleted.
  if (swaps !== state.swaps) return startField(goals, swaps);
  const all = new Map(goals.map((goal) => [goal.id, goal]));
  const open = new Map(openGoals(goals).map((goal) => [goal.id, goal]));
  const gone = openGoals(state.goals).filter(({ id }) => !open.has(id));
  const step = Math.min(STAGGER_MS, MAX_STAGGER_MS / gone.length);
  // In the same order as before, so goals that rank the same stay put.
  const kept = state.field.map((goal) => open.get(goal.id) ?? goal);
  const known = new Set(kept.map(({ id }) => id));
  const added = [...open.values()].filter(({ id }) => !known.has(id));
  return {
    goals,
    swaps,
    field: [...kept, ...added],
    leaving: [
      ...state.leaving.filter(({ goal }) => !open.has(goal.id)),
      ...gone.map((goal, index) => ({
        goal,
        why: all.has(goal.id) ? ('done' as const) : ('deleted' as const),
        delay: index * step,
      })),
    ],
    left: new Set(
      [...state.left, ...gone.map(({ id }) => id)].filter(
        (id) => !open.has(id),
      ),
    ),
    returned: new Set([...state.left].filter((id) => open.has(id))),
  };
}

/** Lets the others move into the room of these bubbles. */
function release(state: State, entries: readonly Leaving[]): State {
  // Not one that was brought back meanwhile.
  const ids = new Set(
    state.leaving.filter((e) => entries.includes(e)).map(({ goal }) => goal.id),
  );
  return { ...state, field: state.field.filter(({ id }) => !ids.has(id)) };
}

/**
 * Goals that were deleted or done a moment ago, so their bubbles can pop or
 * fade out where they are. The goals themselves are already gone.
 */
export function useLeaving(
  goals: readonly Goal[],
  /** Counts the times all goals were swapped, as when signing out. */
  swaps: number,
  /** With reduced motion, bubbles just go. */
  still: boolean,
): Pick<State, 'field' | 'leaving' | 'returned'> {
  const [state, setState] = useState(() => startField(goals, swaps));
  // During the render, so a bubble is never missing for a moment first.
  let shown = state;
  if (state.goals !== goals) {
    shown = still ? startField(goals, swaps) : nextField(state, goals, swaps);
    setState(shown);
  }

  const { leaving } = shown;
  const timed = useRef<readonly Leaving[]>([]);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => {
    const fresh = leaving.filter((entry) => !timed.current.includes(entry));
    timed.current = leaving;
    if (fresh.length === 0) return;
    // Goals deleted together make room together, once the last one is gone.
    const last = Math.max(...fresh.map(({ delay }) => delay));
    const fades = fresh.some(({ why }) => why === 'done');
    timers.current.push(
      setTimeout(
        () => setState((now) => release(now, fresh)),
        last + (fades ? FADE_OUT_MS : POP_MS),
      ),
      setTimeout(
        () =>
          setState((now) => ({
            ...now,
            leaving: now.leaving.filter((entry) => !fresh.includes(entry)),
          })),
        last + RING_DELAY_MS + RING_MS,
      ),
    );
  }, [leaving]);
  useEffect(() => {
    const all = timers.current;
    return () => {
      for (const timer of all) clearTimeout(timer);
    };
  }, []);

  return shown;
}
