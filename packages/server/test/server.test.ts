import { afterEach, beforeEach, expect, test } from 'vitest';
import { WebSocket } from 'ws';
import { startServer } from '../src/server';
import type { ClientMsg, ServerMsg } from '../src/protocol';

let server: ReturnType<typeof startServer>;
let url: string;
const openClients: TestClient[] = [];

beforeEach(() => {
  server = startServer(0);
  url = `ws://localhost:${server.port}/ws`;
});

afterEach(async () => {
  for (const c of openClients) c.ws.close();
  openClients.length = 0;
  await server.close();
});

class TestClient {
  ws: WebSocket;
  private queue: { raw: string; msg: ServerMsg }[] = [];
  private waiters: ((entry: { raw: string; msg: ServerMsg }) => void)[] = [];

  private constructor(ws: WebSocket) {
    this.ws = ws;
    this.ws.on('message', (raw) => {
      const text = raw.toString();
      const msg = JSON.parse(text) as ServerMsg;
      const entry = { raw: text, msg };
      const waiter = this.waiters.shift();
      if (waiter) waiter(entry);
      else this.queue.push(entry);
    });
  }

  static connect(u: string): Promise<TestClient> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(u);
      ws.once('open', () => {
        const c = new TestClient(ws);
        openClients.push(c);
        resolve(c);
      });
      ws.once('error', reject);
    });
  }

  send(msg: ClientMsg): void {
    this.ws.send(JSON.stringify(msg));
  }

  next(): Promise<{ raw: string; msg: ServerMsg }> {
    if (this.queue.length > 0) return Promise.resolve(this.queue.shift()!);
    return new Promise((resolve) => this.waiters.push(resolve));
  }

  async nextOfType<T extends ServerMsg['t']>(t: T): Promise<Extract<ServerMsg, { t: T }>> {
    for (;;) {
      const { msg } = await this.next();
      if (msg.t === t) return msg as Extract<ServerMsg, { t: T }>;
    }
  }

  close(): void {
    this.ws.close();
  }
}

test('create → join → start → оба получают view; ход не по очереди → error; легальный pass → events + view; скрытая информация; resume; presence', async () => {
  const a = await TestClient.connect(url);
  const b = await TestClient.connect(url);

  a.send({ t: 'create', name: 'Алиса' });
  const aJoined = await a.nextOfType('joined');
  await a.nextOfType('lobby'); // лобби после создания (1 игрок)

  b.send({ t: 'join', room: aJoined.room, name: 'Боб' });
  const bJoined = await b.nextOfType('joined');
  // после присоединения второго игрока оба получают lobby
  await a.nextOfType('lobby');
  await b.nextOfType('lobby');

  a.send({ t: 'start' });
  const aView1 = await a.nextOfType('view');
  const bView1 = await b.nextOfType('view');

  // --- проверка скрытой информации ---
  for (const [view, meId, otherId] of [
    [aView1.view, aJoined.me, bJoined.me],
    [bView1.view, bJoined.me, aJoined.me],
  ] as const) {
    expect('deck' in view).toBe(false);
    const mePlayer = view.players.find((p) => p.id === meId)!;
    const otherPlayer = view.players.find((p) => p.id === otherId)!;
    expect(mePlayer.hand).not.toBeNull();
    expect(otherPlayer.hand).toBeNull();
  }

  // --- ход не по очереди → error ---
  const currentId = aView1.view.turnOrder[aView1.view.turnIndex]!;
  const notCurrent = currentId === aJoined.me ? { client: b, view: bView1.view, id: bJoined.me } : { client: a, view: aView1.view, id: aJoined.me };
  const current = currentId === aJoined.me ? { client: a, view: aView1.view, id: aJoined.me } : { client: b, view: bView1.view, id: bJoined.me };

  const notCurrentHand = notCurrent.view.players.find((p) => p.id === notCurrent.id)!.hand!;
  notCurrent.client.send({ t: 'action', action: { type: 'pass', card: notCurrentHand[0]!.id } });
  const err = await notCurrent.client.nextOfType('error');
  expect(err.reason).toBeTruthy();

  // --- легальный pass текущего игрока → events + view у обоих ---
  const currentHand = current.view.players.find((p) => p.id === current.id)!.hand!;
  current.client.send({ t: 'action', action: { type: 'pass', card: currentHand[0]!.id } });

  const aEvents = await a.nextOfType('events');
  const bEvents = await b.nextOfType('events');
  expect(aEvents.events.length).toBeGreaterThan(0);
  expect(bEvents.events.length).toBeGreaterThan(0);

  const aView2 = await a.nextOfType('view');
  const bView2 = await b.nextOfType('view');
  expect(aView2.view.turnOrder[aView2.view.turnIndex]).not.toBe(currentId);
  expect(bView2.view.turnOrder[bView2.view.turnIndex]).not.toBe(currentId);

  // --- reconnect: A закрывается и переподключается через resume ---
  a.close();
  const a2 = await TestClient.connect(url);
  a2.send({ t: 'resume', room: aJoined.room, token: aJoined.token });
  const a2Joined = await a2.nextOfType('joined');
  expect(a2Joined.me).toBe(aJoined.me);
  const a2View = await a2.nextOfType('view');
  expect(a2View.view.me).toBe(aJoined.me);

  // --- presence: A → B доходит (с from), B → A не доходит обратно ---
  a2.send({ t: 'presence', pointer: [1, 2, 3], hover: 'birmingham-0' });
  const bPresence = await b.nextOfType('presence');
  expect(bPresence.from).toBe(aJoined.me);
  expect(bPresence.pointer).toEqual([1, 2, 3]);
  expect(bPresence.hover).toBe('birmingham-0');

  // B не должен получить presence от самого себя же не отправлял; проверим что A2 не получает эхо своего presence
  b.send({ t: 'presence', pointer: null, hover: null });
  const a2Presence = await a2.nextOfType('presence');
  expect(a2Presence.from).toBe(bJoined.me);
  // a2 не должен снова получить своё собственное presence-сообщение как следующее
});
