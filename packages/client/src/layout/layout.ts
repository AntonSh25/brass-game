import type { LinkId, MerchantId, SlotId } from '@brass/engine';
import { BOARD_SIZE } from '../table/Board';
import boardLayout from './board-layout.json';

/**
 * Координаты разметки поля (`board-layout.json`) измерены на оригинале
 * `assets/Игровое поле светлая сторона целиком.jpg` (4488×4488 px):
 * u = x/4488, v = y/4488 — доли ширины/высоты картинки (0..1, левый верхний
 * угол = (0,0)). `packages/client/public/board.webp` — полноразмерный ресайз
 * того же изображения без обрезки, так что те же u,v используются для
 * текстуры доски в Board.tsx один в один.
 *
 * Направление связей (`links[id] = [u, v, angle]`): `angle` — направление
 * дорожки связи (канал/рельсы) в точке (u,v) в терминах картинки поля:
 * 0 рад = вдоль +u (вправо), положительные значения — поворот к +v (вниз на
 * картинке, т.е. по часовой стрелке при обычном просмотре изображения).
 * Это НЕ мировой поворот сцены — см. `linkWorldRotationY` ниже.
 */
interface BoardLayout {
  slots: Record<string, [number, number]>;
  links: Record<string, [number, number, number]>;
  merchants: Record<string, [number, number]>;
  markets: Record<string, [number, number]>;
}

const LAYOUT = boardLayout as unknown as BoardLayout;

const BOARD_Y = 0.02;

/**
 * Переводит координаты картинки поля (u,v ∈ [0,1]) в мировые координаты
 * сцены. Согласно `Board.tsx`: верх картинки (v=0) — на дальней стороне
 * стола (z=-BOARD_SIZE/2), левый край (u=0) — на x=-BOARD_SIZE/2; плоскость
 * доски лежит на y=0.02.
 */
export function uvToWorld(u: number, v: number): [number, number, number] {
  const x = u * BOARD_SIZE - BOARD_SIZE / 2;
  const z = v * BOARD_SIZE - BOARD_SIZE / 2;
  return [x, BOARD_Y, z];
}

/**
 * Угол связи в терминах картинки поля (см. описание `BoardLayout` выше) в
 * мировой поворот вокруг оси Y (для `mesh.rotation.y`). Картинка: +u → мировая
 * +X, +v → мировая +Z (без зеркалирования, см. Board.tsx). Поворот
 * `rotation.y = φ` переводит локальную +X в мировое направление
 * `(cos φ, 0, -sin φ)`; чтобы оно совпало с направлением связи
 * `(cos angle, 0, sin angle)`, нужно `φ = -angle`.
 */
export function linkWorldRotationY(angle: number): number {
  return -angle;
}

function requireEntry<T>(record: Record<string, T>, id: string, kind: string): T {
  const entry = record[id];
  if (!entry) throw new Error(`нет координат ${kind} для ${id}`);
  return entry;
}

export function slotPos(slot: SlotId): [number, number, number] {
  const [u, v] = requireEntry(LAYOUT.slots, slot, 'слота');
  return uvToWorld(u, v);
}

export function linkPos(link: LinkId): { pos: [number, number, number]; angle: number } {
  const [u, v, angle] = requireEntry(LAYOUT.links, link, 'связи');
  return { pos: uvToWorld(u, v), angle: linkWorldRotationY(angle) };
}

export function merchantPos(id: MerchantId): [number, number, number] {
  const [u, v] = requireEntry(LAYOUT.merchants, id, 'торговца');
  return uvToWorld(u, v);
}

export function marketPos(id: 'coal' | 'iron'): [number, number, number] {
  const [u, v] = requireEntry(LAYOUT.markets, id, 'рынка');
  return uvToWorld(u, v);
}

export { LAYOUT as boardLayout };
export type { BoardLayout };
