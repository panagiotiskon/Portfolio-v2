// What each project does to the arena: myField floods the floor with farmland, FencingRef freezes the
// exchange into a study of itself, ConnectIn wires the spectators together. Plus blade trails and stars.
import * as THREE from "three";
import { clamp, hash, ss } from "./math";
import { light, toon } from "./materials";
import { canvas, pixelFont } from "./textures";

type Plot = { x: number; z: number; w: number; d: number; n: number };

export class Field {
  readonly group = new THREE.Group();
  readonly pin = new THREE.Vector3();
  private plots: Plot[] = [];
  private boxes: THREE.InstancedMesh;
  private tufts: THREE.InstancedMesh;
  private tuftAt: { p: Plot; x: number; z: number; s: number }[] = [];
  private sat = new THREE.Group();
  private scan: THREE.Mesh;
  private flag = new THREE.Group();
  private flagged: Plot;
  private scanU = { uA: { value: 0 } };

  constructor() {
    const split = (x0: number, z0: number, x1: number, z1: number, depth: number, seed: number) => {
      const w = x1 - x0, d = z1 - z0;
      if (depth === 0 || (w < 2.4 && d < 2.4)) {
        this.plots.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: w - 0.14, d: d - 0.14, n: hash(seed * 3.3 + 1) });
        return;
      }
      const t = 0.36 + hash(seed) * 0.28;
      if (w > d) {
        split(x0, z0, x0 + w * t, z1, depth - 1, seed * 2 + 1);
        split(x0 + w * t, z0, x1, z1, depth - 1, seed * 2 + 2);
      } else {
        split(x0, z0, x1, z0 + d * t, depth - 1, seed * 2 + 1);
        split(x0, z0 + d * t, x1, z1, depth - 1, seed * 2 + 2);
      }
    };
    split(-12.5, 1.75, 12.5, 8.6, 5, 1);
    split(-12.5, -8.6, 12.5, -2.7, 5, 7);
    this.flagged = this.plots.reduce((b, p) => (Math.hypot(p.x - 0.6, p.z - 4) < Math.hypot(b.x - 0.6, b.z - 4) ? p : b));
    this.flagged.n = 0.95;

    const greens = ["#1f7a45", "#2f9a52", "#58b84e", "#8ac34a", "#b9c24a", "#d2a63c"].map((c) => new THREE.Color(c));
    this.boxes = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), toon({ id: 82, line: 1 }), this.plots.length);
    this.plots.forEach((p, i) => this.boxes.setColorAt(i, p === this.flagged ? new THREE.Color("#e2562a") : greens[Math.min(5, Math.floor(p.n * 6.3))]));
    // dry brush on the plots nobody has cleared, crop rows on the rest
    this.plots.forEach((p, i) => {
      const dry = p.n > 0.72;
      const step = dry ? 0.42 : 0.5;
      for (let x = -p.w / 2 + 0.3; x < p.w / 2 - 0.2; x += step)
        for (let z = -p.d / 2 + 0.3; z < p.d / 2 - 0.2; z += dry ? 0.42 : 0.62) {
          const h = hash(x * 13.7 + z * 7.1 + i);
          if (!dry && (i % 3 !== 0)) continue;
          this.tuftAt.push({ p, x: p.x + x + (dry ? (h - 0.5) * 0.3 : 0), z: p.z + z + (dry ? (hash(h * 9) - 0.5) * 0.3 : 0), s: dry ? 0.2 + h * 0.3 : 0.16 });
        }
    });
    this.tufts = new THREE.InstancedMesh(new THREE.ConeGeometry(0.42, 1, 5), toon({ id: 84, line: 0.8 }), this.tuftAt.length);
    this.tuftAt.forEach((t, i) => this.tufts.setColorAt(i, new THREE.Color(t.p === this.flagged ? "#ffb36b" : t.p.n > 0.72 ? "#c9a24a" : "#2f9a52")));
    for (const m of [this.boxes, this.tufts]) {
      m.frustumCulled = false;
      this.group.add(m);
    }

    // satellite: gold bus, blue panels
    const add = (g: THREE.BufferGeometry, color: string, id: number, x = 0, y = 0, z = 0, glow = 0) => {
      const m = new THREE.Mesh(g, toon({ color, id, metal: 0.6, glow }));
      m.position.set(x, y, z);
      this.sat.add(m);
      return m;
    };
    add(new THREE.BoxGeometry(0.62, 0.62, 0.8), "#ffc94a", 86);
    for (const s of [-1, 1]) {
      add(new THREE.BoxGeometry(0.4, 0.04, 0.04), "#c9cbe0", 87, s * 0.5);
      for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(0.5, 0.03, 0.74), i % 2 ? "#2f4bd0" : "#3f62ee", 88 + i, s * (0.95 + i * 0.52));
    }
    const eye = add(new THREE.CylinderGeometry(0.16, 0.24, 0.24, 14), "#3a3458", 92, 0, -0.4, 0);
    eye.renderOrder = 1;
    add(new THREE.CylinderGeometry(0.13, 0.13, 0.03, 14), "#ff9a4d", 93, 0, -0.53, 0, 1);
    this.group.add(this.sat);

    const sheet = new THREE.BufferGeometry();
    sheet.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 0, -1, -8.6, 0, -1, 8.6], 3));
    sheet.setAttribute("normal", new THREE.Float32BufferAttribute([1, 0, 0, 1, 0, 0, 1, 0, 0], 3));
    sheet.setAttribute("uv", new THREE.Float32BufferAttribute([0.5, 0, 0, 1, 1, 1], 2));
    this.scan = new THREE.Mesh(
      sheet,
      light(
        `uniform float uA; void main(){ float a = (.16 + .5 * smoothstep(.93, 1., vUv2.y) + .12 * step(.8, fract(vUv2.y * 14. - uTime * 1.2))) * uA;
         o0 = vec4(vec3(1., .6, .3) * a, a * .5); o1 = vec4(0.); }`,
        this.scanU,
      ),
    );
    this.scan.frustumCulled = false;
    this.scan.renderOrder = 21;
    this.group.add(this.scan);

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 6), toon({ color: "#f4f1fb", id: 94 }));
    pole.position.y = 0.75;
    const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.3), toon({ color: "#ff3b4e", id: 95, glow: 0.6 }));
    head.position.y = 1.75;
    this.flag.add(pole, head);
    this.group.add(this.flag);
    this.group.visible = false;
  }

  /** `a`: how far the farmland has risen. `s`: satellite pass, 0 to 1. */
  update(a: number, s: number, time: number) {
    this.group.visible = a > 0.002;
    if (!this.group.visible) return;
    const sx = -13 + s * (this.flagged.x + 14.6);
    const o = new THREE.Object3D();
    const rise = (x: number) => ss(0, 1, clamp(a * 2.2 - (x + 13) / 26 * 1.2));
    this.plots.forEach((p, i) => {
      const r = rise(p.x);
      const h = Math.max(0.001, (0.1 + p.n * 0.22) * r);
      o.position.set(p.x, -0.34 + h / 2, p.z);
      o.scale.set(p.w * Math.max(r, 0.001), h, p.d * Math.max(r, 0.001));
      o.updateMatrix();
      this.boxes.setMatrixAt(i, o.matrix);
    });
    this.tuftAt.forEach((t, i) => {
      const r = rise(t.x) * ss(0.45, 0.9, a);
      const h = t.s * r;
      o.position.set(t.x, -0.34 + 0.1 + t.p.n * 0.22 + h / 2, t.z);
      o.scale.set(t.s * Math.max(r, 0.001), Math.max(h, 0.001), t.s * Math.max(r, 0.001));
      o.updateMatrix();
      this.tufts.setMatrixAt(i, o.matrix);
    });
    this.boxes.instanceMatrix.needsUpdate = true;
    this.tufts.instanceMatrix.needsUpdate = true;
    this.sat.visible = a > 0.2;
    this.sat.position.set(sx, 4.5 + Math.sin(time * 1.4) * 0.06, 1.2);
    this.sat.rotation.set(0.12, 0.35, Math.sin(time) * 0.05);
    this.scan.visible = this.sat.visible;
    this.scan.position.set(sx, 3.98, 1.2);
    this.scan.scale.set(1, 4.1, 1);
    this.scanU.uA.value = ss(0.5, 0.9, a);
    const f = this.flagged;
    const found = ss(f.x - 0.4, f.x + 0.8, sx) * a;
    this.flag.visible = found > 0.01;
    this.flag.scale.setScalar(Math.max(0.001, found * (1 + 0.25 * Math.sin(Math.min(found, 1) * Math.PI))));
    this.flag.position.set(f.x, -0.05, f.z);
    this.flag.children[1].rotation.y = time * 1.6;
    this.pin.set(f.x, 1.7, f.z);
  }
}

/** Glowing arcs from spectator to spectator. */
export class Network {
  readonly group = new THREE.Group();
  private u = { uA: { value: 0 } };
  private nodes: THREE.InstancedMesh;
  private at: THREE.Vector3[];
  constructor(heads: THREE.Vector3[]) {
    const pts = heads.filter((h) => Math.abs(h.x) < 10.5).filter((_, i, a) => i % Math.max(1, Math.floor(a.length / 44)) === 0).slice(0, 46);
    this.at = pts;
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], col: number[] = [];
    const n = 18;
    let e = 0;
    pts.forEach((p, i) => {
      const near = pts.map((q, j) => ({ j, d: p.distanceTo(q) })).filter((q) => q.j > i).sort((a, b) => a.d - b.d).slice(0, 3);
      near.forEach(({ j, d }) => {
        const q = pts[j];
        const o = pos.length / 3;
        const delay = clamp((p.x + 11) / 22) * 0.6 + hash(e) * 0.12;
        for (let k = 0; k <= n; k++) {
          const t = k / n;
          const x = p.x + (q.x - p.x) * t, z = p.z + (q.z - p.z) * t + 0.3;
          const y = p.y + (q.y - p.y) * t + Math.sin(Math.PI * t) * (0.35 + d * 0.16) + 0.3;
          const tx = q.x - p.x, ty = q.y - p.y + Math.cos(Math.PI * t) * Math.PI * (0.35 + d * 0.16);
          const l = Math.hypot(tx, ty) || 1;
          const w = 0.05;
          pos.push(x - (ty / l) * w, y + (tx / l) * w, z, x + (ty / l) * w, y - (tx / l) * w, z);
          nor.push(0, 0, 1, 0, 0, 1);
          uv.push(t, 0, t, 1);
          col.push(delay, hash(e + 0.5), 0, delay, hash(e + 0.5), 0);
          if (k < n) idx.push(o + k * 2, o + k * 2 + 1, o + k * 2 + 2, o + k * 2 + 2, o + k * 2 + 1, o + k * 2 + 3);
        }
        e++;
      });
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    const mat = light(
      `uniform float uA; void main(){
         float grow = clamp((uA * 1.6 - vCol.x) * 2.4, 0., 1.);
         if (vUv2.x > grow) discard;
         float pulse = smoothstep(.12, 0., abs(fract(uTime * .35 + vCol.y) - vUv2.x));
         vec3 c = mix(vec3(.3, .74, .84), vec3(1., .95, .8), pulse);
         o0 = vec4(c * (.75 + pulse), .7); o1 = vec4(0.); }`,
      this.u,
      `in vec3 color; out vec2 vUv2; out vec3 vN; out vec3 vV; out vec3 vCol;
       void main(){ vUv2 = uv; vN = normal; vCol = color; vec4 v = modelViewMatrix * vec4(position, 1.); vV = -v.xyz; gl_Position = projectionMatrix * v; }`,
    );
    const m = new THREE.Mesh(g, mat);
    m.renderOrder = 22;
    this.nodes = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.17, 1), toon({ color: "#6fd3e0", id: 96, glow: 0.9 }), pts.length);
    this.nodes.frustumCulled = false;
    this.group.add(m, this.nodes);
    this.group.visible = false;
  }
  update(a: number, time: number) {
    this.group.visible = a > 0.01;
    if (!this.group.visible) return;
    this.u.uA.value = a;
    const o = new THREE.Object3D();
    this.at.forEach((p, i) => {
      const s = ss(0, 0.25, a * 1.5 - clamp((p.x + 11) / 22) * 0.6 - hash(i) * 0.1);
      o.position.set(p.x, p.y + 0.3, p.z + 0.3);
      o.scale.setScalar(Math.max(0.001, s * (1 + 0.18 * Math.sin(time * 3 + i))));
      o.updateMatrix();
      this.nodes.setMatrixAt(i, o.matrix);
    });
    this.nodes.instanceMatrix.needsUpdate = true;
  }
}

/** The path of a cut: a ribbon through the last positions of the blade. */
export class Trail {
  static readonly N = 26;
  readonly mesh: THREE.Mesh;
  private pos = new Float32Array(Trail.N * 6);
  private u = { uCol: { value: new THREE.Color() }, uA: { value: 1 } };
  constructor(color: string) {
    this.u.uCol.value.set(color);
    const g = new THREE.BufferGeometry();
    const uv: number[] = [], idx: number[] = [];
    for (let i = 0; i < Trail.N; i++) {
      uv.push(i / (Trail.N - 1), 0, i / (Trail.N - 1), 1);
      if (i < Trail.N - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    }
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(Trail.N * 6), 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(
      g,
      light(
        `uniform vec3 uCol; uniform float uA; void main(){
           // a ribbon of light: white at the point, colour behind it, fine strands towards the tail
           float x = 1. - (1. - vUv2.x) * uA;
           float body = smoothstep(.05 + x * .95, 1., vUv2.y);
           float strand = .55 + .45 * sin(vUv2.y * 46. + x * 5.);
           float a = pow(body, 1.5) * pow(1. - x, 1.2) * mix(1., strand, x);
           if (a < .14) discard;
           float hot = smoothstep(.86, .99, vUv2.y) * (1. - x);
           o0 = vec4(uCol * a * 1.35 + vec3(1.) * hot * 1.2, a * .75); o1 = vec4(0.); }`,
        this.u,
        undefined,
        true,
      ),
    );
    this.mesh.renderOrder = 24;
    this.mesh.frustumCulled = false;
  }
  /** `sample(k)` gives tip and base at step k into the past. */
  update(alpha: number, sample: (k: number, tip: THREE.Vector3, base: THREE.Vector3) => void) {
    this.mesh.visible = alpha > 0.01;
    if (!this.mesh.visible) return;
    this.u.uA.value = alpha;
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let k = 0; k < Trail.N; k++) {
      sample(k, a, b);
      this.pos.set([b.x, b.y, b.z, a.x, a.y, a.z], k * 6);
    }
    (this.mesh.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }
}

/** The comic-book star where steel meets steel. */
export class Star {
  readonly group = new THREE.Group();
  constructor(outer: string, inner: string, id: number) {
    const star = (r: number, seed: number) => {
      const s = new THREE.Shape();
      const n = 22;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const q = i % 2 ? r * 0.42 : r * (0.75 + hash(i + seed) * 0.5);
        if (i) s.lineTo(Math.cos(a) * q, Math.sin(a) * q);
        else s.moveTo(Math.cos(a) * q, Math.sin(a) * q);
      }
      return new THREE.ShapeGeometry(s);
    };
    const a = new THREE.Mesh(star(1, 1), toon({ color: outer, id, glow: 1, side: THREE.DoubleSide }));
    const b = new THREE.Mesh(star(0.58, 5), toon({ color: inner, id: id + 1, glow: 1, side: THREE.DoubleSide }));
    b.position.z = 0.03;
    this.group.add(a, b);
    this.group.visible = false;
  }
  update(s: number, at: THREE.Vector3, cam: THREE.Camera, roll: number) {
    this.group.visible = s > 0.01;
    if (!this.group.visible) return;
    this.group.position.copy(at);
    this.group.quaternion.copy(cam.quaternion);
    this.group.rotateZ(roll);
    this.group.translateZ(0.35);
    this.group.scale.setScalar(s);
  }
}

export type Sign = { lines: string[]; at: [number, number, number]; yaw?: number; /** height of a letter in metres */ h: number; color: string; top?: string; /** place and scale on a phone held upright */ tall?: { at: [number, number, number]; s: number } };

/** Big lettering that stands in the hall, one cube for every pixel of the font. It flies together and apart. */
export class Letters {
  readonly mesh: THREE.InstancedMesh;
  private cells: { x: number; y: number; d: number; from: THREE.Vector3; spin: THREE.Vector3 }[] = [];
  private cell: number;
  constructor(private sign: Sign, id: number) {
    const cell = (this.cell = sign.h / 7);
    const colours: THREE.Color[] = [];
    const lo = new THREE.Color(sign.color), hi = new THREE.Color(sign.top ?? sign.color);
    const rows = sign.lines.length;
    sign.lines.forEach((text, r) => {
      const w = text.length * 8, S = 6;
      const [, g] = canvas(w * S, 10 * S);
      g.font = pixelFont(8 * S);
      g.textBaseline = "alphabetic";
      g.fillStyle = "#fff";
      g.fillText(text, 0, 8 * S);
      const d = g.getImageData(0, 0, w * S, 10 * S).data;
      for (let y = 0; y < 10; y++)
        for (let x = 0; x < w; x++) {
          if (d[((y + 0.5) * S * w * S + (x + 0.5) * S) * 4 + 3] < 120) continue;
          const n = this.cells.length;
          const px = (x - w / 2 + 1) * cell, py = ((rows - 1) / 2 - r) * cell * 9.6 + (4.5 - y) * cell;
          const a = hash(n * 1.3) * 6.283, k = 1.5 + hash(n * 2.7) * 3.5;
          this.cells.push({
            x: px, y: py, d: ((x / w) * 0.55 + hash(n) * 0.25) * 1,
            from: new THREE.Vector3(Math.cos(a) * k, -1 - hash(n * 3.1) * 3, Math.sin(a) * k), spin: new THREE.Vector3(hash(n) * 9, hash(n + 5) * 9, hash(n + 9) * 9),
          });
          colours.push(lo.clone().lerp(hi, clamp(1 - (y - 1) / 7)));
        }
    });
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(cell * 0.94, cell * 0.94, cell * 1.7), toon({ id, glow: 0.42, line: 0.6 }), this.cells.length);
    colours.forEach((c, i) => this.mesh.setColorAt(i, c));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.position.set(...sign.at);
    this.mesh.rotation.y = sign.yaw ?? 0;
  }
  /** `a` 0 to 1: how far the word has come together. */
  update(a: number, time: number, calm: boolean, tall: number) {
    this.mesh.visible = a > 0.004;
    if (!this.mesh.visible) return;
    const t = this.sign.tall;
    if (t) {
      this.mesh.position.set(...this.sign.at).lerp(new THREE.Vector3(...t.at), tall);
      this.mesh.scale.setScalar(1 + (t.s - 1) * tall);
    }
    const o = new THREE.Object3D();
    this.cells.forEach((c, i) => {
      const e = ss(0, 1, clamp((a * 1.8 - c.d) / 0.95));
      const out = calm ? 0 : 1 - e;
      const hop = calm ? 0 : Math.pow(Math.max(0, Math.sin(time * 1.5 - c.x / this.cell * 0.055)), 24) * this.cell * 0.9;
      o.position.set(c.x + c.from.x * out, c.y + c.from.y * out + Math.sin(out * Math.PI) * 1.2 + hop * e, c.from.z * out + hop * e);
      o.rotation.set(c.spin.x * out, c.spin.y * out, c.spin.z * out);
      o.scale.setScalar(Math.max(0.0001, calm ? e : Math.min(1, e * 1.6)));
      o.updateMatrix();
      this.mesh.setMatrixAt(i, o.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Hot metal from a clash of blades: streaks that fall, bounce once and die. */
export class Sparks {
  readonly mesh: THREE.InstancedMesh;
  private v: THREE.Vector3[] = [];
  constructor(private n = 110) {
    this.mesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      toon({ id: 98, glow: 0.9, line: 0 }),
      n,
    );
    this.mesh.frustumCulled = false;
    for (let i = 0; i < n; i++) {
      const a = hash(i) * 6.283, u = hash(i + 0.4) * 2 - 0.7, s = 1.6 + Math.pow(hash(i + 0.8), 2) * 6.5;
      this.v.push(new THREE.Vector3(Math.cos(a), u, Math.sin(a)).normalize().multiplyScalar(s));
      this.mesh.setColorAt(i, new THREE.Color("#fff"));
    }
  }
  /** `t`: seconds since the clash. */
  update(t: number, at: THREE.Vector3, tint: string) {
    this.mesh.visible = t >= 0 && t < 1.1;
    if (!this.mesh.visible) return;
    const o = new THREE.Object3D(), d = new THREE.Vector3(), x = new THREE.Vector3(1, 0, 0);
    const c = new THREE.Color(), hot = new THREE.Color("#fff3c4"), cold = new THREE.Color(tint);
    for (let i = 0; i < this.n; i++) {
      const v = this.v[i], life = 0.35 + hash(i + 0.2) * 0.7, u = t / life;
      const drag = (1 - Math.exp(-2.6 * t)) / 2.6;
      const y = at.y + v.y * drag - 4.9 * t * t;
      o.position.set(at.x + v.x * drag, y < 0.02 ? 0.02 - (y - 0.02) * 0.35 : y, at.z + v.z * drag);
      d.set(v.x * Math.exp(-2.6 * t), v.y * Math.exp(-2.6 * t) - 9.8 * t, v.z * Math.exp(-2.6 * t));
      const l = d.length();
      o.quaternion.setFromUnitVectors(x, d.normalize());
      const s = u >= 1 ? 0 : 1 - u * u;
      o.scale.set(Math.max(0.0001, (0.02 + l * 0.034) * s), 0.0075 * s + 0.0001, 0.0075 * s + 0.0001);
      o.updateMatrix();
      this.mesh.setMatrixAt(i, o.matrix);
      this.mesh.setColorAt(i, c.copy(hot).lerp(cold, clamp(u * 1.6)));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
