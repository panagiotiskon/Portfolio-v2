// What the cast holds and stands on: gloves, bare hands, trainers and sabres.
// Drawn big and in hard shades, because on screen a hand is about thirty pixels.
import * as THREE from "three";
import { mat } from "./ps1";
import { Mesher, type V3 } from "./mesh";

/** Dark, middle and light. The dark one draws the gaps between fingers. */
type Shades = readonly [string, string, string];
export type HandLook = { ink: Shades; /** Cuff band, or sleeve hem on a bare hand. */ edge: string; glove: boolean };
export type ShoeLook = { side: string; light: string; tongue: string; stripe: string; toe: string; sole: string; tread: string; k: number };

const grow = (m: Mesher, k: number) => m.place(new THREE.Matrix4().makeScale(k, k, k)).build();

// ---------------------------------------------------------------- hands
/** Six-sided cut across a hand at height y: half-width of the faces, of the edges, then front, middle and back depth. */
const slab = (y: number, a: number, b: number, zf: number, zm: number, zb: number): V3[] => [[-a, y, zf], [a, y, zf], [b, y, zm], [a, y, zb], [-a, y, zb], [-b, y, zm]];
const square = (x: number, y: number, z: number, w: number, t: number): V3[] => [[x - w, y, z + t], [x + w, y, z + t], [x + w, y, z - t], [x - w, y, z - t]];

/**
 * A fist closed around the grip, in the sabre's frame: blade along +y, knuckles under the bow (+x),
 * thumb along the back of the grip (-x), back of the hand outwards (+z).
 */
export function fist([lo, mid, hi]: Shades, k: number, fingers: number) {
  const m = new Mesher().loft(
    [slab(-0.062, 0.028, 0.036, 0.046, 0.02, -0.012), slab(-0.042, 0.036, 0.046, 0.062, 0.022, -0.016), slab(0.03, 0.038, 0.05, 0.06, 0.022, -0.016), slab(0.054, 0.03, 0.042, 0.046, 0.02, -0.012)],
    (side, r) => (side === 0 ? (r ? hi : mid) : side === 5 ? mid : lo), mid, hi,
  );
  m.box(0.052, -0.003, 0.012, 0.032, 0.1, 0.07, lo);
  const step = 0.108 / fingers;
  for (let i = 0; i < fingers; i++) {
    const y = -0.057 + step * (i + 0.5), h = step * 0.8;
    m.box(0.056, y, 0.014, 0.036, h, 0.08, lo, hi, 0.86).box(0.022, y, -0.036, 0.07, h, 0.032, lo, mid, 0.86).box(0.036, y, 0.06, 0.034, h * 0.86, 0.022, lo, hi, 0.76);
  }
  m.loft([square(-0.05, -0.04, 0.02, 0.016, 0.024), square(-0.066, 0.01, 0.022, 0.018, 0.024), square(-0.05, 0.058, 0.014, 0.014, 0.019)], (s, r) => (s === 1 ? lo : r ? hi : mid), mid, hi);
  return grow(m, k);
}

/** An open hand at the end of a forearm lying along +y: thumb towards -x, palm towards -z. */
export function openHand([lo, mid, hi]: Shades, k: number, fingers: number) {
  const m = new Mesher().loft(
    [slab(-0.034, 0.02, 0.028, 0.02, 0, -0.018), slab(0.004, 0.032, 0.042, 0.024, 0, -0.022), slab(0.056, 0.036, 0.046, 0.019, 0, -0.019)],
    (s, r) => (s === 0 || s === 5 ? (r === 2 ? hi : mid) : s === 1 ? mid : lo), lo, mid,
  );
  const step = 0.09 / fingers, long = fingers > 3 ? [0.06, 0.07, 0.063, 0.046] : [0.058, 0.066, 0.052];
  for (let i = 0; i < fingers; i++) {
    const x = -0.045 + step * (i + 0.5), l = long[i], w = step * 0.44;
    const bend = 0.7 + i * 0.16;
    m.loft([square(x, 0.05, 0, w, 0.015), square(x * 1.08, 0.054 + l * 0.52, -0.008 * bend, w, 0.014), square(x * 1.1, 0.054 + l, -0.032 * bend, w * 0.84, 0.011)], (s, r) => (s === 0 ? (r ? hi : mid) : s === 2 ? mid : lo), mid, hi);
  }
  m.loft([square(-0.034, -0.012, -0.004, 0.014, 0.017), square(-0.062, 0.026, -0.008, 0.015, 0.016), square(-0.066, 0.064, -0.018, 0.011, 0.012)], (s, r) => (s === 1 ? lo : r ? hi : mid), mid, hi);
  return grow(m, k);
}

export function cuff({ ink: [lo, mid, hi], edge, glove }: HandLook, k: number) {
  return grow(new Mesher().lathe(
    glove
      ? [[0.045, -0.166, lo], [0.077, -0.156, edge], [0.072, -0.122, edge], [0.071, -0.121, lo], [0.056, -0.066, hi], [0.042, -0.02, mid], [0, 0, mid]]
      : [[0.04, -0.128, edge], [0.066, -0.122, edge], [0.064, -0.088, edge], [0.038, -0.082, lo], [0.031, -0.045, mid], [0.028, -0.02, mid]],
    7,
  ), k);
}

// ---------------------------------------------------------------- trainers
/** Six-sided cut across a shoe at x: height and half-width at the sole, the shoulder and the top. */
const cut = (x: number, y0: number, w0: number, y1: number, w1: number, y2: number, w2: number): V3[] => [[x, y2, -w2], [x, y2, w2], [x, y1, w1], [x, y0, w0], [x, y0, -w0], [x, y1, -w1]];

/** A fencing shoe: low, long, rounded at the toe, standing on y 0.005. The ankle joint is at x 0. */
export function trainer(o: ShoeLook) {
  const ball = cut(0.15, 0.034, 0.06, 0.062, 0.056, 0.084, 0.034);
  const m = new Mesher();
  m.loft(
    [cut(-0.09, 0.034, 0.036, 0.084, 0.036, 0.128, 0.026), cut(-0.05, 0.034, 0.052, 0.088, 0.054, 0.136, 0.044), cut(0.04, 0.034, 0.052, 0.086, 0.056, 0.132, 0.044), cut(0.095, 0.034, 0.055, 0.074, 0.055, 0.106, 0.038), ball],
    (s, r) => (s === 0 ? (r > 1 ? o.tongue : o.light) : s === 1 || s === 5 ? o.light : o.side), o.side, o.side,
  );
  m.loft([ball, cut(0.198, 0.036, 0.05, 0.056, 0.044, 0.07, 0.026), cut(0.222, 0.038, 0.03, 0.05, 0.026, 0.056, 0.014)], () => o.toe, o.toe, o.toe);
  m.loft(
    [cut(-0.1, 0.012, 0.03, 0.022, 0.038, 0.042, 0.036), cut(-0.06, 0.005, 0.052, 0.018, 0.062, 0.04, 0.06), cut(0.04, 0.005, 0.048, 0.018, 0.058, 0.038, 0.058), cut(0.14, 0.005, 0.058, 0.018, 0.068, 0.038, 0.066), cut(0.205, 0.008, 0.044, 0.022, 0.054, 0.044, 0.05), cut(0.236, 0.02, 0.022, 0.03, 0.03, 0.05, 0.026)],
    (s) => (s === 2 || s === 3 || s === 4 ? o.tread : o.sole), o.sole, o.sole,
  );
  for (const [x, y] of [[0.06, 0.121], [0.092, 0.106], [0.124, 0.0925]]) m.box(x, y, 0, 0.016, 0.012, 0.074, o.sole);
  m.box(-0.084, 0.114, 0, 0.018, 0.034, 0.036, o.stripe);
  const a: V3 = [-0.02, 0.044, 0.06], b: V3 = [0.022, 0.044, 0.06], c: V3 = [0.082, 0.086, 0.06], d: V3 = [0.05, 0.09, 0.06];
  const over = ([x, y, z]: V3): V3 => [x, y, -z];
  m.quad(a, b, c, d, o.stripe).quad(over(b), over(a), over(d), over(c), o.stripe);
  return grow(m, o.k);
}

// ---------------------------------------------------------------- sabre
/** Flat strap along a path in the xy plane: the knuckle bow. */
const strap = (m: Mesher, path: [number, number][], t: number, w: number, lo: string, hi: string) => {
  const rings = path.map(([x, y], i): V3[] => {
    const [ax, ay] = path[Math.max(0, i - 1)], [bx, by] = path[Math.min(path.length - 1, i + 1)], l = Math.hypot(bx - ax, by - ay);
    const qx = ((by - ay) / l) * t, qy = (-(bx - ax) / l) * t;
    return [[x - qx, y - qy, w], [x + qx, y + qy, w], [x + qx, y + qy, -w], [x - qx, y - qy, -w]];
  });
  return m.loft(rings, (s) => (s === 0 || s === 2 ? lo : hi));
};

/** The hand is at the origin and the blade points up; the tip is at y 0.92. `k` fits the hilt to the hand. */
export function sabre(guard: string, dark: string, k: number, hand: THREE.BufferGeometry) {
  const g = new THREE.Group();
  const steel = new THREE.Mesh(new Mesher().box(0, 0.51, 0, 0.034, 0.82, 0.034, "#a9c8ff", "#ffffff", 0.45).build(), mat({ lit: 0.15 }));
  const hilt = new Mesher()
    .lathe([[0.1, 0.06, dark], [0.104, 0.074, guard], [0.086, 0.112, "#ffffff"], [0.03, 0.138, guard], [0, 0.14, guard]], 8, { at: [0.016, 0, 0], sz: 0.92 })
    .box(0, -0.02, 0, 0.04, 0.18, 0.044, "#1b1530")
    .lathe([[0, -0.142, dark], [0.03, -0.128, dark], [0.03, -0.108, guard], [0, -0.1, guard]], 6);
  strap(hilt, [[0.112, 0.07], [0.116, 0], [0.098, -0.07], [0.05, -0.112], [0, -0.12]], 0.008, 0.018, guard, "#ffffff");
  g.add(steel, new THREE.Mesh(grow(hilt, k), mat({ side: THREE.DoubleSide })), new THREE.Mesh(hand, mat()));
  return g;
}
