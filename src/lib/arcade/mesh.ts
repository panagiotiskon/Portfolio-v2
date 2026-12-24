// Hand-built low-poly geometry. Everything is loose triangles with a colour per corner.
import * as THREE from "three";

export type V3 = [number, number, number];
type Uv = [number, number];
type Col = THREE.ColorRepresentation;
const tmp = new THREE.Color();
const named = new Map<string, V3>();
/** Read only: a colour by name is read once and shared. */
const rgb = (c: Col): V3 => {
  let v = typeof c === "string" ? named.get(c) : undefined;
  if (!v) {
    tmp.set(c);
    v = [tmp.r, tmp.g, tmp.b];
    if (typeof c === "string") named.set(c, v);
  }
  return v;
};
const FULL: [number, number, number, number] = [0, 0, 1, 1];

/** For `lathe`: gives the front of a head more of its picture than the back. */
export const headWrap = (a: number) => 0.5 - 0.5 * Math.sign(a) * Math.pow(Math.min(1, Math.abs(a) / Math.PI), 0.66);

export class Mesher {
  private p: number[] = [];
  private c: number[] = [];
  private t: number[] = [];
  private n: number[] = [];

  private vert(p: V3, c: V3, uv: Uv, n: V3) {
    this.p.push(...p);
    this.c.push(...c);
    this.t.push(...uv);
    this.n.push(...n);
  }
  tri(a: V3, b: V3, c: V3, col: Col | [Col, Col, Col], uv: [Uv, Uv, Uv] = [[0, 0], [1, 0], [0, 1]], normals?: [V3, V3, V3]) {
    const cs = Array.isArray(col) ? col.map(rgb) : [rgb(col), rgb(col), rgb(col)];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const x = u[1] * v[2] - u[2] * v[1], y = u[2] * v[0] - u[0] * v[2], z = u[0] * v[1] - u[1] * v[0];
    const l = Math.hypot(x, y, z) || 1;
    const f: V3 = [x / l, y / l, z / l];
    [a, b, c].forEach((q, i) => this.vert(q, cs[i], uv[i], normals?.[i] ?? f));
    return this;
  }
  /** Corners counter-clockwise from bottom left. `lo`/`hi` shade it bottom to top. `cut` splits it, as the old machine needed. */
  quad(a: V3, b: V3, c: V3, d: V3, lo: Col, hi: Col = lo, uv = FULL, cut: [number, number] = [1, 1]) {
    const at = (s: number, t: number): V3 => [0, 1, 2].map((i) => (a[i] * (1 - s) + b[i] * s) * (1 - t) + (d[i] * (1 - s) + c[i] * s) * t) as V3;
    const L = rgb(lo), H = rgb(hi);
    const mix = (t: number) => new THREE.Color(...(L.map((v, i) => v + (H[i] - v) * t) as V3));
    const [nx, ny] = cut;
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const s0 = i / nx, s1 = (i + 1) / nx, t0 = j / ny, t1 = (j + 1) / ny;
        const U = (s: number, t: number): Uv => [uv[0] + (uv[2] - uv[0]) * s, uv[1] + (uv[3] - uv[1]) * t];
        const c0 = mix(t0), c1 = mix(t1);
        this.tri(at(s0, t0), at(s1, t0), at(s1, t1), [c0, c0, c1], [U(s0, t0), U(s1, t0), U(s1, t1)]);
        this.tri(at(s0, t0), at(s1, t1), at(s0, t1), [c0, c1, c1], [U(s0, t0), U(s1, t1), U(s0, t1)]);
      }
    return this;
  }
  /** Box by centre and size. `top` scales the upper face. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, col: Col, hi: Col = col, top = 1) {
    const a = w / 2, b = d / 2, A = a * top, B = b * top, y0 = y - h / 2, y1 = y + h / 2;
    const P = (sx: number, up: boolean, sz: number): V3 => [x + sx * (up ? A : a), up ? y1 : y0, z + sz * (up ? B : b)];
    this.quad(P(-1, false, 1), P(1, false, 1), P(1, true, 1), P(-1, true, 1), col, hi);
    this.quad(P(1, false, -1), P(-1, false, -1), P(-1, true, -1), P(1, true, -1), col, hi);
    this.quad(P(1, false, 1), P(1, false, -1), P(1, true, -1), P(1, true, 1), col, hi);
    this.quad(P(-1, false, -1), P(-1, false, 1), P(-1, true, 1), P(-1, true, -1), col, hi);
    this.quad(P(-1, true, 1), P(1, true, 1), P(1, true, -1), P(-1, true, -1), hi);
    this.quad(P(-1, false, -1), P(1, false, -1), P(1, false, 1), P(-1, false, 1), col);
    return this;
  }
  /**
   * Turned shape along Y: rings of [radius, y, colour]. `sz` squashes z, `wrap` maps an angle
   * (0 = front, +x) to u. Smooth shaded around, so eight sides still read as round.
   */
  lathe(rings: [number, number, Col][], sides: number, o: { sx?: number; sz?: number; at?: V3; wrap?: (a: number) => number } = {}) {
    const { sx = 1, sz = 1, at = [0, 0, 0], wrap = (a: number) => 1 - a / (Math.PI * 2) } = o;
    const y0 = rings[0][1], y1 = rings[rings.length - 1][1];
    const P = (k: number, a: number): V3 => [at[0] + Math.cos(a) * rings[k][0] * sx, at[1] + rings[k][1], at[2] + Math.sin(a) * rings[k][0] * sz];
    const N = (k: number, a: number): V3 => {
      const lo = rings[Math.max(k - 1, 0)], hi = rings[Math.min(k + 1, rings.length - 1)];
      const s = Math.atan2(hi[1] - lo[1], lo[0] - hi[0]);
      const v: V3 = [Math.cos(a) * Math.sin(s), Math.cos(s), Math.sin(a) * Math.sin(s)];
      return v;
    };
    // start behind, so the seam is at the back
    for (let i = 0; i < sides; i++) {
      const a0 = -Math.PI + (i / sides) * Math.PI * 2, a1 = -Math.PI + ((i + 1) / sides) * Math.PI * 2;
      for (let k = 0; k < rings.length - 1; k++) {
        const v0 = (rings[k][1] - y0) / (y1 - y0), v1 = (rings[k + 1][1] - y0) / (y1 - y0);
        const c0 = rings[k][2], c1 = rings[k + 1][2], u0 = wrap(a0), u1 = wrap(a1);
        if (rings[k][0] > 1e-4) this.tri(P(k, a0), P(k + 1, a0), P(k, a1), [c0, c1, c0], [[u0, v0], [u0, v1], [u1, v0]], [N(k, a0), N(k + 1, a0), N(k, a1)]);
        if (rings[k + 1][0] > 1e-4) this.tri(P(k, a1), P(k + 1, a0), P(k + 1, a1), [c0, c1, c1], [[u1, v0], [u0, v1], [u1, v1]], [N(k, a1), N(k + 1, a0), N(k + 1, a1)]);
      }
    }
    return this;
  }
  /**
   * Skin over cross-sections with the same number of corners. Seen from the far end the corners run
   * anticlockwise. `col` colours a side at a section; `start` and `end` close it.
   */
  loft(cuts: V3[][], col: (side: number, cut: number) => Col, start?: Col, end?: Col) {
    const n = cuts[0].length;
    for (let k = 0; k < cuts.length - 1; k++)
      for (let i = 0; i < n; i++) this.quad(cuts[k][i], cuts[k][(i + 1) % n], cuts[k + 1][(i + 1) % n], cuts[k + 1][i], col(i, k), col(i, k + 1));
    const a = cuts[0], b = cuts[cuts.length - 1];
    for (let i = 1; i < n - 1; i++) {
      if (start !== undefined) this.tri(a[0], a[i + 1], a[i], start);
      if (end !== undefined) this.tri(b[0], b[i], b[i + 1], end);
    }
    return this;
  }
  get count() { return this.p.length / 3; }
  place(m: THREE.Matrix4) {
    const v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(m);
    for (let i = 0; i < this.p.length; i += 3) {
      v.fromArray(this.p, i).applyMatrix4(m).toArray(this.p, i);
      v.fromArray(this.n, i).applyMatrix3(nm).normalize().toArray(this.n, i);
    }
    return this;
  }
  add(o: Mesher) {
    for (const k of ["p", "c", "t", "n"] as const) for (const x of o[k]) this[k].push(x);
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    const set = (k: string, a: number[], s: number) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), s));
    set("position", this.p, 3);
    set("color", this.c, 3);
    set("uv", this.t, 2);
    set("normal", this.n, 3);
    return g;
  }
}

/** A grid of on/off cells, given a third dimension. `ramp` colours the front row by row. */
export function voxels(rows: boolean[][], cell: number, depth: number, ramp: string[], side: Col, back: Col): Mesher {
  const m = new Mesher(), W = rows[0].length, H = rows.length;
  const on = (x: number, y: number) => !!rows[y]?.[x];
  const X = (x: number) => (x - W / 2) * cell, Y = (y: number) => (H / 2 - y) * cell, z = depth / 2;
  for (let y = 0; y < H; y++) {
    const c = ramp[Math.min(ramp.length - 1, Math.floor((y / H) * ramp.length))];
    for (let x = 0; x < W; x++) {
      if (!on(x, y)) continue;
      let e = x;
      while (on(e + 1, y)) e++;
      if (!on(x - 1, y)) {
        m.quad([X(x), Y(y + 1), z], [X(e + 1), Y(y + 1), z], [X(e + 1), Y(y), z], [X(x), Y(y), z], c);
        m.quad([X(x), Y(y + 1), -z], [X(x), Y(y + 1), z], [X(x), Y(y), z], [X(x), Y(y), -z], back, side);
      }
      if (!on(x + 1, y)) m.quad([X(x + 1), Y(y + 1), z], [X(x + 1), Y(y + 1), -z], [X(x + 1), Y(y), -z], [X(x + 1), Y(y), z], back, side);
      if (!on(x, y - 1)) m.quad([X(x), Y(y), z], [X(x + 1), Y(y), z], [X(x + 1), Y(y), -z], [X(x), Y(y), -z], side);
      if (!on(x, y + 1)) m.quad([X(x), Y(y + 1), -z], [X(x + 1), Y(y + 1), -z], [X(x + 1), Y(y + 1), z], [X(x), Y(y + 1), z], back);
    }
  }
  return m;
}
