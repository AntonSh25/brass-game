import { uvToWorld } from './layout';

// Клетки рыночных шкал угля и железа на картинке поля (board.webp, 2048 px):
// измерены по напечатанным ячейкам, ряд на цену, по 2 клетки в ряду. Порядок
// клеток — как у цен в движке (COAL_PRICES/IRON_PRICES): от дешёвых к
// дорогим, в паре сначала правая клетка (она на поле отмечена точкой и
// пустеет первой).

const BOARD_PX = 2048;
const ROW_Y: Record<number, number> = { 1: 1061, 2: 999.5, 3: 938, 4: 877, 5: 815.5, 6: 753, 7: 690.5 };
const COLUMNS = {
  coal: { left: 1730.5, right: 1774, maxPrice: 7 },
  iron: { left: 1842, right: 1886.5, maxPrice: 5 },
} as const;

export type MarketKind = keyof typeof COLUMNS;

/** UV-координаты клеток рынка, от самой дешёвой к самой дорогой. */
export function marketCells(kind: MarketKind): [number, number][] {
  const col = COLUMNS[kind];
  const cells: [number, number][] = [];
  for (let price = 1; price <= col.maxPrice; price++) {
    const y = ROW_Y[price]! / BOARD_PX;
    cells.push([col.right / BOARD_PX, y], [col.left / BOARD_PX, y]);
  }
  return cells;
}

/**
 * Индексы клеток, занятых кубиками, при `count` кубиках на рынке: кубики
 * лежат в самых дорогих клетках (дешёвые покупают первыми), как в движке
 * (`buyCost` берёт цену `prices[n - market]`).
 */
export function occupiedCells(kind: MarketKind, count: number): number[] {
  const n = COLUMNS[kind].maxPrice * 2;
  const m = Math.max(0, Math.min(n, count));
  return Array.from({ length: m }, (_, i) => n - m + i);
}

/** Мировые координаты клетки рынка. */
export function marketCellPos(kind: MarketKind, index: number): [number, number, number] {
  const [u, v] = marketCells(kind)[index]!;
  return uvToWorld(u, v);
}
