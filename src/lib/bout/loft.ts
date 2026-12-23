// Soft tubes rebuilt on the CPU each frame: limbs and torsos without visible joints.
import * as THREE from "three";

export type Ring = {
  c: THREE.Vector3;
  /** Side and front axes of the cross-section, unit length. */
  x: THREE.Vector3;
  z: THREE.Vector3;
  rx: number;
  rz: number;
};

export class Loft {
  readonly geo = new THREE.BufferGeometry();
  private pos: Float32Array;
  private nor: Float32Array;

  constructor(
    readonly rings: number,
    readonly seg: number,
    colors?: THREE.Color[],
    colorAt?: (ring: number, u: number) => THREE.Color,
    /** Texture height of each ring, so print does not stretch with the ring spacing. */
    vs?: number[],
  ) {
    const n = rings * (seg + 1);
    this.pos = new Float32Array(n * 3);
    this.nor = new Float32Array(n * 3);
    const uv = new Float32Array(n * 2);
    const col = new Float32Array(n * 3);
    const idx: number[] = [];
    for (let i = 0; i < rings; i++)
      for (let j = 0; j <= seg; j++) {
        const k = i * (seg + 1) + j;
        uv[k * 2] = j / seg;
        uv[k * 2 + 1] = vs ? vs[i] : i / (rings - 1);
        const c = colorAt ? colorAt(i, j / seg) : (colors?.[i] ?? new THREE.Color(1, 1, 1));
        col.set([c.r, c.g, c.b], k * 3);
        if (i < rings - 1 && j < seg) {
          const b = k + seg + 1;
          idx.push(k, k + 1, b, k + 1, b + 1, b);
        }
      }
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("normal", new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    this.geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    this.geo.setIndex(idx);
  }

  set(i: number, r: Ring) {
    const { seg, pos, nor } = this;
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      const cs = Math.cos(a);
      const sn = Math.sin(a);
      const k = (i * (seg + 1) + j) * 3;
      const ax = cs * r.rx;
      const az = sn * r.rz;
      pos[k] = r.c.x + r.x.x * ax + r.z.x * az;
      pos[k + 1] = r.c.y + r.x.y * ax + r.z.y * az;
      pos[k + 2] = r.c.z + r.x.z * ax + r.z.z * az;
      const nx = cs / Math.max(r.rx, 0.004);
      const nz = sn / Math.max(r.rz, 0.004);
      const l = Math.hypot(nx, nz) || 1;
      nor[k] = (r.x.x * nx + r.z.x * nz) / l;
      nor[k + 1] = (r.x.y * nx + r.z.y * nz) / l;
      nor[k + 2] = (r.x.z * nx + r.z.z * nz) / l;
    }
  }

  done() {
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.normal.needsUpdate = true;
  }
}

/** One stop along a limb: t runs 0–1 down the upper bone and 1–2 down the lower one. */
export type Stop = { t: number; r: number; c: string };

const A = new THREE.Vector3();
const T = new THREE.Vector3();
const X = new THREE.Vector3();
const Z = new THREE.Vector3();

export class Limb {
  readonly loft: Loft;
  constructor(readonly stops: Stop[], seg = 12) {
    this.loft = new Loft(stops.length, seg, stops.map((s) => new THREE.Color(s.c)));
  }

  /** Shoulder, elbow, wrist (or hip, knee, ankle). `ref` keeps the tube from twisting. */
  update(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, ref: THREE.Vector3) {
    const soft = 0.22;
    const at = (t: number, out: THREE.Vector3) => {
      if (t <= 1 - soft) return out.lerpVectors(a, b, t);
      if (t >= 1 + soft) return out.lerpVectors(b, c, t - 1);
      const u = (t - 1 + soft) / (2 * soft);
      const p0x = a.x + (b.x - a.x) * (1 - soft), p0y = a.y + (b.y - a.y) * (1 - soft), p0z = a.z + (b.z - a.z) * (1 - soft);
      const p1x = b.x + (c.x - b.x) * soft, p1y = b.y + (c.y - b.y) * soft, p1z = b.z + (c.z - b.z) * soft;
      const q = (1 - u) * (1 - u), m = 2 * u * (1 - u), w = u * u;
      return out.set(q * p0x + m * b.x + w * p1x, q * p0y + m * b.y + w * p1y, q * p0z + m * b.z + w * p1z);
    };
    const P = new THREE.Vector3();
    this.stops.forEach((s, i) => {
      at(s.t, P);
      at(Math.max(0, s.t - 0.04), A);
      at(Math.min(2, s.t + 0.04), T).sub(A).normalize();
      X.crossVectors(ref, T);
      if (X.lengthSq() < 1e-4) X.set(1, 0, 0);
      X.normalize();
      Z.crossVectors(T, X).normalize();
      this.loft.set(i, { c: P, x: X, z: Z, rx: s.r, rz: s.r });
    });
    this.loft.done();
  }
}

/** Two-bone reach: where the elbow or knee goes. Returns the end point actually reached. */
export function reach(
  a: THREE.Vector3,
  target: THREE.Vector3,
  l1: number,
  l2: number,
  pole: THREE.Vector3,
  mid: THREE.Vector3,
  end: THREE.Vector3,
) {
  const d = new THREE.Vector3().subVectors(target, a);
  const len = Math.min(Math.max(d.length(), Math.abs(l1 - l2) + 0.02), (l1 + l2) * 0.998);
  d.normalize();
  end.copy(a).addScaledVector(d, len);
  const x = (l1 * l1 - l2 * l2 + len * len) / (2 * len);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const p = pole.clone().addScaledVector(d, -pole.dot(d));
  if (p.lengthSq() < 1e-5) p.set(0, 1, 0).addScaledVector(d, -d.y);
  p.normalize();
  mid.copy(a).addScaledVector(d, x).addScaledVector(p, h);
}

/** Joins simple geometries into one mesh. */
export function merge(parts: THREE.BufferGeometry[]) {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  for (const p of parts) {
    const o = pos.length / 3;
    const n = p.attributes.position.count;
    pos.push(...p.attributes.position.array);
    nor.push(...p.attributes.normal.array);
    uv.push(...(p.attributes.uv?.array ?? new Float32Array(n * 2)));
    if (p.attributes.color) col.push(...p.attributes.color.array);
    const ix = p.index ? Array.from(p.index.array) : Array.from({ length: n }, (_, i) => i);
    idx.push(...ix.map((i) => i + o));
    p.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  if (col.length === pos.length) g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}
/** Paints a whole geometry one colour, for merging. */
export function paint(g: THREE.BufferGeometry, hex: string) {
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3));
  return g;
}

/** A thin rod through points that may bend: blades and cables. */
export class Rod {
  readonly loft: Loft;
  constructor(readonly n: number, private radius: (t: number) => number, seg = 6) {
    this.loft = new Loft(n, seg);
  }
  update(at: (t: number, out: THREE.Vector3) => void) {
    const p = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), x = new THREE.Vector3(), z = new THREE.Vector3();
    for (let i = 0; i < this.n; i++) {
      const t = i / (this.n - 1);
      at(t, p);
      at(Math.max(0, t - 0.02), a);
      at(Math.min(1, t + 0.02), b);
      b.sub(a).normalize();
      x.set(0.31, 0.2, 0.93).cross(b).normalize();
      z.crossVectors(b, x);
      this.loft.set(i, { c: p, x, z, rx: this.radius(t), rz: this.radius(t) });
    }
    this.loft.done();
  }
}
