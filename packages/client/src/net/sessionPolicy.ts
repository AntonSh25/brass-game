/**
 * Чистые правила принятия решений о сессии/переподключении — вынесены из
 * `useConnection`, чтобы их можно было проверить юнит-тестами без DOM/WS.
 */

/** Причина ошибки, которую сервер шлёт вытеснённой (старой) вкладке. */
export const DISPLACED_REASON = 'Игра открыта в другой вкладке';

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
