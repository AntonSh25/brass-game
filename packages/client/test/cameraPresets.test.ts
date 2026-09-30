import { expect, test } from 'vitest';
import { DEFAULT_CAMERA_PRESET, TOP_CAMERA_PRESET } from '../src/table/cameraPresets';

test('DEFAULT_CAMERA_PRESET: стандартный вид смотрит на центр стола', () => {
  expect(DEFAULT_CAMERA_PRESET.position).toEqual([0, 9, 9]);
  expect(DEFAULT_CAMERA_PRESET.target).toEqual([0, 0, 0]);
});

test('TOP_CAMERA_PRESET: вид сверху почти вертикален и смотрит на центр стола', () => {
  const [x, y, z] = TOP_CAMERA_PRESET.position;
  expect(x).toBe(0);
  expect(y).toBeGreaterThan(0);
  // z чуть отличен от нуля, иначе камера/OrbitControls теряют
  // ориентацию (up-вектор) при взгляде точно вдоль оси Y.
  expect(z).toBeGreaterThan(0);
  expect(TOP_CAMERA_PRESET.target).toEqual([0, 0, 0]);
});

test('пресеты не мутируют друг друга (разные объекты)', () => {
  expect(DEFAULT_CAMERA_PRESET).not.toBe(TOP_CAMERA_PRESET);
});
