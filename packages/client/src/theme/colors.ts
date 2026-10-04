import type { PlayerColor } from '@brass/server/src/protocol';

// Фиксированный набор цветов игроков (см. constraints.md) — единственное
// место в клиенте, где заданы hex-значения и русские подписи цветов;
// Lobby.tsx и HUD (Players.tsx, table/pieces.tsx) читают его отсюда, чтобы
// не разводить копии по файлам.
export const PLAYER_COLORS: readonly PlayerColor[] = ['red', 'blue', 'green', 'yellow'];

export const PLAYER_COLOR_HEX: Record<PlayerColor, string> = {
  red: '#b5322b',
  blue: '#2f5d8a',
  green: '#3f7a3a',
  yellow: '#c9a227',
};

export const PLAYER_COLOR_LABEL: Record<PlayerColor, string> = {
  red: 'Красный',
  blue: 'Синий',
  green: 'Зелёный',
  yellow: 'Жёлтый',
};

/** Тёмная (оборотная) сторона жетона предприятия — одна на всех, вне зависимости от цвета владельца. */
export const TILE_FLIPPED_COLOR = '#241a10';
