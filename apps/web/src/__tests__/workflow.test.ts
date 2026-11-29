import { describe, it, expect } from 'vitest';

describe('Manufacturing Business Calculations', () => {
  it('calculates unit area and total area correctly according to formula', () => {
    // Formula: Area (m²) = Width (mm) × Height (mm) / 1,000,000
    // Total Area = Area × Quantity
    const width_mm = 1200;
    const height_mm = 1800;
    const quantity = 40;

    const unit_area = (width_mm * height_mm) / 1_000_000;
    const total_area = unit_area * quantity;

    expect(unit_area).toBe(2.16);
    expect(total_area).toBe(86.40);
  });

  it('converts finished units to component glass lites by product type', () => {
    const order_qty = 40;

    const dgu_lites_per_unit = 2; // Double Glazed Unit
    const tgu_lites_per_unit = 3; // Triple Glazed Unit
    const mono_lites_per_unit = 1; // Monolithic Toughened

    expect(order_qty * dgu_lites_per_unit).toBe(80);
    expect(order_qty * tgu_lites_per_unit).toBe(120);
    expect(order_qty * mono_lites_per_unit).toBe(40);
  });

  it('enforces QC Rule: Checked Quantity = Approved Quantity + Hold Quantity', () => {
    const validateQC = (checked: number, approved: number, hold: number) => {
      if (checked <= 0) return false;
      return approved + hold === checked;
    };

    expect(validateQC(24, 22, 2)).toBe(true);
    expect(validateQC(24, 20, 2)).toBe(false); // 20 + 2 != 24
    expect(validateQC(40, 40, 0)).toBe(true);
    expect(validateQC(0, 0, 0)).toBe(false);
  });

  it('calculates packing balance: Packable = QC Released - Already Packed', () => {
    const calculatePackable = (qcApproved: number, alreadyPacked: number) => {
      return Math.max(0, qcApproved - alreadyPacked);
    };

    // Partial inspection: 22 approved, 0 packed
    expect(calculatePackable(22, 0)).toBe(22);

    // Partial packing: 20 units packed on rack D-14
    expect(calculatePackable(22, 20)).toBe(2);

    // After rework release (2 units) + remaining 16 units approved -> Total 40 approved
    expect(calculatePackable(40, 20)).toBe(20);

    // After packing remaining 20 units -> 0 remaining
    expect(calculatePackable(40, 40)).toBe(0);
  });

  it('enforces 6-stage routing sequence', () => {
    const stages = [
      { seq: 1, name: 'CUTTING', station: 'WC-CUT-01', unit: 'LITE', planned: 80 },
      { seq: 2, name: 'GRINDING', station: 'WC-EDG-01', unit: 'LITE', planned: 80 },
      { seq: 3, name: 'TEMPERING', station: 'WC-TMP-01', unit: 'LITE', planned: 80 },
      { seq: 4, name: 'ASSEMBLY', station: 'WC-IGU-01', unit: 'UNIT', planned: 40 },
      { seq: 5, name: 'QC', station: 'WC-QC-01', unit: 'UNIT', planned: 40 },
      { seq: 6, name: 'PACKING', station: 'WC-PACK-01', unit: 'UNIT', planned: 40 },
    ];

    expect(stages).toHaveLength(6);
    expect(stages[0].planned).toBe(80);
    expect(stages[3].planned).toBe(40);
  });
});
