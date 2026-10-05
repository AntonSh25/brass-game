import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { WebSocket } from 'ws';
import { startServer } from '../src/server';

let dir: string;
let server: ReturnType<typeof startServer> | null = null;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'brass-static-'));
  writeFileSync(join(dir, 'index.html'), '<!doctype html><title>Brass</title>');
  mkdirSync(join(dir, 'assets'));
  writeFileSync(join(dir, 'assets', 'app.js'), 'console.log(1)');
});
afterEach(async () => {
  await server?.close();
  server = null;
  rmSync(dir, { recursive: true, force: true });
});

function get(path: string, cookie?: string): Promise<{ status: number; body: string; headers: Record<string, unknown> }> {
  return new Promise((resolve, reject) => {
    const req = request(
      { host: 'localhost', port: server!.port, path, headers: cookie ? { cookie } : {} },
      (res) => {
        let body = '';
        res.on('data', (c) => (body += c));
        res.on('end', () => resolve({ status: res.statusCode!, body, headers: res.headers }));
      },
    );
    req.on('error', reject);
    req.end();
  });
}

function wsOpens(cookie?: string): Promise<boolean> {
  return new Promise((resolve) => {
    const ws = new WebSocket(`ws://localhost:${server!.port}/ws`, { headers: cookie ? { cookie } : {} });
    ws.once('open', () => {
      ws.close();
      resolve(true);
    });
    ws.once('error', () => resolve(false));
  });
}

test('без ключа сервер раздаёт клиент и пускает WebSocket (локальная игра)', async () => {
  server = startServer(0, { staticDir: dir });
  expect((await get('/')).body).toContain('<title>Brass</title>');
  expect((await get('/assets/app.js')).body).toBe('console.log(1)');
  expect(await wsOpens()).toBe(true);
});

test('SPA: неизвестный путь без расширения — index.html, несуществующий файл — 404', async () => {
  server = startServer(0, { staticDir: dir });
  expect((await get('/room/ABCDE')).body).toContain('<title>Brass</title>');
  expect((await get('/assets/nope.js')).status).toBe(404);
});

test('нельзя выйти за каталог статики', async () => {
  writeFileSync(join(dir, '..', 'secret-brass.txt'), 'секрет');
  server = startServer(0, { staticDir: dir });
  for (const path of ['/../secret-brass.txt', '/%2e%2e/secret-brass.txt', '/assets/..%2f..%2fsecret-brass.txt']) {
    const res = await get(path);
    expect(res.body).not.toContain('секрет');
  }
  rmSync(join(dir, '..', 'secret-brass.txt'));
});

test('с ключом доступа: без ключа — 403 и WebSocket закрыт', async () => {
  server = startServer(0, { staticDir: dir, accessKey: 'sekret123' });
  expect((await get('/')).status).toBe(403);
  expect((await get('/assets/app.js')).status).toBe(403);
  expect(await wsOpens()).toBe(false);
  expect(await wsOpens('brass_key=wrong')).toBe(false);
});

test('ссылка с ключом ставит cookie и убирает ключ из адреса; дальше всё открыто', async () => {
  server = startServer(0, { staticDir: dir, accessKey: 'sekret123' });
  const res = await get('/?key=sekret123&room=ABCDE');
  expect(res.status).toBe(302);
  expect(res.headers.location).toBe('/?room=ABCDE');
  const setCookie = String(res.headers['set-cookie']);
  expect(setCookie).toMatch(/brass_key=sekret123/);
  expect(setCookie).toMatch(/HttpOnly/);
  // вторая cookie, читаемая из JS, — чтобы лобби вставило ключ в ссылку-приглашение
  expect(setCookie).toMatch(/brass_invite=sekret123/);
  const cookie = 'brass_key=sekret123';
  expect((await get('/', cookie)).body).toContain('<title>Brass</title>');
  expect(await wsOpens(cookie)).toBe(true);
});

test('неверный ключ в ссылке — 403', async () => {
  server = startServer(0, { staticDir: dir, accessKey: 'sekret123' });
  expect((await get('/?key=nope')).status).toBe(403);
});

test('слишком большое сообщение по WebSocket закрывает соединение, сервер жив', async () => {
  server = startServer(0, { staticDir: dir });
  const closed = await new Promise<boolean>((resolve) => {
    const ws = new WebSocket(`ws://localhost:${server!.port}/ws`);
    ws.once('open', () => ws.send('x'.repeat(200_000)));
    ws.once('close', () => resolve(true));
  });
  expect(closed).toBe(true);
  expect(await wsOpens()).toBe(true);
});

test('редирект по ключу не уводит на чужой сайт (//evil.com)', async () => {
  server = startServer(0, { staticDir: dir, accessKey: 'sekret123' });
  for (const path of ['//evil.com/?key=sekret123', '/.//evil.com/?key=sekret123', '/\\evil.com/?key=sekret123']) {
    const res = await get(path);
    expect(res.status).toBe(302);
    const location = String(res.headers.location);
    expect(location.startsWith('/')).toBe(true);
    expect(location.startsWith('//')).toBe(false);
    expect(location).not.toMatch(/^\/\\/);
  }
});

test('апгрейд с битым адресом не роняет сервер', async () => {
  server = startServer(0, { staticDir: dir });
  const { connect } = await import('node:net');
  await new Promise<void>((resolve) => {
    const sock = connect(server!.port, 'localhost', () => {
      sock.write(
        'GET http://[ HTTP/1.1\r\nHost: localhost\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
          'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n',
      );
    });
    sock.on('close', () => resolve());
    sock.on('error', () => resolve());
    setTimeout(() => {
      sock.destroy();
      resolve();
    }, 500);
  });
  expect(await wsOpens()).toBe(true);
  expect((await get('/')).status).toBe(200);
});
