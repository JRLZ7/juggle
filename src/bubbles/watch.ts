/**
 * The Apple Watch style field: goals sit on a honeycomb grid, the most
 * important at the center and the rest spiralling outward. Bubbles shrink as
 * they near the edge of the viewport (a fisheye), so the middle is roomy and
 * the edges hint at what is further out.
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

/** Smallest a bubble gets right at the viewport edge. */
export const EDGE_SCALE = 0.42;
/** Share of the way to the edge that stays at full size. */
const FLAT_SHARE = 0.42;
/** Beyond the edge, bubbles vanish by this far past it. */
const FADE_PAST_EDGE = 0.3;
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
 * size through the middle, easing down to EDGE_SCALE at the edge and to
 * nothing a little beyond it.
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
  if (t <= 1) {
    const u = (t - FLAT_SHARE) / (1 - FLAT_SHARE);
    const eased = u * u * (3 - 2 * u);
    return 1 - (1 - EDGE_SCALE) * eased;
  }
  const past = Math.min(1, (t - 1) / FADE_PAST_EDGE);
  return EDGE_SCALE * (1 - past);
}

/**
 * How far a shrunk bubble moves toward the center, so the space it gave up
 * closes and the edge stays packed, like the Watch.
 */
export function fisheyePull(scale: number, pitch: number): number {
  'worklet';
  return (1 - Math.min(1, Math.max(0, scale))) * pitch * 0.5;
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
