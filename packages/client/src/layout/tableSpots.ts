import { uvToWorld } from './layout';

// Места компонентов на поле и на столе (не жетоны предприятий): шкала
// порядка хода (бочки слева внизу), рамки для колоды и джокеров (слева
// вверху), лотки жетонов игроков по краям стола.

const BOARD_PX = 2048;
const px = (x: number, y: number): [number, number, number] => uvToWorld(x / BOARD_PX, y / BOARD_PX);

/** Бочки порядка хода 1–4: место жетона-портрета (большая бочка рядом с номером). */
export const TURN_ORDER_SPOTS: [number, number, number][] = [
  px(190, 1380),
  px(190, 1550),
  px(190, 1712),
  px(190, 1880),
];

/** Рамки слева вверху: колода, джокеры-локации, джокеры-отрасли (горизонтальные). */
export const CARD_FRAMES: [number, number, number][] = [px(280, 330), px(280, 594), px(280, 870)];

export interface Tray {
  playerId: string;
  /** Центр лотка на столе (x, z). */
  center: [number, number];
  /** Поворот вокруг Y: стопки идут вдоль края стола, «лицом» к полю. */
  rotationY: number;
}

/** Расстояние от центра стола до лотков: за рамкой поля (поле 10, рамка 10.4). */
const TRAY_DIST = 6.1;

/**
 * Лотки жетонов: свой — у ближнего края (+z, к камере), соперники — по
 * остальным краям по порядку мест за столом (по часовой: слева, напротив,
 * справа; вдвоём — напротив, втроём — слева и справа).
 */
export function trayLayout(seatIds: string[], me: string): Tray[] {
  const start = Math.max(0, seatIds.indexOf(me));
  const ordered = seatIds.map((_, i) => seatIds[(start + i) % seatIds.length]!);
  const sides: Record<number, ('near' | 'left' | 'far' | 'right')[]> = {
    1: ['near'],
    2: ['near', 'far'],
    3: ['near', 'left', 'right'],
    4: ['near', 'left', 'far', 'right'],
  };
  const SIDE: Record<'near' | 'left' | 'far' | 'right', { center: [number, number]; rotationY: number }> = {
    near: { center: [0, TRAY_DIST], rotationY: 0 },
    left: { center: [-TRAY_DIST, 0], rotationY: -Math.PI / 2 },
    far: { center: [0, -TRAY_DIST], rotationY: Math.PI },
    right: { center: [TRAY_DIST, 0], rotationY: Math.PI / 2 },
  };
  const layout = sides[Math.min(4, Math.max(1, ordered.length))]!;
  return ordered.map((playerId, i) => ({ playerId, ...SIDE[layout[i]!] }));
}
