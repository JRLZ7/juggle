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

const GAP = 12;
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
): boolean {
  for (const other of placed) {
    const minDistance = r + other.diameter / 2 + GAP;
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
    if (fitsAround(x, y, r, placed)) return { x, y };
  }
  return null;
}

function tryLayout(
  items: readonly BubbleInput[],
  scale: number,
  width: number,
  height: number,
  growDown: boolean,
): PlacedBubble[] | null {
  const placed: PlacedBubble[] = [];
  for (const item of items) {
    const diameter = item.diameter * scale;
    const r = diameter / 2;
    let spot = findSpot(r, width, height, placed, growDown);
    if (!spot) {
      if (!growDown) return null;
      // Search cap hit at the minimum scale: stack below everything so far.
      let bottom = 0;
      for (const other of placed)
        bottom = Math.max(bottom, other.y + other.diameter / 2);
      spot = { x: width / 2, y: bottom + GAP + r };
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
): boolean {
  let area = 0;
  for (const item of items) {
    const r = (item.diameter * scale) / 2 + GAP / 2;
    area += Math.PI * r * r;
  }
  return area <= (width + GAP) * (height + GAP);
}

export function layoutBubbles(
  items: readonly BubbleInput[],
  width: number,
  height: number,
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
    if (!roomFor(items, scale, width, height)) {
      scale *= SCALE_STEP;
      continue;
    }
    bubbles = tryLayout(items, scale, width, height, false);
    if (bubbles) break;
    scale *= SCALE_STEP;
  }
  const grew = !bubbles;
  const placed =
    bubbles ?? tryLayout(items, MIN_SCALE, width, height, true) ?? [];

  let contentHeight = height;
  for (const b of placed) {
    const bottom = b.y + b.diameter / 2;
    if (bottom > height + EPSILON)
      contentHeight = Math.max(contentHeight, bottom + GAP);
  }
  return { bubbles: placed, contentHeight: grew ? contentHeight : height };
}
