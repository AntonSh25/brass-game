import type { PlayerColor } from '@brass/server/src/protocol';

// Фиксированный набор цветов игроков — совпадает с цветами жетонов в арте
// (assets/Жетоны.pdf: терракотовый, стальной, фиолетовый, золотой) — единственное
// место в клиенте, где заданы hex-значения и русские подписи цветов;
// Lobby.tsx и HUD (Players.tsx, table/pieces.tsx) читают его отсюда, чтобы
// не разводить копии по файлам.
export const PLAYER_COLORS: readonly PlayerColor[] = ['red', 'blue', 'purple', 'yellow'];

export const PLAYER_COLOR_HEX: Record<PlayerColor, string> = {
  red: '#a8452c',
  blue: '#6f8299',
  purple: '#7d5a9c',
  yellow: '#b8912f',
};

export const PLAYER_COLOR_LABEL: Record<PlayerColor, string> = {
  red: 'Терракотовый',
  blue: 'Стальной',
  purple: 'Фиолетовый',
  yellow: 'Золотой',
};

/** Тёмная (оборотная) сторона жетона предприятия — одна на всех, вне зависимости от цвета владельца. */
export const TILE_FLIPPED_COLOR = '#241a10';
