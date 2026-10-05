import { Suspense } from 'react';
import type { Card, PlayerView } from '@brass/engine';
import type { PlayerColor, SeatInfo } from '@brass/server/src/protocol';
import { CARD_BACK, cardArt, portraitArt, tileArt } from '../art/art';
import { MAT_INDUSTRIES } from '../hud/mat';
import { CARD_FRAMES, TURN_ORDER_SPOTS, trayLayout } from '../layout/tableSpots';
import { PLAYER_COLOR_HEX } from '../theme/colors';
import { useArt } from './pieces';

const BOARD_Y = 0.02;

// ---------- Порядок хода: портреты на бочках ----------

const PORTRAIT_R = 0.2;
const PORTRAIT_H = 0.04;

function Portrait({
  color,
  at,
  current,
}: {
  color: PlayerColor;
  at: [number, number, number];
  current: boolean;
}): JSX.Element {
  const texture = useArt(portraitArt(color));
  const lift = current ? 0.06 : 0;
  return (
    <group position={[at[0], BOARD_Y + lift, at[2]]}>
      <mesh position={[0, PORTRAIT_H / 2, 0]} castShadow>
        <cylinderGeometry args={[PORTRAIT_R, PORTRAIT_R, PORTRAIT_H, 32]} />
        {/* Группы материалов цилиндра: 0 — бок, 1 — верх, 2 — низ. */}
        <meshStandardMaterial attach="material-0" color={PLAYER_COLOR_HEX[color]} roughness={0.5} />
        <meshStandardMaterial attach="material-1" map={texture} roughness={0.55} />
        <meshStandardMaterial attach="material-2" color={PLAYER_COLOR_HEX[color]} roughness={0.5} />
      </mesh>
      {current && (
        <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[PORTRAIT_R + 0.02, PORTRAIT_R + 0.06, 32]} />
          <meshStandardMaterial
            color="#efd9a7"
            emissive="#efd9a7"
            emissiveIntensity={0.8}
            transparent
            opacity={0.85}
          />
        </mesh>
      )}
    </group>
  );
}

/** Жетоны-портреты в порядке хода текущего раунда; текущий игрок приподнят и подсвечен. */
export function TurnOrder({ view, seats }: { view: PlayerView; seats: SeatInfo[] }): JSX.Element {
  const current = view.phase === 'playing' ? view.turnOrder[view.turnIndex] : undefined;
  return (
    <group>
      {view.turnOrder.map((id, i) => {
        const seat = seats.find((s) => s.id === id);
        const spot = TURN_ORDER_SPOTS[i];
        if (!seat || !spot) return null;
        return (
          <Suspense key={id} fallback={null}>
            <Portrait color={seat.color} at={spot} current={id === current} />
          </Suspense>
        );
      })}
    </group>
  );
}

// ---------- Колода и джокеры ----------

const CARD_W = 0.77;
const CARD_L = 1.07;
const CARD_THICK = 0.006;

function CardPile({
  url,
  count,
  at,
}: {
  url: string;
  count: number;
  at: [number, number, number];
}): JSX.Element | null {
  const texture = useArt(url);
  if (count <= 0) return null;
  const h = Math.max(1, count) * CARD_THICK;
  // Рамки на поле горизонтальные — кладём карты поперёк (поворот на 90°).
  return (
    <group position={[at[0], BOARD_Y, at[2]]} rotation={[0, Math.PI / 2, 0]}>
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[CARD_W, h, CARD_L]} />
        <meshStandardMaterial attach="material-0" color="#d8ccb0" roughness={0.9} />
        <meshStandardMaterial attach="material-1" color="#d8ccb0" roughness={0.9} />
        <meshStandardMaterial attach="material-2" map={texture} roughness={0.6} />
        <meshStandardMaterial attach="material-3" color="#d8ccb0" roughness={0.9} />
        <meshStandardMaterial attach="material-4" color="#d8ccb0" roughness={0.9} />
        <meshStandardMaterial attach="material-5" color="#d8ccb0" roughness={0.9} />
      </mesh>
    </group>
  );
}

function topCard(cards: Card[] | undefined): Card | undefined {
  return cards && cards.length > 0 ? cards[0] : undefined;
}

/** Колода (рубашкой) и стопки джокеров (лицом) в трёх рамках поля слева вверху. */
export function CardPiles({ view }: { view: PlayerView }): JSX.Element {
  const wildLoc = topCard(view.wildLocations);
  const wildInd = topCard(view.wildIndustries);
  return (
    <group>
      <Suspense fallback={null}>
        <CardPile url={CARD_BACK} count={view.deckCount} at={CARD_FRAMES[0]!} />
      </Suspense>
      {wildLoc && (
        <Suspense fallback={null}>
          <CardPile url={cardArt(wildLoc)} count={view.wildLocations.length} at={CARD_FRAMES[1]!} />
        </Suspense>
      )}
      {wildInd && (
        <Suspense fallback={null}>
          <CardPile
            url={cardArt(wildInd)}
            count={view.wildIndustries.length}
            at={CARD_FRAMES[2]!}
          />
        </Suspense>
      )}
    </group>
  );
}

// ---------- Лотки жетонов игроков ----------

const STACK_TILE = 0.42;
const STACK_STEP = 0.56;
const TILE_THICK = 0.014;

function TileStack({
  color,
  industry,
  level,
  count,
  x,
}: {
  color: PlayerColor;
  industry: (typeof MAT_INDUSTRIES)[number];
  level: number;
  count: number;
  x: number;
}): JSX.Element {
  const texture = useArt(tileArt(color, industry, level, 'front'));
  const h = count * TILE_THICK;
  const side = PLAYER_COLOR_HEX[color];
  return (
    <mesh position={[x, h / 2, 0]} castShadow receiveShadow>
      <boxGeometry args={[STACK_TILE, h, STACK_TILE]} />
      <meshStandardMaterial attach="material-0" color={side} roughness={0.7} />
      <meshStandardMaterial attach="material-1" color={side} roughness={0.7} />
      <meshStandardMaterial attach="material-2" map={texture} roughness={0.55} />
      <meshStandardMaterial attach="material-3" color={side} roughness={0.7} />
      <meshStandardMaterial attach="material-4" color={side} roughness={0.7} />
      <meshStandardMaterial attach="material-5" color={side} roughness={0.7} />
    </mesh>
  );
}

/**
 * Лотки жетонов на краях стола: у каждого игрока 6 стопок по отраслям,
 * сверху — следующий жетон, высота — сколько осталось на планшете.
 */
export function TileTrays({ view, seats }: { view: PlayerView; seats: SeatInfo[] }): JSX.Element {
  const trays = trayLayout(
    view.players.map((p) => p.id),
    view.me,
  );
  return (
    <group>
      {trays.map((tray) => {
        const player = view.players.find((p) => p.id === tray.playerId);
        const seat = seats.find((s) => s.id === tray.playerId);
        if (!player || !seat) return null;
        return (
          <group
            key={tray.playerId}
            position={[tray.center[0], 0, tray.center[1]]}
            rotation={[0, tray.rotationY, 0]}
          >
            {MAT_INDUSTRIES.map((industry, i) => {
              const levels = player.matStack[industry] ?? [];
              if (levels.length === 0) return null;
              const x = (i - (MAT_INDUSTRIES.length - 1) / 2) * STACK_STEP;
              return (
                <Suspense key={industry} fallback={null}>
                  <TileStack
                    color={seat.color}
                    industry={industry}
                    level={levels[0]!}
                    count={levels.length}
                    x={x}
                  />
                </Suspense>
              );
            })}
          </group>
        );
      })}
    </group>
  );
}
