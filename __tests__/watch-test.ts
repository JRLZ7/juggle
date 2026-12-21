import {
  EDGE_SCALE,
  fisheyeScale,
  rubberBand,
  spiralCells,
} from '@/bubbles/watch';
import { todayTasks } from '@/goals/tasks';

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
    expect(fisheyeScale(200, 0, 200, 300)).toBeCloseTo(EDGE_SCALE, 5);
    expect(fisheyeScale(400, 0, 200, 300)).toBe(0);
  });

  it('measures each axis against its own half size', () => {
    expect(fisheyeScale(0, 190, 200, 300)).toBeGreaterThan(
      fisheyeScale(190, 0, 200, 300),
    );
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

describe('todayTasks', () => {
  it('lists the top open step of each goal in priority order', () => {
    const now = new Date('2026-12-21T12:00:00Z');
    const base = {
      createdAt: '2026-11-01T00:00:00Z',
      tint: 'purple' as const,
    };
    const tasks = todayTasks(
      [
        {
          ...base,
          id: 'later',
          text: 'Later',
          deadline: '2027-03-01T00:00:00Z',
        },
        {
          ...base,
          id: 'soon',
          text: 'Soon',
          deadline: '2026-12-23T00:00:00Z',
          steps: [
            { id: 's2', text: 'Second', createdAt: base.createdAt, order: 1 },
            { id: 's1', text: 'First', createdAt: base.createdAt, order: 0 },
          ],
        },
      ],
      now,
    );
    expect(tasks.map((t) => [t.goal.id, t.step?.text ?? null])).toEqual([
      ['soon', 'First'],
      ['later', null],
    ]);
  });
});
