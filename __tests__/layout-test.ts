import {
  type BubbleInput,
  layoutBubbles,
  type PlacedBubble,
} from '@/bubbles/layout';

const GAP = 12;

function items(count: number, diameter: number): BubbleInput[] {
  return Array.from({ length: count }, (_, i) => ({ id: `b${i}`, diameter }));
}

function expectNoOverlap(bubbles: PlacedBubble[]) {
  for (let i = 0; i < bubbles.length; i++) {
    for (let j = i + 1; j < bubbles.length; j++) {
      const a = bubbles[i] as PlacedBubble;
      const b = bubbles[j] as PlacedBubble;
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      expect(distance).toBeGreaterThanOrEqual(
        (a.diameter + b.diameter) / 2 + GAP - 1e-6,
      );
    }
  }
}

describe('layoutBubbles', () => {
  it('returns no bubbles and the field height for empty input', () => {
    expect(layoutBubbles([], 680, 290)).toEqual({
      bubbles: [],
      contentHeight: 290,
    });
  });

  it('places a single bubble at the field center', () => {
    const { bubbles } = layoutBubbles(items(1, 100), 400, 300);
    expect(bubbles).toEqual([{ id: 'b0', x: 200, y: 150, diameter: 100 }]);
  });

  it('lays out 6 bubbles in 680x290 without overlap, fully inside', () => {
    const { bubbles, contentHeight } = layoutBubbles(items(6, 110), 680, 290);
    expect(bubbles).toHaveLength(6);
    expectNoOverlap(bubbles);
    for (const b of bubbles) {
      const r = b.diameter / 2;
      expect(b.x).toBeGreaterThanOrEqual(r);
      expect(b.x).toBeLessThanOrEqual(680 - r);
      expect(b.y).toBeGreaterThanOrEqual(r);
      expect(b.y).toBeLessThanOrEqual(290 - r);
    }
    expect(contentHeight).toBe(290);
  });

  it('keeps 6 mixed bubbles at full size in a narrow phone field', () => {
    const input = [128, 112, 123, 84, 84, 100].map((diameter, i) => ({
      id: `b${i}`,
      diameter,
    }));
    const { bubbles } = layoutBubbles(input, 305, 450);
    expect(bubbles.map((b) => b.diameter)).toEqual(
      input.map((i) => i.diameter),
    );
    expectNoOverlap(bubbles);
  });

  it('gives identical output for identical calls', () => {
    const input = items(12, 90);
    expect(layoutBubbles(input, 360, 420)).toEqual(
      layoutBubbles(input, 360, 420),
    );
  });

  it('keeps 25 bubbles apart, at least 0.6 scale, and grows downward', () => {
    const { bubbles, contentHeight } = layoutBubbles(items(25, 110), 360, 420);
    expect(bubbles).toHaveLength(25);
    expectNoOverlap(bubbles);
    for (const b of bubbles) {
      expect(b.diameter).toBeGreaterThanOrEqual(66 - 1e-6);
      expect(b.x - b.diameter / 2).toBeGreaterThanOrEqual(-1e-6);
      expect(b.x + b.diameter / 2).toBeLessThanOrEqual(360 + 1e-6);
      expect(b.y - b.diameter / 2).toBeGreaterThanOrEqual(-1e-6);
      expect(Number.isFinite(b.y)).toBe(true);
    }
    expect(contentHeight).toBeGreaterThanOrEqual(420);
    for (const b of bubbles) {
      expect(contentHeight).toBeGreaterThanOrEqual(b.y + b.diameter / 2);
    }
  });

  it('preserves input order and ids', () => {
    const input = items(5, 80);
    const { bubbles } = layoutBubbles(input, 400, 400);
    expect(bubbles.map((b) => b.id)).toEqual(input.map((i) => i.id));
  });

  it('lays out 25 bubbles quickly', () => {
    // Wall time alone fails on a busy machine, so the budget scales with a
    // fixed arithmetic workload timed right alongside: load slows both.
    // Each takes its fastest of several runs, since load only adds time.
    // The layout normally takes well under the reference's time; failing
    // needs it to get about five times slower than today.
    const fastest = (run: () => void) => {
      let best = Number.POSITIVE_INFINITY;
      for (let i = 0; i < 7; i++) {
        const start = performance.now();
        run();
        best = Math.min(best, performance.now() - start);
      }
      return best;
    };
    let sink = 0;
    const reference = fastest(() => {
      for (let i = 0; i < 200_000; i++) sink += Math.hypot(i % 97, i % 89);
    });
    const layout = fastest(() => layoutBubbles(items(25, 110), 360, 420));
    expect(sink).toBeGreaterThan(0);
    expect(layout).toBeLessThan(Math.max(50, reference * 3));
  });

  it('returns nothing for a field with no width or height', () => {
    const input = items(3, 80);
    expect(layoutBubbles(input, 0, 300)).toEqual({
      bubbles: [],
      contentHeight: 300,
    });
    expect(layoutBubbles(input, 300, 0)).toEqual({
      bubbles: [],
      contentHeight: 0,
    });
    expect(layoutBubbles(input, -5, -10)).toEqual({
      bubbles: [],
      contentHeight: 0,
    });
  });

  it('terminates with finite values for bubbles wider than the field', () => {
    const { bubbles, contentHeight } = layoutBubbles(items(3, 500), 100, 100);
    expect(bubbles).toHaveLength(3);
    for (const b of bubbles) {
      expect(Number.isFinite(b.x)).toBe(true);
      expect(Number.isFinite(b.y)).toBe(true);
      expect(Number.isFinite(b.diameter)).toBe(true);
    }
    expect(Number.isFinite(contentHeight)).toBe(true);
  });

  it('keeps the requested gap between every pair of circles', () => {
    const gap = 26;
    for (const count of [2, 6, 12]) {
      const { bubbles } = layoutBubbles(items(count, 100), 360, 480, gap);
      for (let i = 0; i < bubbles.length; i++) {
        for (let j = i + 1; j < bubbles.length; j++) {
          const a = bubbles[i] as PlacedBubble;
          const b = bubbles[j] as PlacedBubble;
          expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(
            (a.diameter + b.diameter) / 2 + gap - 1e-6,
          );
        }
      }
    }
  });

  it('keeps a wide gap for 25 bubbles while they grow downward', () => {
    const gap = 26;
    const { bubbles } = layoutBubbles(items(25, 110), 360, 420, gap);
    expect(bubbles).toHaveLength(25);
    for (let i = 0; i < bubbles.length; i++) {
      for (let j = i + 1; j < bubbles.length; j++) {
        const a = bubbles[i] as PlacedBubble;
        const b = bubbles[j] as PlacedBubble;
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(
          (a.diameter + b.diameter) / 2 + gap - 1e-6,
        );
      }
    }
  });

  it('centers the group sideways and up and down when it fits', () => {
    const { bubbles } = layoutBubbles(
      [
        { id: 'a', diameter: 128 },
        { id: 'b', diameter: 84 },
      ],
      393,
      500,
      26,
    );
    const left = Math.min(...bubbles.map((b) => b.x - b.diameter / 2));
    const right = Math.max(...bubbles.map((b) => b.x + b.diameter / 2));
    const top = Math.min(...bubbles.map((b) => b.y - b.diameter / 2));
    const bottom = Math.max(...bubbles.map((b) => b.y + b.diameter / 2));
    expect((left + right) / 2).toBeCloseTo(393 / 2, 6);
    expect((top + bottom) / 2).toBeCloseTo(250, 6);
  });

  it('centers sideways when the content grows past the field height', () => {
    const { bubbles } = layoutBubbles(items(25, 110), 360, 420, 26);
    const left = Math.min(...bubbles.map((b) => b.x - b.diameter / 2));
    const right = Math.max(...bubbles.map((b) => b.x + b.diameter / 2));
    expect((left + right) / 2).toBeCloseTo(180, 6);
    for (const b of bubbles) {
      expect(b.x - b.diameter / 2).toBeGreaterThanOrEqual(-1e-6);
      expect(b.x + b.diameter / 2).toBeLessThanOrEqual(360 + 1e-6);
    }
  });

  describe('with the previous layout', () => {
    const W = 325;
    const H = 472;
    const GAP_WIDE = 26;

    function centers(bubbles: readonly PlacedBubble[]) {
      return Object.fromEntries(bubbles.map((b) => [b.id, [b.x, b.y]]));
    }

    it('keeps existing bubbles in place when one is added', () => {
      const before = layoutBubbles(items(3, 84), W, H, GAP_WIDE);
      const after = layoutBubbles(
        [...items(3, 84), { id: 'new', diameter: 84 }],
        W,
        H,
        GAP_WIDE,
        before.bubbles,
      );
      expect(after.bubbles).toHaveLength(4);
      const moved = centers(after.bubbles);
      for (const b of before.bubbles) expect(moved[b.id]).toEqual([b.x, b.y]);
      expectNoOverlap(after.bubbles);
    });

    it('keeps the other bubbles in place when one is removed', () => {
      const before = layoutBubbles(items(4, 84), W, H, GAP_WIDE);
      const remaining = items(4, 84).filter((item) => item.id !== 'b0');
      const after = layoutBubbles(remaining, W, H, GAP_WIDE, before.bubbles);
      const was = centers(before.bubbles);
      for (const b of after.bubbles) expect([b.x, b.y]).toEqual(was[b.id]);
    });

    it('lays out afresh when bubbles can grow again', () => {
      const crowded = layoutBubbles(items(12, 110), W, H, GAP_WIDE);
      expect(crowded.bubbles[0]?.diameter).toBeLessThan(110);
      const after = layoutBubbles(
        items(2, 110),
        W,
        H,
        GAP_WIDE,
        crowded.bubbles,
      );
      expect(after).toEqual(layoutBubbles(items(2, 110), W, H, GAP_WIDE));
      expect(after.bubbles[0]?.diameter).toBe(110);
    });

    it('lays out afresh when a new bubble no longer fits around the others', () => {
      const before = layoutBubbles(items(6, 100), 300, 300, GAP_WIDE);
      const more = items(9, 100);
      const after = layoutBubbles(more, 300, 300, GAP_WIDE, before.bubbles);
      expect(after).toEqual(layoutBubbles(more, 300, 300, GAP_WIDE));
    });

    it('lays out afresh when a kept bubble grew into a neighbour', () => {
      const before = layoutBubbles(items(4, 84), W, H, GAP_WIDE);
      const grown = items(4, 84).map((item) =>
        item.id === 'b0' ? { ...item, diameter: 128 } : item,
      );
      const after = layoutBubbles(grown, W, H, GAP_WIDE, before.bubbles);
      expect(after).toEqual(layoutBubbles(grown, W, H, GAP_WIDE));
    });
  });
});
