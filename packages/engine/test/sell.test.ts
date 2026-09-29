import { expect, test } from 'vitest';
import { apply, validate } from '../src/engine';
import type { GameState, MerchantSlotState, PlacedTile } from '../src/types';
import { card, deepFreeze, game, withHand, withLink, withTile } from './helpers';

const tile = (industry: PlacedTile['industry'], owner: string, resources: number, level = 1, flipped = false): PlacedTile => ({
  owner,
  industry,
  level,
  flipped,
  resources,
});

function withMerchant(state: GameState, id: keyof GameState['merchants'], slots: MerchantSlotState[]): GameState {
  return { ...state, merchants: { ...state.merchants, [id]: slots } };
}

const slotState = (accepts: MerchantSlotState['tile']['accepts'], beer: boolean, minPlayers: 2 | 3 | 4 = 2): MerchantSlotState => ({
  tile: { accepts, minPlayers },
  beer,
});

// ---------- базовый сценарий: birmingham-0 (cotton) <-> oxford ----------

function baseState() {
  let s = game(2);
  const [p] = s.turnOrder as [string, string];
  s = withTile(s, 'birmingham-0', tile('cotton', p, 0));
  s = withLink(s, 'birmingham--oxford', p);
  s = withMerchant(s, 'oxford', [slotState(['cotton'], true), slotState([], false)]);
  return { s, p };
}

test('sell: продажа своим пивом — жетон переворачивается, доход растёт, бочка тратится', () => {
  let { s, p } = baseState();
  // 2 бочки на пивоварне, чтобы после траты 1 бочки она НЕ опустела (иначе
  // она сама перевернётся и добавит свой доход — это отдельный тест).
  s = withTile(s, 'stone-0', tile('brewery', p, 2));
  const c = card('industry', ['cotton']);
  s = withHand(s, p, [c]);
  const action = {
    type: 'sell' as const,
    card: c.id,
    sales: [{ slot: 'birmingham-0', merchant: 'oxford' as const, merchantIndex: 0, beer: [{ kind: 'tile' as const, slot: 'stone-0' }] }],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: true });

  const before = s.players.find((x) => x.id === p)!;
  const { state } = apply(s, p, action);
  expect(state.tiles['birmingham-0']!.flipped).toBe(true);
  expect(state.tiles['stone-0']!.flipped).toBe(false); // ещё осталась 1 бочка
  expect(state.tiles['stone-0']!.resources).toBe(1);
  const after = state.players.find((x) => x.id === p)!;
  expect(after.incomePos).toBe(before.incomePos + 5); // cotton level1 income=5
});

test('sell: если пивоварня опустела при продаже, она тоже переворачивается и приносит свой доход', () => {
  let { s, p } = baseState();
  s = withTile(s, 'stone-0', tile('brewery', p, 1));
  const c = card('industry', ['cotton']);
  s = withHand(s, p, [c]);
  const action = {
    type: 'sell' as const,
    card: c.id,
    sales: [{ slot: 'birmingham-0', merchant: 'oxford' as const, merchantIndex: 0, beer: [{ kind: 'tile' as const, slot: 'stone-0' }] }],
  };
  const before = s.players.find((x) => x.id === p)!;
  const { state } = apply(s, p, action);
  expect(state.tiles['stone-0']!.flipped).toBe(true);
  const after = state.players.find((x) => x.id === p)!;
  expect(after.incomePos).toBe(before.incomePos + 5 + 4); // cotton income 5 + brewery(level1) income 4
});

test('sell: пивной бонус торговца "доход" (Оксфорд) начисляется сверх дохода от переворота', () => {
  let { s, p } = baseState();
  const c = card('industry', ['cotton']);
  s = withHand(s, p, [c]);
  const action = {
    type: 'sell' as const,
    card: c.id,
    sales: [
      { slot: 'birmingham-0', merchant: 'oxford' as const, merchantIndex: 0, beer: [{ kind: 'merchant' as const, merchant: 'oxford' as const, index: 0 }] },
    ],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: true });
  const before = s.players.find((x) => x.id === p)!;
  const { state } = apply(s, p, action);
  const after = state.players.find((x) => x.id === p)!;
  expect(after.incomePos).toBe(before.incomePos + 5 + 2); // tile income 5 + Oxford bonus 2
  expect(state.merchants.oxford![0]!.beer).toBe(false);
});

test('sell: пивной бонус торговца "деньги" (Уоррингтон, 3 игрока) не учитывается в spentThisRound', () => {
  let s = game(3);
  const [p] = s.turnOrder as [string, string, string];
  s = withTile(s, 'stoke-on-trent-0', tile('cotton', p, 0));
  s = withLink(s, 'stoke-on-trent--warrington', p);
  s = withMerchant(s, 'warrington', [slotState(['cotton'], true, 3), slotState([], false, 3)]);
  const c = card('industry', ['cotton']);
  s = withHand(s, p, [c]);
  const action = {
    type: 'sell' as const,
    card: c.id,
    sales: [
      {
        slot: 'stoke-on-trent-0',
        merchant: 'warrington' as const,
        merchantIndex: 0,
        beer: [{ kind: 'merchant' as const, merchant: 'warrington' as const, index: 0 }],
      },
    ],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: true });
  const before = s.players.find((x) => x.id === p)!;
  const { state } = apply(s, p, action);
  const after = state.players.find((x) => x.id === p)!;
  expect(after.money).toBe(before.money + 5);
  expect(after.spentThisRound).toBe(before.spentThisRound);
});

test('sell: пивной бонус торговца "ОП" (Шрусбери) начисляет очки', () => {
  let s = game(2);
  const [p] = s.turnOrder as [string, string];
  s = withTile(s, 'kidderminster-0', tile('cotton', p, 0));
  s = withLink(s, 'coalbrookdale--kidderminster', p);
  s = withLink(s, 'coalbrookdale--shrewsbury', p);
  s = withMerchant(s, 'shrewsbury', [slotState(['cotton'], true)]);
  const c = card('industry', ['cotton']);
  s = withHand(s, p, [c]);
  const action = {
    type: 'sell' as const,
    card: c.id,
    sales: [
      {
        slot: 'kidderminster-0',
        merchant: 'shrewsbury' as const,
        merchantIndex: 0,
        beer: [{ kind: 'merchant' as const, merchant: 'shrewsbury' as const, index: 0 }],
      },
    ],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: true });
  const before = s.players.find((x) => x.id === p)!;
  const { state } = apply(s, p, action);
  const after = state.players.find((x) => x.id === p)!;
  expect(after.vp).toBe(before.vp + 4);
});

test('sell: пивной бонус торговца "модернизация" (Глостер) — бесплатное развитие выбранной отрасли', () => {
  let s = game(2);
  const [p] = s.turnOrder as [string, string];
  s = withTile(s, 'worcester-0', tile('cotton', p, 0));
  s = withLink(s, 'gloucester--worcester', p);
  s = withMerchant(s, 'gloucester', [slotState(['cotton'], true), slotState([], false)]);
  const c = card('industry', ['cotton']);
  s = withHand(s, p, [c]);
  const before = s.players.find((x) => x.id === p)!;
  const action = {
    type: 'sell' as const,
    card: c.id,
    sales: [
      {
        slot: 'worcester-0',
        merchant: 'gloucester' as const,
        merchantIndex: 0,
        beer: [{ kind: 'merchant' as const, merchant: 'gloucester' as const, index: 0 }],
        developIndustry: 'iron' as const,
      },
    ],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: true });
  const { state } = apply(s, p, action);
  const after = state.players.find((x) => x.id === p)!;
  expect(after.matStack.iron).toEqual(before.matStack.iron.slice(1));
});

test('sell: бонус "модернизация" без developIndustry — просто пропускается', () => {
  let s = game(2);
  const [p] = s.turnOrder as [string, string];
  s = withTile(s, 'worcester-0', tile('cotton', p, 0));
  s = withLink(s, 'gloucester--worcester', p);
  s = withMerchant(s, 'gloucester', [slotState(['cotton'], true), slotState([], false)]);
  const c = card('industry', ['cotton']);
  s = withHand(s, p, [c]);
  const before = s.players.find((x) => x.id === p)!;
  const action = {
    type: 'sell' as const,
    card: c.id,
    sales: [
      { slot: 'worcester-0', merchant: 'gloucester' as const, merchantIndex: 0, beer: [{ kind: 'merchant' as const, merchant: 'gloucester' as const, index: 0 }] },
    ],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: true });
  const { state } = apply(s, p, action);
  const after = state.players.find((x) => x.id === p)!;
  expect(after.matStack).toEqual(before.matStack);
});

test('sell: бонус "модернизация" с отраслью без canDevelop — вся продажа отклоняется', () => {
  let s = game(2);
  const [p] = s.turnOrder as [string, string];
  s = withTile(s, 'worcester-0', tile('cotton', p, 0));
  s = withLink(s, 'gloucester--worcester', p);
  s = withMerchant(s, 'gloucester', [slotState(['cotton'], true), slotState([], false)]);
  const c = card('industry', ['cotton']);
  s = withHand(s, p, [c]);
  const action = {
    type: 'sell' as const,
    card: c.id,
    sales: [
      {
        slot: 'worcester-0',
        merchant: 'gloucester' as const,
        merchantIndex: 0,
        beer: [{ kind: 'merchant' as const, merchant: 'gloucester' as const, index: 0 }],
        developIndustry: 'pottery' as const, // pottery level1 canDevelop:false
      },
    ],
  };
  const result = validate(s, p, action);
  expect(result).toMatchObject({ ok: false });
  // R7 (final fix wave): reason на русском без сырого id 'pottery'.
  expect((result as { ok: false; reason: string }).reason).toContain('гончарная мастерская');
});

test('sell: бочку торговца можно взять только со слота, которому продаёшь (не с соседнего слота)', () => {
  let { s, p } = baseState();
  const c = card('industry', ['cotton']);
  s = withHand(s, p, [c]);
  // у oxford-0 (тому, кому продаём) beer=true, но здесь ошибочно указываем oxford-1
  s = withMerchant(s, 'oxford', [slotState(['cotton'], true), slotState(['cotton'], true)]);
  const action = {
    type: 'sell' as const,
    card: c.id,
    sales: [
      { slot: 'birmingham-0', merchant: 'oxford' as const, merchantIndex: 0, beer: [{ kind: 'merchant' as const, merchant: 'oxford' as const, index: 1 }] },
    ],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: false });
});

test('sell: бочку другого торговца использовать нельзя', () => {
  let { s, p } = baseState();
  s = withLink(s, 'gloucester--redditch', p);
  s = withLink(s, 'birmingham--redditch', p); // rail-only, но era=canal здесь не важна для connected()
  s = withMerchant(s, 'gloucester', [slotState(['cotton'], true), slotState([], false)]);
  const c = card('industry', ['cotton']);
  s = withHand(s, p, [c]);
  const action = {
    type: 'sell' as const,
    card: c.id,
    sales: [
      { slot: 'birmingham-0', merchant: 'oxford' as const, merchantIndex: 0, beer: [{ kind: 'merchant' as const, merchant: 'gloucester' as const, index: 0 }] },
    ],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: false });
});

test('sell: у торговца нет бочки (beer=false) — нельзя её потратить', () => {
  let { s, p } = baseState();
  s = withMerchant(s, 'oxford', [slotState(['cotton'], false), slotState([], false)]);
  const c = card('industry', ['cotton']);
  s = withHand(s, p, [c]);
  const action = {
    type: 'sell' as const,
    card: c.id,
    sales: [
      { slot: 'birmingham-0', merchant: 'oxford' as const, merchantIndex: 0, beer: [{ kind: 'merchant' as const, merchant: 'oxford' as const, index: 0 }] },
    ],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: false });
});

test('sell: жетон другого игрока продать нельзя', () => {
  let { s, p } = baseState();
  const other = s.turnOrder.find((x) => x !== p)!;
  s = withTile(s, 'birmingham-0', tile('cotton', other, 0));
  const c = card('industry', ['cotton']);
  s = withHand(s, p, [c]);
  const action = {
    type: 'sell' as const,
    card: c.id,
    sales: [
      { slot: 'birmingham-0', merchant: 'oxford' as const, merchantIndex: 0, beer: [{ kind: 'merchant' as const, merchant: 'oxford' as const, index: 0 }] },
    ],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: false });
});

test('sell: уже перевёрнутый жетон продать нельзя', () => {
  let { s, p } = baseState();
  s = withTile(s, 'birmingham-0', tile('cotton', p, 0, 1, true));
  const c = card('industry', ['cotton']);
  s = withHand(s, p, [c]);
  const action = {
    type: 'sell' as const,
    card: c.id,
    sales: [
      { slot: 'birmingham-0', merchant: 'oxford' as const, merchantIndex: 0, beer: [{ kind: 'merchant' as const, merchant: 'oxford' as const, index: 0 }] },
    ],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: false });
});

test('sell: несбываемая отрасль (уголь) продать нельзя', () => {
  let { s, p } = baseState();
  s = withTile(s, 'birmingham-0', tile('coal', p, 2));
  const c = card('industry', ['coal']);
  s = withHand(s, p, [c]);
  const action = {
    type: 'sell' as const,
    card: c.id,
    sales: [{ slot: 'birmingham-0', merchant: 'oxford' as const, merchantIndex: 0, beer: [] }],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: false });
});

test('sell: торговец не принимает эту отрасль', () => {
  let { s, p } = baseState();
  s = withMerchant(s, 'oxford', [slotState(['pottery'], true), slotState([], false)]);
  const c = card('industry', ['cotton']);
  s = withHand(s, p, [c]);
  const action = {
    type: 'sell' as const,
    card: c.id,
    sales: [
      { slot: 'birmingham-0', merchant: 'oxford' as const, merchantIndex: 0, beer: [{ kind: 'merchant' as const, merchant: 'oxford' as const, index: 0 }] },
    ],
  };
  const result = validate(s, p, action);
  expect(result).toMatchObject({ ok: false });
  // R7 (final fix wave): reason на русском с названиями, без сырых id.
  expect((result as { ok: false; reason: string }).reason).toContain('Оксфорд');
  expect((result as { ok: false; reason: string }).reason).toContain('хлопковая фабрика');
});

test('sell: локация не связана с торговцем', () => {
  let s = game(2);
  const [p] = s.turnOrder as [string, string];
  s = withTile(s, 'birmingham-0', tile('cotton', p, 0));
  // связи birmingham--oxford нет
  s = withMerchant(s, 'oxford', [slotState(['cotton'], true), slotState([], false)]);
  const c = card('industry', ['cotton']);
  s = withHand(s, p, [c]);
  const action = {
    type: 'sell' as const,
    card: c.id,
    sales: [
      { slot: 'birmingham-0', merchant: 'oxford' as const, merchantIndex: 0, beer: [{ kind: 'merchant' as const, merchant: 'oxford' as const, index: 0 }] },
    ],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: false });
});

test('sell: неверное число бочек пива — нельзя', () => {
  let { s, p } = baseState();
  const c = card('industry', ['cotton']);
  s = withHand(s, p, [c]);
  const action = {
    type: 'sell' as const,
    card: c.id,
    sales: [{ slot: 'birmingham-0', merchant: 'oxford' as const, merchantIndex: 0, beer: [] }], // нужна 1 бочка
  };
  expect(validate(s, p, action)).toMatchObject({ ok: false });
});

test('sell: чужая несвязанная пивоварня недоступна как источник пива', () => {
  let { s, p } = baseState();
  const other = s.turnOrder.find((x) => x !== p)!;
  // пивоварня соперника нигде не связана с birmingham
  s = withTile(s, 'stone-0', tile('brewery', other, 1));
  const c = card('industry', ['cotton']);
  s = withHand(s, p, [c]);
  const action = {
    type: 'sell' as const,
    card: c.id,
    sales: [{ slot: 'birmingham-0', merchant: 'oxford' as const, merchantIndex: 0, beer: [{ kind: 'tile' as const, slot: 'stone-0' }] }],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: false });
});

test('sell: чужая пивоварня, связанная с локацией продажи, доступна', () => {
  let { s, p } = baseState();
  const other = s.turnOrder.find((x) => x !== p)!;
  s = withTile(s, 'dudley-1', tile('brewery', other, 1));
  s = withLink(s, 'birmingham--dudley', p);
  const c = card('industry', ['cotton']);
  s = withHand(s, p, [c]);
  const action = {
    type: 'sell' as const,
    card: c.id,
    sales: [{ slot: 'birmingham-0', merchant: 'oxford' as const, merchantIndex: 0, beer: [{ kind: 'tile' as const, slot: 'dudley-1' }] }],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: true });
});

test('sell: продажа двух жетонов одним действием', () => {
  let { s, p } = baseState();
  s = withTile(s, 'worcester-0', tile('cotton', p, 0));
  s = withLink(s, 'gloucester--worcester', p);
  s = withMerchant(s, 'gloucester', [slotState(['cotton'], true), slotState([], false)]);
  s = withTile(s, 'stone-0', tile('brewery', p, 2)); // хватит на обе продажи
  const c = card('industry', ['cotton']);
  s = withHand(s, p, [c]);
  const action = {
    type: 'sell' as const,
    card: c.id,
    sales: [
      { slot: 'birmingham-0', merchant: 'oxford' as const, merchantIndex: 0, beer: [{ kind: 'tile' as const, slot: 'stone-0' }] },
      { slot: 'worcester-0', merchant: 'gloucester' as const, merchantIndex: 0, beer: [{ kind: 'tile' as const, slot: 'stone-0' }] },
    ],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: true });
  const { state } = apply(s, p, action);
  expect(state.tiles['birmingham-0']!.flipped).toBe(true);
  expect(state.tiles['worcester-0']!.flipped).toBe(true);
  expect(state.tiles['stone-0']!.resources).toBe(0);
  expect(state.tiles['stone-0']!.flipped).toBe(true);
});

test('sell: бочка торговца, использованная в одной продаже, не может быть переиспользована во второй в том же действии', () => {
  let { s, p } = baseState();
  s = withTile(s, 'worcester-0', tile('cotton', p, 0));
  s = withLink(s, 'birmingham--worcester', p); // связывает и birmingham, и worcester с oxford через birmingham
  const c = card('industry', ['cotton']);
  s = withHand(s, p, [c]);
  const action = {
    type: 'sell' as const,
    card: c.id,
    sales: [
      { slot: 'birmingham-0', merchant: 'oxford' as const, merchantIndex: 0, beer: [{ kind: 'merchant' as const, merchant: 'oxford' as const, index: 0 }] },
      { slot: 'worcester-0', merchant: 'oxford' as const, merchantIndex: 0, beer: [{ kind: 'merchant' as const, merchant: 'oxford' as const, index: 0 }] },
    ],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: false });
});

test('sell: дважды продать один и тот же слот в одном действии — нельзя', () => {
  let { s, p } = baseState();
  const c = card('industry', ['cotton']);
  s = withHand(s, p, [c]);
  const action = {
    type: 'sell' as const,
    card: c.id,
    sales: [
      { slot: 'birmingham-0', merchant: 'oxford' as const, merchantIndex: 0, beer: [{ kind: 'merchant' as const, merchant: 'oxford' as const, index: 0 }] },
      { slot: 'birmingham-0', merchant: 'oxford' as const, merchantIndex: 0, beer: [{ kind: 'merchant' as const, merchant: 'oxford' as const, index: 0 }] },
    ],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: false });
});

test('sell: пустой список продаж — нельзя', () => {
  let { s, p } = baseState();
  const c = card('industry', ['cotton']);
  s = withHand(s, p, [c]);
  const action = { type: 'sell' as const, card: c.id, sales: [] };
  expect(validate(s, p, action)).toMatchObject({ ok: false });
});

test('sell: движок не мутирует входной state (deepFreeze)', () => {
  let { s, p } = baseState();
  s = withTile(s, 'stone-0', tile('brewery', p, 2));
  const c = card('industry', ['cotton']);
  s = deepFreeze(withHand(s, p, [c]));
  const action = {
    type: 'sell' as const,
    card: c.id,
    sales: [{ slot: 'birmingham-0', merchant: 'oxford' as const, merchantIndex: 0, beer: [{ kind: 'tile' as const, slot: 'stone-0' }] }],
  };
  expect(() => apply(s, p, action)).not.toThrow();
});

// ---------- Review fix round 1 ----------

test('sell: beerToSell=0 — пустой список пива достаточен', () => {
  let { s, p } = baseState();
  s = withTile(s, 'birmingham-0', tile('manufacturer', p, 0, 3)); // manufacturer level3: beerToSell=0
  s = withMerchant(s, 'oxford', [slotState(['manufacturer'], true), slotState([], false)]);
  const c = card('industry', ['manufacturer']);
  s = withHand(s, p, [c]);
  const action = {
    type: 'sell' as const,
    card: c.id,
    sales: [{ slot: 'birmingham-0', merchant: 'oxford' as const, merchantIndex: 0, beer: [] }],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: true });
  const { state } = apply(s, p, action);
  expect(state.tiles['birmingham-0']!.flipped).toBe(true);
});

test('sell (эпоха ж/д): пивоварня с 2 бочками может отдать обе бочки на одну продажу с beerToSell=2', () => {
  let { s, p } = baseState();
  s = { ...s, era: 'rail' as const };
  // pottery level 3: beerToSell=2.
  s = withTile(s, 'coventry-1', tile('pottery', p, 0, 3));
  s = withLink(s, 'birmingham--coventry', p);
  s = withMerchant(s, 'oxford', [slotState(['pottery'], true), slotState([], false)]);
  // Пивоварня уровня 1 в эпоху ж/д производит 2 бочки (producesRail=2).
  s = withTile(s, 'stone-0', tile('brewery', p, 2));
  const c = card('industry', ['pottery']);
  s = withHand(s, p, [c]);
  const action = {
    type: 'sell' as const,
    card: c.id,
    sales: [
      {
        slot: 'coventry-1',
        merchant: 'oxford' as const,
        merchantIndex: 0,
        beer: [
          { kind: 'tile' as const, slot: 'stone-0' },
          { kind: 'tile' as const, slot: 'stone-0' },
        ],
      },
    ],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: true });
  const { state } = apply(s, p, action);
  expect(state.tiles['coventry-1']!.flipped).toBe(true);
  expect(state.tiles['stone-0']!.resources).toBe(0);
  expect(state.tiles['stone-0']!.flipped).toBe(true);
});

test('sell (эпоха ж/д): пивоварню с 2 бочками нельзя использовать 3-й раз (в т.ч. в другой продаже того же действия)', () => {
  let { s, p } = baseState();
  s = { ...s, era: 'rail' as const };
  s = withTile(s, 'coventry-1', tile('pottery', p, 0, 3)); // beerToSell=2
  s = withLink(s, 'birmingham--coventry', p);
  s = withMerchant(s, 'oxford', [slotState(['pottery', 'cotton'], true), slotState([], false)]);
  s = withTile(s, 'stone-0', tile('brewery', p, 2));
  const c = card('industry', ['pottery']);
  s = withHand(s, p, [c]);
  const action = {
    type: 'sell' as const,
    card: c.id,
    sales: [
      {
        slot: 'coventry-1',
        merchant: 'oxford' as const,
        merchantIndex: 0,
        beer: [
          { kind: 'tile' as const, slot: 'stone-0' },
          { kind: 'tile' as const, slot: 'stone-0' },
        ],
      },
      {
        // birmingham-0 — стандартный cotton-жетон из baseState(), beerToSell=1.
        slot: 'birmingham-0',
        merchant: 'oxford' as const,
        merchantIndex: 0,
        beer: [{ kind: 'tile' as const, slot: 'stone-0' }],
      },
    ],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: false });
});
