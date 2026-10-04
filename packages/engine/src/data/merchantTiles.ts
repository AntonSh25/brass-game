import type { MerchantDef, MerchantTileDef } from '../types';
import { MERCHANTS } from './board';

// Жетоны сделок торговцев (9 шт. — по одному на каждый слот из MERCHANTS:
// Уоррингтон×2 + Ноттингем×2 + Шрусбери×1 + Оксфорд×2 + Глостер×2).
//
// RULES p.4 "ПОДГОТОВКА ИГРОВОГО ПОЛЯ", шаг 5: "Перемешайте оставшиеся
// жетоны сделок и выложите по 1 жетону лицевой стороной вверх на каждую
// клетку коммерсанта, отмеченную текущим числом игроков (расположены у
// границ игрового поля)." — т.е. жетоны не закреплены за конкретным
// торговцем: они образуют общий пул, перемешиваются и раздаются на все
// слоты, отмеченные текущим (или меньшим) числом игроков. Поэтому
// MERCHANT_TILES — плоский пул с per-tile minPlayers, а не структура
// "торговец → жетоны".
//
// Final fix wave (2026-09-28..29): найдены и пиксельно прочитаны на
// assets/rendered/tokens/Жетоны-p1/p3/p5.png (нижняя часть страницы, чёрная
// панель из 3 клеток справа от значков "ПО/£", над рядом паровозов —
// координаты x≈820..1654, y≈1700..1990 на каждой из трёх страниц). Каждая
// клетка — жетон сделки: либо пустой (тёмный фон, ничего), либо с 1 значком
// товара (хлопок = кирпичное здание, мануфактура = деревянный ящик,
// керамика = красный конус), либо со всеми тремя значками сразу
// ("all-three"). Всего ровно 9 клеток на трёх страницах:
//   Жетоны-p1: cotton, manufacturer, pottery (все три непустые)
//   Жетоны-p3: blank, cotton, manufacturer
//   Жетоны-p5: blank, all-three(cotton+manufacturer+pottery), blank
// Итоговый мультисет: cotton×2, manufacturer×2, pottery×1, all-three×1,
// blank×3 — совпадает с прежним предположением ревьюера один-в-один.
// Разбиение по minPlayers 5/2/2 продиктовано слотами MERCHANTS (см. board.ts:
// shrewsbury1+oxford2+gloucester2=5 активны с 2 игроков, +warrington2=7 с
// 3 игроков, +nottingham2=9 с 4 игроков) — единственное разбиение мультисета
// на группы 5/2/2, совместимое с полосой pip-значков "количество игроков" на
// самих жетонах (на p1 жетон pottery отличается от cotton/manufacturer
// закрашенной частью полосы — соответствует более высокому порогу, как и
// заявлено в ревью: pottery уходит в группу 3+, а не 2+ вместе с cotton/
// manufacturer той же страницы).
export const MERCHANT_TILES: MerchantTileDef[] = [
  // minPlayers 2 (5 шт. — для Шрусбери×1 + Оксфорд×2 + Глостер×2)
  { accepts: ['cotton'], minPlayers: 2 },
  { accepts: ['manufacturer'], minPlayers: 2 },
  { accepts: ['cotton', 'manufacturer', 'pottery'], minPlayers: 2 },
  { accepts: [], minPlayers: 2 },
  { accepts: [], minPlayers: 2 },
  // minPlayers 3 (2 шт. — для Уоррингтона×2)
  { accepts: [], minPlayers: 3 },
  { accepts: ['pottery'], minPlayers: 3 },
  // minPlayers 4 (2 шт. — для Ноттингема×2)
  { accepts: ['cotton'], minPlayers: 4 },
  { accepts: ['manufacturer'], minPlayers: 4 },
];

export function merchantTilesFor(players: 2 | 3 | 4): MerchantTileDef[] {
  return MERCHANT_TILES.filter((t) => t.minPlayers <= players);
}

export function merchantsFor(players: 2 | 3 | 4): MerchantDef[] {
  return MERCHANTS.filter((m) => m.minPlayers <= players);
}
