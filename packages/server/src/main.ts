import { fileURLToPath } from 'node:url';
import { startServer } from './server';

const port = Number(process.env.PORT ?? 2567);
// Партии сохраняются сюда и переживают перезапуск сервера (BRASS_DATA — другой каталог).
const dataDir = process.env.BRASS_DATA ?? fileURLToPath(new URL('../.data', import.meta.url));
startServer(port, { dataDir });
console.log(`Сервер Brass слушает :${port}, партии сохраняются в ${dataDir}`);
