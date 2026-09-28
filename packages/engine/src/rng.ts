import type { RngState } from './types';
export function nextRandom(rng: RngState): [number, RngState] {
  const seed = (rng.seed + 0x6d2b79f5) | 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, { seed }];
}
export function shuffle<T>(arr: readonly T[], rng: RngState): [T[], RngState] {
  const out = [...arr]; let r = rng;
  for (let i = out.length - 1; i > 0; i--) {
    let x: number; [x, r] = nextRandom(r);
    const j = Math.floor(x * (i + 1)); [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return [out, r];
}
