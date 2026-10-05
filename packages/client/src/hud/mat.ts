import { tileDef } from '@brass/engine';
import type { Era, Industry } from '@brass/engine';

// Планшет игрока: что осталось в стопках по отраслям — чистая модель для
// MatPanel (test/mat.test.ts).

export const MAT_INDUSTRIES: Industry[] = ['cotton', 'manufacturer', 'pottery', 'coal', 'iron', 'brewery'];

export interface MatRow {
  industry: Industry;
  /** Уровни оставшихся жетонов по порядку, первым — следующий к постройке. */
  levels: number[];
  next: number | null;
  /** Следующий жетон можно строить в текущую эпоху (жетоны I — только в эпоху каналов). */
  buildableNow: boolean;
  /** Цена следующего жетона. */
  cost: { money: number; coal: number; iron: number } | null;
}

export function matRows(stack: Record<Industry, number[]>, era: Era): MatRow[] {
  return MAT_INDUSTRIES.map((industry) => {
    const levels = stack[industry] ?? [];
    const next = levels[0] ?? null;
    const def = next === null ? null : tileDef(industry, next);
    return {
      industry,
      levels,
      next,
      buildableNow: def !== null && def.eras.includes(era),
      cost: def ? { ...def.cost } : null,
    };
  });
}
