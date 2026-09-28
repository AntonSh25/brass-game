import type { Industry, TileDef } from '../types';

// Данные жетонов отраслей извлечены из планшета игрока (светлая сторона):
// assets/rendered/mats/Планшет(светлая_сторона)_и_жетоны-p1..p4.png
// Каждый жетон печатается на планшете с полной статистикой (стоимость, ресурсы,
// ОП, доход, связи, пиво для продажи, эпохи, лампочка "нельзя развить").
// RULES: жетоны уровня 1 доступны только в эпоху каналов (везде ниже eras: ['canal']
// для первого уровня каждой отрасли, что подтверждено бирюзовым значком на планшете).

const CANAL_ONLY = ['canal'] as const;
const BOTH_ERAS = ['canal', 'rail'] as const;

export const TILES: Record<Industry, TileDef[]> = {
  cotton: [
    { industry: 'cotton', level: 1, count: 3, cost: { money: 12, coal: 0, iron: 0 }, produces: 0, beerToSell: 1, vp: 5, linkVp: 1, income: 5, eras: [...CANAL_ONLY], canDevelop: true },
    { industry: 'cotton', level: 2, count: 2, cost: { money: 14, coal: 1, iron: 0 }, produces: 0, beerToSell: 1, vp: 5, linkVp: 2, income: 4, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'cotton', level: 3, count: 3, cost: { money: 16, coal: 1, iron: 1 }, produces: 0, beerToSell: 1, vp: 9, linkVp: 1, income: 3, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'cotton', level: 4, count: 3, cost: { money: 18, coal: 1, iron: 1 }, produces: 0, beerToSell: 1, vp: 12, linkVp: 1, income: 2, eras: [...BOTH_ERAS], canDevelop: true },
  ],
  coal: [
    { industry: 'coal', level: 1, count: 1, cost: { money: 5, coal: 0, iron: 1 }, produces: 2, beerToSell: 0, vp: 1, linkVp: 2, income: 4, eras: [...CANAL_ONLY], canDevelop: true },
    { industry: 'coal', level: 2, count: 2, cost: { money: 7, coal: 0, iron: 1 }, produces: 3, beerToSell: 0, vp: 2, linkVp: 1, income: 7, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'coal', level: 3, count: 2, cost: { money: 8, coal: 0, iron: 1 }, produces: 4, beerToSell: 0, vp: 3, linkVp: 1, income: 6, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'coal', level: 4, count: 2, cost: { money: 10, coal: 0, iron: 1 }, produces: 4, beerToSell: 0, vp: 4, linkVp: 1, income: 5, eras: [...BOTH_ERAS], canDevelop: true },
  ],
  iron: [
    { industry: 'iron', level: 1, count: 1, cost: { money: 5, coal: 1, iron: 0 }, produces: 4, beerToSell: 0, vp: 3, linkVp: 1, income: 3, eras: [...CANAL_ONLY], canDevelop: true },
    { industry: 'iron', level: 2, count: 1, cost: { money: 7, coal: 1, iron: 0 }, produces: 4, beerToSell: 0, vp: 5, linkVp: 1, income: 3, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'iron', level: 3, count: 1, cost: { money: 9, coal: 1, iron: 0 }, produces: 4, beerToSell: 0, vp: 7, linkVp: 1, income: 2, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'iron', level: 4, count: 1, cost: { money: 12, coal: 1, iron: 0 }, produces: 4, beerToSell: 0, vp: 9, linkVp: 1, income: 1, eras: [...BOTH_ERAS], canDevelop: true },
  ],
  brewery: [
    { industry: 'brewery', level: 1, count: 2, cost: { money: 5, coal: 0, iron: 1 }, produces: 1, producesRail: 2, beerToSell: 0, vp: 4, linkVp: 1, income: 4, eras: [...CANAL_ONLY], canDevelop: true },
    { industry: 'brewery', level: 2, count: 2, cost: { money: 7, coal: 0, iron: 1 }, produces: 1, producesRail: 2, beerToSell: 0, vp: 5, linkVp: 2, income: 5, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'brewery', level: 3, count: 2, cost: { money: 9, coal: 0, iron: 1 }, produces: 1, producesRail: 2, beerToSell: 0, vp: 7, linkVp: 2, income: 5, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'brewery', level: 4, count: 1, cost: { money: 9, coal: 0, iron: 1 }, produces: 1, producesRail: 2, beerToSell: 0, vp: 10, linkVp: 2, income: 5, eras: [...BOTH_ERAS], canDevelop: true },
  ],
  manufacturer: [
    { industry: 'manufacturer', level: 1, count: 2, cost: { money: 8, coal: 1, iron: 0 }, produces: 0, beerToSell: 1, vp: 3, linkVp: 1, income: 5, eras: [...CANAL_ONLY], canDevelop: true },
    { industry: 'manufacturer', level: 2, count: 1, cost: { money: 10, coal: 0, iron: 1 }, produces: 0, beerToSell: 1, vp: 5, linkVp: 1, income: 1, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'manufacturer', level: 3, count: 1, cost: { money: 12, coal: 2, iron: 0 }, produces: 0, beerToSell: 0, vp: 4, linkVp: 1, income: 4, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'manufacturer', level: 4, count: 2, cost: { money: 8, coal: 0, iron: 1 }, produces: 0, beerToSell: 1, vp: 3, linkVp: 1, income: 6, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'manufacturer', level: 5, count: 1, cost: { money: 16, coal: 1, iron: 0 }, produces: 0, beerToSell: 2, vp: 8, linkVp: 2, income: 2, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'manufacturer', level: 6, count: 2, cost: { money: 20, coal: 0, iron: 0 }, produces: 0, beerToSell: 1, vp: 7, linkVp: 1, income: 6, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'manufacturer', level: 7, count: 1, cost: { money: 16, coal: 1, iron: 1 }, produces: 0, beerToSell: 0, vp: 9, linkVp: 1, income: 4, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'manufacturer', level: 8, count: 1, cost: { money: 20, coal: 0, iron: 1 }, produces: 0, beerToSell: 1, vp: 11, linkVp: 1, income: 1, eras: [...BOTH_ERAS], canDevelop: true },
  ],
  pottery: [
    { industry: 'pottery', level: 1, count: 1, cost: { money: 24, coal: 2, iron: 0 }, produces: 0, beerToSell: 2, vp: 20, linkVp: 1, income: 5, eras: [...CANAL_ONLY], canDevelop: true },
    { industry: 'pottery', level: 2, count: 1, cost: { money: 8, coal: 0, iron: 0 }, produces: 0, beerToSell: 1, vp: 1, linkVp: 1, income: 1, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'pottery', level: 3, count: 1, cost: { money: 11, coal: 0, iron: 0 }, produces: 0, beerToSell: 2, vp: 11, linkVp: 1, income: 5, eras: [...BOTH_ERAS], canDevelop: false },
    { industry: 'pottery', level: 4, count: 1, cost: { money: 14, coal: 0, iron: 0 }, produces: 0, beerToSell: 2, vp: 10, linkVp: 1, income: 5, eras: [...BOTH_ERAS], canDevelop: false },
    { industry: 'pottery', level: 5, count: 1, cost: { money: 17, coal: 0, iron: 0 }, produces: 0, beerToSell: 1, vp: 1, linkVp: 1, income: 1, eras: [...BOTH_ERAS], canDevelop: true },
  ],
};

export function tileDef(industry: Industry, level: number): TileDef {
  const found = TILES[industry].find((t) => t.level === level);
  if (!found) throw new Error(`нет жетона ${industry} уровня ${level}`);
  return found;
}

// Начальный стек жетонов игрока для отрасли: уровни по возрастанию, каждый
// повторён count раз (первый элемент — жетон, который будет построен следующим).
export function initialMatStack(industry: Industry): number[] {
  const out: number[] = [];
  for (const t of TILES[industry]) {
    for (let i = 0; i < t.count; i++) out.push(t.level);
  }
  return out;
}
