/**
 * The Apple Watch style field: goals sit on a honeycomb grid, the most
 * important at the center and the rest spiralling outward. The middle bubble
 * is the biggest and each ring out is smaller, with less space around it;
 * dragging grows whichever bubbles come closer. Near the edge of the
 * viewport bubbles shrink further, so they are not cut off.
 */

export interface Cell {
  /** Offset from the grid center. */
  x: number;
  y: number;
}

const ROW_HEIGHT = Math.sqrt(3) / 2;

/**
 * The first `count` cells of a honeycomb with this pitch (distance between
 * neighbouring centers), nearest the center first. Distance is measured in
 * the viewport's proportions (`halfWidth` by `halfHeight`), so a tall phone
 * fills upward and downward before reaching its narrow sides. Ties go
 * clockwise from the top, so the order is stable.
 */
export function spiralCells(
  count: number,
  pitch: number,
  halfWidth = 1,
  halfHeight = 1,
): Cell[] {
  if (count <= 0) return [];
  const aspectX = halfWidth > 0 ? halfWidth : 1;
  const aspectY = halfHeight > 0 ? halfHeight : 1;
  const norm = Math.max(aspectX, aspectY);
  // Enough rings that the nearest `count` cells in either direction exist.
  const stretch = Math.max(aspectX, aspectY) / Math.min(aspectX, aspectY);
  let rings = 0;
  while (3 * rings * (rings + 1) + 1 < count * stretch * 1.5 + 7) rings++;
  rings += 1;

  const cells: { x: number; y: number; distance: number; angle: number }[] = [];
  for (let r = -rings; r <= rings; r++) {
    for (let q = -rings; q <= rings; q++) {
      const s = -q - r;
      if (Math.abs(s) > rings) continue;
      const x = pitch * (q + r / 2);
      const y = pitch * ROW_HEIGHT * r;
      const distance = Math.hypot((x / aspectX) * norm, (y / aspectY) * norm);
      // Clockwise from straight up, 0 to 2π.
      let angle = Math.atan2(x, -y);
      if (angle < 0) angle += Math.PI * 2;
      cells.push({ x, y, distance, angle });
    }
  }
  cells.sort(
    (a, b) =>
      Math.round(a.distance * 1000) - Math.round(b.distance * 1000) ||
      a.angle - b.angle,
  );
  // Adding 0 turns -0 into 0.
  return cells.slice(0, count).map(({ x, y }) => ({ x: x + 0, y: y + 0 }));
}

/** Smallest a bubble gets by the viewport edge, before it vanishes. */
export const EDGE_SCALE = 0.6;
/** Share of the way to the edge that stays at full size. */
const FLAT_SHARE = 0.76;
/** Where on the way to the edge a bubble is down to EDGE_SCALE, and gone. */
const SMALL_AT = 0.97;
const GONE_AT = 1.04;
/** Roundness of the region: 2 is an ellipse, higher is closer to the frame. */
const ROUNDNESS = 3;

/**
 * How far a point is toward the viewport edge: 0 at the center, 1 on a
 * rounded rectangle just inside the frame.
 */
export function edgeDistance(
  dx: number,
  dy: number,
  halfWidth: number,
  halfHeight: number,
): number {
  'worklet';
  if (!(halfWidth > 0) || !(halfHeight > 0)) return 0;
  const ex = Math.abs(dx) / halfWidth;
  const ey = Math.abs(dy) / halfHeight;
  return (ex ** ROUNDNESS + ey ** ROUNDNESS) ** (1 / ROUNDNESS);
}

/**
 * A bubble's display scale for its offset from the viewport center: full
 * size through the middle, easing down to EDGE_SCALE near the edge and to
 * nothing just past it.
 */
export function fisheyeScale(
  dx: number,
  dy: number,
  halfWidth: number,
  halfHeight: number,
): number {
  'worklet';
  const t = edgeDistance(dx, dy, halfWidth, halfHeight);
  if (t <= FLAT_SHARE) return 1;
  if (t <= SMALL_AT) {
    const u = (t - FLAT_SHARE) / (SMALL_AT - FLAT_SHARE);
    const eased = u * u * (3 - 2 * u);
    return 1 - (1 - EDGE_SCALE) * eased;
  }
  const past = Math.min(1, (t - SMALL_AT) / (GONE_AT - SMALL_AT));
  return EDGE_SCALE * (1 - past);
}

/**
 * Sizes and gaps, as shares of a first-ring bubble. Both fall off with each
 * ring by RING_FALLOFF: sizes from CENTER_SCALE through 1 toward FAR_SCALE,
 * gaps from CENTER_GAP toward FAR_GAP.
 */
export const CENTER_SCALE = 1.75;
const FAR_SCALE = 0.4;
const CENTER_GAP = 0.24;
const FAR_GAP = 0.04;
const RING_FALLOFF = Math.log((CENTER_SCALE - FAR_SCALE) / (1 - FAR_SCALE));

/** Size of a bubble this many rings from the middle. */
function ringScale(rings: number): number {
  'worklet';
  return (
    FAR_SCALE + (CENTER_SCALE - FAR_SCALE) * Math.exp(-RING_FALLOFF * rings)
  );
}

/**
 * How far from the middle that bubble sits: all the sizes and gaps on the
 * way there added up, so neighbours keep clear of each other at any size.
 */
function ringDistance(rings: number): number {
  'worklet';
  const near = CENTER_SCALE - FAR_SCALE + CENTER_GAP - FAR_GAP;
  return (
    (FAR_SCALE + FAR_GAP) * rings +
    (near * (1 - Math.exp(-RING_FALLOFF * rings))) / RING_FALLOFF
  );
}

/** Distance from the middle to the first ring, in first-ring bubbles. */
export const FIRST_RING = ringDistance(1);

/**
 * Where a bubble is drawn, as an offset from the viewport center, and its
 * scale, for its grid spot (already panned). `diameter` is the size of a
 * first-ring bubble.
 */
export function placeBubble(
  dx: number,
  dy: number,
  halfWidth: number,
  halfHeight: number,
  pitch: number,
  diameter: number,
): { x: number; y: number; scale: number } {
  'worklet';
  const length = Math.hypot(dx, dy);
  if (length < 0.001 || !(pitch > 0))
    return { x: 0, y: 0, scale: CENTER_SCALE };
  const rings = length / pitch;
  const reach = ringDistance(rings) * diameter;
  const size = ringScale(rings);
  const edge = fisheyeScale(
    (dx / length) * reach,
    (dy / length) * reach,
    halfWidth,
    halfHeight,
  );
  // A bubble that shrinks at the edge also moves in, clear of the frame. One
  // that is vanishing goes no further, or it would run into its neighbours.
  const shrunk = 1 - Math.max(edge, EDGE_SCALE);
  const at = Math.max(0, reach - shrunk * size * diameter * 0.75);
  return {
    x: (dx / length) * at,
    y: (dy / length) * at,
    scale: size * edge,
  };
}

/**
 * The pan offset nearest to this one that puts a bubble exactly in the
 * middle, so the field never rests between two half-grown bubbles.
 */
export function nearestRest(
  cells: readonly Cell[],
  offsetX: number,
  offsetY: number,
): Cell {
  'worklet';
  let best = { x: 0, y: 0 };
  let least = Number.POSITIVE_INFINITY;
  for (const cell of cells) {
    const distance = Math.hypot(cell.x + offsetX, cell.y + offsetY);
    if (distance < least) {
      least = distance;
      // Subtracting from 0 keeps -0 out.
      best = { x: 0 - cell.x, y: 0 - cell.y };
    }
  }
  return best;
}

/**
 * The closest cell in a direction (one of dx and dy is 1 or -1, the other 0),
 * or null at the edge. Neighbours in the rows above and below sit to the
 * side, so of two as close, the one nearer the middle column wins.
 */
export function nextCell<T extends Cell>(
  cells: readonly T[],
  from: Cell,
  dx: number,
  dy: number,
): T | null {
  let best: T | null = null;
  let least = Number.POSITIVE_INFINITY;
  for (const cell of cells) {
    const x = cell.x - from.x;
    const y = cell.y - from.y;
    const along = x * dx + y * dy;
    const aside = Math.abs(x * dy) + Math.abs(y * dx);
    if (along < 1 || aside > along) continue;
    const score = along + aside + Math.abs(cell.x) / 1000;
    if (score < least) {
      least = score;
      best = cell;
    }
  }
  return best;
}

/** Soft resistance past a limit, like iOS scroll views. */
export function rubberBand(
  value: number,
  min: number,
  max: number,
  dimension: number,
): number {
  'worklet';
  const coefficient = 0.55;
  if (value >= min && value <= max) return value;
  const size = dimension > 0 ? dimension : 1;
  const past = value < min ? min - value : value - max;
  const eased = (1 - 1 / ((past * coefficient) / size + 1)) * size;
  return value < min ? min - eased : max + eased;
}
