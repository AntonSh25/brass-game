import { afterEach, expect, test } from 'vitest';
import { BotClient } from '../src/bot';
import { startServer } from '../src/server';

// Полная партия (эпоха каналов + эпоха ж/д) через настоящий сервер:
// боты по WebSocket ходят случайными легальными ходами до подсчёта очков.

let server: ReturnType<typeof startServer> | null = null;
const bots: BotClient[] = [];

afterEach(async () => {
  for (const b of bots) b.close();
  bots.length = 0;
  await server?.close();
  server = null;
});

async function playFullGame(players: number, seed: number): Promise<void> {
  server = startServer(0);
  const url = `ws://localhost:${server.port}/ws`;
  for (let i = 0; i < players; i++) {
    const bot = new BotClient({ url, name: `Бот ${i + 1}`, seed: seed + i });
    await bot.connect();
    if (i === 0) await bot.create();
    else await bot.join(bots[0]!.room);
    bots.push(bot);
  }
  bots[0]!.send({ t: 'start' });

  const finals = await Promise.all(bots.map((b) => b.finished));

  for (const view of finals) expect(view.phase).toBe('finished');
  expect(finals[0]!.log.some((e) => e.type === 'game-end')).toBe(true);
  expect(finals[0]!.log.filter((e) => e.type === 'era-end').map((e) => e.type === 'era-end' && e.era)).toEqual([
    'canal',
    'rail',
  ]);
  expect(bots.flatMap((b) => b.errors)).toEqual([]);
}

test('2 игрока: партия доходит до подсчёта очков без ошибок сервера', async () => {
  await playFullGame(2, 100);
}, 60_000);

test('4 игрока: партия доходит до подсчёта очков без ошибок сервера (Review Focus 3)', async () => {
  await playFullGame(4, 200);
}, 60_000);
