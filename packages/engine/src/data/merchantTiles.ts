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
// ВАЖНО (см. отчёт задачи, раздел "Жетоны сделок"): rendered-ассеты не
// содержат отдельного скана самих жетонов сделок — assets/rendered/tokens/
// Жетоны-p1..p8.png оказались жетонами ПРЕДПРИЯТИЙ (по одному комплекту на
// цвет игрока, те же данные, что уже использованы в industries.ts), а не
// круглыми/квадратными жетонами торговцев с значками угля/хлопка/
// мануфактуры/керамики. Ни в assets/rendered/board/*, ни в assets/rendered/
// mats/*, ни в assets/rendered/rules/*.png отдельного изображения жетонов
// сделок с их товарным составом также не нашлось (проверено постранично).
// RULES p.4/p.7 подтверждают только МЕХАНИКУ (пул из 9 жетонов, раздача по
// числу игроков, пивная бочка кладётся рядом с НЕПУСТЫМ жетоном), но не
// печатают состав "какие товары/сколько пустых". Состав accepts ниже —
// из общих печатных материалов по Brass: Birmingham (2 пустых жетона, 1
// жетон "любой товар", остальные — жетоны с одним товаром, мануфактура
// встречается чаще прочих) и требует сверки контролирующим агентом с
// физическими компонентами/фотографиями сета, если появится такая
// возможность — является наименее достоверной частью этой задачи.
export const MERCHANT_TILES: MerchantTileDef[] = [
  // minPlayers 2 (5 шт. — для Шрусбери×1 + Оксфорд×2 + Глостер×2)
  { accepts: ['manufacturer'], minPlayers: 2 },
  { accepts: ['manufacturer'], minPlayers: 2 },
  { accepts: ['cotton'], minPlayers: 2 },
  { accepts: ['pottery'], minPlayers: 2 },
  { accepts: [], minPlayers: 2 },
  // minPlayers 3 (2 шт. — для Уоррингтона×2)
  { accepts: ['manufacturer'], minPlayers: 3 },
  { accepts: ['cotton'], minPlayers: 3 },
  // minPlayers 4 (2 шт. — для Ноттингема×2)
  { accepts: ['pottery'], minPlayers: 4 },
  { accepts: ['cotton', 'manufacturer', 'pottery'], minPlayers: 4 },
];

export function merchantTilesFor(players: 2 | 3 | 4): MerchantTileDef[] {
  return MERCHANT_TILES.filter((t) => t.minPlayers <= players);
}

export function merchantsFor(players: 2 | 3 | 4): MerchantDef[] {
  return MERCHANTS.filter((m) => m.minPlayers <= players);
}
