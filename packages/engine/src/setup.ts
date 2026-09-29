import type {
  Card,
  CardDef,
  GameState,
  Industry,
  MerchantId,
  MerchantSlotState,
  MerchantTileDef,
  PlayerId,
  PlayerState,
  RngState,
} from './types';
import { shuffle } from './rng';
import { TILES, initialMatStack } from './data/industries';
import { INITIAL_COAL, INITIAL_IRON } from './data/tracks';
import { deckFor } from './data/cards';
import { merchantTilesFor, merchantsFor } from './data/merchantTiles';

// Инициализация новой партии.
//
// RULES p.4 "ПОДГОТОВКА ИГРОВОГО ПОЛЯ":
//  - шаг 2: карты/жетоны, отмеченные числом игроков больше текущего, убираются
//    в коробку — уже учтено в deckFor(n)/merchantTilesFor(n)/merchantsFor(n)
//    (фильтр minPlayers <= n).
//  - шаг 3: карты джокеров-локаций (4 шт.) и джокеров-предприятий (4 шт.)
//    ИЗЫМАЮТСЯ из колоды и выкладываются лицом вверх на отдельные клетки —
//    они НЕ участвуют в перемешивании и раздаче наравне с обычными картами.
//    Поэтому wildLocations/wildIndustries строятся отдельно от deck/discard.
//  - шаг 4: оставшиеся (обычные) карты перемешиваются — это колода.
//  - шаг 5: жетоны сделок торговцев перемешиваются и раскладываются по 1 на
//    каждый слот торговца, участвующего при текущем числе игроков (см.
//    merchantsFor(n), порядок — как в MERCHANTS).
//  - шаг 6: бочка пива кладётся на клетку пива рядом с НЕПУСТЫМ жетоном
//    сделки, т.е. beer = tile.accepts.length > 0.
//  - шаг 7-8: рынки угля/железа начинаются полными (INITIAL_COAL=13,
//    INITIAL_IRON=8 — см. tracks.ts).
//
// RULES p.5 "ПОДГОТОВКА ЛИЧНОЙ ИГРОВОЙ ОБЛАСТИ" (на каждого игрока):
//  - шаг 2: £17 из банка (money=17).
//  - шаг 5: жетоны предприятий раскладываются стопками по клеткам планшета —
//    initialMatStack(industry) на industry, самый нижний/первый к постройке —
//    первый элемент массива.
//  - шаг 6-7: ПО = 0, доход = позиция 10 на шкале прогресса (incomePos=10).
//  - шаг 8: 8 карт из колоды — рука игрока, скрытая от других.
//  - шаг 9: ЕЩЁ 1 карта из колоды кладётся лицом вниз в личную стопку
//    сброса. В нашей модели discard общий (не персональный) массив на всех
//    игроков (см. GameState.discard в types.ts), поэтому эта карта просто
//    добавляется в общий discard. Так как discard в нашей модели общий, эти
//    n карт лишь перемещаются из deck в discard и не меняют сумму
//    deck.length + discard.length относительно "всего карт минус 8*n
//    розданных в руки" — она остаётся прежней.
//  - последний абзац: жетоны персонажей перемешиваются и выкладываются на
//    шкалу порядка хода в случайном порядке — это turnOrder, отдельная
//    перестановка playerIds (не совпадает с порядком мест players[]).
//
// RULES p.6 "ХОД ИГРОКА": "Исключение: в первом раунде эпохи каналов каждый
// игрок выполняет только 1 действие." — actionsLeft: 1 в начальном состоянии.

const INDUSTRIES = Object.keys(TILES) as Industry[];

export function cardFromDef(def: CardDef, id: string): Card {
  if (def.kind === 'location') return { id, kind: 'location', location: def.location };
  return { id, kind: 'industry', industries: def.industries };
}

function makeWildLocations(): Card[] {
  return [0, 1, 2, 3].map((i) => ({ id: `wl${i}`, kind: 'wild-location' as const }));
}

function makeWildIndustries(): Card[] {
  return [0, 1, 2, 3].map((i) => ({ id: `wi${i}`, kind: 'wild-industry' as const }));
}

function freshMatStack(): Record<Industry, number[]> {
  return Object.fromEntries(INDUSTRIES.map((ind) => [ind, initialMatStack(ind)])) as Record<Industry, number[]>;
}

// R4 (final fix wave): createGame — конструктор партии, а не действие
// validate()/apply(), поэтому недопустимый вход кидает Error (с русским
// сообщением), а не возвращает { ok:false, reason }.
export function createGame(playerIds: PlayerId[], seed: number): GameState {
  if (playerIds.length < 2 || playerIds.length > 4) {
    throw new Error(`число игроков должно быть от 2 до 4, получено ${playerIds.length}`);
  }
  if (new Set(playerIds).size !== playerIds.length) {
    throw new Error('id игроков должны быть уникальными (обнаружены дубликаты)');
  }

  const n = playerIds.length as 2 | 3 | 4;
  let rng: RngState = { seed };

  const deckCards: Card[] = deckFor(n).map((def, i) => cardFromDef(def, `c${i}`));
  let shuffledDeck: Card[];
  [shuffledDeck, rng] = shuffle(deckCards, rng);

  const merchantTileDefs: MerchantTileDef[] = merchantTilesFor(n);
  let shuffledTiles: MerchantTileDef[];
  [shuffledTiles, rng] = shuffle(merchantTileDefs, rng);

  let turnOrder: PlayerId[];
  [turnOrder, rng] = shuffle(playerIds, rng);

  let cursor = 0;
  const discard: Card[] = [];
  const players: PlayerState[] = playerIds.map((id) => {
    const hand = shuffledDeck.slice(cursor, cursor + 8);
    cursor += 8;
    const extra = shuffledDeck[cursor];
    cursor += 1;
    if (extra) discard.push(extra);
    return {
      id,
      money: 17,
      spentThisRound: 0,
      incomePos: 10,
      vp: 0,
      hand,
      matStack: freshMatStack(),
      hasBuiltOrLinked: false,
    };
  });
  const deck = shuffledDeck.slice(cursor);

  let tileCursor = 0;
  const merchants: Partial<Record<MerchantId, MerchantSlotState[]>> = {};
  for (const m of merchantsFor(n)) {
    const slots: MerchantSlotState[] = [];
    for (let i = 0; i < m.slots; i++) {
      const tile = shuffledTiles[tileCursor];
      tileCursor += 1;
      if (!tile) throw new Error('недостаточно жетонов сделок торговцев');
      slots.push({ tile, beer: tile.accepts.length > 0 });
    }
    merchants[m.id] = slots;
  }

  return {
    version: 1,
    players,
    turnOrder,
    turnIndex: 0,
    actionsLeft: 1,
    era: 'canal',
    round: 1,
    deck,
    discard,
    wildLocations: makeWildLocations(),
    wildIndustries: makeWildIndustries(),
    tiles: {},
    links: {},
    coalMarket: INITIAL_COAL,
    ironMarket: INITIAL_IRON,
    merchants,
    phase: 'playing',
    rng,
    log: [],
    // R6: ровно discard.length карт положено face-down на этом шаге (см.
    // цикл выше) — они и только они должны быть скрыты в viewFor.
    hiddenDiscardCount: discard.length,
  };
}
