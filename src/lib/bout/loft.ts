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

  /** Pushes one vertex of a ring outwards by `d`. */
  push(i: number, j: number, d: number) {
    const k = (i * (this.seg + 1) + j) * 3;
    this.pos[k] += this.nor[k] * d;
    this.pos[k + 1] += this.nor[k + 1] * d;
    this.pos[k + 2] += this.nor[k + 2] * d;
  }

  /** Normals from the surface itself, for tubes with folds in them. */
  resurface() {
    const { rings, seg, pos: p, nor } = this;
    const w = seg + 1;
    for (let i = 0; i < rings; i++) {
      const up = Math.min(i + 1, rings - 1) * w, dn = Math.max(i - 1, 0) * w;
      for (let j = 0; j <= seg; j++) {
        const a = (i * w + (j === seg ? 1 : j + 1)) * 3, b = (i * w + (j === 0 ? seg - 1 : j - 1)) * 3;
        const c = (up + j) * 3, d = (dn + j) * 3;
        const ux = p[a] - p[b], uy = p[a + 1] - p[b + 1], uz = p[a + 2] - p[b + 2];
        const vx = p[c] - p[d], vy = p[c + 1] - p[d + 1], vz = p[c + 2] - p[d + 2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const k = (i * w + j) * 3;
        const l = Math.hypot(nx, ny, nz);
        if (l < 1e-9) continue;
        const s = (nx * nor[k] + ny * nor[k + 1] + nz * nor[k + 2] < 0 ? -1 : 1) / l;
        nx *= s; ny *= s; nz *= s;
        nor[k] = nx; nor[k + 1] = ny; nor[k + 2] = nz;
      }
    }
  }

  done() {
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.normal.needsUpdate = true;
  }
}

/** One stop along a limb: t runs 0–1 down the upper bone and 1–2 down the lower one. `f`: how loose the cloth is. */
export type Stop = { t: number; r: number; c: string; f?: number };

/** Reads a table of numbers as a smooth curve that never overshoots. */
export function curve(ts: number[], vs: number[]) {
  const n = ts.length;
  const d = ts.slice(1).map((t, i) => (vs[i + 1] - vs[i]) / Math.max(1e-6, t - ts[i]));
  const m = ts.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  return (t: number) => {
    let i = 0;
    while (i < n - 2 && ts[i + 1] <= t) i++;
    const h = Math.max(1e-6, ts[i + 1] - ts[i]);
    const u = Math.min(1, Math.max(0, (t - ts[i]) / h)), u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * vs[i] + (u3 - 2 * u2 + u) * h * m[i] + (3 * u2 - 2 * u3) * vs[i + 1] + (u3 - u2) * h * m[i + 1];
  };
}
/** The authored heights plus enough in between for the cloth to fold. */
export function densify(ts: number[], step: number) {
  const out: number[] = [];
  ts.forEach((t, i) => {
    out.push(t);
    const next = ts[i + 1];
    if (next === undefined || next - t <= step) return;
    const n = Math.ceil((next - t) / step);
    for (let k = 1; k < n; k++) out.push(t + ((next - t) * k) / n);
  });
  return out;
}
/** A crease has a sharp valley and a round top. */
const crease = (x: number) => 1 - 2 * Math.abs(Math.sin(x));

const A = new THREE.Vector3();
const T = new THREE.Vector3();
const X = new THREE.Vector3();
const Z = new THREE.Vector3();
const IN = new THREE.Vector3();
const P = new THREE.Vector3();
const D1 = new THREE.Vector3();
const D2 = new THREE.Vector3();

export class Limb {
  readonly loft: Loft;
  private ts: number[];
  private rs: number[];
  private loose: number[];
  private folds: boolean;

  /** `fine` adds rings between the stops and lets the cloth crease. */
  constructor(stops: Stop[], readonly seg = 12, fine = false, private seed = 0) {
    const t0 = stops.map((s) => s.t);
    this.ts = fine ? densify(t0, 0.034) : t0;
    const r = curve(t0, stops.map((s) => s.r)), f = curve(t0, stops.map((s) => s.f ?? 0));
    this.rs = this.ts.map(r);
    this.loose = this.ts.map(f);
    this.folds = fine && stops.some((s) => s.f);
    const colours = stops.map((s) => new THREE.Color(s.c));
    const at = (t: number) => {
      let i = 0;
      while (i < stops.length - 2 && t0[i + 1] <= t) i++;
      return colours[i].clone().lerp(colours[i + 1], Math.min(1, Math.max(0, (t - t0[i]) / Math.max(1e-6, t0[i + 1] - t0[i]))));
    };
    this.loft = new Loft(this.ts.length, seg, this.ts.map(at), undefined, this.ts.map((t) => t / 2));
  }

  /** Shoulder, elbow, wrist (or hip, knee, ankle). `ref` keeps the tube from twisting; it can start at a `root` inside the body. */
  update(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, ref: THREE.Vector3, root?: THREE.Vector3) {
    const soft = 0.22;
    const at = (t: number, out: THREE.Vector3) => {
      if (t <= 1 - soft) {
        out.lerpVectors(a, b, t);
        return root && t < 0.2 ? out.lerp(root, (1 - t / 0.2) ** 2) : out;
      }
      if (t >= 1 + soft) return out.lerpVectors(b, c, t - 1);
      const u = (t - 1 + soft) / (2 * soft);
      const p0x = a.x + (b.x - a.x) * (1 - soft), p0y = a.y + (b.y - a.y) * (1 - soft), p0z = a.z + (b.z - a.z) * (1 - soft);
      const p1x = b.x + (c.x - b.x) * soft, p1y = b.y + (c.y - b.y) * soft, p1z = b.z + (c.z - b.z) * soft;
      const q = (1 - u) * (1 - u), m = 2 * u * (1 - u), w = u * u;
      return out.set(q * p0x + m * b.x + w * p1x, q * p0y + m * b.y + w * p1y, q * p0z + m * b.z + w * p1z);
    };
    // towards the inside of the bend, and how sharp it is
    D1.subVectors(a, b).normalize();
    D2.subVectors(c, b).normalize();
    IN.addVectors(D1, D2);
    const bend = Math.min(1, IN.length() * 0.72);
    if (bend > 1e-3) IN.normalize();
    const { ts, rs, loose, loft, seg, seed } = this;
    for (let i = 0; i < ts.length; i++) {
      const t = ts[i];
      at(t, P);
      at(Math.max(0, t - 0.04), A);
      at(Math.min(2, t + 0.04), T).sub(A).normalize();
      X.crossVectors(ref, T);
      if (X.lengthSq() < 1e-4) X.set(1, 0, 0);
      X.normalize();
      Z.crossVectors(T, X).normalize();
      loft.set(i, { c: P, x: X, z: Z, rx: rs[i], rz: rs[i] });
      const f = loose[i];
      if (!this.folds || f < 0.02) continue;
      const ix = IN.dot(X), iz = IN.dot(Z);
      const near = Math.exp(-Math.pow((t - 1) / 0.3, 2));
      for (let j = 0; j <= seg; j++) {
        const u = (j / seg) * Math.PI * 2;
        const inner = Math.max(0, Math.cos(u) * ix + Math.sin(u) * iz);
        const wob = Math.sin(u * 2 + seed) * 0.5 + Math.sin(u + seed * 2.1) * 0.8;
        // cloth bunches inside the joint, and hangs in long slanted folds elsewhere
        const bunch = near * bend * (0.22 + 0.95 * inner) * crease((t - 1) * 17 + wob * 0.7) * 0.0145;
        const hang = crease(t * 6.2 + u * 1.0 + wob * 0.8 + seed) * Math.max(0, Math.sin(u * 2 + t * 3 + seed * 3)) * 0.0062;
        loft.push(i, j, f * (bunch + hang + near * bend * (1 - inner) * 0.004));
      }
    }
    if (this.folds) loft.resurface();
    loft.done();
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
