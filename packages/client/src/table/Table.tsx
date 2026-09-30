import { OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  Suspense,
  useEffect,
  useRef,
  type ElementRef,
  type MutableRefObject,
  type ReactNode,
} from 'react';
import { Vector3 } from 'three';
import { Board } from './Board';
import { DEFAULT_CAMERA_PRESET, TOP_CAMERA_PRESET, type CameraPreset } from './cameraPresets';

/** Инстанс `OrbitControls` (`three-stdlib`), выведенный из самого компонента,
 * чтобы не заводить прямую зависимость на `three-stdlib`. */
type OrbitControlsHandle = ElementRef<typeof OrbitControls>;

const TABLE_SIZE = 30;
const TABLE_COLOR = '#3b2a1a';

/** Насколько далеко от центра стола можно увести цель `OrbitControls`. */
const PAN_LIMIT = TABLE_SIZE / 2 - 2;

/** Скорость сглаживания при переходе между пресетами камеры (0..1 за кадр). */
const CAMERA_LERP = 0.08;

function clampPan(value: number): number {
  return Math.min(PAN_LIMIT, Math.max(-PAN_LIMIT, value));
}

/**
 * Плавно ведёт камеру и цель `OrbitControls` к текущему пресету
 * (см. клавиши `T`/`R` в `Table`), не конфликтуя с ручным управлением:
 * между переключениями пресет не меняется, и `OrbitControls` продолжает
 * получать пользовательский ввод как обычно.
 */
function CameraRig({
  controlsRef,
  presetRef,
}: {
  controlsRef: MutableRefObject<OrbitControlsHandle | null>;
  presetRef: MutableRefObject<CameraPreset>;
}): null {
  const camera = useThree((state) => state.camera);
  const scratchPos = useRef(new Vector3()).current;
  const scratchTarget = useRef(new Vector3()).current;

  useFrame(() => {
    const preset = presetRef.current;
    scratchPos.set(preset.position[0], preset.position[1], preset.position[2]);
    camera.position.lerp(scratchPos, CAMERA_LERP);

    const controls = controlsRef.current;
    if (controls) {
      scratchTarget.set(preset.target[0], preset.target[1], preset.target[2]);
      controls.target.lerp(scratchTarget, CAMERA_LERP);
      controls.update();
    }
  });

  return null;
}

export interface TableProps {
  /** Фишки/маркеры и прочие 3D-дополнения поверх стола (следующие задачи). */
  children?: ReactNode;
}

/**
 * 3D-сцена стола: тёмный дуб столешницы, латунная рамка с игровым полем
 * (`Board`), тёплый верхний свет с тенями. `OrbitControls` ограничены по
 * дистанции и углу наклона; цель панорамирования зажата в пределах стола.
 * Клавиша `T` — вид сверху, `R` — вернуть стандартный вид (см.
 * `src/table/cameraPresets.ts`).
 */
export function Table({ children }: TableProps): JSX.Element {
  const controlsRef = useRef<OrbitControlsHandle>(null);
  const presetRef = useRef<CameraPreset>(DEFAULT_CAMERA_PRESET);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      if (event.key === 't' || event.key === 'T') {
        presetRef.current = TOP_CAMERA_PRESET;
      } else if (event.key === 'r' || event.key === 'R') {
        presetRef.current = DEFAULT_CAMERA_PRESET;
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  function handleControlsChange(): void {
    const controls = controlsRef.current;
    if (!controls) {
      return;
    }
    controls.target.x = clampPan(controls.target.x);
    controls.target.z = clampPan(controls.target.z);
  }

  return (
    <div style={{ position: 'relative', width: '100vw', height: '100vh' }}>
      <Canvas shadows camera={{ position: DEFAULT_CAMERA_PRESET.position, fov: 45 }}>
        <ambientLight intensity={0.25} />
        <hemisphereLight args={['#fff3d6', '#241a10', 0.3]} />
        <spotLight
          position={[0, 12, 4]}
          angle={0.6}
          penumbra={0.5}
          intensity={1.4}
          color="#ffd9a0"
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
        />

        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[TABLE_SIZE, TABLE_SIZE]} />
          <meshStandardMaterial color={TABLE_COLOR} roughness={0.8} />
        </mesh>

        <Suspense fallback={null}>
          <Board />
        </Suspense>

        <OrbitControls
          ref={controlsRef}
          target={DEFAULT_CAMERA_PRESET.target}
          minPolarAngle={0.2}
          maxPolarAngle={1.2}
          minDistance={5}
          maxDistance={16}
          onChange={handleControlsChange}
        />
        <CameraRig controlsRef={controlsRef} presetRef={presetRef} />

        {children}
      </Canvas>
    </div>
  );
}
