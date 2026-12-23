import * as THREE from "three";

export type V3 = [number, number, number];
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const ss = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** 0 → 1 → 0 with soft shoulders: up over [a,b], down over [c,d]. */
export const bump = (a: number, b: number, c: number, d: number, v: number) => ss(a, b, v) * (1 - ss(c, d, v));
export const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
export const mix3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const vec = (a: V3) => new THREE.Vector3(a[0], a[1], a[2]);

export type Ease = "io" | "in" | "out" | "snap" | "lin";
export const EASE: Record<Ease, (t: number) => number> = {
  lin: (t) => t,
  io: (t) => t * t * (3 - 2 * t),
  in: (t) => t * t * t,
  out: (t) => 1 - Math.pow(1 - t, 3),
  snap: (t) => 1 - Math.pow(1 - t, 5),
};
