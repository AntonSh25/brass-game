import { expect, test } from 'vitest';
import { validate } from '../src/engine';
import type { ValidationResult } from '../src/types';
import { game } from './helpers';

// R3 (final fix wave): validate() запускается сервером на недоверенных
// действиях от клиента и НИКОГДА не должен кидать исключение — только
// { ok:false, reason } на русском. Проверяем набор заведомо некорректных
// действий, включая совсем неструктурированный мусор.
test.each([
  ['неизвестный тип', { type: 'fly', card: 'x' }],
  ['action не объект', null],
  ['action число', 42],
  ['action массив', []],
  ['scout: cards не массив', { type: 'scout', cards: 'not-array' }],
  ['scout: cards неполный', { type: 'scout', cards: ['a', 'b'] }],
  ['scout: cards с не-строкой', { type: 'scout', cards: ['a', 'b', 42] }],
  ['build: slot не существует', { type: 'build', card: 'c0', slot: 'nowhere-99', industry: 'coal', coal: [], iron: [] }],
  ['build: industry некорректна', { type: 'build', card: 'c0', slot: 'birmingham-0', industry: 'gold', coal: [], iron: [] }],
  ['build: coal не массив', { type: 'build', card: 'c0', slot: 'birmingham-0', industry: 'coal', coal: 'nope', iron: [] }],
  ['build: coal с мусорным источником', { type: 'build', card: 'c0', slot: 'birmingham-0', industry: 'coal', coal: [{ kind: 'tile' }], iron: [] }],
  ['network: links не существуют', { type: 'network', card: 'c0', links: ['nowhere--nowhere2'], coal: [], beer: [] }],
  ['network: links не массив', { type: 'network', card: 'c0', links: 'birmingham--walsall', coal: [], beer: [] }],
  ['develop: industries некорректны', { type: 'develop', card: 'c0', industries: ['gold'], iron: [] }],
  ['sell: sales не массив', { type: 'sell', card: 'c0', sales: 'nope' }],
  ['sell: sale.slot не существует', { type: 'sell', card: 'c0', sales: [{ slot: 'nowhere-0', merchant: 'oxford', merchantIndex: 0, beer: [] }] }],
  ['sell: sale.merchant некорректен', { type: 'sell', card: 'c0', sales: [{ slot: 'birmingham-0', merchant: 'atlantis', merchantIndex: 0, beer: [] }] }],
  ['sell: developIndustry некорректна', { type: 'sell', card: 'c0', sales: [{ slot: 'birmingham-0', merchant: 'gloucester', merchantIndex: 0, beer: [], developIndustry: 'gold' }] }],
  ['pass: card не строка', { type: 'pass', card: 123 }],
  ['loan: card отсутствует', { type: 'loan' }],
] as const)('validate не кидает на "%s"', (_name, action) => {
  const s = game(2);
  const p = s.turnOrder[0]!;
  let result: ValidationResult | undefined;
  expect(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    result = validate(s, p, action as any);
  }).not.toThrow();
  expect(result).toMatchObject({ ok: false });
  expect((result as { ok: false; reason: string }).reason).toEqual(expect.any(String));
});
