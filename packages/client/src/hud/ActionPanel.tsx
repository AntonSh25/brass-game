import { legalActions } from '@brass/engine';
import type { Action, GameState, PlayerId, PlayerView } from '@brass/engine';
import type { ClientMsg, SeatInfo } from '@brass/server/src/protocol';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Highlight } from '../table/Board';
import { actionPanelTitle, groupActions, rankPlayers, type ActionOption } from './actions';

export interface ActionPanelProps {
  view: PlayerView;
  seats: SeatInfo[];
  send: (msg: ClientMsg) => void;
  /** Последняя ошибка сервера (`ConnState.error`) — показывается тостом, пока не истечёт таймер. */
  error?: string;
  /** Счётчик `ConnState.errorSeq` (M1) — растёт на каждое `error`-сообщение,
   * даже если `reason` дословно совпал с предыдущим; используется вместо
   * самого `error` как зависимость эффекта тоста, чтобы повторная одинаковая
   * ошибка тоже перезапускала таймер показа. */
  errorSeq: number;
  /** `status === 'open'` (I3) — пока нет связи с сервером, «Да» в подтверждении хода недоступна. */
  connected: boolean;
  /** Поднимает цель наведённого варианта хода до `App`, откуда она идёт в `Table`/`Board` (см. Board.tsx `Highlight`). */
  onHighlight: (highlight: Highlight | null) => void;
}

function nameOf(id: PlayerId | undefined, seats: SeatInfo[]): string {
  if (!id) return '…';
  return seats.find((s) => s.id === id)?.name ?? id;
}

/**
 * HUD-панель «Действия» (Task 6): справа — вкладки типов хода из
 * `groupActions(legalActions(...))` с количеством вариантов, поиск по
 * тексту внутри вкладки, наведение на вариант подсвечивает цель на 3D-поле
 * (`onHighlight`), клик открывает инлайн-подтверждение («Сделать ход?»
 * Да/Отмена) перед отправкой `{t:'action', action}`. Вне своего хода —
 * «Ходит <имя>…»; после окончания партии (`view.phase === 'finished'`) —
 * итоговое ранжирование («Итог», см. `rankPlayers` — настоящего `score` во
 * `PlayerView` нет, см. решение контроллера в task-6-brief.md).
 */
export function ActionPanel({
  view,
  seats,
  send,
  error,
  errorSeq,
  connected,
  onHighlight,
}: ActionPanelProps): JSX.Element {
  const [toast, setToast] = useState<string | null>(null);

  // M1: игнорируем ошибки, случившиеся ДО монтирования этой панели (например,
  // тост из лобби, полученный ещё до старта партии) — иначе первый рендер
  // после старта партии мог бы мгновенно показать устаревший тост.
  const mountSeqRef = useRef(errorSeq);
  useEffect(() => {
    if (!error || errorSeq <= mountSeqRef.current) return;
    setToast(error);
    const id = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(id);
    // Зависимость — именно errorSeq (не error): повторная ошибка с тем же
    // текстом обязана заново показать тост и перезапустить таймер.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [errorSeq]);

  const currentPlayerId = view.turnOrder[view.turnIndex];
  const isMyTurn = view.phase === 'playing' && currentPlayerId === view.me;

  // legalActions читает только поля, присутствующие в PlayerView (см. брифинг
  // задачи и комментарий в engine/src/legal.ts) — приведение типа тут
  // осознанное и безопасное. Мемоизация на identity `view` — сервер шлёт
  // новый объект `view` на каждое серверное сообщение `view`, так что это
  // не пересчитывается на каждый рендер (наведение мышью, ввод в поиск).
  const actions = useMemo<Action[]>(
    () => (isMyTurn ? legalActions(view as unknown as GameState, view.me) : []),
    [view, isMyTurn],
  );
  const menu = useMemo(() => groupActions(actions, view), [actions, view]);

  const [activeType, setActiveType] = useState<Action['type'] | null>(menu[0]?.type ?? null);
  const [query, setQuery] = useState('');
  const [pending, setPending] = useState<ActionOption | null>(null);

  useEffect(() => {
    if (!menu.some((g) => g.type === activeType)) {
      setActiveType(menu[0]?.type ?? null);
    }
  }, [menu, activeType]);

  useEffect(() => {
    if (!isMyTurn) {
      onHighlight(null);
      setPending(null);
    }
  }, [isMyTurn, onHighlight]);

  function hover(option: ActionOption | null): void {
    onHighlight(option?.target ?? null);
  }

  function confirm(): void {
    if (!pending) return;
    send({ t: 'action', action: pending.action });
    setPending(null);
    onHighlight(null);
  }

  // Review fix round 1, finding 2: «Отмена» left the hover highlight lit
  // (from the option that opened the confirm) even though nothing is
  // selected anymore — clear it along with `pending`.
  function cancelPending(): void {
    setPending(null);
    onHighlight(null);
  }

  if (view.phase === 'finished') {
    const ranking = rankPlayers(view);
    return (
      <div className="hud-panel hud-actions">
        <h3>{actionPanelTitle(view.phase)}</h3>
        <ol className="action-ranking">
          {ranking.map((id, i) => (
            <li key={id}>
              <span className="rank-pos">{i + 1}.</span> {nameOf(id, seats)}
            </li>
          ))}
        </ol>
      </div>
    );
  }

  if (!isMyTurn) {
    return (
      <div className="hud-panel hud-actions">
        <h3>{actionPanelTitle(view.phase)}</h3>
        <p>Ходит {nameOf(currentPlayerId, seats)}…</p>
        {toast && <div className="toast">{toast}</div>}
      </div>
    );
  }

  const group = menu.find((g) => g.type === activeType) ?? null;
  const q = query.trim().toLowerCase();
  const filtered = group ? group.options.filter((o) => o.label.toLowerCase().includes(q)) : [];

  return (
    <div className="hud-panel hud-actions">
      <h3>{actionPanelTitle(view.phase)}</h3>
      <div className="action-tabs">
        {menu.map((g) => (
          <button
            key={g.type}
            className={g.type === activeType ? 'selected' : undefined}
            onClick={() => setActiveType(g.type)}
          >
            {g.label} ({g.options.length})
          </button>
        ))}
      </div>

      <input
        className="action-filter"
        type="text"
        placeholder="Поиск по вариантам…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      <ul className="action-options">
        {filtered.map((option) => (
          <li key={option.key}>
            <button
              onMouseEnter={() => hover(option)}
              onMouseLeave={() => hover(null)}
              onClick={() => setPending(option)}
            >
              {option.label}
            </button>
          </li>
        ))}
        {filtered.length === 0 && <li className="action-empty">Нет подходящих вариантов</li>}
      </ul>

      {pending && (
        <div className="action-confirm">
          <p>Сделать ход: {pending.label}?</p>
          <div className="action-confirm-buttons">
            <button onClick={confirm} disabled={!connected}>
              Да
            </button>
            <button onClick={cancelPending}>Отмена</button>
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
