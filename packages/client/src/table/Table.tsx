import { OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import {
  Suspense,
  useEffect,
  useMemo,
  useRef,
  type ElementRef,
  type MutableRefObject,
  type ReactNode,
} from 'react';
import type { PlayerView } from '@brass/engine';
import type { ClientMsg, SeatInfo } from '@brass/server/src/protocol';
import type { PresenceStore } from '../net/presenceStore';
import { throttle } from '../net/throttle';
import { Board } from './Board';
import { isClickNotDrag, pickTarget } from './pick';
import type { BoardTargets } from '../turn/moveBuilder';
import { stepTowards } from './cameraMotion';
import { DEFAULT_CAMERA_PRESET, TOP_CAMERA_PRESET, type CameraPreset } from './cameraPresets';
import { Cursors } from './Cursors';
import { hoverTarget } from './hover';

/** Инстанс `OrbitControls` (`three-stdlib`), выведенный из самого компонента,
 * чтобы не заводить прямую зависимость на `three-stdlib`. */
type OrbitControlsHandle = ElementRef<typeof OrbitControls>;

const TABLE_SIZE = 30;
const TABLE_COLOR = '#3b2a1a';

/** Насколько далеко от центра стола можно увести цель `OrbitControls`. */
const PAN_LIMIT = TABLE_SIZE / 2 - 2;

/** Коэффициент шага интерполяции камеры/цели к пресету (0..1 за кадр). */
const CAMERA_ALPHA = 0.12;
/** Порог (в мировых единицах), при котором анимация камеры считается завершённой. */
const CAMERA_EPS = 0.01;

/** Не чаще 20 сообщений `presence` в секунду (см. task-7-brief.md, Step 1). */
const PRESENCE_THROTTLE_MS = 50;

function clampPan(value: number): number {
  return Math.min(PAN_LIMIT, Math.max(-PAN_LIMIT, value));
}

/** `true`, если клавиатурное событие пришло из поля ввода — такие события игнорируем. */
function isFromEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  if (target.isContentEditable) {
    return true;
  }
  return target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT';
}

/**
 * Ведёт камеру и цель `OrbitControls` к текущему пресету только во время
 * активной анимации (после нажатия `T`/`R`) — `useFrame` пуст (no-op), пока
 * `animatingRef.current === false`, поэтому не спорит с автоматическим
 * `controls.update()`, который drei вызывает на каждом кадре сам
 * (приоритет -1, см. `@react-three/drei/core/OrbitControls`). Шаг
 * интерполяции и условие остановки — чистая функция `stepTowards`
 * (`cameraMotion.ts`), протестированная отдельно.
 */
function CameraRig({
  controlsRef,
  presetRef,
  animatingRef,
}: {
  controlsRef: MutableRefObject<OrbitControlsHandle | null>;
  presetRef: MutableRefObject<CameraPreset>;
  animatingRef: MutableRefObject<boolean>;
}): null {
  const camera = useThree((state) => state.camera);

  useFrame(() => {
    if (!animatingRef.current) {
      return;
    }

    const preset = presetRef.current;

    const posStep = stepTowards(
      [camera.position.x, camera.position.y, camera.position.z],
      preset.position,
      CAMERA_ALPHA,
      CAMERA_EPS,
    );
    camera.position.set(posStep.next[0], posStep.next[1], posStep.next[2]);

    const controls = controlsRef.current;
    let targetDone = true;
    if (controls) {
      const targetStep = stepTowards(
        [controls.target.x, controls.target.y, controls.target.z],
        preset.target,
        CAMERA_ALPHA,
        CAMERA_EPS,
      );
      controls.target.set(targetStep.next[0], targetStep.next[1], targetStep.next[2]);
      targetDone = targetStep.done;
    }

    if (posStep.done && targetDone) {
      animatingRef.current = false;
    }
  });

  return null;
}

export interface TableProps {
  /** Фишки/маркеры и прочие 3D-дополнения поверх стола (следующие задачи). */
  children?: ReactNode;
  /** HTML HUD — рендерится вне `Canvas`, абсолютно поверх сцены. */
  hud?: ReactNode;
  /** Состояние партии — передаётся в `Board`, чтобы отрисовать жетоны/связи/торговцев. */
  view?: PlayerView;
  /** Цвета/имена игроков за столом — для раскраски фишек по владельцу. */
  seats?: SeatInfo[];
  /** Цели хода (ход кликом) — подсветка на `Board` и кандидаты для клика. */
  targets?: BoardTargets | null;
  /** Клик (не перетаскивание камеры) по одной из `targets` — id слота или связи. */
  onPick?: (id: string) => void;
  /** Клик (не перетаскивание) по столу мимо всех `targets`. */
  onMiss?: () => void;
  /** 3D-дополнения хода, рендерятся внутри `Canvas` (например, `MovePopup` у цели). */
  popup?: ReactNode;
  /** Присутствие игроков (Task 7): курсор/наведение каждого — отдельное хранилище (I4, presenceStore.ts). */
  presence?: PresenceStore;
  /** `id` текущего игрока — свой курсор не рисуем (`Cursors`). */
  me?: string;
  /** Отправка сообщений на сервер — используется, чтобы слать `presence` при движении курсора по столу. */
  send?: (msg: ClientMsg) => void;
}

/**
 * 3D-сцена стола: тёмный дуб столешницы, латунная рамка с игровым полем
 * (`Board`), тёплый верхний свет с тенями. `OrbitControls` ограничены по
 * дистанции и углу наклона; цель панорамирования зажата в пределах стола.
 * Клавиша `T` — вид сверху, `R` — вернуть стандартный вид (см.
 * `src/table/cameraPresets.ts`); анимация запускается один раз на
 * нажатие и сама останавливается (`cameraMotion.ts`).
 *
 * Присутствие (Task 7): невидимая плоскость 30×30 на y=0 поверх стола ловит
 * `onPointerMove`/`onPointerLeave` (без `stopPropagation` и без захвата
 * указателя — чтобы не мешать `OrbitControls`, которые слушают те же
 * нативные DOM-события на канвасе напрямую) и шлёт `{t:'presence', pointer,
 * hover}` через троттлинг `throttle()` (не чаще раза в `PRESENCE_THROTTLE_MS`
 * мс, с гарантированным финальным вызовом — последняя позиция всегда
 * доходит). `hover` вычисляет чистая `hoverTarget()`. Курсоры/наведение
 * соперников рисует `Cursors`.
 */
export function Table({
  children,
  hud,
  view,
  seats,
  targets,
  onPick,
  onMiss,
  popup,
  presence,
  me,
  send,
}: TableProps): JSX.Element {
  const controlsRef = useRef<OrbitControlsHandle>(null);
  const presetRef = useRef<CameraPreset>(DEFAULT_CAMERA_PRESET);
  const animatingRef = useRef(false);

  const sendRef = useRef(send);
  sendRef.current = send;

  const sendPresence = useMemo(
    () =>
      throttle((pointer: [number, number, number] | null, hover: string | null) => {
        const msg: ClientMsg = { t: 'presence', pointer, hover };
        sendRef.current?.(msg);
      }, PRESENCE_THROTTLE_MS),
    [],
  );

  function handlePointerMove(event: ThreeEvent<PointerEvent>): void {
    const point: [number, number, number] = [event.point.x, 0, event.point.z];
    sendPresence(point, hoverTarget(point));
  }

  function handlePointerLeave(): void {
    sendPresence(null, null);
  }

  // Ход кликом: экранная точка нажатия — чтобы отличить клик от поворота камеры.
  const downRef = useRef<{ x: number; y: number } | null>(null);

  function handlePointerDown(event: ThreeEvent<PointerEvent>): void {
    downRef.current = { x: event.nativeEvent.clientX, y: event.nativeEvent.clientY };
  }

  function handleClick(event: ThreeEvent<MouseEvent>): void {
    const down = downRef.current;
    downRef.current = null;
    if (!onPick || !targets || !down) return;
    if (!isClickNotDrag(down, { x: event.nativeEvent.clientX, y: event.nativeEvent.clientY })) return;
    const id = pickTarget([event.point.x, 0, event.point.z], targets);
    if (id) onPick(id);
    else onMiss?.();
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      if (isFromEditableTarget(event.target) || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      if (event.key === 't' || event.key === 'T') {
        presetRef.current = TOP_CAMERA_PRESET;
        animatingRef.current = true;
      } else if (event.key === 'r' || event.key === 'R') {
        presetRef.current = DEFAULT_CAMERA_PRESET;
        animatingRef.current = true;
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
    <div style={{ position: 'relative', width: '100vw', height: '100vh', overflow: 'clip' }}>
      <Canvas shadows camera={{ position: DEFAULT_CAMERA_PRESET.position, fov: 45 }}>
        <ambientLight intensity={0.8} />
        <hemisphereLight args={['#fff3d6', '#3a2a18', 0.8]} />
        <spotLight
          position={[0, 12, 4]}
          angle={0.6}
          penumbra={0.5}
          intensity={60}
          decay={1.5}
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
          <Board view={view} seats={seats} targets={targets} />
        </Suspense>

        {presence && seats && <Cursors presence={presence} seats={seats} me={me} />}

        {/* Невидимая плоскость-ловец указателя для presence (Task 7) — см. doc-комментарий
            над `Table`. Не вызывает stopPropagation/setPointerCapture, поэтому не мешает
            OrbitControls (у которых свои нативные обработчики на канвасе). */}
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          onPointerDown={handlePointerDown}
          onClick={handleClick}
        >
          <planeGeometry args={[TABLE_SIZE, TABLE_SIZE]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>

        <OrbitControls
          ref={controlsRef}
          target={DEFAULT_CAMERA_PRESET.target}
          minPolarAngle={0}
          maxPolarAngle={1.2}
          minDistance={5}
          maxDistance={16}
          onChange={handleControlsChange}
        />
        <CameraRig controlsRef={controlsRef} presetRef={presetRef} animatingRef={animatingRef} />

        {popup}
        {children}
      </Canvas>

      {hud && <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>{hud}</div>}
    </div>
  );
}
