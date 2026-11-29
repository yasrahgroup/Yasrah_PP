import { describe, expect, it } from 'vitest';
import { optimizeCutting } from '../modules/glass-engineering/utilities/cuttingOptimizer';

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
});
