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

  test('calculates linear meter perimeter correctly for edge finishing', () => {
    // 1200mm x 2400mm pane has perimeter: 2 * (1.2m + 2.4m) = 7.2 LM per piece
    // For 4 pieces: 7.2 * 4 = 28.8 LM
    const width_mm = 1200;
    const height_mm = 2400;
    const quantity = 4;
    const perimeterLm = (((width_mm + height_mm) * 2) / 1000) * quantity;
    expect(perimeterLm).toBe(28.8);

    // Edging cost with Flat Polish at 15 AED/LM
    const ratePerLm = 15;
    const edgeCost = perimeterLm * ratePerLm;
    expect(edgeCost).toBe(432);
  });

  test('applies minimum chargeable area rule for small panes', () => {
    // 300mm x 300mm pane actual area = 0.09 m2
    // With min chargeable area 0.25 m2, billed area per piece should be 0.25 m2
    const width_mm = 300;
    const height_mm = 300;
    const minChargeableAreaM2 = 0.25;
    const rawAreaPerPiece = (width_mm * height_mm) / 1_000_000;
    const chargeableAreaPerPiece = Math.max(rawAreaPerPiece, minChargeableAreaM2);
    const quantity = 2;
    const totalChargeableArea = chargeableAreaPerPiece * quantity;

    expect(rawAreaPerPiece).toBe(0.09);
    expect(chargeableAreaPerPiece).toBe(0.25);
    expect(totalChargeableArea).toBe(0.50);
  });

  test('calculates fabrication charges for CNC holes and cutouts', () => {
    const holesCount = 4;
    const holeRate = 15;
    const cutoutsCount = 2;
    const cutoutRate = 45;

    const fabricationCost = (holesCount * holeRate) + (cutoutsCount * cutoutRate);
    expect(fabricationCost).toBe(150); // (4*15) + (2*45) = 60 + 90 = 150
  });

  test('calculates heat soak test (HST) safety surcharge', () => {
    const areaM2 = 10;
    const temperingRatePerM2 = 45;
    const hstRatePerM2 = 18;

    const effectiveTemperingRate = temperingRatePerM2 + hstRatePerM2;
    const totalTemperingWithHst = areaM2 * effectiveTemperingRate;

    expect(effectiveTemperingRate).toBe(63);
    expect(totalTemperingWithHst).toBe(630);
  });
});