import { type Goal, matchesQuery, rankGoals } from './goals';

function createdTime(goal: Goal): number {
  const time = new Date(goal.createdAt).getTime();
  return Number.isNaN(time) ? 0 : time;
}

/** Oldest first; a stable sort keeps ties in their current order. */
function oldestFirst(goals: readonly Goal[]): Goal[] {
  return [...goals].sort((a, b) => createdTime(a) - createdTime(b));
}

/**
 * Splits goals into the bubbles on the field and the rest.
 *
 * Rank decides which goals are shown (the most relevant `limit`), but `shown`
 * is in a stable layout order: those goals oldest first, then any extras (a
 * selected hidden goal, hidden search matches). A new goal is the newest, so
 * it lands last and the bubbles placed before it keep their spots.
 * `hidden` stays in rank order for the "more goals" list.
 */
export function visibleGoals(
  goals: readonly Goal[],
  {
    now,
    limit,
    query,
    selectedId,
  }: { now: Date; limit: number; query: string; selectedId: string | null },
): { shown: Goal[]; hidden: Goal[] } {
  const ranked = rankGoals(goals, now);
  // The selected goal always takes a visible slot, bumping the least relevant
  // visible one, so a pick from the hidden list is seen.
  const picked = ranked.findIndex((goal) => goal.id === selectedId);
  const pinned = picked >= limit ? ranked[picked] : undefined;
  const others = pinned ? ranked.filter((goal) => goal !== pinned) : ranked;
  const slots = pinned ? limit - 1 : limit;
  const top = oldestFirst(others.slice(0, slots));
  const rest = others.slice(slots);
  const pin = pinned ? [pinned] : [];
  if (query.trim() === '') return { shown: [...top, ...pin], hidden: rest };
  // Searching reaches every goal: matching hidden goals join the field.
  const found = rest.filter((goal) => matchesQuery(goal, query));
  return {
    shown: [...top, ...pin, ...oldestFirst(found)],
    hidden: rest.filter((goal) => !found.includes(goal)),
  };
}
