/**
 * Один "живой" сокет с точки зрения heartbeat-цикла (M4, final-fix-brief.md).
 * Абстракция над `ws.WebSocket` + флагом `isAlive`, привязанным к конкретному
 * соединению — нужна для того, чтобы `heartbeatTick` можно было проверить
 * юнит-тестом на фейковых объектах, без реальных сокетов/таймингов.
 */
export interface HeartbeatTarget {
  /** `true`, если с прошлого тика от сокета пришёл `pong` (или это первый тик). */
  isAlive: boolean;
  /** Разрывает соединение без штатного closing handshake (сокет не ответил на предыдущий ping). */
  terminate(): void;
  /** Шлёт ping-фрейм; ответный `pong` должен выставить `isAlive = true` до следующего тика. */
  ping(): void;
}

/**
 * Один тик heartbeat по всем текущим соединениям:
 *  - сокет, не выставивший `isAlive = true` с прошлого тика (значит, не
 *    ответил `pong` на предыдущий `ping`), считается мёртвым — обрывается;
 *  - остальные сокеты помечаются "под подозрением" (`isAlive = false`) и
 *    получают новый `ping` — если на него придёт `pong`, обработчик сокета
 *    выставит `isAlive` обратно в `true` до следующего тика.
 */
export function heartbeatTick(targets: Iterable<HeartbeatTarget>): void {
  for (const target of targets) {
    if (!target.isAlive) {
      target.terminate();
      continue;
    }
    target.isAlive = false;
    try {
      target.ping();
    } catch {
      // соединение уже мертво — событие close обработает очистку.
    }
  }
}
