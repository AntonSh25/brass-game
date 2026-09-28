// Шкала дохода и рынки угля/железа.
// RULES p.3-4 (карточка игрока / рынки ресурсов): формулы шкалы дохода и структура рынков.

export function incomeLevel(pos: number): number {
  if (pos <= 10) return pos - 10;
  if (pos <= 30) return Math.ceil((pos - 10) / 2);
  if (pos <= 60) return 10 + Math.ceil((pos - 30) / 3);
  if (pos <= 96) return 20 + Math.ceil((pos - 60) / 4);
  return 30;
}

// Наибольшая позиция на шкале дохода, дающая данный уровень дохода.
export function maxPosForLevel(level: number): number {
  for (let pos = 200; pos >= 0; pos--) {
    if (incomeLevel(pos) === level) return pos;
  }
  return 0;
}

// Рынок ресурса из N ячеек, индекс 0 = самая дешёвая. Кубы на рынке занимают
// самые ДОРОГИЕ ячейки [N-m, N). Покупка берёт самый дешёвый занятый куб
// (ячейка N-m), при пустом рынке (m=0) — по цене emptyPrice, ресурс не заканчивается.
// Продажа кладёт куб в самую дорогую свободную ячейку (N-m-1), пока рынок не полон.
function makeMarket(prices: readonly number[], emptyPrice: number) {
  const n = prices.length;
  function buyCost(market: number, count: number): number {
    let m = market;
    let total = 0;
    for (let i = 0; i < count; i++) {
      if (m > 0) {
        total += prices[n - m]!;
        m--;
      } else {
        total += emptyPrice;
      }
    }
    return total;
  }
  function sellIncome(market: number, count: number): { sold: number; money: number } {
    let m = market;
    let sold = 0;
    let money = 0;
    for (let i = 0; i < count; i++) {
      if (m >= n) break;
      money += prices[n - m - 1]!;
      m++;
      sold++;
    }
    return { sold, money };
  }
  return { buyCost, sellIncome };
}

export const COAL_PRICES = [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7] as const;
export const IRON_PRICES = [1, 1, 2, 2, 3, 3, 4, 4, 5, 5] as const;
export const COAL_EMPTY_PRICE = 8;
export const IRON_EMPTY_PRICE = 6;
export const INITIAL_COAL = 13;
export const INITIAL_IRON = 8;

const coalMarket = makeMarket(COAL_PRICES, COAL_EMPTY_PRICE);
const ironMarket = makeMarket(IRON_PRICES, IRON_EMPTY_PRICE);

export function coalBuyCost(market: number, count: number): number {
  return coalMarket.buyCost(market, count);
}
export function coalSellIncome(market: number, count: number): { sold: number; money: number } {
  return coalMarket.sellIncome(market, count);
}
export function ironBuyCost(market: number, count: number): number {
  return ironMarket.buyCost(market, count);
}
export function ironSellIncome(market: number, count: number): { sold: number; money: number } {
  return ironMarket.sellIncome(market, count);
}
