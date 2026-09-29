import type {
  Industry,
  LinkDef,
  LinkId,
  LocationColor,
  LocationDef,
  LocationId,
  MerchantDef,
  NodeId,
  SlotDef,
  SlotId,
} from '../types';

// Данные поля (города, слоты предприятий, фермы-пивоварни, торговцы, связи).
// Источники: assets/rendered/board/light.png (общий вид) и light-r{0..2}c{0..2}.png
// (3×3 тайла оригинала 4488×4488 — сшиты в /tmp/full_board.png контролирующим
// агентом для покадрового разбора). Полная сверка по каждому городу/связи —
// в отчёте задачи (task-4-report.md).
//
// Значки слотов на планшете: cotton = кирпичное здание фабрики (мельница),
// manufacturer = деревянный ящик "MANUFACTURED GOODS CO.", pottery = красный
// конус-печь, coal = вагонетка с углём, iron = паровая машина/литейный станок,
// brewery = бочки. Слот с двумя значками в одном квадрате = "либо/либо"
// (industries содержит оба); отдельные квадраты — отдельные слоты.
//
// Цвет плашки с названием города прочитан визуально и совпадает с
// историческими регионами настоящей карты Brass: Birmingham:
//   blue: Leek/Stoke-on-Trent/Stone/Uttoxeter (Северный Стаффордшир)
//   teal: Belper/Derby (Дербишир)
//   red: Stafford/Burton-on-Trent/Cannock/Tamworth/Walsall
//   yellow: Coalbrookdale/Wolverhampton/Dudley/Kidderminster/Worcester
//   purple: Birmingham/Coventry/Nuneaton/Redditch

function loc(id: LocationId, name: string, color: LocationColor, slots: Industry[][]): LocationDef {
  return {
    id,
    name,
    kind: 'town',
    color,
    slots: slots.map((industries, i) => ({ id: `${id}-${i}`, location: id, industries })),
  };
}

function farm(id: LocationId, name: string): LocationDef {
  return {
    id,
    name,
    kind: 'farm',
    color: null,
    slots: [{ id: `${id}-0`, location: id, industries: ['brewery'] }],
  };
}

export const LOCATIONS: LocationDef[] = [
  // --- blue (Северный Стаффордшир) ---
  loc('leek', 'Лик', 'blue', [['cotton', 'manufacturer'], ['cotton', 'coal']]),
  loc('stoke-on-trent', 'Сток-он-Трент', 'blue', [
    ['cotton', 'manufacturer'],
    ['pottery', 'iron'],
    ['manufacturer'],
  ]),
  loc('stone', 'Стоун', 'blue', [['cotton', 'brewery'], ['manufacturer', 'coal']]),
  loc('uttoxeter', 'Аттоксетер', 'blue', [['manufacturer', 'brewery'], ['cotton', 'brewery']]),

  // --- teal (Дербишир) ---
  loc('belper', 'Белпер', 'teal', [['cotton', 'manufacturer'], ['coal'], ['pottery']]),
  loc('derby', 'Дерби', 'teal', [['cotton', 'brewery'], ['cotton', 'manufacturer'], ['iron']]),

  // --- red ---
  loc('stafford', 'Стаффорд', 'red', [['manufacturer', 'brewery'], ['pottery']]),
  loc('burton-on-trent', 'Бертон-апон-Трент', 'red', [['manufacturer', 'coal'], ['brewery']]),
  loc('cannock', 'Каннок', 'red', [['manufacturer', 'coal'], ['coal']]),
  loc('tamworth', 'Тамуэрт', 'red', [['cotton', 'coal'], ['cotton', 'coal']]),
  loc('walsall', 'Уолсолл', 'red', [['iron', 'manufacturer'], ['manufacturer', 'brewery']]),

  // --- yellow ---
  loc('coalbrookdale', 'Колбрукдейл', 'yellow', [['iron', 'brewery'], ['iron'], ['coal']]),
  loc('wolverhampton', 'Вулвергемптон', 'yellow', [['manufacturer'], ['manufacturer', 'coal']]),
  loc('dudley', 'Дадли', 'yellow', [['coal'], ['iron']]),
  loc('kidderminster', 'Киддерминстер', 'yellow', [['cotton', 'coal'], ['cotton']]),
  loc('worcester', 'Вустер', 'yellow', [['cotton'], ['cotton']]),

  // --- purple ---
  loc('birmingham', 'Бирмингем', 'purple', [
    ['cotton', 'manufacturer'],
    ['manufacturer'],
    ['iron'],
    ['manufacturer'],
  ]),
  loc('coventry', 'Ковентри', 'purple', [['manufacturer', 'coal'], ['pottery'], ['manufacturer', 'iron']]),
  loc('nuneaton', 'Нанитон', 'purple', [['manufacturer', 'brewery'], ['cotton', 'coal']]),
  loc('redditch', 'Реддитч', 'purple', [['manufacturer', 'coal'], ['iron']]),

  // --- фермы-пивоварни ---
  farm('farm-cannock', 'Ферма у Каннока'),
  farm('farm-kidderminster', 'Ферма у Киддерминстера'),
];

export const MERCHANTS: MerchantDef[] = [
  { id: 'warrington', name: 'Уоррингтон', minPlayers: 3, slots: 2, bonus: { kind: 'money', money: 5 }, linkVp: 2 },
  { id: 'nottingham', name: 'Ноттингем', minPlayers: 4, slots: 2, bonus: { kind: 'vp', vp: 3 }, linkVp: 2 },
  { id: 'shrewsbury', name: 'Шрусбери', minPlayers: 2, slots: 1, bonus: { kind: 'vp', vp: 4 }, linkVp: 2 },
  { id: 'oxford', name: 'Оксфорд', minPlayers: 2, slots: 2, bonus: { kind: 'income', steps: 2 }, linkVp: 2 },
  { id: 'gloucester', name: 'Глостер', minPlayers: 2, slots: 2, bonus: { kind: 'develop' }, linkVp: 2 },
];

export function linkId(a: NodeId, b: NodeId): LinkId {
  return a < b ? `${a}--${b}` : `${b}--${a}`;
}

function link(a: NodeId, b: NodeId, opts: { canal?: boolean; rail?: boolean; also?: NodeId[] }): LinkDef {
  return { id: linkId(a, b), a, b, canal: opts.canal ?? false, rail: opts.rail ?? false, also: opts.also };
}

const BOTH = { canal: true, rail: true };
const CANAL_ONLY = { canal: true, rail: false };
const RAIL_ONLY = { canal: false, rail: true };

// Links per controller ruling 2026-09-28; modes of farm links,
// coalbrookdale–wolverhampton, coalbrookdale–shrewsbury, wolverhampton–walsall,
// worcester–gloucester to be confirmed against the physical board.
//
// D3 (final fix wave), RULES p.9 "Фермерские пивоварни": "Для соединения
// Каннока и расположенной слева фермерской пивоварни необходим жетон
// сообщения" — Cannock's farm DOES get its own regular, separately-buildable
// link (unlike Kidderminster's farm below — text explicitly contrasts the
// two: Kidderminster/Worcester's link "также соединяет" the farm with НЕТ
// отдельного жетона, whereas Cannock's farm needs one). No change here.
export const LINKS: LinkDef[] = [
  link('warrington', 'stoke-on-trent', BOTH),
  link('stoke-on-trent', 'leek', BOTH),
  link('leek', 'belper', RAIL_ONLY),
  link('belper', 'derby', BOTH),
  link('derby', 'nottingham', BOTH),
  link('stoke-on-trent', 'stone', BOTH),
  link('stone', 'uttoxeter', RAIL_ONLY),
  link('uttoxeter', 'derby', RAIL_ONLY),
  link('stone', 'stafford', BOTH),
  link('stone', 'burton-on-trent', BOTH),
  link('derby', 'burton-on-trent', BOTH),
  link('stafford', 'cannock', BOTH),
  link('cannock', 'farm-cannock', RAIL_ONLY),
  link('cannock', 'walsall', BOTH),
  link('cannock', 'wolverhampton', BOTH),
  link('cannock', 'burton-on-trent', RAIL_ONLY),
  link('burton-on-trent', 'tamworth', BOTH),
  link('burton-on-trent', 'walsall', CANAL_ONLY),
  link('tamworth', 'walsall', RAIL_ONLY),
  link('tamworth', 'nuneaton', BOTH),
  link('nuneaton', 'birmingham', RAIL_ONLY),
  link('nuneaton', 'coventry', RAIL_ONLY),
  link('birmingham', 'coventry', BOTH),
  link('birmingham', 'walsall', BOTH),
  link('birmingham', 'dudley', BOTH),
  link('birmingham', 'oxford', BOTH),
  link('birmingham', 'redditch', RAIL_ONLY),
  link('birmingham', 'worcester', BOTH),
  link('birmingham', 'tamworth', BOTH),
  link('redditch', 'oxford', RAIL_ONLY),
  link('redditch', 'gloucester', RAIL_ONLY),
  link('worcester', 'gloucester', BOTH),
  // RULES p.9 "Фермерские пивоварни": жетон сообщения между Киддерминстером
  // и Вустером также соединяет обе эти локации с фермерской пивоварней —
  // отдельного жетона для этой фермы нет и класть его нельзя (в отличие от
  // Каннока, у которого есть собственная отдельная связь с его фермой, см.
  // ниже). Смоделировано через `also`, а не отдельный LinkDef.
  link('worcester', 'kidderminster', { ...BOTH, also: ['farm-kidderminster'] }),
  link('kidderminster', 'dudley', BOTH),
  link('kidderminster', 'coalbrookdale', BOTH),
  link('coalbrookdale', 'wolverhampton', BOTH),
  link('coalbrookdale', 'shrewsbury', BOTH),
  link('wolverhampton', 'dudley', BOTH),
  link('wolverhampton', 'walsall', BOTH),
];

export const SLOTS: Record<SlotId, SlotDef> = Object.fromEntries(
  LOCATIONS.flatMap((l) => l.slots.map((s) => [s.id, s])),
);

export const LINKS_BY_ID: Record<LinkId, LinkDef> = Object.fromEntries(LINKS.map((l) => [l.id, l]));

export function locationOf(slot: SlotId): LocationId {
  const s = SLOTS[slot];
  if (!s) throw new Error(`нет слота ${slot}`);
  return s.location;
}
