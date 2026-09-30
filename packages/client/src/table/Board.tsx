import { useTexture } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { SRGBColorSpace } from 'three';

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
export function Board(): JSX.Element {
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
    </group>
  );
}
