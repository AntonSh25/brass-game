import { useTexture } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { memo, useEffect, useRef } from 'react';
import { SRGBColorSpace } from 'three';
import type { MeshStandardMaterial } from 'three';
import type { LinkId, MerchantId, PlayerId, PlayerView, SlotId } from '@brass/engine';
import type { SeatInfo } from '@brass/server/src/protocol';
import { linkPos, merchantPos, slotPos } from '../layout/layout';
import { PLAYER_COLOR_HEX } from '../theme/colors';
import { LinkPiece, ResourceStack, TilePiece } from './pieces';

/**
 * Сторона квадратного поля в мировых единицах (плоскость XZ, центр (0,0,0)).
 * Task 4 (`layout.ts`) использует эту константу для перевода координат
 * тайлов доски в мировые координаты сцены.
 */
export const BOARD_SIZE = 10;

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

/**
 * Цель подсветки варианта хода (Task 6, `ActionPanel`/`hud/actions.ts`
 * `ActionTarget`) — наведение на вариант в панели действий поднимает эту
 * цель сюда через `App.tsx`, чтобы игрок видел, куда лёг бы жетон/связь,
 * ДО подтверждения хода. `slot` — светящаяся рамка над клеткой; `links` —
 * полупрозрачные плашки-призраки над связями (может быть 1 или 2 для
 * второй ж/д связи).
 */
export interface Highlight {
  slot?: SlotId;
  links?: LinkId[];
}

const HIGHLIGHT_PULSE_SPEED = 3;
const HIGHLIGHT_PULSE_BASE = 0.55;
const HIGHLIGHT_PULSE_AMPLITUDE = 0.35;

/**
 * Светящаяся рамка над клеткой-целью хода: тонкое кольцо чуть выше жетона,
 * пульсирующее эмиссией через `useFrame` (мутирует уже созданный материал
 * по ref — без аллокаций на каждый кадр, см. constraints.md/task-6-brief.md
 * "no per-frame allocations").
 */
export function HighlightSlot({ slot, color }: { slot: SlotId; color: string }): JSX.Element | null {
  const materialRef = useRef<MeshStandardMaterial>(null);
  useFrame(({ clock }) => {
    const mat = materialRef.current;
    if (!mat) return;
    mat.emissiveIntensity =
      HIGHLIGHT_PULSE_BASE +
      Math.sin(clock.elapsedTime * HIGHLIGHT_PULSE_SPEED) * HIGHLIGHT_PULSE_AMPLITUDE;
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
export function HighlightLink({ link, color }: { link: LinkId; color: string }): JSX.Element | null {
  const materialRef = useRef<MeshStandardMaterial>(null);
  useFrame(({ clock }) => {
    const mat = materialRef.current;
    if (!mat) return;
    mat.emissiveIntensity =
      HIGHLIGHT_PULSE_BASE +
      Math.sin(clock.elapsedTime * HIGHLIGHT_PULSE_SPEED) * HIGHLIGHT_PULSE_AMPLITUDE;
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
  /** Цель наведённого варианта хода из панели действий (Task 6) — см. `Highlight`. */
  highlight?: Highlight | null;
}

/** Стабильная пустая ссылка на случай отсутствующего `seats` — свежий `[]` на
 * каждый рендер сломал бы memo ниже (I4, final-fix-brief.md). */
const EMPTY_SEATS: SeatInfo[] = [];

/**
 * `React.memo` (I4): `Board` рендерится внутри R3F `Canvas` и пересобирает
 * геометрию/материалы жетонов на каждый вызов — оборачиваем, чтобы он не
 * перерисовывался на изменения, не касающиеся его собственных пропов (см.
 * `Table.tsx`/`App.tsx`: `view`/`seats`/`highlight` передаются как стабильные
 * ссылки, меняющиеся только когда реально меняются).
 */
export const Board = memo(function Board({ view, seats = EMPTY_SEATS, highlight }: BoardProps): JSX.Element {
  const texture = useTexture('/board.webp');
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
          {Object.entries(view.tiles).map(([slot, tile]) => (
            <TilePiece key={slot} slot={slot} tile={tile} color={colorFor(seats, tile.owner)} />
          ))}

          {Object.entries(view.links).map(([linkId, owner]) => (
            <LinkPiece key={linkId} link={linkId} color={colorFor(seats, owner)} era={view.era} />
          ))}

          {Object.entries(view.merchants).map(([merchantId, slots]) =>
            (slots ?? []).map((slot, index) => {
              if (!slot.beer) return null;
              const base = merchantPos(merchantId as MerchantId);
              const offset = (index - ((slots?.length ?? 1) - 1) / 2) * 0.12;
              return (
                <ResourceStack
                  key={`${merchantId}-${index}`}
                  kind="beer"
                  count={1}
                  at={[base[0] + offset, base[1] + 0.025, base[2]]}
                />
              );
            }),
          )}
        </>
      )}

      {view && highlight && (
        <>
          {highlight.slot && (
            <HighlightSlot slot={highlight.slot} color={colorFor(seats, view.me)} />
          )}
          {highlight.links?.map((link) => (
            <HighlightLink key={link} link={link} color={colorFor(seats, view.me)} />
          ))}
        </>
      )}
    </group>
  );
});
