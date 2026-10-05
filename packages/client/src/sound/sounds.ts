import type { PlayerView } from '@brass/engine';

export type SoundId = 'move' | 'myTurn' | 'era' | 'gameEnd';

function currentPlayer(v: PlayerView): string | undefined {
  return v.phase === 'playing' ? v.turnOrder[v.turnIndex] : undefined;
}

/**
 * Какие звуки сыграть при переходе `prev → next`. На первом view (вход,
 * переподключение) и при отмене хода (журнал укоротился) — тишина. Свои ходы
 * не озвучиваются — их видно и так. Конец партии заглушает остальное.
 */
export function soundsFor(prev: PlayerView | null, next: PlayerView): SoundId[] {
  if (!prev || next.log.length <= prev.log.length) return [];
  const fresh = next.log.slice(prev.log.length);
  if (fresh.some((e) => e.type === 'game-end')) return ['gameEnd'];

  const sounds: SoundId[] = [];
  if (fresh.some((e) => e.type === 'action' && e.player !== next.me)) sounds.push('move');
  if (fresh.some((e) => e.type === 'era-end')) sounds.push('era');
  if (currentPlayer(next) === next.me && currentPlayer(prev) !== next.me) sounds.push('myTurn');
  return sounds;
}
