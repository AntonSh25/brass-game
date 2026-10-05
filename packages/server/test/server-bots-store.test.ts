import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, test } from 'vitest';
import { WebSocket } from 'ws';
import type { ClientMsg, ServerMsg } from '../src/protocol';
import { startServer } from '../src/server';

type Server = ReturnType<typeof startServer>;
const servers: Server[] = [];
const sockets: WebSocket[] = [];
const dirs: string[] = [];

afterEach(async () => {
  for (const ws of sockets.splice(0)) ws.close();
  // сервер обрабатывает закрытие сокетов (и сохраняет комнату) асинхронно
  await new Promise((r) => setTimeout(r, 30));
  for (const s of servers.splice(0)) await s.close();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** Клиент с очередью сообщений и ожиданием по типу. */
async function client(port: number) {
  const ws = new WebSocket(`ws://localhost:${port}/ws`);
  sockets.push(ws);
  const queue: ServerMsg[] = [];
  const waiters: { t: ServerMsg['t']; resolve: (m: ServerMsg) => void }[] = [];
  ws.on('message', (raw) => {
    const msg = JSON.parse(raw.toString()) as ServerMsg;
    const i = waiters.findIndex((w) => w.t === msg.t);
    if (i >= 0) waiters.splice(i, 1)[0]!.resolve(msg);
    else queue.push(msg);
  });
  await new Promise((r) => ws.once('open', r));
  return {
    send: (m: ClientMsg) => ws.send(JSON.stringify(m)),
    next<T extends ServerMsg['t']>(t: T): Promise<Extract<ServerMsg, { t: T }>> {
      const i = queue.findIndex((m) => m.t === t);
      if (i >= 0) return Promise.resolve(queue.splice(i, 1)[0] as Extract<ServerMsg, { t: T }>);
      return new Promise((resolve) => waiters.push({ t, resolve: resolve as (m: ServerMsg) => void }));
    },
  };
}

test('хост добавляет бота из лобби, начинает — бот сам делает ходы', async () => {
  const server = startServer(0, { botDelayMs: 0 });
  servers.push(server);
  const host = await client(server.port);
  host.send({ t: 'create', name: 'Хост' });
  await host.next('joined');
  await host.next('lobby');
  host.send({ t: 'addBot' });
  const lobby = await host.next('lobby');
  expect(lobby.seats.map((s) => s.bot ?? false)).toEqual([false, true]);

  host.send({ t: 'start' });
  // Пока ходит хост, бот ждёт; если первым ходит бот — события придут сами.
  let view = (await host.next('view')).view;
  if (view.turnOrder[view.turnIndex] === view.me) {
    const card = view.players.find((p) => p.id === view.me)!.hand![0]!.id;
    host.send({ t: 'action', action: { type: 'pass', card } });
    await host.next('events'); // свой ход
  }
  const botEvents = await host.next('events'); // ход бота
  expect(botEvents.events.some((e) => e.type === 'action' && e.player === 'p1')).toBe(true);
});

test('перезапуск сервера с тем же каталогом — партия на месте, resume по старому токену', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'brass-srv-'));
  dirs.push(dataDir);
  const first = startServer(0, { dataDir, botDelayMs: 60_000 });
  const host = await client(first.port);
  host.send({ t: 'create', name: 'Хост' });
  const joined = await host.next('joined');
  host.send({ t: 'addBot' });
  host.send({ t: 'start' });
  const before = (await host.next('view')).view;
  await first.close();

  const second = startServer(0, { dataDir, botDelayMs: 60_000 });
  servers.push(second);
  const again = await client(second.port);
  again.send({ t: 'resume', room: joined.room, token: joined.token });
  const after = (await again.next('view')).view;
  expect(after).toEqual(before);
});
