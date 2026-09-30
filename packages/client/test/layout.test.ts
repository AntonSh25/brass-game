import { LINKS, MERCHANTS, SLOTS } from '@brass/engine';
import { describe, expect, test } from 'vitest';
import { boardLayout, linkPos, linkWorldRotationY, slotPos, uvToWorld } from '../src/layout/layout';

const MIN_UV = 0.03;
const MAX_UV = 0.97;

describe('board-layout.json: покрытие', () => {
  test('координаты заданы для каждого SlotId из SLOTS', () => {
    for (const slotId of Object.keys(SLOTS)) {
      expect(boardLayout.slots[slotId], `нет координат слота ${slotId}`).toBeDefined();
    }
  });

  test('координаты заданы для каждого LinkId из LINKS', () => {
    for (const link of LINKS) {
      expect(boardLayout.links[link.id], `нет координат связи ${link.id}`).toBeDefined();
    }
  });

  test('координаты заданы для каждого торговца из MERCHANTS', () => {
    for (const merchant of MERCHANTS) {
      expect(boardLayout.merchants[merchant.id], `нет координат торговца ${merchant.id}`).toBeDefined();
    }
  });

  test('все u,v слотов в допустимом диапазоне [0.03, 0.97]', () => {
    for (const [id, [u, v]] of Object.entries(boardLayout.slots)) {
      expect(u, `slots.${id}.u`).toBeGreaterThanOrEqual(MIN_UV);
      expect(u, `slots.${id}.u`).toBeLessThanOrEqual(MAX_UV);
      expect(v, `slots.${id}.v`).toBeGreaterThanOrEqual(MIN_UV);
      expect(v, `slots.${id}.v`).toBeLessThanOrEqual(MAX_UV);
    }
  });

  test('все u,v связей в допустимом диапазоне [0.03, 0.97]', () => {
    for (const [id, [u, v]] of Object.entries(boardLayout.links)) {
      expect(u, `links.${id}.u`).toBeGreaterThanOrEqual(MIN_UV);
      expect(u, `links.${id}.u`).toBeLessThanOrEqual(MAX_UV);
      expect(v, `links.${id}.v`).toBeGreaterThanOrEqual(MIN_UV);
      expect(v, `links.${id}.v`).toBeLessThanOrEqual(MAX_UV);
    }
  });

  test('все u,v торговцев в допустимом диапазоне [0.03, 0.97]', () => {
    for (const [id, [u, v]] of Object.entries(boardLayout.merchants)) {
      expect(u, `merchants.${id}.u`).toBeGreaterThanOrEqual(MIN_UV);
      expect(u, `merchants.${id}.u`).toBeLessThanOrEqual(MAX_UV);
      expect(v, `merchants.${id}.v`).toBeGreaterThanOrEqual(MIN_UV);
      expect(v, `merchants.${id}.v`).toBeLessThanOrEqual(MAX_UV);
    }
  });
});

describe('uvToWorld', () => {
  test('верхний левый угол картинки (0,0) -> дальний левый угол доски', () => {
    expect(uvToWorld(0, 0)).toEqual([-5, 0.02, -5]);
  });

  test('нижний правый угол картинки (1,1) -> ближний правый угол доски', () => {
    expect(uvToWorld(1, 1)).toEqual([5, 0.02, 5]);
  });

  test('центр картинки (0.5,0.5) -> центр доски', () => {
    expect(uvToWorld(0.5, 0.5)).toEqual([0, 0.02, 0]);
  });
});

describe('linkWorldRotationY', () => {
  test('картиночный угол 0 (вправо, +u/+x) даёт мировой поворот 0', () => {
    expect(linkWorldRotationY(0)).toBeCloseTo(0, 10);
  });

  test('является отрицанием исходного угла (v->z без зеркалирования)', () => {
    expect(linkWorldRotationY(1.2)).toBeCloseTo(-1.2, 10);
    expect(linkWorldRotationY(-0.7)).toBeCloseTo(0.7, 10);
  });
});

describe('slotPos / linkPos', () => {
  test('slotPos возвращает мировые координаты, согласованные с board-layout.json', () => {
    const [u, v] = boardLayout.slots['birmingham-0']!;
    expect(slotPos('birmingham-0')).toEqual(uvToWorld(u, v));
  });

  test('slotPos бросает исключение для неизвестного слота', () => {
    expect(() => slotPos('no-such-slot')).toThrow();
  });

  test('linkPos возвращает позицию и мировой поворот (angle = -angle картинки)', () => {
    const [u, v, angle] = boardLayout.links['belper--derby']!;
    const result = linkPos('belper--derby');
    expect(result.pos).toEqual(uvToWorld(u, v));
    expect(result.angle).toBeCloseTo(-angle, 10);
  });
});
