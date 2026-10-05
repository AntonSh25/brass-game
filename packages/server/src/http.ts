import { readFile, stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';

// HTTP-часть «боевого» режима: раздача собранного клиента и доступ по ключу
// (для игры через туннель в интернет). В dev-режиме клиент раздаёт Vite, и
// сервер отвечает только на /ws.

export interface HttpOptions {
  /** Каталог собранного клиента (packages/client/dist). Без него — только /ws. */
  staticDir?: string;
  /** Ключ доступа: без cookie `brass_key=<ключ>` не отдаются ни страницы, ни /ws. */
  accessKey?: string;
}

const COOKIE = 'brass_key';
const COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 дней

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

function cookieValue(req: IncomingMessage, name: string): string | null {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

/** Пускать ли запрос (страницу или WebSocket): ключ не задан — всех; иначе — по cookie. */
export function hasAccess(req: IncomingMessage, accessKey: string | undefined): boolean {
  return !accessKey || cookieValue(req, COOKIE) === accessKey;
}

const DENIED_PAGE = `<!doctype html><meta charset="utf-8"><title>Brass: Бирмингем</title>
<body style="background:#120f0d;color:#efd9a7;font-family:Georgia,serif;display:grid;place-items:center;height:100vh;margin:0">
<p style="max-width:28rem;text-align:center;line-height:1.5">Эта игра открывается только по ссылке-приглашению.<br>Попросите у хозяина игры ссылку с ключом.</p>`;

/** Путь внутри `root` или `null`, если запрос пытается выйти за каталог. */
function safePath(root: string, urlPath: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  const full = resolve(root, `.${decoded.startsWith('/') ? decoded : `/${decoded}`}`);
  return full === root || full.startsWith(root + sep) ? full : null;
}

async function sendFile(res: ServerResponse, file: string, immutable: boolean): Promise<void> {
  const body = await readFile(file);
  res.writeHead(200, {
    'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
    'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  res.end(body);
}

export function createHttpHandler(options: HttpOptions): (req: IncomingMessage, res: ServerResponse) => void {
  const root = options.staticDir ? resolve(options.staticDir) : null;

  return (req, res) => {
    void (async () => {
      const url = new URL(req.url ?? '/', 'http://localhost');

      // Ссылка-приглашение: ?key=… → cookie и редирект на тот же адрес без ключа.
      const key = url.searchParams.get('key');
      if (options.accessKey && key !== null) {
        if (key !== options.accessKey) {
          res.writeHead(403, { 'content-type': 'text/html; charset=utf-8' }).end(DENIED_PAGE);
          return;
        }
        url.searchParams.delete('key');
        // Только путь этого сайта: схлопываем ведущие «/» и «\\», иначе путь вида
        // «/.//evil.com» превратился бы в «//evil.com» — редирект на чужой сайт.
        const location = `/${url.pathname.replace(/^[/\\]+/, '')}${url.search}`;
        const attrs = `Path=/; Max-Age=${COOKIE_MAX_AGE}; SameSite=Lax`;
        res.writeHead(302, {
          location,
          'set-cookie': [
            `${COOKIE}=${encodeURIComponent(key)}; ${attrs}; HttpOnly`,
            // Читаемая из JS копия — только чтобы лобби вставило ключ в ссылку-приглашение
            // (ключ и так знает каждый, кто вошёл по ссылке).
            `brass_invite=${encodeURIComponent(key)}; ${attrs}`,
          ],
        });
        res.end();
        return;
      }
      if (!hasAccess(req, options.accessKey)) {
        res.writeHead(403, { 'content-type': 'text/html; charset=utf-8' }).end(DENIED_PAGE);
        return;
      }
      if (!root || (req.method !== 'GET' && req.method !== 'HEAD')) {
        res.writeHead(404).end();
        return;
      }

      const file = safePath(root, url.pathname);
      if (!file) {
        res.writeHead(404).end();
        return;
      }
      try {
        const info = await stat(file);
        if (info.isFile()) {
          await sendFile(res, file, url.pathname.startsWith('/assets/'));
          return;
        }
      } catch {
        // нет такого файла — ниже: SPA или 404
      }
      // Пути без расширения — маршруты приложения: отдаём index.html.
      if (extname(url.pathname) === '') {
        await sendFile(res, join(root, 'index.html'), false);
        return;
      }
      res.writeHead(404).end();
    })().catch((err) => {
      console.error('HTTP:', err);
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
  };
}
