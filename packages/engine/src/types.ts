export type Era = 'canal' | 'rail';
export type Industry = 'cotton' | 'manufacturer' | 'pottery' | 'coal' | 'iron' | 'brewery';
export type SellableIndustry = 'cotton' | 'manufacturer' | 'pottery';
export type PlayerId = string;
export type LocationId = string;   // 'birmingham', 'farm-cannock', ...
export type MerchantId = 'warrington' | 'nottingham' | 'shrewsbury' | 'oxford' | 'gloucester';
export type NodeId = LocationId | MerchantId;
export type SlotId = string;       // `${locationId}-${index}`, например 'birmingham-0'
export type LinkId = string;       // `${a}--${b}` (a < b лексикографически)
export type CardId = string;       // уникальный экземпляр: 'c0'..'c63', 'wl0'..'wl3', 'wi0'..'wi3'
export type LocationColor = 'blue' | 'teal' | 'red' | 'yellow' | 'purple';

// ---------- статические данные ----------
export interface TileDef {
  industry: Industry; level: number; count: number;          // count = жетонов этого уровня на планшете
  cost: { money: number; coal: number; iron: number };
  produces: number;            // кубы угля/железа; для пивоварни — бочки в эпоху каналов
  producesRail?: number;       // только пивоварня: бочки в эпоху ж/д
  beerToSell: number;          // только sellable, иначе 0
  vp: number; linkVp: number; income: number;  // income = шаги по шкале дохода при переворачивании
  eras: Era[];                 // в каких эпохах можно строить
  canDevelop: boolean;         // false для жетонов с лампочкой
}
export interface SlotDef { id: SlotId; location: LocationId; industries: Industry[] }
export interface LocationDef {
  id: LocationId; name: string; kind: 'town' | 'farm';
  color: LocationColor | null;  // null для ферм
  slots: SlotDef[];
}
export type MerchantBonus =
  | { kind: 'develop' } | { kind: 'income'; steps: number } | { kind: 'vp'; vp: number } | { kind: 'money'; money: number };
export interface MerchantDef {
  id: MerchantId; name: string; minPlayers: 2 | 3 | 4;
  slots: number;               // сколько жетонов торговца/бочек
  bonus: MerchantBonus; linkVp: number;
}
export interface LinkDef {
  id: LinkId; a: NodeId; b: NodeId; canal: boolean; rail: boolean;
  // RULES p.9 "Фермерские пивоварни": жетон сообщения между Киддерминстером
  // и Вустером также соединяет обе эти локации с фермерской пивоварней —
  // отдельного жетона для фермы нет и класть его нельзя. `also` — узлы,
  // которые считаются подключёнными этой связью (без отдельного жетона):
  // входят в playerNetwork владельца, участвуют в общей связности
  // (builtNeighbors/distances — уголь/пиво/торговцы) и учитываются как
  // дополнительная "оконечность" при подсчёте linkVp этой связи в конце
  // эпохи (см. graph.ts, era.ts scoreLinks).
  also?: NodeId[];
}
export type CardDef =
  | { kind: 'location'; location: LocationId; minPlayers: 2 | 3 | 4 }
  | { kind: 'industry'; industries: Industry[]; minPlayers: 2 | 3 | 4 }; // хлопок/мануфактура — одна карта с двумя
export interface MerchantTileDef { accepts: SellableIndustry[]; minPlayers: 2 | 3 | 4 } // [] = пустой жетон

// ---------- состояние ----------
export interface RngState { seed: number }
export type Card =
  | { id: CardId; kind: 'location'; location: LocationId }
  | { id: CardId; kind: 'industry'; industries: Industry[] }
  | { id: CardId; kind: 'wild-location' }
  | { id: CardId; kind: 'wild-industry' };
export interface PlacedTile {
  owner: PlayerId; industry: Industry; level: number; flipped: boolean;
  resources: number;           // кубы угля/железа или бочки пива на жетоне
}
export interface MerchantSlotState { tile: MerchantTileDef; beer: boolean }
export interface PlayerState {
  id: PlayerId; money: number; spentThisRound: number; incomePos: number; vp: number;
  hand: Card[];
  matStack: Record<Industry, number[]>; // уровни оставшихся жетонов, первым — следующий к постройке; напр. coal: [1,2,2,3,3,4,4]
  hasBuiltOrLinked: boolean;
}
export interface GameState {
  version: 1;
  players: PlayerState[];      // порядок мест за столом
  turnOrder: PlayerId[];       // порядок текущего раунда
  turnIndex: number;           // чей ход в turnOrder
  actionsLeft: number;
  era: Era; round: number;     // round считается с 1 в каждой эпохе
  deck: Card[]; discard: Card[];
  // R6 (final fix wave), RULES p.5 "ПОДГОТОВКА ЛИЧНОЙ ИГРОВОЙ ОБЛАСТИ" шаг 9:
  // при старте игры каждый игрок кладёт ещё 1 карту с колоды ЛИЦОМ ВНИЗ в
  // личную стопку сброса (p.7 "Напоминание: нижняя карта каждой стопки
  // сброса лежит лицевой стороной вниз") — это по-настоящему скрытая
  // информация (никто, включая владельца стопки, не знает эту карту, пока
  // стопки не объединят и не перемешают в конце эпохи каналов). В общей
  // (не персональной) discard-модели движка эти карты — первые
  // hiddenDiscardCount элементов state.discard (запись в setup.ts —
  // первая, до любых обычных, лицевых сбросов; startRailEra обнуляет и
  // discard, и это поле, т.к. в эпоху ж/д такая карта не кладётся заново).
  // view.ts обязан скрывать именно эти элементы у ВСЕХ игроков.
  hiddenDiscardCount: number;
  wildLocations: Card[]; wildIndustries: Card[];
  tiles: Record<SlotId, PlacedTile>;
  links: Record<LinkId, PlayerId>;
  coalMarket: number;          // кубов на рынке угля (0..14)
  ironMarket: number;          // кубов на рынке железа (0..10)
  merchants: Partial<Record<MerchantId, MerchantSlotState[]>>; // только участвующие по числу игроков
  phase: 'playing' | 'finished';
  rng: RngState;
  log: GameEvent[];
}

// ---------- ходы ----------
export type CoalSource = { kind: 'tile'; slot: SlotId } | { kind: 'market' };
export type IronSource = { kind: 'tile'; slot: SlotId } | { kind: 'market' };
export type BeerSource = { kind: 'tile'; slot: SlotId } | { kind: 'merchant'; merchant: MerchantId; index: number };
export interface Sale {
  slot: SlotId; merchant: MerchantId; merchantIndex: number;
  beer: BeerSource[];
  developIndustry?: Industry;  // выбор для бонуса Глостера (develop)
}
export type Action =
  | { type: 'build'; card: CardId; slot: SlotId; industry: Industry; coal: CoalSource[]; iron: IronSource[] }
  | { type: 'network'; card: CardId; links: LinkId[]; coal: CoalSource[]; beer: BeerSource[] }
  | { type: 'develop'; card: CardId; industries: Industry[]; iron: IronSource[] }
  | { type: 'sell'; card: CardId; sales: Sale[] }
  | { type: 'loan'; card: CardId }
  | { type: 'scout'; cards: [CardId, CardId, CardId] }
  | { type: 'pass'; card: CardId };

export type GameEvent =
  | { type: 'action'; player: PlayerId; action: Action; text: string }
  | { type: 'resource-moved'; resource: 'coal' | 'iron' | 'beer'; from: string; to: string; count: number }
  | { type: 'tile-flipped'; slot: SlotId }
  | { type: 'tile-removed'; slot: SlotId; reason: 'shortfall' }
  | { type: 'income'; player: PlayerId; amount: number }
  | { type: 'round-end'; era: Era; round: number; turnOrder: PlayerId[] }
  | { type: 'era-end'; era: Era; vp: Record<PlayerId, number> }
  | { type: 'game-end'; ranking: PlayerId[] };

export type ValidationResult = { ok: true } | { ok: false; reason: string };

export interface PlayerView extends Omit<GameState, 'deck' | 'players' | 'rng' | 'hiddenDiscardCount'> {
  me: PlayerId;
  deckCount: number;
  players: (Omit<PlayerState, 'hand'> & { hand: Card[] | null; handCount: number })[]; // чужие hand = null
}
