import type { PlayerView } from '@brass/engine';
import type { SeatInfo } from '@brass/server/src/protocol';
import { useState } from 'react';
import { PLAYER_COLOR_HEX } from '../theme/colors';
import { finalRows } from './finalScore';

export interface GameOverProps {
  view: PlayerView;
  seats: SeatInfo[];
}

const SESSION_KEY = 'brass:session';

/** Выйти из закончившейся партии: забыть сессию вкладки и открыть лобби. */
function backToLobby(): void {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // sessionStorage недоступен — просто уходим в лобби.
  }
  location.href = location.origin;
}

/** Латунная табличка итогов партии: места, ОП (всего и за эпохи), доход, деньги. */
export function GameOver({ view, seats }: GameOverProps): JSX.Element | null {
  const [hidden, setHidden] = useState(false);
  const rows = finalRows(view);
  const nameOf = (id: string): string => seats.find((s) => s.id === id)?.name ?? id;
  const colorOf = (id: string): string | undefined => {
    const seat = seats.find((s) => s.id === id);
    return seat ? PLAYER_COLOR_HEX[seat.color] : undefined;
  };

  if (hidden) {
    return (
      <button type="button" className="game-over-reopen" onClick={() => setHidden(false)}>
        Итоги партии
      </button>
    );
  }

  const winner = rows[0];
  return (
    <div className="game-over" role="dialog" aria-labelledby="game-over-title">
      <div className="plaque">
        <h2 id="game-over-title">Партия окончена</h2>
        {winner && (
          <p className="winner">
            Первое место — <strong>{nameOf(winner.playerId)}</strong>, {winner.vp} ОП
          </p>
        )}
        <table>
          <thead>
            <tr>
              <th scope="col">Место</th>
              <th scope="col">Игрок</th>
              <th scope="col">ОП</th>
              <th scope="col">Каналы</th>
              <th scope="col">Ж/д</th>
              <th scope="col">Доход</th>
              <th scope="col">£</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.playerId} className={r.playerId === view.me ? 'me' : undefined}>
                <td className="place">{r.place}</td>
                <td className="name">
                  <span className="name-cell">
                    <span className="swatch" style={{ background: colorOf(r.playerId) }} />
                    {nameOf(r.playerId)}
                  </span>
                </td>
                <td className="vp">{r.vp}</td>
                <td>{r.canalVp}</td>
                <td>{r.railVp}</td>
                <td>{r.income}</td>
                <td>{r.money}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="plaque-buttons">
          <button type="button" onClick={backToLobby}>
            Вернуться в лобби
          </button>
          <button type="button" className="quiet" onClick={() => setHidden(true)}>
            Посмотреть на стол
          </button>
        </div>
      </div>
    </div>
  );
}
