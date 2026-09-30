/**
 * Чистые правила принятия решений о сессии/переподключении — вынесены из
 * `useConnection`, чтобы их можно было проверить юнит-тестами без DOM/WS.
 */

/** Причина ошибки, которую сервер шлёт вытеснённой (старой) вкладке. */
export const DISPLACED_REASON = 'Игра открыта в другой вкладке';

/**
 * Сессия вкладки — {room, token} — хранится в `sessionStorage` (не
 * `localStorage`!) под ключом `brass:session`: она должна пережить
 * перезагрузку страницы (F5), но НЕ шариться между вкладками одного
 * источника — иначе ссылка-приглашение, открытая в новой вкладке того же
 * браузера, что и у хоста, автоматически резюмирует место хоста (см.
 * контроллерское решение в final-fix-brief.md, C1+I2).
 */
export interface StoredSession {
  room: string;
  token: string;
}

export interface InitialSessionInput {
  /** Сохранённая в этой вкладке сессия (`sessionStorage`), если есть. */
  session: StoredSession | null;
  /** Комната из `?room=` в адресной строке при первой загрузке. */
  urlRoom: string | undefined;
}

export interface InitialSessionDecision {
  room: string | undefined;
  token: string | undefined;
}

/**
 * Решает, какую комнату/токен использовать сразу при загрузке вкладки:
 * сохранённая сессия всегда важнее URL (она — про ЭТУ вкладку, URL может
 * быть ссылкой-приглашением в другую комнату, скопированной по ошибке в ту
 * же вкладку, где уже идёт своя игра). Без сохранённой сессии — просто
 * комната из URL (без токена: это будет обычный вход в лобби, не резюме).
 */
export function resolveInitialSession({ session, urlRoom }: InitialSessionInput): InitialSessionDecision {
  if (session) return { room: session.room, token: session.token };
  return { room: urlRoom, token: undefined };
}

export interface SessionPolicyInput {
  /** Эта вкладка была вытеснена другой (получила DISPLACED_REASON) и ещё не взяла управление обратно. */
  displaced: boolean;
  /** Есть сохранённый токен для отслеживаемой комнаты. */
  hasToken: boolean;
  /** Комната, за которой следит хук (из ?room= или последнего `joined`). */
  room: string | undefined;
}

/** Нужно ли автоматически слать `resume` при (пере)подключении. */
export function shouldAutoResume({ displaced, hasToken, room }: SessionPolicyInput): boolean {
  if (displaced) return false;
  if (!room) return false;
  return hasToken;
}

export type ErrorOutcome = 'displaced' | 'failed-resume' | 'other';

/**
 * Классифицирует пришедшую `error` по её смыслу для сессии:
 * - вкладку вытеснили другой сессией того же места (независимо от того,
 *   ждали ли мы ответа на свой `resume`);
 * - наш собственный `resume` не удался (ответ пришёл, пока мы его ждали, и
 *   это не «вытеснение») — токен для комнаты стоит считать недействительным;
 * - прочая ошибка (например, отказ `create`/`join`/`start`/`action`).
 */
export function classifyError(reason: string, pendingResume: boolean): ErrorOutcome {
  if (reason === DISPLACED_REASON) return 'displaced';
  if (pendingResume) return 'failed-resume';
  return 'other';
}
