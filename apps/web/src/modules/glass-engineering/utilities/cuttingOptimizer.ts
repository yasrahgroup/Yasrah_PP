export interface CuttingPart {
  id: string;
  name: string;
  width: number;
  height: number;
  quantity: number;
}

export interface SheetSize {
  width: number;
  height: number;
  kerf?: number;
  allowRotation?: boolean;
}

export interface PlacedPart extends CuttingPart {
  x: number;
  y: number;
  rotated: boolean;
}

export interface OptimizedSheet {
  placements: PlacedPart[];
  usedArea: number;
  utilization: number;
}

export interface CuttingPlan {
  sheets: OptimizedSheet[];
  unplaced: CuttingPart[];
  totalParts: number;
  placedParts: number;
  utilization: number;
}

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
 * Deterministic MaxRects best-short-side-fit packing. Each sheet is packed in
 * descending part-area order, with stable geometric tie-breakers.
 */
export function optimizeCutting(parts: CuttingPart[], sheet: SheetSize): CuttingPlan {
  const validSheet = Number.isFinite(sheet.width) && Number.isFinite(sheet.height) && sheet.width > 0 && sheet.height > 0;
  if (!validSheet) throw new Error('Sheet width and height must be positive numbers.');

  const kerf = Math.max(0, sheet.kerf || 0);
  const expanded = expandParts(parts);
  const totalParts = expanded.length;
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
  const sheetArea = sheet.width * sheet.height;

  while (pending.length > 0) {
    const free: FreeRect[] = [{ x: 0, y: 0, width: sheet.width, height: sheet.height }];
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
    sheets.push({ placements, usedArea, utilization: usedArea / sheetArea });
  }

  const placedParts = sheets.reduce((sum, item) => sum + item.placements.length, 0);
  const totalArea = sheets.length * sheetArea;
  const usedArea = sheets.reduce((sum, item) => sum + item.usedArea, 0);
  return {
    sheets,
    unplaced,
    totalParts,
    placedParts,
    utilization: totalArea ? usedArea / totalArea : 0,
  };
}
