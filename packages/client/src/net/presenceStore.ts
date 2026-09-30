import type { PresenceEntry } from './reducer';

/**
 * Присутствие соперников (курсор/наведение) живёт ВНЕ `ConnState` (Task I4,
 * final-fix-brief.md): раньше `presence` было полем редьюсера, и КАЖДОЕ
 * `{t:'presence'}` сообщение (десятки в секунду при движении мыши соперника)
 * вызывало ре-рендер всего дерева `App`/`GameHud`/`Board` — хотя из всего
 * этого дерева присутствие рисует только `Cursors`. Отдельное внешнее
 * хранилище + `useSyncExternalStore` в `Cursors` подписывает на изменения
 * ТОЛЬКО того, кто их реально использует.
 */
export interface PresenceStore {
  subscribe(listener: () => void): () => void;
  getSnapshot(): Record<string, PresenceEntry>;
  /** Обновляет запись присутствия одного игрока (по `from` из серверного сообщения). */
  setEntry(from: string, entry: PresenceEntry): void;
}

export function createPresenceStore(): PresenceStore {
  let state: Record<string, PresenceEntry> = {};
  const listeners = new Set<() => void>();

  function notify(): void {
    for (const listener of listeners) listener();
  }

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot() {
      return state;
    },
    setEntry(from, entry) {
      state = { ...state, [from]: entry };
      notify();
    },
  };
}
