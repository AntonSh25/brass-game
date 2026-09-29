import { expect, test } from 'vitest';
import { legalActions } from '../src/legal';
import { validate } from '../src/engine';
import { game, withLink, withTile } from './helpers';
import type { Action } from '../src/types';

// R8 (final fix wave): двойная ж/д — coal2 (и beer-источник для второй
// связи) должны считаться на состоянии ПОСЛЕ размещения связи 1, ПОТРАТЫ
// coal1 И размещения связи 2 (зеркалит validateNetwork/placeLinksAndCoal в
// actions/network.ts). Раньше coal2 считался на состоянии ДО потраты coal1,
// поэтому жадный поиск иногда предлагал ОДНУ И ТУ ЖЕ (уже единственную)
// шахту с 1 кубом угля на обе связи — validate() честно отклонял такой
// кандидат, и вся ПАРА связей (first, second) пропадала из legalActions,
// хотя валидная раскладка (2-й уголь с рынка) существует.
test('R8: двойная ж/д — валидная пара связей не теряется, когда обе тянутся к одной шахте с 1 кубом угля', () => {
  let s = game(2);
  const p = s.turnOrder[0]!;
  s = { ...s, era: 'rail' as const };
  // Единственная связанная с cannock шахта угля — ровно 1 куб. cannock —
  // общий узел двух ж/д связей: cannock--walsall и cannock--wolverhampton.
  s = withTile(s, 'cannock-1', {
    owner: s.turnOrder[1]!,
    industry: 'coal',
    level: 1,
    flipped: false,
    resources: 1,
  });
  // Рынок угля не пуст (по умолчанию) — валидный fallback для 2-го угля.
  expect(s.coalMarket).toBeGreaterThan(0);
  // Своя (не связанная) пивоварня — она не обязана соединяться с локацией
  // (RULES p.8 "Потребление пива" п.1), нужна для второй ж/д связи.
  s = withTile(s, 'walsall-1', {
    owner: p,
    industry: 'brewery',
    level: 1,
    flipped: false,
    resources: 1,
  });
  // Рынок угля доступен только при связи с клеткой коммерсанта (RULES p.8
  // п.2, R2). Заранее выложенные (кем угодно — связь для этой проверки не
  // требует владельца-игрока) связи wolverhampton–coalbrookdale–shrewsbury
  // дают путь до торговца Шрусбери, чтобы 2-й уголь действительно мог уйти
  // на рынок после того, как cannock-1 будет исчерпана связью 1.
  s = withLink(s, 'coalbrookdale--wolverhampton', s.turnOrder[1]!);
  s = withLink(s, 'coalbrookdale--shrewsbury', s.turnOrder[1]!);

  const acts = legalActions(s, p) as Extract<Action, { type: 'network' }>[];
  const pairIds = new Set(['cannock--walsall', 'cannock--wolverhampton']);
  const pairActions = acts.filter(
    (a) => a.type === 'network' && a.links.length === 2 && a.links.every((l) => pairIds.has(l)),
  );

  expect(pairActions.length).toBeGreaterThan(0);
  for (const action of pairActions) {
    expect(validate(s, p, action)).toMatchObject({ ok: true });
    // Ровно один из двух угольных источников — жетон cannock-1 (у него был
    // только 1 куб), второй обязан идти с рынка, а не с той же шахты.
    const tileSources = action.coal.filter((c) => c.kind === 'tile' && c.slot === 'cannock-1');
    expect(tileSources).toHaveLength(1);
  }
});
