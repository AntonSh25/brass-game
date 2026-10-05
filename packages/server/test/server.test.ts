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
    return (await this.nextOfTypeWithRaw(t)).msg;
  }

  async nextOfTypeWithRaw<T extends ServerMsg['t']>(t: T): Promise<{ raw: string; msg: Extract<ServerMsg, { t: T }> }> {
    for (;;) {
      const entry = await this.next();
      if (entry.msg.t === t) return entry as { raw: string; msg: Extract<ServerMsg, { t: T }> };
    }
  }

  close(): void {
    this.ws.close();
  }
}

/** Создаёт комнату из 2 игроков (A — хост) и сразу шлёт `start`; view после старта клиенты забирают сами. */
async function createAndStartRoom(): Promise<{
  a: TestClient;
  b: TestClient;
  aJoined: Extract<ServerMsg, { t: 'joined' }>;
  bJoined: Extract<ServerMsg, { t: 'joined' }>;
}> {
  const a = await TestClient.connect(url);
  const b = await TestClient.connect(url);

  a.send({ t: 'create', name: 'Хост' });
  const aJoined = await a.nextOfType('joined');
  await a.nextOfType('lobby');

  b.send({ t: 'join', room: aJoined.room, name: 'Гость' });
  const bJoined = await b.nextOfType('joined');
  await a.nextOfType('lobby');
  await b.nextOfType('lobby');

  a.send({ t: 'start' });
  return { a, b, aJoined, bJoined };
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

test('action до старта игры → error', async () => {
  const a = await TestClient.connect(url);
  a.send({ t: 'create', name: 'Соло' });
  await a.nextOfType('joined');
  await a.nextOfType('lobby');

  a.send({ t: 'action', action: { type: 'pass', card: 'c0' } });
  const err = await a.nextOfType('error');
  expect(err.reason).toBeTruthy();
});

test('повторный start → error', async () => {
  const { a, b } = await createAndStartRoom();
  await a.nextOfType('view');
  await b.nextOfType('view');

  a.send({ t: 'start' });
  const err = await a.nextOfType('error');
  expect(err.reason).toBeTruthy();
});

test('сообщение от сокета вне комнаты (start без сидения) → error', async () => {
  const c = await TestClient.connect(url);
  c.send({ t: 'start' });
  const err = await c.nextOfType('error');
  expect(err.reason).toBe('вы не в комнате');
});

test('M9: причины ошибок на разных путях — все на кириллице', async () => {
  const CYRILLIC = /[Ѐ-ӿ]/;
  const c = await TestClient.connect(url);

  // некорректное имя (M6) — пустое после обрезки пробелов
  c.send({ t: 'create', name: '   ' });
  const badName = await c.nextOfType('error');
  expect(CYRILLIC.test(badName.reason)).toBe(true);

  // сообщение от сокета вне комнаты
  c.send({ t: 'start' });
  const notInRoom = await c.nextOfType('error');
  expect(CYRILLIC.test(notInRoom.reason)).toBe(true);

  // join в несуществующую комнату
  c.send({ t: 'join', room: 'ZZZZZ', name: 'Кто-то' });
  const noRoom = await c.nextOfType('error');
  expect(CYRILLIC.test(noRoom.reason)).toBe(true);

  // resume неверным токеном
  c.send({ t: 'resume', room: 'ZZZZZ', token: 'garbage' });
  const badResume = await c.nextOfType('error');
  expect(CYRILLIC.test(badResume.reason)).toBe(true);
});

test('после хода в events, полученных другим игроком, нет карт из текущей руки ходившего', async () => {
  const { a, b, aJoined, bJoined } = await createAndStartRoom();
  const aView1 = await a.nextOfType('view');
  const bView1 = await b.nextOfType('view');

  const currentId = aView1.view.turnOrder[aView1.view.turnIndex]!;
  const mover = currentId === aJoined.me ? { client: a, view: aView1.view, id: aJoined.me } : { client: b, view: bView1.view, id: bJoined.me };
  const watcher = currentId === aJoined.me ? b : a;

  const handBefore = mover.view.players.find((p) => p.id === mover.id)!.hand!;
  mover.client.send({ t: 'action', action: { type: 'pass', card: handBefore[0]!.id } });

  const watcherEvents = await watcher.nextOfTypeWithRaw('events');
  const moverViewAfter = await mover.client.nextOfType('view');
  const handAfter = moverViewAfter.view.players.find((p) => p.id === mover.id)!.hand!;

  for (const card of handAfter) {
    expect(watcherEvents.raw.includes(`"${card.id}"`)).toBe(false);
  }
});

test('identity rebinding: resume одним токеном с двух сокетов — старый вытесняется, новый работает, место остаётся connected:true', async () => {
  const { a, b, aJoined } = await createAndStartRoom();
  await a.nextOfType('view');
  await b.nextOfType('view');

  // "Вторая вкладка" A: resume тем же токеном, не закрывая первый сокет.
  const a2 = await TestClient.connect(url);
  a2.send({ t: 'resume', room: aJoined.room, token: aJoined.token });

  // старый сокет A получает ошибку и теряет управление местом
  const kicked = await a.nextOfType('error');
  expect(kicked.reason).toBe('Игра открыта в другой вкладке');

  // новый сокет получает joined + view с тем же me
  const a2Joined = await a2.nextOfType('joined');
  expect(a2Joined.me).toBe(aJoined.me);
  const a2View = await a2.nextOfType('view');
  expect(a2View.view.me).toBe(aJoined.me);

  // место осталось connected:true на всё время (не сбрасывалось при вытеснении)
  const aSeat = a2View.seats.find((s) => s.id === aJoined.me)!;
  expect(aSeat.connected).toBe(true);

  // старый (вытесненный) сокет больше не управляет местом — его action отклоняется
  a.send({ t: 'action', action: { type: 'pass', card: 'x' } });
  const rejected = await a.nextOfType('error');
  expect(rejected.reason).toBe('вы не в комнате');

  // новый сокет работает и реально управляет местом (не зависит от того, чей сейчас ход):
  // presence от a2 доходит до b с тем же from, что и раньше был у A.
  a2.send({ t: 'presence', pointer: [4, 5, 6], hover: null });
  const presence = await b.nextOfType('presence');
  expect(presence.from).toBe(aJoined.me);
  expect(presence.pointer).toEqual([4, 5, 6]);
});

test('heartbeat (M4): живой клиент (авто-pong на уровне протокола ws) переживает несколько тиков без обрыва', async () => {
  // Короткий heartbeatMs, отдельный от общего server/url из beforeEach —
  // нужен именно чтобы несколько тиков произошли за разумное время теста.
  const short = startServer(0, { heartbeatMs: 30 });
  const shortUrl = `ws://localhost:${short.port}/ws`;
  try {
    const c = await TestClient.connect(shortUrl);
    c.send({ t: 'create', name: 'Живой' });
    await c.nextOfType('joined');

    // 'ws' на клиенте отвечает на ping pong-ом автоматически (уровень
    // протокола, не требует кода) — если проводка isAlive/pong работает,
    // соединение должно пережить несколько тиков подряд.
    await new Promise((resolve) => setTimeout(resolve, 30 * 5));

    expect(c.ws.readyState).toBe(c.ws.OPEN);
    c.close();
  } finally {
    await short.close();
  }
});

test('цвет: устаревший green → error, соединение живо; purple принимается', async () => {
  const a = await TestClient.connect(url);
  a.send({ t: 'create', name: 'Алиса' });
  await a.nextOfType('joined');
  await a.nextOfType('lobby');

  a.send({ t: 'color', color: 'green' } as unknown as ClientMsg);
  await a.nextOfType('error');

  a.send({ t: 'color', color: 'purple' } as unknown as ClientMsg);
  const lobby = await a.nextOfType('lobby');
  expect(lobby.seats[0]!.color).toBe('purple');
});

test('отмена хода: автор отменяет — всем «undone» и прежний view; чужая отмена — error', async () => {
  const { a, b, aJoined } = await createAndStartRoom();
  let views = { a: (await a.nextOfType('view')).view, b: (await b.nextOfType('view')).view };

  /** Текущий игрок пасует картой из своей руки; оба получают events + view. */
  async function passCurrent(): Promise<{ moverId: string; mover: TestClient; other: TestClient; before: typeof views.a }> {
    const currentId = views.a.turnOrder[views.a.turnIndex]!;
    const aMoves = currentId === aJoined.me;
    const [mover, other, before] = aMoves ? [a, b, views.a] : [b, a, views.b];
    const card = before.players.find((p) => p.id === currentId)!.hand![0]!.id;
    mover.send({ t: 'action', action: { type: 'pass', card } });
    await a.nextOfType('events');
    await b.nextOfType('events');
    const av = await a.nextOfType('view');
    const bv = await b.nextOfType('view');
    views = { a: av.view, b: bv.view };
    return { moverId: currentId, mover, other, before };
  }

  // Раунд 1: по одному действию, после каждого — добор из колоды (такой ход не отменяется).
  await passCurrent();
  await passCurrent();
  // Раунд 2: первое из двух действий — без добора, его можно отменить.
  const { moverId, mover, other, before } = await passCurrent();

  other.send({ t: 'undo' });
  await other.nextOfType('error');

  mover.send({ t: 'undo' });
  expect((await a.nextOfType('undone')).by).toBe(moverId);
  expect((await b.nextOfType('undone')).by).toBe(moverId);
  const restored = await mover.nextOfType('view');
  expect(restored.view.log.length).toBe(before.log.length);
  expect(restored.canUndo).toBe(false);
});

test('ход с добором карт из колоды отменить нельзя — сервер отвечает ошибкой', async () => {
  const { a, b, aJoined } = await createAndStartRoom();
  const aView = (await a.nextOfType('view')).view;
  const bView = (await b.nextOfType('view')).view;
  const currentId = aView.turnOrder[aView.turnIndex]!;
  const [mover, moverView] = currentId === aJoined.me ? [a, aView] : [b, bView];
  const card = moverView.players.find((p) => p.id === currentId)!.hand![0]!.id;
  mover.send({ t: 'action', action: { type: 'pass', card } });
  await mover.nextOfType('events');
  expect((await mover.nextOfType('view')).canUndo).toBe(false);
  mover.send({ t: 'undo' });
  await mover.nextOfType('error');
});
