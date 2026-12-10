export interface CuttingPart {
  id: string;
  name: string;
  width: number;
  height: number;
  quantity: number;
}

export interface SheetSize {
  name?: string;
  width: number;
  height: number;
  kerf?: number;
  trimMargin?: number;
  allowRotation?: boolean;
}

export interface PlacedPart extends CuttingPart {
  x: number;
  y: number;
  rotated: boolean;
}

export interface RemnantCandidate {
  sheetIndex: number;
  x: number;
  y: number;
  width: number;
  height: number;
  areaM2: number;
}

export interface OptimizedSheet {
  sheetIndex?: number;
  stockName?: string;
  sheetWidth?: number;
  sheetHeight?: number;
  trimMargin?: number;
  kerf?: number;
  placements: PlacedPart[];
  remnants?: RemnantCandidate[];
  usedArea: number;
  grossArea?: number;
  netArea?: number;
  wasteArea?: number;
  utilization: number;
  netUtilization?: number;
}

export interface CuttingPlan {
  sheets: OptimizedSheet[];
  unplaced: CuttingPart[];
  usableRemnants?: RemnantCandidate[];
  totalParts: number;
  placedParts: number;
  utilization: number;
  totalGrossArea?: number;
  totalUsedArea?: number;
  totalWasteArea?: number;
}

export interface MultiStockEvaluation {
  stock: SheetSize;
  plan: CuttingPlan;
  sheetCount: number;
  totalArea: number;
  utilization: number;
  wasteArea: number;
  unplacedCount: number;
}

export const STANDARD_GLASS_STOCKS: ReadonlyArray<SheetSize> = [
  { name: 'Jumbo (6000 × 3210)', width: 6000, height: 3210, kerf: 5, trimMargin: 15, allowRotation: true },
  { name: 'Jumbo Split (3210 × 2250)', width: 3210, height: 2250, kerf: 5, trimMargin: 15, allowRotation: true },
  { name: 'Standard (3660 × 2440)', width: 3660, height: 2440, kerf: 5, trimMargin: 15, allowRotation: true },
  { name: 'Split (3048 × 2134)', width: 3048, height: 2134, kerf: 5, trimMargin: 10, allowRotation: true },
  { name: 'Medium (3000 × 2000)', width: 3000, height: 2000, kerf: 5, trimMargin: 10, allowRotation: true },
];

interface FreeRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function intersects(a: FreeRect, b: FreeRect): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

function contains(a: FreeRect, b: FreeRect): boolean {
  return b.x >= a.x && b.y >= a.y && b.x + b.width <= a.x + a.width && b.y + b.height <= a.y + a.height;
}

function splitFreeRectangles(free: FreeRect[], used: FreeRect): FreeRect[] {
  const result: FreeRect[] = [];
  for (const rect of free) {
    if (!intersects(rect, used)) {
      result.push(rect);
      continue;
    }

    if (used.x > rect.x && used.x < rect.x + rect.width) {
      result.push({ x: rect.x, y: rect.y, width: used.x - rect.x, height: rect.height });
    }
    if (used.x + used.width < rect.x + rect.width) {
      result.push({
        x: used.x + used.width,
        y: rect.y,
        width: rect.x + rect.width - (used.x + used.width),
        height: rect.height,
      });
    }
    if (used.y > rect.y && used.y < rect.y + rect.height) {
      result.push({ x: rect.x, y: rect.y, width: rect.width, height: used.y - rect.y });
    }
    if (used.y + used.height < rect.y + rect.height) {
      result.push({
        x: rect.x,
        y: used.y + used.height,
        width: rect.width,
        height: rect.y + rect.height - (used.y + used.height),
      });
    }
  }

  const pruned = result.filter((rect) => rect.width > 0 && rect.height > 0);
  return pruned.filter((rect, index) =>
    !pruned.some((other, otherIndex) => otherIndex !== index && contains(other, rect))
  );
}

function expandParts(parts: CuttingPart[]): CuttingPart[] {
  return parts.flatMap((part) =>
    Array.from({ length: Math.max(0, Math.floor(part.quantity)) }, (_, index) => ({
      ...part,
      id: `${part.id}-${index + 1}`,
      quantity: 1,
    }))
  );
}

/**
 * Deterministic MaxRects best-short-side-fit packing.
 * Supports edge trim margins (trimming factory raw glass borders) and kerf allowances.
 */
export function optimizeCutting(parts: CuttingPart[], sheet: SheetSize): CuttingPlan {
  const validSheet = Number.isFinite(sheet.width) && Number.isFinite(sheet.height) && sheet.width > 0 && sheet.height > 0;
  if (!validSheet) throw new Error('Sheet width and height must be positive numbers.');

  const kerf = Math.max(0, sheet.kerf || 0);
  const trimMargin = Math.max(0, sheet.trimMargin || 0);
  const usableWidth = sheet.width - (2 * trimMargin);
  const usableHeight = sheet.height - (2 * trimMargin);

  const expanded = expandParts(parts);
  const totalParts = expanded.length;

  if (usableWidth <= 0 || usableHeight <= 0) {
    return {
      sheets: [],
      unplaced: expanded,
      totalParts,
      placedParts: 0,
      utilization: 0,
      totalGrossArea: 0,
      totalUsedArea: 0,
      totalWasteArea: 0,
    };
  }

  const pending = expanded
    .map((part, index) => ({ part, index }))
    .sort((a, b) =>
      b.part.width * b.part.height - a.part.width * a.part.height ||
      Math.max(b.part.width, b.part.height) - Math.max(a.part.width, a.part.height) ||
      a.part.name.localeCompare(b.part.name) ||
      a.index - b.index
    )
    .map(({ part }) => part);

  const sheets: OptimizedSheet[] = [];
  const unplaced: CuttingPart[] = [];
  const grossArea = sheet.width * sheet.height;
  const netArea = usableWidth * usableHeight;

  while (pending.length > 0) {
    const free: FreeRect[] = [{ x: trimMargin, y: trimMargin, width: usableWidth, height: usableHeight }];
    const placements: PlacedPart[] = [];
    let usedArea = 0;

    for (let index = 0; index < pending.length;) {
      const part = pending[index];
      if (!Number.isFinite(part.width) || !Number.isFinite(part.height) || part.width <= 0 || part.height <= 0) {
        index += 1;
        continue;
      }
      const candidates = free.flatMap((rect) => {
        const options = [{ width: part.width + kerf, height: part.height + kerf, rotated: false }];
        if (sheet.allowRotation !== false && part.width !== part.height) {
          options.push({ width: part.height + kerf, height: part.width + kerf, rotated: true });
        }
        return options
          .filter((option) => option.width <= rect.width && option.height <= rect.height)
          .map((option) => ({
            ...option,
            x: rect.x,
            y: rect.y,
            shortSide: Math.min(rect.width - option.width, rect.height - option.height),
            longSide: Math.max(rect.width - option.width, rect.height - option.height),
          }));
      }).sort((a, b) =>
        a.shortSide - b.shortSide || a.longSide - b.longSide || a.y - b.y || a.x - b.x ||
        Number(a.rotated) - Number(b.rotated)
      );

      const best = candidates[0];
      if (!best) {
        index += 1;
        continue;
      }

      placements.push({
        ...part,
        x: best.x,
        y: best.y,
        rotated: best.rotated,
      });
      usedArea += part.width * part.height;
      const usedWidth = best.rotated ? part.height : part.width;
      const usedHeight = best.rotated ? part.width : part.height;
      const padded = { x: best.x, y: best.y, width: usedWidth + kerf, height: usedHeight + kerf };
      free.splice(0, free.length, ...splitFreeRectangles(free, padded));
      pending.splice(index, 1);
    }

    if (placements.length === 0) {
      unplaced.push(...pending);
      break;
    }

    // Extract non-overlapping usable offcuts (>= 300mm x 300mm) by greedily selecting largest area free rectangles
    const MIN_REMNANT_DIM_MM = 300;
    const sheetIndex = sheets.length + 1;
    const sheetRemnants: RemnantCandidate[] = [];
    let remnantPool: FreeRect[] = [...free];
    while (remnantPool.length > 0) {
      remnantPool.sort((a, b) => b.width * b.height - a.width * a.height);
      const largest = remnantPool[0];
      if (!largest || largest.width < MIN_REMNANT_DIM_MM || largest.height < MIN_REMNANT_DIM_MM) {
        break;
      }
      sheetRemnants.push({
        sheetIndex,
        x: Math.round(largest.x),
        y: Math.round(largest.y),
        width: Math.floor(largest.width),
        height: Math.floor(largest.height),
        areaM2: Number(((largest.width * largest.height) / 1_000_000).toFixed(4)),
      });
      remnantPool = splitFreeRectangles(remnantPool.slice(1), largest);
    }

    sheets.push({
      sheetIndex,
      stockName: sheet.name,
      sheetWidth: sheet.width,
      sheetHeight: sheet.height,
      trimMargin,
      kerf,
      placements,
      remnants: sheetRemnants,
      usedArea,
      grossArea,
      netArea,
      wasteArea: grossArea - usedArea,
      utilization: usedArea / grossArea,
      netUtilization: netArea > 0 ? usedArea / netArea : 0,
    });
  }

  const placedParts = sheets.reduce((sum, item) => sum + item.placements.length, 0);
  const totalGross = sheets.length * grossArea;
  const totalUsed = sheets.reduce((sum, item) => sum + item.usedArea, 0);
  const usableRemnants = sheets.flatMap((item) => item.remnants || []);

  return {
    sheets,
    unplaced,
    usableRemnants,
    totalParts,
    placedParts,
    utilization: totalGross > 0 ? totalUsed / totalGross : 0,
    totalGrossArea: totalGross,
    totalUsedArea: totalUsed,
    totalWasteArea: totalGross - totalUsed,
  };
}

/**
 * Evaluates candidate stock sizes against a cut list to recommend the sheet size with
 * the highest material yield and minimal waste.
 */
export function evaluateStockSizes(
  parts: CuttingPart[],
  availableStocks: SheetSize[] = [...STANDARD_GLASS_STOCKS]
): MultiStockEvaluation[] {
  return availableStocks
    .map((stock) => {
      const plan = optimizeCutting(parts, stock);
      const totalArea = plan.totalGrossArea || (plan.sheets.length * stock.width * stock.height);
      const usedArea = plan.totalUsedArea || plan.sheets.reduce((sum, s) => sum + s.usedArea, 0);
      return {
        stock,
        plan,
        sheetCount: plan.sheets.length,
        totalArea,
        utilization: plan.utilization,
        wasteArea: totalArea - usedArea,
        unplacedCount: plan.unplaced.length,
      };
    })
    .sort((a, b) => {
      if (a.unplacedCount !== b.unplacedCount) return a.unplacedCount - b.unplacedCount;
      if (Math.abs(b.utilization - a.utilization) > 0.001) return b.utilization - a.utilization;
      return a.sheetCount - b.sheetCount;
    });
}
