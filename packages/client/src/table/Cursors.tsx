import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Group } from 'three';
import type { SeatInfo } from '@brass/server/src/protocol';
import type { PresenceEntry } from '../net/reducer';
import { PLAYER_COLOR_HEX } from '../theme/colors';
import { HighlightLink, HighlightSlot } from './Board';
import { isLinkId, isSlotId } from './hover';

const CURSOR_Y = 0.3;
/** Коэффициент lerp курсора соперника к целевой точке за кадр (см. task-7-brief.md, Step 2). */
const CURSOR_LERP_ALPHA = 0.25;

interface OpponentCursorProps {
  name: string;
  color: string;
  target: readonly [number, number, number];
}

/**
 * Курсор одного соперника: светящаяся капля цвета игрока на высоте
 * `CURSOR_Y`, тонкая ножка вниз до стола, подпись имени. Позиция сглажена
 * лёрпом к последней полученной точке `target` — `posRef` держит текущую
 * интерполированную позицию между кадрами, `useFrame` мутирует её и позицию
 * группы напрямую (без аллокаций каждый кадр, см. constraints.md).
 */
function OpponentCursor({ name, color, target }: OpponentCursorProps): JSX.Element {
  const posRef = useRef<{ x: number; z: number } | null>(null);
  const groupRef = useRef<Group>(null);

  if (posRef.current === null) {
    posRef.current = { x: target[0], z: target[2] };
  }

  useFrame(() => {
    const pos = posRef.current;
    const group = groupRef.current;
    if (!pos || !group) return;
    pos.x += (target[0] - pos.x) * CURSOR_LERP_ALPHA;
    pos.z += (target[2] - pos.z) * CURSOR_LERP_ALPHA;
    group.position.set(pos.x, CURSOR_Y, pos.z);
  });

  return (
    <group ref={groupRef} position={[target[0], CURSOR_Y, target[2]]}>
      <mesh castShadow>
        <sphereGeometry args={[0.11, 16, 16]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.9} roughness={0.3} />
      </mesh>
      <pointLight color={color} intensity={0.7} distance={1.6} decay={2} />
      <mesh position={[0, -CURSOR_Y / 2, 0]}>
        <cylinderGeometry args={[0.005, 0.005, CURSOR_Y, 6]} />
        <meshBasicMaterial color={color} transparent opacity={0.55} />
      </mesh>
      <Html center pointerEvents="none" position={[0, 0.2, 0]} style={{ userSelect: 'none' }}>
        <div
          style={{
            color,
            fontFamily: 'serif',
            fontWeight: 700,
            fontSize: 12,
            whiteSpace: 'nowrap',
            textShadow: '0 0 3px #000, 0 0 6px #000',
          }}
        >
          {name}
        </div>
      </Html>
    </group>
  );
}

/** Подсветка наведения соперника: рамка слота или плашка связи цветом его игрока (переиспользует визуалы `Board.tsx`). */
function OpponentHover({ hover, color }: { hover: string; color: string }): JSX.Element | null {
  if (isSlotId(hover)) {
    return <HighlightSlot slot={hover} color={color} />;
  }
  if (isLinkId(hover)) {
    return <HighlightLink link={hover} color={color} />;
  }
  return null;
}

export interface CursorsProps {
  /** `presence` из `ConnState` (Task 7 — клиент шлёт/получает `{t:'presence', pointer, hover}`). */
  presence: Record<string, PresenceEntry>;
  seats: SeatInfo[];
  /** `id` текущего игрока — его собственный курсор не рисуем. */
  me?: string;
}

/**
 * Курсоры и наведение всех ПОДКЛЮЧЁННЫХ соперников (не себя). Курсор игрока
 * скрывается, если его место отключено (`seat.connected === false`) или его
 * `pointer` — `null` (игрок увёл курсор с поля/вкладки неактивна).
 */
export function Cursors({ presence, seats, me }: CursorsProps): JSX.Element {
  return (
    <>
      {seats.map((seat) => {
        if (seat.id === me || !seat.connected) return null;
        const entry = presence[seat.id];
        if (!entry || !entry.pointer) return null;
        const color = PLAYER_COLOR_HEX[seat.color];
        return (
          <group key={seat.id}>
            <OpponentCursor name={seat.name} color={color} target={entry.pointer} />
            {entry.hover && <OpponentHover hover={entry.hover} color={color} />}
          </group>
        );
      })}
    </>
  );
}
