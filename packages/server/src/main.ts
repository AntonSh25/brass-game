import { fileURLToPath } from 'node:url';
import { startServer } from './server';

const port = Number(process.env.PORT ?? 2567);
// Партии сохраняются сюда и переживают перезапуск сервера (BRASS_DATA — другой каталог).
const dataDir = process.env.BRASS_DATA ?? fileURLToPath(new URL('../.data', import.meta.url));
// «Боевой» режим (pnpm start / pnpm share): сервер сам раздаёт собранный клиент;
// BRASS_KEY — ключ доступа для игры через интернет (см. http.ts).
const staticDir = process.env.STATIC_DIR || undefined;
const accessKey = process.env.BRASS_KEY || undefined;
startServer(port, { dataDir, staticDir, accessKey });
console.log(`Сервер Brass слушает :${port}, партии сохраняются в ${dataDir}`);
if (staticDir) console.log(`Клиент раздаётся из ${staticDir}${accessKey ? ', вход по ключу' : ''}`);
