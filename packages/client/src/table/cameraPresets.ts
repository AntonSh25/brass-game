/** Именованное положение камеры/цели `OrbitControls` для стола. */
export interface CameraPreset {
  readonly position: readonly [number, number, number];
  readonly target: readonly [number, number, number];
}

/** Стандартный вид стола (см. `camera` у `<Canvas>` в Table.tsx). */
export const DEFAULT_CAMERA_PRESET: CameraPreset = {
  position: [0, 9, 9],
  target: [0, 0, 0],
};

/**
 * Вид сверху (клавиша `T`). `z` чуть отличен от 0, а не строго вертикально
 * вниз, чтобы у `OrbitControls`/камеры не терялась ориентация (up-вектор)
 * в вырожденном случае взгляда точно вдоль оси Y.
 */
export const TOP_CAMERA_PRESET: CameraPreset = {
  position: [0, 14, 0.01],
  target: [0, 0, 0],
};
