// Игра через интернет с этого компьютера: сборка клиента, сервер в «боевом»
// режиме и туннель Cloudflare. Запуск: pnpm share  (Ctrl+C — остановить всё).
//
// Ссылка, которую печатает скрипт, содержит ключ доступа: без него страница и
// игра не откроются. Ключ лежит в packages/server/.data/access-key и не меняется
// между запусками (BRASS_KEY — задать свой). Адрес *.trycloudflare.com при каждом
// запуске новый.
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const port = process.env.SHARE_PORT ?? '8080';
const noTunnel = process.argv.includes('--no-tunnel');

function accessKey() {
  if (process.env.BRASS_KEY) return process.env.BRASS_KEY;
  const dir = join(root, 'packages', 'server', '.data');
  const file = join(dir, 'access-key');
  if (existsSync(file)) return readFileSync(file, 'utf8').trim();
  mkdirSync(dir, { recursive: true });
  const key = randomBytes(12).toString('hex');
  writeFileSync(file, key);
  return key;
}

const has = (cmd) => spawnSync('which', [cmd]).status === 0;
if (!noTunnel && !has('cloudflared')) {
  console.error('Нужен cloudflared: brew install cloudflared');
  process.exit(1);
}

console.log('Собираю клиент…');
if (spawnSync('pnpm', ['build'], { cwd: root, stdio: 'inherit' }).status !== 0) process.exit(1);

const key = accessKey();
const children = [];
const stop = () => {
  for (const c of children) c.kill('SIGTERM');
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

const server = spawn('pnpm', ['--filter', '@brass/server', 'exec', 'tsx', 'src/main.ts'], {
  cwd: root,
  env: { ...process.env, PORT: port, STATIC_DIR: join(root, 'packages', 'client', 'dist'), BRASS_KEY: key },
  stdio: ['ignore', 'inherit', 'inherit'],
});
children.push(server);
server.on('exit', (code) => {
  console.error(`Сервер остановился (код ${code}).`);
  stop();
});

console.log(`\nДля себя: http://localhost:${port}/?key=${key}`);

if (!noTunnel) {
  const tunnel = spawn('cloudflared', ['tunnel', '--no-autoupdate', '--url', `http://localhost:${port}`], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  children.push(tunnel);
  let shown = false;
  const watch = (chunk) => {
    const m = String(chunk).match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
    if (m && !shown) {
      shown = true;
      console.log(`\nСсылка для друзей: ${m[0]}/?key=${key}`);
      console.log('Отправляйте её только своим. Ctrl+C — остановить сервер и туннель.\n');
    }
  };
  tunnel.stdout.on('data', watch);
  tunnel.stderr.on('data', watch);
  tunnel.on('exit', (code) => {
    console.error(`Туннель остановился (код ${code}).`);
    stop();
  });
}
