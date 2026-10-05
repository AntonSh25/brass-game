// Партия с ботами для ручной проверки и игры в одиночку.
//
//   pnpm --filter @brass/server bots -- --players 3 --moves 12
//   pnpm --filter @brass/server bots -- --join AXD4C --bots 2   # боты в вашу комнату
//
// Боты создают комнату на запущенном сервере (`pnpm dev`), отыгрывают
// `--moves` ходов за первое место, после чего первое место освобождается для
// вас: скрипт печатает строку для консоли браузера, которая подключает вкладку
// к партии. Остальные боты продолжают играть (с паузой, чтобы было видно ходы).
import { BotClient } from '../src/bot';

function arg(name: string, fallback: number): number {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? Number(process.argv[i + 1]) : fallback;
}

function strArg(name: string): string | null {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? (process.argv[i + 1] ?? null) : null;
}

const players = Math.min(4, Math.max(2, arg('players', 2)));
const moves = Math.max(0, arg('moves', 10));
const port = arg('port', 2567);
const url = `ws://localhost:${port}/ws`;
const NAMES = ['Вы', 'Мэтью Болтон', 'Джеймс Уатт', 'Элиза Тинсли'];
const BOT_DELAY_MS = arg('delay', 900); // --delay мс — пауза ботов перед ходом

// --join КОД — посадить ботов в уже созданную вами комнату (стартует хост — вы).
const joinRoom = strArg('join');
if (joinRoom) {
  const count = Math.min(3, Math.max(1, arg('bots', 1)));
  for (let i = 1; i <= count; i++) {
    const bot = new BotClient({ url, name: NAMES[i]!, seed: i + 1, delayMs: BOT_DELAY_MS });
    await bot.connect();
    await bot.join(joinRoom.toUpperCase());
  }
  console.log(`В комнату ${joinRoom.toUpperCase()} сели ботов: ${count}. Нажмите «Начать» в браузере. Ctrl+C — остановить ботов.`);
  await new Promise(() => {});
}

const seat0 = new BotClient({ url, name: NAMES[0]!, seed: 1, maxMoves: moves });
await seat0.connect();
await seat0.create();
const others: BotClient[] = [];
for (let i = 1; i < players; i++) {
  const bot = new BotClient({ url, name: NAMES[i]!, seed: i + 1 });
  await bot.connect();
  await bot.join(seat0.room);
  others.push(bot);
}
seat0.send({ t: 'start' });

// Ждём, пока первое место сделает свои ходы и снова дойдёт его очередь.
await new Promise<void>((resolve) => {
  const timer = setInterval(() => {
    const v = seat0.lastView;
    const myTurn = v && v.turnOrder[v.turnIndex] === v.me;
    if (v && (v.phase === 'finished' || (seat0.moves >= moves && myTurn))) {
      clearInterval(timer);
      resolve();
    }
  }, 100);
});
for (const bot of others) bot.setDelay(BOT_DELAY_MS);
seat0.close();

const session = JSON.stringify({ room: seat0.room, token: seat0.token });
console.log(`\nКомната ${seat0.room}: ${players} игрока, сыграно ходов за первое место: ${seat0.moves}.`);
console.log('Откройте http://localhost:5173 и выполните в консоли браузера:\n');
console.log(`sessionStorage.setItem('brass:session', '${session}'); location.reload();\n`);
console.log('Боты продолжают играть. Ctrl+C — остановить.');
