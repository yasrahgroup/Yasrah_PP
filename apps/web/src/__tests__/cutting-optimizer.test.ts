import { describe, expect, it } from 'vitest';
import {
  optimizeCutting,
  evaluateStockSizes,
  STANDARD_GLASS_STOCKS,
} from '../modules/glass-engineering/utilities/cuttingOptimizer';

describe('deterministic 2D cutting optimization', () => {
  it('packs parts with rotation and reports sheet utilization', () => {
    const plan = optimizeCutting(
      [
        { id: 'a', name: 'A', width: 80, height: 120, quantity: 1 },
        { id: 'b', name: 'B', width: 40, height: 20, quantity: 1 },
      ],
      { width: 130, height: 100, allowRotation: true }
    );

    expect(plan.placedParts).toBe(2);
    expect(plan.unplaced).toEqual([]);
    expect(plan.sheets).toHaveLength(1);
    expect(plan.sheets[0].placements.some((part) => part.rotated)).toBe(true);
    expect(plan.utilization).toBeCloseTo(0.8);
  });

  it('produces identical layouts on repeated runs and uses more sheets as required', () => {
    const parts = [{ id: 'panel', name: 'Panel', width: 60, height: 60, quantity: 3 }];
    const sheet = { width: 150, height: 100, allowRotation: true };

    const first = optimizeCutting(parts, sheet);
    const second = optimizeCutting(parts, sheet);

    expect(first).toEqual(second);
    expect(first.sheets).toHaveLength(2);
    expect(first.placedParts).toBe(3);
  });

  it('returns parts that cannot fit on a sheet', () => {
    const plan = optimizeCutting(
      [{ id: 'oversize', name: 'Oversize', width: 120, height: 40, quantity: 1 }],
      { width: 100, height: 100 }
    );

    expect(plan.placedParts).toBe(0);
    expect(plan.unplaced).toHaveLength(1);
    expect(plan.sheets).toHaveLength(0);
  });

  it('respects edge trim margins when placing parts on raw glass sheets', () => {
    const trimMargin = 15;
    const plan = optimizeCutting(
      [{ id: 'p1', name: 'Panel 1', width: 100, height: 100, quantity: 1 }],
      { width: 150, height: 150, trimMargin }
    );

    expect(plan.placedParts).toBe(1);
    expect(plan.sheets).toHaveLength(1);
    const placement = plan.sheets[0].placements[0];
    // Position must be offset at least by the trimMargin
    expect(placement.x).toBeGreaterThanOrEqual(trimMargin);
    expect(placement.y).toBeGreaterThanOrEqual(trimMargin);
    expect(plan.sheets[0].trimMargin).toBe(15);
    expect(plan.sheets[0].grossArea).toBe(150 * 150);
    expect(plan.sheets[0].netArea).toBe(120 * 120);
  });

  it('evaluates and ranks multiple stock sheet sizes to recommend highest yield', () => {
    const parts = [
      { id: 'door-1', name: 'Door Glass', width: 900, height: 2100, quantity: 4 },
      { id: 'window-1', name: 'Window Lite', width: 600, height: 1200, quantity: 6 },
    ];

    const evaluations = evaluateStockSizes(parts, [...STANDARD_GLASS_STOCKS]);
    expect(evaluations.length).toBeGreaterThan(0);
    // Best stock should be first
    expect(evaluations[0].utilization).toBeGreaterThan(0);
    expect(evaluations[0].sheetCount).toBeGreaterThan(0);
    expect(evaluations[0].unplacedCount).toBe(0);
  });
});
