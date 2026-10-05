import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Group } from 'three';
import type { PlayerView } from '@brass/engine';
import type { SeatInfo } from '@brass/server/src/protocol';
import { stackOffset, trackPos } from '../layout/track';
import { PLAYER_COLOR_HEX } from '../theme/colors';

const VP_RADIUS = 0.075;
const VP_HEIGHT = 0.08;
const INCOME_RADIUS = 0.085;
const INCOME_HEIGHT = 0.03;
const BOARD_Y = 0.02;
/** Доля пути до цели за кадр — маркер плавно переезжает на новое деление. */
const FOLLOW = 0.15;

interface Marker {
  key: string;
  kind: 'vp' | 'income';
  cell: number;
  color: string;
}

/** Маркер, плавно догоняющий целевую точку (мутирует position по ref, без аллокаций в кадре). */
function MovingMarker({ marker, target }: { marker: Marker; target: [number, number, number] }): JSX.Element {
  const ref = useRef<Group>(null);
  const placed = useRef(false);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    if (!placed.current) {
      g.position.set(target[0], target[1], target[2]);
      placed.current = true;
      return;
    }
    g.position.x += (target[0] - g.position.x) * FOLLOW;
    g.position.y += (target[1] - g.position.y) * FOLLOW;
    g.position.z += (target[2] - g.position.z) * FOLLOW;
  });
  const vp = marker.kind === 'vp';
  return (
    <group ref={ref}>
      <mesh position={[0, (vp ? VP_HEIGHT : INCOME_HEIGHT) / 2, 0]} castShadow>
        <cylinderGeometry
          args={vp ? [VP_RADIUS, VP_RADIUS, VP_HEIGHT, 8] : [INCOME_RADIUS, INCOME_RADIUS, INCOME_HEIGHT, 24]}
        />
        <meshStandardMaterial color={marker.color} roughness={0.45} metalness={vp ? 0.25 : 0.1} />
      </mesh>
      {vp && (
        <mesh position={[0, VP_HEIGHT + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[VP_RADIUS * 0.55, VP_RADIUS * 0.8, 8]} />
          <meshStandardMaterial color="#c49a52" metalness={0.7} roughness={0.3} />
        </mesh>
      )}
    </group>
  );
}

/**
 * Маркеры игроков на шкале прогресса: ОП (восьмигранная шашка с латунным
 * кольцом) и доход (плоский диск). Маркеры на одном делении раздвигаются по
 * кругу, чтобы не сливаться.
 */
export function TrackMarkers({ view, seats }: { view: PlayerView; seats: SeatInfo[] }): JSX.Element {
  const markers: Marker[] = [];
  for (const p of view.players) {
    const seat = seats.find((s) => s.id === p.id);
    const color = seat ? PLAYER_COLOR_HEX[seat.color] : '#8a8378';
    markers.push({ key: `${p.id}-vp`, kind: 'vp', cell: ((p.vp % 100) + 100) % 100, color });
    markers.push({ key: `${p.id}-income`, kind: 'income', cell: p.incomePos, color });
  }
  const byCell = new Map<number, Marker[]>();
  for (const m of markers) byCell.set(m.cell, [...(byCell.get(m.cell) ?? []), m]);

  return (
    <group>
      {markers.map((m) => {
        const group = byCell.get(m.cell)!;
        const [dx, dz] = stackOffset(group.indexOf(m), group.length);
        const [x, , z] = trackPos(m.cell);
        return <MovingMarker key={m.key} marker={m} target={[x + dx, BOARD_Y, z + dz]} />;
      })}
    </group>
  );
}
