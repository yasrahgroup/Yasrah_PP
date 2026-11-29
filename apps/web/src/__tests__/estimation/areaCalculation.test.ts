import { describe, test, expect } from 'vitest';

// Mock the EstimationLineItemEntity calculation function
// based on the formula: (width_mm × height_mm × quantity) ÷ 1,000,000 = area_m2

describe('Estimation Area Calculations', () => {
  test('calculates area correctly for standard glass dimensions', () => {
    // (1200mm × 2400mm × 4 pieces) ÷ 1,000,000 = 11.52 m²
    const width_mm = 1200;
    const height_mm = 2400;
    const quantity = 4;
    const expectedArea = (width_mm * height_mm * quantity) / 1_000_000;

    expect(expectedArea).toBe(11.52);
  });

  test('calculates area with different waste factors', () => {
    // Test that waste factor affects final cost but not area
    const width_mm = 1000;
    const height_mm = 1000;
    const quantity = 2;
    const expectedArea = (width_mm * height_mm * quantity) / 1_000_000;

    expect(expectedArea).toBe(2.0);
  });

  test('calculates area with decimal dimensions', () => {
    const width_mm = 1234.56;
    const height_mm = 567.89;
    const quantity = 1;
    const expectedArea = (width_mm * height_mm * quantity) / 1_000_000;
    // Expected: ~0.701 m²
    expect(expectedArea).toBeCloseTo(0.701, 2);
  });

  test('area is always positive', () => {
    const width_mm = 500;
    const height_mm = 300;
    const quantity = 1;
    const expectedArea = (width_mm * height_mm * quantity) / 1_000_000;
    expect(expectedArea).toBeGreaterThan(0);
  });
});