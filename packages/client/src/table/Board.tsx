import { useTexture } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { SRGBColorSpace } from 'three';
import type { MerchantId, PlayerId, PlayerView } from '@brass/engine';
import type { SeatInfo } from '@brass/server/src/protocol';
import { merchantPos } from '../layout/layout';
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

export interface BoardProps {
  /** Состояние партии (со стороны текущего игрока) — жетоны, связи, торговцы. Без него доска рисуется пустой (лобби/калибратор). */
  view?: PlayerView;
  /** Цвета/имена игроков за столом — нужны, чтобы раскрасить жетоны/связи владельцем. */
  seats?: SeatInfo[];
}

export function Board({ view, seats = [] }: BoardProps): JSX.Element {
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
        <meshStandardMaterial map={texture} roughness={0.9} />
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
    </group>
  );
}
