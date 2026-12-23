import {
  CENTER_SCALE,
  EDGE_SCALE,
  FIRST_RING,
  fisheyeScale,
  nearestRest,
  placeBubble,
  rubberBand,
  spiralCells,
} from '@/bubbles/watch';
import { bubbleOnScreen, layoutWatch } from '@/components/watch-field';
import { createGoal, NO_DEADLINE } from '@/goals/goals';

describe('spiralCells', () => {
  it('starts at the center and fills the first ring next', () => {
    const cells = spiralCells(7, 100);
    expect(cells[0]).toEqual({ x: 0, y: 0 });
    for (const cell of cells.slice(1)) {
      expect(Math.hypot(cell.x, cell.y)).toBeCloseTo(100, 5);
    }
  });

  it('never reuses a cell and keeps neighbours a pitch apart', () => {
    const cells = spiralCells(40, 120, 180, 300);
    const keys = new Set(
      cells.map((c) => `${c.x.toFixed(2)},${c.y.toFixed(2)}`),
    );
    expect(keys.size).toBe(40);
    for (const [i, a] of cells.entries()) {
      for (const b of cells.slice(i + 1)) {
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(119.99);
      }
    }
  });

  it('fills a tall viewport upward and downward first', () => {
    const cells = spiralCells(19, 100, 150, 400);
    const maxX = Math.max(...cells.map((c) => Math.abs(c.x)));
    const maxY = Math.max(...cells.map((c) => Math.abs(c.y)));
    expect(maxY).toBeGreaterThan(maxX);
  });

  it('is empty for no goals', () => {
    expect(spiralCells(0, 100)).toEqual([]);
  });
});

describe('fisheyeScale', () => {
  it('keeps the middle at full size', () => {
    expect(fisheyeScale(0, 0, 200, 300)).toBe(1);
    expect(fisheyeScale(60, 80, 200, 300)).toBe(1);
  });

  it('shrinks smoothly toward the edge and vanishes past it', () => {
    let previous = 1;
    for (let x = 0; x <= 200; x += 10) {
      const scale = fisheyeScale(x, 0, 200, 300);
      expect(scale).toBeLessThanOrEqual(previous + 1e-9);
      previous = scale;
    }
    expect(fisheyeScale(194, 0, 200, 300)).toBeCloseTo(EDGE_SCALE, 5);
    expect(fisheyeScale(215, 0, 200, 300)).toBe(0);
  });

  it('measures each axis against its own half size', () => {
    expect(fisheyeScale(0, 190, 200, 300)).toBeGreaterThan(
      fisheyeScale(190, 0, 200, 300),
    );
  });
});

describe('placeBubble', () => {
  const SIZE = 100;
  const PITCH = SIZE * FIRST_RING;
  const place = (x: number, y: number) =>
    placeBubble(x, y, 4000, 4000, PITCH, SIZE);

  it('makes each ring smaller, with less space around it', () => {
    const rings = [0, 1, 2, 3].map((ring) => place(ring * PITCH, 0));
    expect(rings[0]).toEqual({ x: 0, y: 0, scale: CENTER_SCALE });
    expect(rings[1]?.scale).toBeCloseTo(1, 5);
    const gaps = rings.slice(1).map((spot, i) => {
      const inner = rings[i] ?? spot;
      expect(spot.scale).toBeLessThan(inner.scale - 0.1);
      return spot.x - inner.x - ((spot.scale + inner.scale) * SIZE) / 2;
    });
    expect(gaps[0]).toBeGreaterThan(12);
    expect(gaps[1]).toBeLessThan((gaps[0] ?? 0) - 2);
    expect(gaps[2]).toBeLessThan((gaps[1] ?? 0) - 1);
    expect(gaps[2]).toBeGreaterThan(2);
  });

  it('never lets bubbles touch, wherever the field is dragged', () => {
    const cells = spiralCells(37, PITCH);
    let least = Number.POSITIVE_INFINITY;
    for (let dx = 0; dx <= PITCH; dx += 12) {
      for (let dy = 0; dy <= PITCH; dy += 12) {
        const spots = cells.map((c) => place(c.x + dx, c.y + dy));
        for (const [i, a] of spots.entries()) {
          for (const b of spots.slice(i + 1)) {
            const gap =
              Math.hypot(a.x - b.x, a.y - b.y) -
              ((a.scale + b.scale) * SIZE) / 2;
            least = Math.min(least, gap);
          }
        }
      }
    }
    expect(least).toBeGreaterThan(2);
  });
});

describe('layoutWatch', () => {
  it.each([
    ['a phone', 393, 575],
    ['a phone with the keyboard up', 393, 372],
    ['a small phone', 375, 400],
    ['a laptop', 840, 470],
  ])(
    'keeps bubbles on %s apart and inside, whatever is centered',
    (_, width, height) => {
      const goals = Array.from({ length: 24 }, (_unused, i) =>
        createGoal(`Goal ${i}`, NO_DEADLINE, [], new Date(), `g${i}`),
      );
      const layout = layoutWatch(goals, { width, height }, new Date());
      for (const middle of layout.bubbles) {
        const shown = layout.bubbles
          .map((b) => bubbleOnScreen(layout, b, -middle.x, -middle.y))
          .filter((spot) => spot.scale > 0);
        for (const [i, a] of shown.entries()) {
          const radius = (a.scale * layout.diameter) / 2;
          expect(a.x - radius).toBeGreaterThan(0);
          expect(a.x + radius).toBeLessThan(width);
          for (const b of shown.slice(i + 1)) {
            const apart = Math.hypot(a.x - b.x, a.y - b.y);
            expect(apart).toBeGreaterThan(
              radius + (b.scale * layout.diameter) / 2,
            );
          }
        }
      }
    },
  );
});

describe('nearestRest', () => {
  const cells = spiralCells(7, 100);

  it('settles on the nearest bubble, from inside or past the grid', () => {
    expect(nearestRest(cells, 20, -30)).toEqual({ x: 0, y: 0 });
    expect(nearestRest(cells, -70, 5).x).toBeCloseTo(-100, 5);
    expect(nearestRest(cells, 900, 0).x).toBeCloseTo(100, 5);
  });

  it('stays put without goals', () => {
    expect(nearestRest([], 40, 40)).toEqual({ x: 0, y: 0 });
  });
});

describe('rubberBand', () => {
  it('passes values inside and resists past the limits', () => {
    expect(rubberBand(50, -100, 100, 300)).toBe(50);
    const past = rubberBand(200, -100, 100, 300);
    expect(past).toBeGreaterThan(100);
    expect(past).toBeLessThan(200);
    expect(rubberBand(-200, -100, 100, 300)).toBeCloseTo(-past, 5);
  });
});
