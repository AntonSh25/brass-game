import { createGame, legalActions, viewFor } from '@brass/engine';
import type { GameState } from '@brass/engine';
import { describe, expect, test } from 'vitest';
import {
  IDLE,
  boardTargets,
  developAddable,
  stepHint,
  reduceBuilder,
  syncWithView,
  type BuilderCtx,
  type BuilderEvent,
  type BuilderState,
} from '../src/turn/moveBuilder';
import { asState, buildTargets, developChoices, networkFirstLinks } from '../src/turn/targets';

function ctxFor(seed = 1): { ctx: BuilderCtx; hand: string[]; state: GameState } {
  const state = createGame(['p1', 'p2'], seed);
  const me = state.turnOrder[state.turnIndex]!;
  const view = viewFor(state, me);
  const actions = legalActions(asState(view), me);
  const hand = view.players.find((p) => p.id === me)!.hand!.map((c) => c.id);
  return { ctx: { view, actions }, hand, state };
}

function run(ctx: BuilderCtx, events: BuilderEvent[], from: BuilderState = IDLE): BuilderState {
  return events.reduce((s, e) => reduceBuilder(s, e, ctx), from);
}

/** Карта руки, которой есть где строить (на старте — почти любая). */
function buildableCard(ctx: BuilderCtx, hand: string[]): string {
  return hand.find((c) => buildTargets(ctx.actions, c).size > 0)!;
}

describe('выбор карты', () => {
  test('из idle — карта выбрана, режим строительства', () => {
    const { ctx, hand } = ctxFor();
    expect(run(ctx, [{ t: 'selectCard', card: hand[0]! }])).toEqual({ step: 'card', card: hand[0], mode: 'build' });
  });

  test('повторный клик по той же карте снимает выбор', () => {
    const { ctx, hand } = ctxFor();
    expect(run(ctx, [{ t: 'selectCard', card: hand[0]! }, { t: 'selectCard', card: hand[0]! }])).toEqual(IDLE);
  });

  test('клик по другой карте переключает выбор', () => {
    const { ctx, hand } = ctxFor();
    const s = run(ctx, [{ t: 'selectCard', card: hand[0]! }, { t: 'selectCard', card: hand[1]! }]);
    expect(s).toEqual({ step: 'card', card: hand[1], mode: 'build' });
  });

  test('back из выбора карты → idle', () => {
    const { ctx, hand } = ctxFor();
    expect(run(ctx, [{ t: 'selectCard', card: hand[0]! }, { t: 'back' }])).toEqual(IDLE);
  });
});

describe('строительство', () => {
  test('клик по цели → подтверждение с вариантами этого слота', () => {
    const { ctx, hand } = ctxFor();
    const card = buildableCard(ctx, hand);
    const [slot, options] = [...buildTargets(ctx.actions, card)][0]!;
    const s = run(ctx, [{ t: 'selectCard', card }, { t: 'clickSlot', slot }]);
    expect(s).toMatchObject({ step: 'confirm', options, draft: options[0] });
    expect(s.step === 'confirm' && s.error).toBeFalsy();
  });

  test('клик по слоту, который не цель, ничего не меняет', () => {
    const { ctx, hand } = ctxFor();
    const card = buildableCard(ctx, hand);
    const before = run(ctx, [{ t: 'selectCard', card }]);
    const nonTarget = 'nonexistent-9';
    expect(reduceBuilder(before, { t: 'clickSlot', slot: nonTarget }, ctx)).toBe(before);
  });

  test('back из подтверждения возвращает к выбору цели', () => {
    const { ctx, hand } = ctxFor();
    const card = buildableCard(ctx, hand);
    const [slot] = [...buildTargets(ctx.actions, card).keys()];
    const s = run(ctx, [{ t: 'selectCard', card }, { t: 'clickSlot', slot: slot! }, { t: 'back' }]);
    expect(s).toEqual({ step: 'card', card, mode: 'build' });
  });

  test('pickOption переключает черновик', () => {
    const { ctx, hand } = ctxFor();
    const card = buildableCard(ctx, hand);
    const multi = [...buildTargets(ctx.actions, card)].find(([, o]) => o.length > 1);
    if (!multi) return; // на этом сиде нет слота с двумя отраслями
    const s = run(ctx, [{ t: 'selectCard', card }, { t: 'clickSlot', slot: multi[0] }, { t: 'pickOption', index: 1 }]);
    expect(s).toMatchObject({ step: 'confirm', draft: multi[1][1] });
  });

  test('boardTargets в режиме строительства — слоты buildTargets', () => {
    const { ctx, hand } = ctxFor();
    const card = buildableCard(ctx, hand);
    const s = run(ctx, [{ t: 'selectCard', card }]);
    expect(new Set(boardTargets(s, ctx).slots)).toEqual(new Set(buildTargets(ctx.actions, card).keys()));
  });
});

describe('пас, заём', () => {
  test('pass — сразу подтверждение с выбранной картой', () => {
    const { ctx, hand } = ctxFor();
    const s = run(ctx, [{ t: 'selectCard', card: hand[2]! }, { t: 'mode', mode: 'pass' }]);
    expect(s).toMatchObject({ step: 'confirm', draft: { type: 'pass', card: hand[2] } });
  });

  test('loan — сразу подтверждение с выбранной картой', () => {
    const { ctx, hand } = ctxFor();
    const s = run(ctx, [{ t: 'selectCard', card: hand[1]! }, { t: 'mode', mode: 'loan' }]);
    expect(s).toMatchObject({ step: 'confirm', draft: { type: 'loan', card: hand[1] } });
  });
});

describe('сеть (эпоха каналов)', () => {
  test('клик по связи → сразу подтверждение одиночной связи (вторых нет) — Review Focus 3', () => {
    const { ctx, hand } = ctxFor();
    const card = hand[3]!;
    const [link, action] = [...networkFirstLinks(ctx.view, ctx.actions, card)][0]!;
    const s = run(ctx, [{ t: 'selectCard', card }, { t: 'mode', mode: 'network' }, { t: 'clickLink', link }]);
    expect(s).toMatchObject({ step: 'confirm', draft: action });
  });

  test('boardTargets в режиме сети — доступные связи', () => {
    const { ctx, hand } = ctxFor();
    const s = run(ctx, [{ t: 'selectCard', card: hand[0]! }, { t: 'mode', mode: 'network' }]);
    expect(new Set(boardTargets(s, ctx).links)).toEqual(
      new Set(networkFirstLinks(ctx.view, ctx.actions, hand[0]!).keys()),
    );
  });
});

describe('развитие', () => {
  test('две отрасли → done → подтверждение; третья не добавляется', () => {
    const { ctx, hand } = ctxFor();
    const card = hand[0]!;
    const choices = developChoices(ctx.view, ctx.actions, card);
    const double = choices.find((a) => a.industries.length === 2)!;
    const [a, b] = double.industries as [string, string];
    const third = choices.find((x) => x.industries.length === 1)!.industries[0]!;
    const s = run(ctx, [
      { t: 'selectCard', card },
      { t: 'mode', mode: 'develop' },
      { t: 'addIndustry', industry: a as never },
      { t: 'addIndustry', industry: b as never },
      { t: 'addIndustry', industry: third },
    ]);
    expect(s).toEqual({ step: 'develop', card, selected: [a, b] });
    const done = reduceBuilder(s, { t: 'done' }, ctx);
    expect(done).toMatchObject({ step: 'confirm', draft: { type: 'develop', card } });
    expect(done.step === 'confirm' && [...(done.draft as { industries: string[] }).industries].sort()).toEqual(
      [a, b].sort(),
    );
  });

  test('одну отрасль можно развить дважды', () => {
    const { ctx, hand } = ctxFor();
    const card = hand[0]!;
    const twice = developChoices(ctx.view, ctx.actions, card).find(
      (x) => x.industries.length === 2 && x.industries[0] === x.industries[1],
    )!;
    const industry = twice.industries[0]!;
    const s = run(ctx, [
      { t: 'selectCard', card },
      { t: 'mode', mode: 'develop' },
      { t: 'addIndustry', industry },
      { t: 'addIndustry', industry },
      { t: 'done' },
    ]);
    expect(s).toMatchObject({ step: 'confirm', draft: { type: 'develop', industries: [industry, industry] } });
  });

  test('removeIndustry убирает одну копию', () => {
    const { ctx, hand } = ctxFor();
    const s = run(ctx, [
      { t: 'selectCard', card: hand[0]! },
      { t: 'mode', mode: 'develop' },
      { t: 'addIndustry', industry: 'cotton' },
      { t: 'addIndustry', industry: 'cotton' },
      { t: 'removeIndustry', industry: 'cotton' },
    ]);
    expect(s).toEqual({ step: 'develop', card: hand[0], selected: ['cotton'] });
  });

  test('done без выбранных отраслей ничего не делает', () => {
    const { ctx, hand } = ctxFor();
    const s = run(ctx, [{ t: 'selectCard', card: hand[0]! }, { t: 'mode', mode: 'develop' }]);
    expect(reduceBuilder(s, { t: 'done' }, ctx)).toBe(s);
  });
});

describe('разведка', () => {
  test('выбранная карта + ещё две → done → подтверждение', () => {
    const { ctx, hand } = ctxFor();
    const s = run(ctx, [
      { t: 'selectCard', card: hand[0]! },
      { t: 'mode', mode: 'scout' },
      { t: 'selectCard', card: hand[1]! },
      { t: 'selectCard', card: hand[2]! },
      { t: 'done' },
    ]);
    expect(s).toMatchObject({ step: 'confirm', draft: { type: 'scout', cards: [hand[0], hand[1], hand[2]] } });
  });

  test('done при двух картах ничего не делает; четвёртая карта не добавляется', () => {
    const { ctx, hand } = ctxFor();
    const two = run(ctx, [{ t: 'selectCard', card: hand[0]! }, { t: 'mode', mode: 'scout' }, { t: 'selectCard', card: hand[1]! }]);
    expect(reduceBuilder(two, { t: 'done' }, ctx)).toBe(two);
    const four = run(ctx, [{ t: 'selectCard', card: hand[2]! }, { t: 'selectCard', card: hand[3]! }], two);
    expect(four).toEqual({ step: 'scout', cards: [hand[0], hand[1], hand[2]] });
  });

  test('повторный клик по выбранной карте убирает её', () => {
    const { ctx, hand } = ctxFor();
    const s = run(ctx, [
      { t: 'selectCard', card: hand[0]! },
      { t: 'mode', mode: 'scout' },
      { t: 'selectCard', card: hand[1]! },
      { t: 'selectCard', card: hand[1]! },
    ]);
    expect(s).toEqual({ step: 'scout', cards: [hand[0]] });
  });
});

describe('syncWithView — Review Focus 1', () => {
  test('пустой actions (не мой ход) → idle', () => {
    const { ctx, hand } = ctxFor();
    const s = run(ctx, [{ t: 'selectCard', card: hand[0]! }]);
    expect(syncWithView(s, { ...ctx, actions: [] })).toEqual(IDLE);
  });

  test('выбранная карта ушла из руки → idle', () => {
    const { ctx, hand } = ctxFor();
    const s = run(ctx, [{ t: 'selectCard', card: hand[0]! }, { t: 'mode', mode: 'pass' }]);
    const view = {
      ...ctx.view,
      players: ctx.view.players.map((p) => (p.id === ctx.view.me ? { ...p, hand: p.hand!.slice(1) } : p)),
    };
    expect(syncWithView(s, { ...ctx, view })).toEqual(IDLE);
  });

  test('карта на месте → состояние сохраняется', () => {
    const { ctx, hand } = ctxFor();
    const s = run(ctx, [{ t: 'selectCard', card: hand[0]! }]);
    expect(syncWithView(s, ctx)).toBe(s);
  });
});

test('reset из любого шага → idle', () => {
  const { ctx, hand } = ctxFor();
  const s = run(ctx, [{ t: 'selectCard', card: hand[0]! }, { t: 'mode', mode: 'develop' }, { t: 'reset' }]);
  expect(s).toEqual(IDLE);
});

describe('подсказки и развитие', () => {
  test('stepHint по-русски для каждого шага с картой', () => {
    const { ctx, hand } = ctxFor();
    const states: BuilderState[] = [
      run(ctx, [{ t: 'selectCard', card: hand[0]! }]),
      run(ctx, [{ t: 'selectCard', card: hand[0]! }, { t: 'mode', mode: 'network' }]),
      run(ctx, [{ t: 'selectCard', card: hand[0]! }, { t: 'mode', mode: 'develop' }]),
      run(ctx, [{ t: 'selectCard', card: hand[0]! }, { t: 'mode', mode: 'sell' }]),
      run(ctx, [{ t: 'selectCard', card: hand[0]! }, { t: 'mode', mode: 'scout' }]),
    ];
    for (const s of states) expect(stepHint(s)).toMatch(/[а-я]/);
    expect(stepHint(IDLE)).toMatch(/карт/);
  });

  test('developAddable: отрасль нельзя добавить, если нет варианта развития с таким набором', () => {
    const { ctx, hand } = ctxFor();
    const s = run(ctx, [{ t: 'selectCard', card: hand[0]! }, { t: 'mode', mode: 'develop' }]);
    const choices = developChoices(ctx.view, ctx.actions, hand[0]!);
    const single = choices.find((c) => c.industries.length === 1)!.industries[0]!;
    expect(developAddable(s, ctx, single)).toBe(true);
    const full = run(ctx, [{ t: 'addIndustry', industry: single }, { t: 'addIndustry', industry: single }], s);
    expect(developAddable(full, ctx, single)).toBe(false);
  });
});

test('stepHint разведки с тремя картами предлагает нажать «Готово», а не «ещё 0 карт»', () => {
  expect(stepHint({ step: 'scout', cards: ['a', 'b', 'c'] })).toMatch(/Готово/);
  expect(stepHint({ step: 'scout', cards: ['a'] })).toMatch(/ещё 2/);
});

describe('клик мимо целей', () => {
  test('из подтверждения — шаг назад к выбору цели', () => {
    const { ctx, hand } = ctxFor();
    const card = buildableCard(ctx, hand);
    const [slot] = [...buildTargets(ctx.actions, card).keys()];
    const s = run(ctx, [{ t: 'selectCard', card }, { t: 'clickSlot', slot: slot! }, { t: 'miss' }]);
    expect(s).toEqual({ step: 'card', card, mode: 'build' });
  });

  test('при выборе цели промах не снимает карту', () => {
    const { ctx, hand } = ctxFor();
    const s = run(ctx, [{ t: 'selectCard', card: hand[0]! }]);
    expect(reduceBuilder(s, { t: 'miss' }, ctx)).toBe(s);
  });
});
