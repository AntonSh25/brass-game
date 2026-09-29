import { startServer } from './server';

const port = Number(process.env.PORT ?? 2567);
startServer(port);
console.log(`Сервер Brass слушает :${port}`);
