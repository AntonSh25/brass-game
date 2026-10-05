import { useEffect, useState } from 'react';
import type { UseConnection } from '../net/useConnection';
import { PLAYER_COLORS, PLAYER_COLOR_HEX, PLAYER_COLOR_LABEL } from '../theme/colors';
import { inviteLink } from './invite';

const COLORS = PLAYER_COLORS.map((value) => ({
  value,
  label: PLAYER_COLOR_LABEL[value],
  hex: PLAYER_COLOR_HEX[value],
}));

function initialRoomCode(): string {
  try {
    return new URLSearchParams(location.search).get('room') ?? '';
  } catch {
    return '';
  }
}

export function Lobby({ conn }: { conn: UseConnection }): JSX.Element {
  const [name, setName] = useState('');
  const [roomCode, setRoomCode] = useState(initialRoomCode);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!conn.error) return;
    setToast(conn.error);
    const id = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(id);
    // M1 (final-fix-brief.md): зависимость — errorSeq, не сам текст ошибки,
    // иначе повторная ошибка с тем же текстом (Object.is-равная предыдущей)
    // не перезапустила бы тост/таймер.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conn.errorSeq]);

  const inRoom = Boolean(conn.room);

  function handleCreate(): void {
    if (!name.trim()) return;
    conn.send({ t: 'create', name: name.trim() });
  }

  function handleJoin(): void {
    if (!name.trim() || !roomCode.trim()) return;
    conn.send({ t: 'join', room: roomCode.trim().toUpperCase(), name: name.trim() });
  }

  async function copyInvite(): Promise<void> {
    const url = inviteLink(location.origin, conn.room ?? '', document.cookie);
    try {
      await navigator.clipboard.writeText(url);
      setToast('Ссылка скопирована');
      setTimeout(() => setToast(null), 2000);
    } catch {
      setToast(url);
    }
  }

  const mySeat = conn.seats.find((s) => s.id === conn.me);
  const isHost = mySeat?.host ?? false;
  const canStart = isHost && conn.seats.length >= 2 && conn.seats.length <= 4;
  const takenColors = new Set(conn.seats.filter((s) => s.id !== conn.me).map((s) => s.color));

  return (
    <div className="lobby">
      <h1>Brass: Бирмингем</h1>

      {!inRoom && (
        <div className="lobby-entry">
          <label>
            Ваше имя
            <br />
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={24} placeholder="Джеймс Уатт" />
          </label>
          <div className="lobby-actions">
            <button onClick={handleCreate} disabled={!name.trim()}>
              Создать игру
            </button>
            <div className="lobby-join">
              <input
                placeholder="Код комнаты"
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value)}
                maxLength={8}
              />
              <button onClick={handleJoin} disabled={!name.trim() || !roomCode.trim()}>
                Войти по коду
              </button>
            </div>
          </div>
        </div>
      )}

      {inRoom && (
        <div className="lobby-room">
          <div className="invite">
            <span>{inviteLink(location.origin, conn.room ?? '', document.cookie)}</span>
            <button onClick={copyInvite}>Скопировать</button>
          </div>

          <ul className="seats">
            {conn.seats.map((seat) => (
              <li key={seat.id} className={seat.connected ? '' : 'disconnected'}>
                <span
                  className="swatch"
                  style={{ background: COLORS.find((c) => c.value === seat.color)?.hex }}
                />
                <span className="seat-name">{seat.name}</span>
                {seat.host && <span className="badge">хост</span>}
                {seat.bot && <span className="badge bot">бот</span>}
                {isHost && seat.bot && (
                  <button
                    type="button"
                    className="seat-remove"
                    onClick={() => conn.send({ t: 'removeBot', id: seat.id })}
                    aria-label={`Убрать бота ${seat.name}`}
                  >
                    убрать
                  </button>
                )}
                {!seat.connected && <span className="badge">офлайн</span>}
              </li>
            ))}
          </ul>

          {mySeat && (
            <div className="color-picker">
              {COLORS.map((c) => (
                <button
                  key={c.value}
                  disabled={takenColors.has(c.value)}
                  className={mySeat.color === c.value ? 'selected' : ''}
                  style={{ background: c.hex }}
                  onClick={() => conn.send({ t: 'color', color: c.value })}
                  title={c.label}
                />
              ))}
            </div>
          )}

          {isHost && conn.seats.length < 4 && (
            <button type="button" className="add-bot" onClick={() => conn.send({ t: 'addBot' })}>
              Добавить бота
            </button>
          )}

          {isHost && (
            <button className="start" disabled={!canStart} onClick={() => conn.send({ t: 'start' })}>
              Начать
            </button>
          )}
          {isHost && !canStart && <p>Нужно от 2 до 4 игроков, чтобы начать: позовите друга по ссылке или добавьте бота.</p>}
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
