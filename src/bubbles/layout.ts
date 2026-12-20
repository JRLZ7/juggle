export interface BubbleInput {
  id: string;
  diameter: number;
}

/** x and y are the bubble's center. */
export interface PlacedBubble {
  id: string;
  x: number;
  y: number;
  diameter: number;
}

export interface BubbleLayout {
  bubbles: PlacedBubble[];
  contentHeight: number;
}

/** Default clear space between two bubble circles. */
export const DEFAULT_GAP = 12;
const RADIUS_STEP = 6;
const ANGLE_STEP = (137.5 * Math.PI) / 180;
const SCALE_STEP = 0.9;
const MIN_SCALE = 0.6;
const MAX_CANDIDATES = 20000;
const EPSILON = 1e-9;

function fitsAround(
  x: number,
  y: number,
  r: number,
  placed: readonly PlacedBubble[],
  gap: number,
): boolean {
  for (const other of placed) {
    const minDistance = r + other.diameter / 2 + gap;
    const dx = x - other.x;
    const dy = y - other.y;
    if (dx * dx + dy * dy < minDistance * minDistance - EPSILON) return false;
  }
  return true;
}

/**
 * Walks a golden-angle (Vogel) spiral from the field center, with candidates
 * spread evenly by area (radius grows with the square root of the step), and
 * returns the first center that keeps the bubble in the field and clear of
 * placed bubbles.
 * With `growDown`, centers below the field's bottom edge are allowed.
 */
function findSpot(
  r: number,
  width: number,
  height: number,
  placed: readonly PlacedBubble[],
  growDown: boolean,
  gap: number,
): { x: number; y: number } | null {
  const cx = width / 2;
  const cy = height / 2;
  const diagonal = Math.hypot(width, height);
  for (let k = 0; k < MAX_CANDIDATES; k++) {
    const radius = RADIUS_STEP * Math.sqrt(k);
    if (!growDown && radius > diagonal) return null;
    const angle = k * ANGLE_STEP;
    const x = cx + radius * Math.cos(angle);
    const y = cy + radius * Math.sin(angle);
    if (x < r || x > width - r || y < r) continue;
    if (!growDown && y > height - r) continue;
    if (fitsAround(x, y, r, placed, gap)) return { x, y };
  }
  return null;
}

function tryLayout(
  items: readonly BubbleInput[],
  scale: number,
  width: number,
  height: number,
  growDown: boolean,
  gap: number,
): PlacedBubble[] | null {
  const placed: PlacedBubble[] = [];
  for (const item of items) {
    const diameter = item.diameter * scale;
    const r = diameter / 2;
    let spot = findSpot(r, width, height, placed, growDown, gap);
    if (!spot) {
      if (!growDown) return null;
      // Search cap hit at the minimum scale: stack below everything so far.
      let bottom = 0;
      for (const other of placed)
        bottom = Math.max(bottom, other.y + other.diameter / 2);
      spot = { x: width / 2, y: bottom + gap + r };
    }
    placed.push({ id: item.id, x: spot.x, y: spot.y, diameter });
  }
  return placed;
}

/**
 * Cheap impossibility check: bubbles padded by half the gap are disjoint and
 * sit inside the field grown by half the gap on each side, so their total area
 * can never exceed that rectangle's. Skips scales that cannot fit.
 */
function roomFor(
  items: readonly BubbleInput[],
  scale: number,
  width: number,
  height: number,
  gap: number,
): boolean {
  let area = 0;
  for (const item of items) {
    const r = (item.diameter * scale) / 2 + gap / 2;
    area += Math.PI * r * r;
  }
  return area <= (width + gap) * (height + gap);
}

/**
 * Shifts the group so its bounding box sits in the middle of the field
 * (sideways always, downward only when it fits). Moving everything together
 * keeps every distance, so spacing and containment are unchanged.
 */
function centered(
  placed: PlacedBubble[],
  width: number,
  height: number,
  vertical: boolean,
): PlacedBubble[] {
  if (placed.length === 0) return placed;
  let left = Infinity;
  let right = -Infinity;
  let top = Infinity;
  let bottom = -Infinity;
  for (const b of placed) {
    const r = b.diameter / 2;
    left = Math.min(left, b.x - r);
    right = Math.max(right, b.x + r);
    top = Math.min(top, b.y - r);
    bottom = Math.max(bottom, b.y + r);
  }
  const dx = width / 2 - (left + right) / 2;
  const dy = vertical ? height / 2 - (top + bottom) / 2 : 0;
  return placed.map((b) => ({ ...b, x: b.x + dx, y: b.y + dy }));
}

/**
 * Places bubbles in a width x height field. `gap` is the minimum clear space
 * between two circles; callers whose bubbles drift or draw rings pass more.
 */
export function layoutBubbles(
  items: readonly BubbleInput[],
  width: number,
  height: number,
  gap: number = DEFAULT_GAP,
): BubbleLayout {
  if (!(width > 0) || !(height > 0)) {
    return {
      bubbles: [],
      contentHeight: Math.max(Number.isFinite(height) ? height : 0, 0),
    };
  }
  if (items.length === 0) return { bubbles: [], contentHeight: height };

  let scale = 1;
  let bubbles: PlacedBubble[] | null = null;
  while (scale > MIN_SCALE + EPSILON) {
    if (!roomFor(items, scale, width, height, gap)) {
      scale *= SCALE_STEP;
      continue;
    }
    bubbles = tryLayout(items, scale, width, height, false, gap);
    if (bubbles) break;
    scale *= SCALE_STEP;
  }
  const grew = !bubbles;
  const placed =
    bubbles ?? tryLayout(items, MIN_SCALE, width, height, true, gap) ?? [];

  let contentHeight = height;
  for (const b of placed) {
    const bottom = b.y + b.diameter / 2;
    if (bottom > height + EPSILON)
      contentHeight = Math.max(contentHeight, bottom + gap);
  }
  return {
    bubbles: centered(placed, width, height, !grew),
    contentHeight: grew ? contentHeight : height,
  };
}
