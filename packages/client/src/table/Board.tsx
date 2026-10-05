import { BOARD_SIZE } from '../layout/boardSize';
import { useTexture } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { Suspense, memo, useEffect, useRef } from 'react';
import { SRGBColorSpace } from 'three';
import type { MeshStandardMaterial } from 'three';
import type { LinkId, MerchantId, PlayerId, PlayerView, SlotId } from '@brass/engine';
import type { PlayerColor, SeatInfo } from '@brass/server/src/protocol';
import { linkPos, slotPos } from '../layout/layout';
import { PLAYER_COLOR_HEX } from '../theme/colors';
import { LinkPiece, MarketCubes, MerchantPiece, TilePiece } from './pieces';
import { TrackMarkers } from './TrackMarkers';
import { CardPiles, TileTrays, TurnOrder } from './TableComponents';
import { appearedLater } from '../anim/ease';
import type { BoardTargets } from '../turn/moveBuilder';

export { BOARD_SIZE };

const FRAME_SIZE = BOARD_SIZE * 1.04;
const FRAME_COLOR = '#b08d57';
const BOARD_Y = 0.02;
const FRAME_Y = 0.01;

/**
 * Игровое поле: текстурированная плоскость 10×10 с тонкой латунной
 * рамкой-подложкой под ней. Лежит в плоскости XZ лицом вверх (+Y).
 *
 * Ориентация текстуры: `PlaneGeometry` по умолчанию лежит в плоскости XY,
 * UV (0,0) — нижний левый угол локальных координат (x=-size/2, y=-size/2),
 * UV (1,1) — верхний правый (x=+size/2, y=+size/2). После поворота на
 * -π/2 вокруг X точка (x, y, 0) переходит в мировую (x, 0, -y). Загрузчик
 * текстур three.js по умолчанию использует `flipY = true`, поэтому верх
 * исходного изображения (строка 0 файла) отображается на локальный "верх"
 * плоскости (y=+size/2) без дополнительных преобразований — то есть в
 * мировых координатах на z = -size/2 (дальний от камеры край). Левый край
 * изображения (u=0) — на x = -size/2. Таким образом при повороте
 * `[-Math.PI / 2, 0, 0]` карта ложится без зеркалирования: верх изображения
 * — на дальней стороне стола (z=-5), низ — на ближней (z=+5, к камере по
 * умолчанию [0, 9, 9]).
 */
/** Цвет владельца по его PlayerId (через посадочные места); неизвестный игрок — нейтральный серый (не должно происходить при валидном `view`/`seats`). */
const FALLBACK_COLOR = '#8a8378';

function colorFor(seats: SeatInfo[], playerId: PlayerId): string {
  const seat = seats.find((s) => s.id === playerId);
  return seat ? PLAYER_COLOR_HEX[seat.color] : FALLBACK_COLOR;
}

/** Набор арта владельца; неизвестный игрок (не должно происходить) — золотой набор. */
function artColorFor(seats: SeatInfo[], playerId: PlayerId): PlayerColor {
  return seats.find((s) => s.id === playerId)?.color ?? 'yellow';
}

const HIGHLIGHT_PULSE_SPEED = 3;
const HIGHLIGHT_PULSE_BASE = 0.55;
const HIGHLIGHT_PULSE_AMPLITUDE = 0.35;
/** Выбранная цель (уже кликнутая) светится ярче доступных. */
const SELECTED_BOOST = 0.9;
const TARGET_DIM = 0.6;

function pulse(elapsed: number, selected: boolean): number {
  const base =
    HIGHLIGHT_PULSE_BASE + Math.sin(elapsed * HIGHLIGHT_PULSE_SPEED) * HIGHLIGHT_PULSE_AMPLITUDE;
  return selected ? base + SELECTED_BOOST : base * TARGET_DIM;
}

/**
 * Светящаяся рамка над клеткой-целью хода: тонкое кольцо чуть выше жетона,
 * пульсирующее эмиссией через `useFrame` (мутирует уже созданный материал
 * по ref — без аллокаций на каждый кадр, см. constraints.md/task-6-brief.md
 * "no per-frame allocations").
 */
export function HighlightSlot({
  slot,
  color,
  selected = false,
}: {
  slot: SlotId;
  color: string;
  selected?: boolean;
}): JSX.Element | null {
  const materialRef = useRef<MeshStandardMaterial>(null);
  useFrame(({ clock }) => {
    const mat = materialRef.current;
    if (!mat) return;
    mat.emissiveIntensity = pulse(clock.elapsedTime, selected);
  });

  let pos: [number, number, number];
  try {
    pos = slotPos(slot);
  } catch {
    return null;
  }

  return (
    <mesh position={[pos[0], pos[1] + 0.09, pos[2]]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[0.24, 0.3, 32]} />
      <meshStandardMaterial
        ref={materialRef}
        color={color}
        emissive={color}
        emissiveIntensity={HIGHLIGHT_PULSE_BASE}
        transparent
        opacity={0.95}
        side={2}
      />
    </mesh>
  );
}

/** Полупрозрачная плашка-призрак над связью-целью хода — тот же пульс эмиссии, что и HighlightSlot. */
export function HighlightLink({
  link,
  color,
  selected = false,
}: {
  link: LinkId;
  color: string;
  selected?: boolean;
}): JSX.Element | null {
  const materialRef = useRef<MeshStandardMaterial>(null);
  useFrame(({ clock }) => {
    const mat = materialRef.current;
    if (!mat) return;
    mat.emissiveIntensity = pulse(clock.elapsedTime, selected);
  });

  let pos: [number, number, number];
  let angle: number;
  try {
    ({ pos, angle } = linkPos(link));
  } catch {
    return null;
  }

  return (
    <group position={pos} rotation={[0, angle, 0]}>
      <mesh position={[0, 0.09, 0]}>
        <boxGeometry args={[0.62, 0.03, 0.22]} />
        <meshStandardMaterial
          ref={materialRef}
          color={color}
          emissive={color}
          emissiveIntensity={HIGHLIGHT_PULSE_BASE}
          transparent
          opacity={0.65}
        />
      </mesh>
    </group>
  );
}

export interface BoardProps {
  /** Состояние партии (со стороны текущего игрока) — жетоны, связи, торговцы. Без него доска рисуется пустой (лобби/калибратор). */
  view?: PlayerView;
  /** Цвета/имена игроков за столом — нужны, чтобы раскрасить жетоны/связи владельцем. */
  seats?: SeatInfo[];
  /** Цели хода (ход кликом): доступные — приглушённым пульсом, выбранные — ярко. */
  targets?: BoardTargets | null;
}

/** Стабильная пустая ссылка на случай отсутствующего `seats` — свежий `[]` на
 * каждый рендер сломал бы memo ниже (I4, final-fix-brief.md). */
const EMPTY_SEATS: SeatInfo[] = [];

/**
 * `React.memo` (I4): `Board` рендерится внутри R3F `Canvas` и пересобирает
 * геометрию/материалы жетонов на каждый вызов — оборачиваем, чтобы он не
 * перерисовывался на изменения, не касающиеся его собственных пропов (см.
 * `Table.tsx`/`App.tsx`: `view`/`seats`/`targets` передаются как стабильные
 * ссылки, меняющиеся только когда реально меняются).
 */
export const Board = memo(function Board({
  view,
  seats = EMPTY_SEATS,
  targets,
}: BoardProps): JSX.Element {
  const texture = useTexture('/board.webp');
  // Жетоны/связи первого отрисованного view появляются без анимации (вход,
  // переподключение); анимируются только построенные после.
  const initialIds = useRef<ReadonlySet<string> | null>(null);
  if (view && initialIds.current === null) {
    initialIds.current = new Set([...Object.keys(view.tiles), ...Object.keys(view.links)]);
  }
  const gl = useThree((state) => state.gl);

  useEffect(() => {
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = gl.capabilities.getMaxAnisotropy();
    texture.needsUpdate = true;
  }, [texture, gl]);

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, FRAME_Y, 0]} receiveShadow>
        <planeGeometry args={[FRAME_SIZE, FRAME_SIZE]} />
        <meshStandardMaterial color={FRAME_COLOR} roughness={0.5} metalness={0.3} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, BOARD_Y, 0]} receiveShadow>
        <planeGeometry args={[BOARD_SIZE, BOARD_SIZE]} />
        {/* Поле частично «светится» собственной текстурой, чтобы карта читалась
            независимо от лампы; лампа добавляет тёплый блик и тени фишек. */}
        <meshStandardMaterial
          map={texture}
          emissiveMap={texture}
          emissive="#ffffff"
          emissiveIntensity={0.55}
          roughness={0.9}
        />
      </mesh>

      {view && (
        <>
          {/* Своя граница Suspense у каждой фишки: текстуры арта грузятся
              параллельно и не прячут всё поле, пока не загрузится последняя. */}
          {Object.entries(view.tiles).map(([slot, tile]) => (
            <Suspense key={slot} fallback={null}>
              <TilePiece
                slot={slot}
                tile={tile}
                color={colorFor(seats, tile.owner)}
                playerColor={artColorFor(seats, tile.owner)}
                animate={appearedLater(initialIds.current, slot)}
              />
            </Suspense>
          ))}

          {Object.entries(view.links).map(([linkId, owner]) => (
            <Suspense key={linkId} fallback={null}>
              <LinkPiece
                link={linkId}
                color={colorFor(seats, owner)}
                playerColor={artColorFor(seats, owner)}
                animate={appearedLater(initialIds.current, linkId)}
                era={view.era}
              />
            </Suspense>
          ))}

          <TrackMarkers view={view} seats={seats} />
          <TurnOrder view={view} seats={seats} />
          <CardPiles view={view} />
          <TileTrays view={view} seats={seats} />
          <MarketCubes kind="coal" count={view.coalMarket} />
          <MarketCubes kind="iron" count={view.ironMarket} />

          {Object.entries(view.merchants).map(([merchantId, slots]) =>
            (slots ?? []).map((slot, index) => (
              <Suspense key={`${merchantId}-${index}`} fallback={null}>
                <MerchantPiece
                  merchant={merchantId as MerchantId}
                  index={index}
                  count={slots?.length ?? 1}
                  accepts={slot.tile.accepts}
                  beer={slot.beer}
                />
              </Suspense>
            )),
          )}
        </>
      )}

      {view && targets && (
        <>
          {targets.slots
            .filter((slot) => !targets.selectedSlots.includes(slot))
            .map((slot) => (
              <HighlightSlot key={slot} slot={slot} color={colorFor(seats, view.me)} />
            ))}
          {targets.selectedSlots.map((slot) => (
            <HighlightSlot
              key={`sel-${slot}`}
              slot={slot}
              color={colorFor(seats, view.me)}
              selected
            />
          ))}
          {targets.links
            .filter((link) => !targets.selectedLinks.includes(link))
            .map((link) => (
              <HighlightLink key={link} link={link} color={colorFor(seats, view.me)} />
            ))}
          {targets.selectedLinks.map((link) => (
            <HighlightLink
              key={`sel-${link}`}
              link={link}
              color={colorFor(seats, view.me)}
              selected
            />
          ))}
        </>
      )}
    </group>
  );
});
