// The rig and the three characters on it: Panagiotis, the Bug and the referee.
import * as THREE from "three";
import { Limb, Loft, merge, reach, Rod, type Stop } from "./loft";
import { clamp, hash, lerp } from "./math";
import { toon, type ToonOpts } from "./materials";
import type { Pose } from "./poses";
import { face, gummyMap, jacketMap, maskMesh } from "./textures";

export type Kind = "panos" | "bug" | "referee";
type Placement = { x: number; y?: number; z?: number; yaw: number };
export type Target = THREE.Vector3 | null;
/** What a pose does not cover: whip of the blade, the exploded kit, the Bug's mood. */
export type Acting = { lag?: THREE.Vector3; explode?: number; shock?: number; wings?: number; squash?: number; grin?: boolean; look?: number };

/** Layer that casts shadows onto the piste. */
export const CAST = 1;
const BLADE = 0.9;
const UP = new THREE.Vector3(0, 1, 0);
const col = (h: string) => new THREE.Color(h);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

const WHITE = "#f4f1fb";
const LAME = "#d3d7ea";
const NAVY = "#1d2a6b";
const SKIN = "#dba57e";

/** Exploded-view offsets for the kit in the About touch, in fencer space. */
const KIT = { mask: V(0.05, 0.62, 0), sabre: V(0.7, 0.42, 0.1), glove: V(0.42, 0.02, 0.18) };

type Part = { t: number; rx: number; rz: number };
const TORSO: Record<Kind, Part[]> = {
  panos: [
    // turned-under hem, then up over the ribs to the collar
    { t: -0.13, rx: 0.15, rz: 0.13 }, { t: -0.15, rx: 0.192, rz: 0.17 }, { t: -0.07, rx: 0.187, rz: 0.163 }, { t: 0.08, rx: 0.17, rz: 0.142 }, { t: 0.24, rx: 0.164, rz: 0.132 },
    { t: 0.42, rx: 0.178, rz: 0.138 }, { t: 0.6, rx: 0.2, rz: 0.15 }, { t: 0.76, rx: 0.214, rz: 0.15 }, { t: 0.87, rx: 0.212, rz: 0.138 }, { t: 0.95, rx: 0.165, rz: 0.114 },
    { t: 0.99, rx: 0.098, rz: 0.092 }, { t: 1.0, rx: 0.088, rz: 0.088 }, { t: 1.12, rx: 0.08, rz: 0.082 }, { t: 1.125, rx: 0.06, rz: 0.062 }, { t: 1.3, rx: 0.055, rz: 0.057 },
  ],
  // a gumdrop
  bug: [
    { t: -0.42, rx: 0.01, rz: 0.01 }, { t: -0.41, rx: 0.13, rz: 0.13 }, { t: -0.36, rx: 0.215, rz: 0.21 }, { t: -0.24, rx: 0.3, rz: 0.29 }, { t: -0.06, rx: 0.342, rz: 0.33 },
    { t: 0.14, rx: 0.345, rz: 0.332 }, { t: 0.36, rx: 0.322, rz: 0.308 }, { t: 0.58, rx: 0.282, rz: 0.268 }, { t: 0.78, rx: 0.232, rz: 0.218 }, { t: 0.95, rx: 0.17, rz: 0.16 }, { t: 1.08, rx: 0.09, rz: 0.09 }, { t: 1.12, rx: 0.01, rz: 0.01 },
  ],
  referee: [
    { t: -0.2, rx: 0.16, rz: 0.13 }, { t: -0.24, rx: 0.205, rz: 0.165 }, { t: -0.1, rx: 0.2, rz: 0.155 }, { t: 0.2, rx: 0.18, rz: 0.142 }, { t: 0.6, rx: 0.212, rz: 0.15 },
    { t: 0.84, rx: 0.212, rz: 0.13 }, { t: 0.94, rx: 0.15, rz: 0.1 }, { t: 0.99, rx: 0.084, rz: 0.08 }, { t: 1.06, rx: 0.072, rz: 0.072 }, { t: 1.07, rx: 0.056, rz: 0.058 }, { t: 1.24, rx: 0.052, rz: 0.054 },
  ],
};

/** A hand closed round a grip that runs along y. */
function fist(k = 1) {
  const parts: THREE.BufferGeometry[] = [];
  const palm = new THREE.SphereGeometry(1, 12, 10);
  palm.scale(0.03, 0.05, 0.036);
  palm.translate(-0.026, -0.03, 0);
  parts.push(palm);
  for (let i = 0; i < 4; i++) {
    const f = new THREE.TorusGeometry(0.03 - i * 0.0012, 0.0135, 7, 12, 4.1);
    f.rotateX(Math.PI / 2);
    f.rotateY(2.6);
    f.translate(0.002, 0.008 - i * 0.0245, 0);
    parts.push(f);
  }
  const thumb = new THREE.CapsuleGeometry(0.0135, 0.05, 4, 8);
  thumb.rotateX(0.35);
  thumb.translate(0.006, 0.022, 0.028);
  parts.push(thumb);
  const g = merge(parts);
  g.scale(k, k, k);
  return g;
}
/** A relaxed hand hanging along +y. */
function openHand() {
  const parts: THREE.BufferGeometry[] = [];
  const palm = new THREE.SphereGeometry(1, 12, 10);
  palm.scale(0.022, 0.052, 0.042);
  palm.translate(0, 0.03, 0);
  parts.push(palm);
  for (let i = 0; i < 4; i++) {
    const z = -0.03 + i * 0.02;
    const l = [0.03, 0.038, 0.036, 0.026][i];
    const a = new THREE.CapsuleGeometry(0.0115, l, 4, 7);
    a.translate(0, l / 2, 0);
    a.rotateZ(-0.35 - i * 0.06);
    a.translate(0.004, 0.066, z);
    const b = new THREE.CapsuleGeometry(0.0105, l * 0.8, 4, 7);
    b.translate(0, l * 0.4, 0);
    b.rotateZ(-1.05 - i * 0.08);
    b.translate(0.004 + Math.sin(0.35) * l * 1.3, 0.066 + Math.cos(0.35) * l * 1.2, z);
    parts.push(a, b);
  }
  const t = new THREE.CapsuleGeometry(0.013, 0.036, 4, 8);
  t.rotateX(0.75);
  t.rotateZ(-0.4);
  t.translate(0.014, 0.036, 0.052);
  parts.push(t);
  return merge(parts);
}

export class Fencer {
  readonly group = new THREE.Group();
  /** World-space anchors for labels and effects. */
  readonly tip = V();
  readonly guard = V();
  readonly head = V();
  readonly chest = V();
  readonly pelvis = V();
  readonly kit = { mask: V(), sabre: V(), glove: V(), jacket: V(), cord: V() };

  private body = new THREE.Group();
  private torso: Loft;
  private stops: Part[];
  private hips: Loft | null = null;
  private legF: Limb;
  private legB: Limb;
  private armW: Limb;
  private armO: Limb;
  private footF: THREE.Object3D;
  private footB: THREE.Object3D;
  private handW = new THREE.Group();
  private handO = new THREE.Group();
  private headG = new THREE.Group();
  private maskG = new THREE.Group();
  private sabre = new THREE.Group();
  private blade: Rod | null = null;
  private wings: { film: THREE.Object3D; side: number }[] = [];
  private brows: { m: THREE.Object3D; side: number }[] = [];
  private mouth: { grin: THREE.Object3D; oh: THREE.Object3D } | null = null;
  private pupils: THREE.Object3D[] = [];
  private bobbles: THREE.Object3D[] = [];
  private faceMat: THREE.ShaderMaterial | null = null;
  private antennae: Limb[] = [];
  private mats: THREE.ShaderMaterial[] = [];
  private d: { thigh: number; shin: number; upper: number; fore: number; spine: number; sh: number; hip: number };
  private cord: Rod | null = null;

  constructor(readonly kind: Kind, private opt: { ghost?: number; shadows?: boolean; mirror?: boolean } = {}) {
    const bug = kind === "bug", me = kind === "panos";
    this.d = bug
      ? { thigh: 0.41, shin: 0.43, upper: 0.35, fore: 0.35, spine: 0.5, sh: 0.22, hip: 0.15 }
      : { thigh: 0.47, shin: 0.47, upper: 0.31, fore: 0.28, spine: 0.52, sh: 0.185, hip: 0.09 };
    this.group.add(this.body);

    const skin = this.skins(kind);
    this.legF = this.limb(skin.leg, 10);
    this.legB = this.limb(skin.leg, me ? 10 : 12);
    this.armW = this.limb(skin.arm, 14, me ? 1 : 0);
    this.armO = this.limb(skin.arm, 15, me ? 1 : 0);

    this.stops = TORSO[kind];
    const collar = me ? 0.985 : 9;
    this.torso = new Loft(
      this.stops.length, 28, undefined,
      (i, u) => {
        const t = this.stops[i].t;
        if (me) return col(t > 1.121 ? SKIN : t > collar ? WHITE : "#ffffff");
        if (kind === "referee") {
          const f = Math.abs(u - 0.25);
          if (t > 1.065) return col("#c98d68");
          if (t > 0.98) return col(WHITE);
          if (t > 0.15 && f < 0.035 + (t - 0.15) * 0.09) return col(f < 0.02 ? "#c8102e" : WHITE);
          return col("#3a3768");
        }
        return col("#ffffff");
      },
      this.stops.map((s) => (bug ? (s.t + 0.42) / 1.54 : (s.t + 0.15) / 1.15)),
    );
    this.mesh(this.torso.geo, { id: bug ? 34 : 16, vertexColors: true, metal: me ? 0.45 : 0, jelly: bug ? 1 : 0, map: me ? jacketMap() : bug ? gummyMap() : null }, this.body);
    if (!bug) {
      this.hips = new Loft(6, 20, undefined, () => col(me ? WHITE : "#2b2a4c"));
      this.mesh(this.hips.geo, { id: 10, vertexColors: true }, this.body);
    }

    this.footF = this.shoe(skin.shoe, skin.sole, me);
    this.footB = this.shoe(skin.shoe, skin.sole, me);
    this.mesh(kind === "referee" ? openHand() : fist(bug ? 1.4 : 1.06), { color: skin.glove, id: 22, line: 0.5 }, this.handW);
    this.mesh(bug ? fist(1.35) : openHand(), { color: me ? SKIN : skin.glove, id: 23, line: 0.5 }, this.handO);
    this.body.add(this.handW, this.handO, this.headG, this.maskG, this.sabre);
    if (me) {
      this.manHead("calm", "#1c1622");
      this.maskShape("#ffffff", WHITE, maskMesh(), 0.156);
      this.cord = new Rod(16, () => 0.0085, 6);
      this.mesh(this.cord.loft.geo, { id: 30, color: "#ffc94a" }, this.body);
    }
    if (kind === "referee") this.manHead("ref", "#8d8aa8");
    if (bug) this.bugParts();
    if (kind !== "referee") this.buildSabre(bug);
  }

  private skins(kind: Kind) {
    if (kind === "bug") {
      // rubber-hose limbs, white gloves, big trainers
      const c = "#ff4a63", sock = "#fff6ea", band = "#ffc94a";
      return {
        leg: [
          { t: 0, r: 0.088, c }, { t: 0.5, r: 0.072, c }, { t: 1, r: 0.066, c }, { t: 1.42, r: 0.062, c }, { t: 1.44, r: 0.078, c: sock }, { t: 1.54, r: 0.08, c: sock }, { t: 1.55, r: 0.08, c: band },
          { t: 1.63, r: 0.079, c: band }, { t: 1.64, r: 0.079, c: sock }, { t: 1.86, r: 0.074, c: sock }, { t: 2, r: 0.062, c: sock },
        ] as Stop[],
        arm: [
          { t: 0, r: 0.004, c }, { t: 0.02, r: 0.056, c }, { t: 0.1, r: 0.07, c }, { t: 0.6, r: 0.06, c }, { t: 1, r: 0.056, c }, { t: 1.62, r: 0.052, c }, { t: 1.64, r: 0.078, c: sock }, { t: 1.7, r: 0.084, c: sock }, { t: 1.78, r: 0.078, c: sock }, { t: 2, r: 0.05, c: sock },
        ] as Stop[],
        shoe: "#ffc94a", sole: "#fff6ea", glove: "#fff6ea",
      };
    }
    if (kind === "referee") {
      const s = "#3a3768", tr = "#2b2a4c";
      return {
        leg: [{ t: 0, r: 0.098, c: tr }, { t: 0.5, r: 0.09, c: tr }, { t: 1, r: 0.072, c: tr }, { t: 1.5, r: 0.068, c: tr }, { t: 1.93, r: 0.074, c: tr }, { t: 1.98, r: 0.076, c: tr }, { t: 2, r: 0.05, c: tr }] as Stop[],
        arm: [
          { t: 0, r: 0.004, c: s }, { t: 0.02, r: 0.052, c: s }, { t: 0.1, r: 0.074, c: s }, { t: 0.5, r: 0.066, c: s }, { t: 0.92, r: 0.058, c: s }, { t: 1, r: 0.062, c: s }, { t: 1.1, r: 0.056, c: s }, { t: 1.82, r: 0.052, c: s }, { t: 1.84, r: 0.044, c: WHITE }, { t: 1.96, r: 0.042, c: WHITE }, { t: 2, r: 0.03, c: "#c98d68" },
        ] as Stop[],
        shoe: "#14122a", sole: "#0b0a17", glove: "#c98d68",
      };
    }
    const w = WHITE, a = LAME, cuff = "#ffffff";
    return {
      // loose breeches gathered under the knee, then long socks with a navy band
      leg: [
        { t: 0, r: 0.112, c: w }, { t: 0.15, r: 0.12, c: w }, { t: 0.45, r: 0.11, c: w }, { t: 0.72, r: 0.092, c: w }, { t: 0.86, r: 0.088, c: w }, { t: 0.93, r: 0.081, c: w }, { t: 1, r: 0.089, c: w }, { t: 1.07, r: 0.08, c: w }, { t: 1.15, r: 0.084, c: w },
        { t: 1.2, r: 0.074, c: w }, { t: 1.205, r: 0.062, c: NAVY }, { t: 1.27, r: 0.066, c: NAVY }, { t: 1.272, r: 0.067, c: w }, { t: 1.31, r: 0.07, c: w }, { t: 1.312, r: 0.07, c: NAVY },
        { t: 1.36, r: 0.0715, c: NAVY }, { t: 1.362, r: 0.0715, c: w }, { t: 1.46, r: 0.069, c: w }, { t: 1.62, r: 0.057, c: w }, { t: 1.8, r: 0.045, c: w }, { t: 1.92, r: 0.042, c: w }, { t: 2, r: 0.044, c: w },
      ] as Stop[],
      // sleeve with folds at the elbow, then the glove's flared cuff over it
      arm: [
        { t: 0, r: 0.004, c: a }, { t: 0.02, r: 0.05, c: a }, { t: 0.09, r: 0.076, c: a }, { t: 0.3, r: 0.074, c: a }, { t: 0.6, r: 0.066, c: a }, { t: 0.76, r: 0.063, c: a }, { t: 0.84, r: 0.068, c: a }, { t: 0.9, r: 0.06, c: a },
        { t: 0.97, r: 0.069, c: a }, { t: 1.04, r: 0.06, c: a }, { t: 1.12, r: 0.066, c: a }, { t: 1.24, r: 0.059, c: a }, { t: 1.44, r: 0.054, c: a }, { t: 1.46, r: 0.074, c: cuff }, { t: 1.5, r: 0.075, c: cuff }, { t: 1.76, r: 0.05, c: cuff }, { t: 1.92, r: 0.04, c: cuff }, { t: 2, r: 0.038, c: cuff },
      ] as Stop[],
      shoe: "#f4f1fb", sole: "#2f62e8", glove: "#ffffff",
    };
  }

  private mesh(geo: THREE.BufferGeometry, o: ToonOpts, parent: THREE.Object3D) {
    const m = toon({ ...o, holes: this.opt.ghost ?? 0, line: this.opt.ghost ? 0.5 : (o.line ?? 1) });
    this.mats.push(m);
    const mesh = new THREE.Mesh(geo, m);
    mesh.frustumCulled = false;
    parent.add(mesh);
    if (this.opt.shadows) {
      mesh.layers.enable(CAST);
    }
    if (this.opt.mirror) {
      const mir = new THREE.Mesh(geo, toon(o, { mirror: true }));
      mir.frustumCulled = false;
      mir.renderOrder = 5;
      mesh.add(mir);
    }
    return mesh;
  }

  private limb(stops: Stop[], id: number, metal = 0) {
    const l = new Limb(stops, 14);
    this.mesh(l.loft.geo, { id, vertexColors: true, metal: metal * 0.45, jelly: this.kind === "bug" ? 0.8 : 0 }, this.body);
    return l;
  }

  private shoe(c: string, sole: string, stripes: boolean) {
    const g = new THREE.Group();
    const s = new THREE.SphereGeometry(1, 20, 14);
    const p = s.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      // low toe, high heel tab, pinched arch
      const h = y > 0 ? 0.044 + 0.052 * clamp(0.35 - x) : 0.036;
      p.setXYZ(i, x * 0.15 + 0.048, Math.max(y, -0.62) * h + 0.044, z * (0.05 + 0.009 * x - 0.008 * Math.exp(-x * x * 8)));
    }
    s.computeVertexNormals();
    this.mesh(s, { color: c, id: 18 }, g);
    const b = new THREE.CylinderGeometry(1, 1, 0.024, 22);
    const q = b.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < q.count; i++) q.setXYZ(i, q.getX(i) * 0.162 + 0.048, q.getY(i) + 0.013, q.getZ(i) * (0.056 + 0.008 * q.getX(i)));
    this.mesh(b, { color: sole, id: 20 }, g);
    if (stripes)
      for (const z of [-1, 1])
        for (let i = 0; i < 2; i++) {
          const k = new THREE.BoxGeometry(0.016, 0.05, 0.008);
          k.rotateZ(-0.5);
          k.rotateX(z * 0.42);
          k.translate(0.03 + i * 0.034, 0.054, z * 0.045);
          this.mesh(k, { color: "#2f62e8", id: 19, line: 0.2 }, g);
        }
    if (this.kind === "bug") g.scale.set(1.22, 1.35, 1.45);
    this.body.add(g);
    return g;
  }

  private buildSabre(bug: boolean) {
    const g = this.sabre; // blade runs along +y
    const glow = bug ? "#ff8a95" : "#eafff1";
    this.blade = new Rod(12, (t) => lerp(0.0165, 0.0085, t), 6);
    this.mesh(this.blade.loft.geo, { color: glow, id: 26, glow: 0.8, line: 0 }, this.body);
    const steel = bug ? "#ff3b4e" : "#e6eaf8";
    const grip = new THREE.CylinderGeometry(0.0155, 0.018, 0.15, 10);
    grip.translate(0, -0.035, 0);
    const pommel = new THREE.SphereGeometry(0.021, 10, 8);
    pommel.translate(0, -0.115, 0);
    this.mesh(merge([grip, pommel]), { color: "#1b1530", id: 27 }, g);
    // the bell sweeps down into the knuckle bow
    const bell = new THREE.SphereGeometry(0.082, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.44);
    bell.scale(1.04, 0.62, 0.92);
    bell.translate(0.02, 0.006, 0);
    this.mesh(bell, { color: steel, id: 28, metal: 1.4, side: THREE.DoubleSide }, g);
    const bow = new THREE.TorusGeometry(0.076, 0.009, 6, 18, Math.PI * 0.98);
    bow.rotateZ(-Math.PI / 2);
    bow.scale(0.98, 1.0, 3.2);
    bow.translate(0.012, -0.036, 0);
    this.mesh(bow, { color: steel, id: 28, metal: 1.4 }, g);
  }

  private maskShape(main: string, trim: string, map: THREE.Texture, r: number) {
    const g = this.maskG;
    const s = new THREE.SphereGeometry(r, 32, 24);
    const p = s.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) / r, y = p.getY(i) / r, z = p.getZ(i) / r;
      // the mesh comes to a soft keel in front and runs down to the chin
      const keel = x > 0 ? 1.08 + 0.12 * Math.exp(-z * z * 5) : 0.98;
      const jaw = y < 0 ? 1 + 0.2 * -y : 1;
      p.setXYZ(i, r * (x * keel + (y < 0 ? 0.12 * -y : 0)), r * y * 1.16 * jaw, r * z * (0.88 - (y < 0 ? 0.08 * -y : 0)));
    }
    s.computeVertexNormals();
    this.mesh(s, { color: main, id: 40, map }, g);
    const rim = new THREE.TorusGeometry(r * 1.02, r * 0.085, 8, 36);
    rim.scale(0.89, 1.22, 1);
    rim.rotateY(Math.PI / 2);
    rim.translate(-r * 0.1, -r * 0.06, 0);
    const strap = new THREE.TorusGeometry(r * 0.99, r * 0.05, 6, 30, Math.PI);
    strap.rotateX(Math.PI / 2);
    strap.rotateY(Math.PI / 2 + Math.PI);
    strap.scale(1, 1, 0.9);
    strap.translate(0, r * 0.1, 0);
    this.mesh(merge([rim, strap]), { color: trim, id: 42 }, g);
    // bib: a stiff cloth tongue under the chin
    const bib = new THREE.CylinderGeometry(r * 0.72, r * 0.84, r * 0.72, 22, 3, true, -0.35, Math.PI + 0.7);
    const q = bib.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < q.count; i++) {
      const y = q.getY(i) / (r * 0.72);
      const f = clamp(q.getX(i) / (r * 0.86));
      q.setXYZ(i, q.getX(i) + r * 0.1, q.getY(i) - (y < -0.4 ? f * r * 0.34 : 0), q.getZ(i) * 0.95);
    }
    bib.computeVertexNormals();
    bib.translate(r * 0.08, -r * 1.3, 0);
    this.mesh(bib, { color: trim, id: 43, side: THREE.DoubleSide }, g);
  }

  private manHead(look: "calm" | "ref", hair: string) {
    const g = this.headG;
    const R = 0.114;
    const s = new THREE.SphereGeometry(R, 36, 28);
    const p = s.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) / R, y = p.getY(i) / R, z = p.getZ(i) / R;
      const low = clamp(-y - 0.1);
      const front = clamp(x);
      p.setXYZ(
        i,
        R * (x * (0.98 + 0.05 * front * low) + 0.06 * low - (x > 0 && y > -0.02 && y < 0.3 ? 0.03 * front : 0)),
        R * y * (y < 0 ? 1.22 + 0.06 * front : 1.16),
        R * z * 0.83 * (1 - low * 0.3) * (1 - Math.max(0, y - 0.5) * 0.12),
      );
    }
    s.computeVertexNormals();
    this.faceMat = this.mesh(s, { id: 50, map: face(look), line: 0.8 }, g).material as THREE.ShaderMaterial;
    // hair on top: a rough crop that lifts at the front
    const h = new THREE.SphereGeometry(R, 32, 12, 0, Math.PI * 2, 0, Math.PI * 0.4);
    const q = h.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < q.count; i++) {
      const x = q.getX(i) / R, y = q.getY(i) / R, z = q.getZ(i) / R;
      const tuft = look === "ref" ? 0 : 0.045 * Math.sin(Math.atan2(z, x) * 9) * (1 - y) + 0.09 * clamp(x * 1.4) * clamp(y);
      const w = 0.95 + 0.13 * clamp((y - 0.3) * 4);
      q.setXYZ(i, R * (x * w * 1.02 + tuft * 0.5), R * (y * 1.2 + 0.05 + tuft), R * z * w * 0.86);
    }
    h.computeVertexNormals();
    this.mesh(h, { color: hair, id: 50, side: THREE.DoubleSide, line: 0.8 }, g);
    const nose = new THREE.ConeGeometry(0.0165, 0.056, 10);
    nose.scale(1.05, 1, 1);
    nose.rotateZ(0.2);
    nose.translate(0.116, -0.016, 0);
    const tip = new THREE.SphereGeometry(0.0145, 10, 8);
    tip.translate(0.123, -0.038, 0);
    const skin = look === "ref" ? "#c98d68" : SKIN;
    this.mesh(merge([nose, tip]), { color: skin, id: 50, line: 0.35 }, g);
    for (const z of [-1, 1]) {
      const ear = new THREE.TorusGeometry(0.019, 0.0085, 7, 14);
      ear.scale(0.8, 1.25, 1);
      const lobe = new THREE.SphereGeometry(0.017, 10, 8);
      lobe.scale(0.8, 1.2, 0.4);
      const e = merge([ear, lobe]);
      e.rotateY(z * 0.35);
      e.translate(-0.006, -0.002, z * 0.096);
      this.mesh(e, { color: skin, id: 54 }, g);
    }
  }

  private bugParts() {
    const g = this.headG;
    const R = 0.262;
    const red = "#ff4a63";
    const s = new THREE.SphereGeometry(R, 32, 24);
    s.scale(0.98, 0.95, 1.06);
    this.mesh(s, { color: red, id: 60, jelly: 1 }, g);
    /** Point on the face: `a` turns to the side, `b` up; `out` lifts it off the skin. */
    const on = (m: THREE.Object3D, a: number, b: number, out = 1) => {
      const d = V(Math.cos(b) * Math.cos(a) * 0.98, Math.sin(b) * 0.95, Math.cos(b) * Math.sin(a) * 1.06);
      m.position.copy(d).multiplyScalar(R * out);
      m.rotation.set(0, -a, b, "YXZ");
      return m;
    };
    // sweatband: this one trains
    const band = new THREE.TorusGeometry(R * 0.86, 0.03, 10, 40);
    band.rotateX(Math.PI / 2);
    band.scale(0.98, 1.5, 1.06);
    band.translate(0, R * 0.5, 0);
    this.mesh(band, { color: "#fff6ea", id: 61 }, g);
    const stripe = new THREE.TorusGeometry(R * 0.86 + 0.021, 0.011, 8, 40);
    stripe.rotateX(Math.PI / 2);
    stripe.scale(0.98, 1.5, 1.06);
    stripe.translate(0, R * 0.5, 0);
    this.mesh(stripe, { color: "#2f62e8", id: 61, line: 0.4 }, g);
    for (const z of [-1, 1]) {
      const eye = new THREE.Group();
      const white = new THREE.SphereGeometry(0.083, 20, 16);
      white.scale(0.55, 1.18, 0.92);
      this.mesh(white, { color: "#ffffff", id: 62, glow: 0.8, line: 0.7 }, eye);
      const p = new THREE.Group();
      const iris = new THREE.SphereGeometry(0.047, 16, 12);
      iris.scale(0.4, 1.2, 1);
      this.mesh(iris, { color: "#241a4a", id: 63, glow: 0.5, line: 0 }, p);
      for (const [y, w, r] of [[0.02, 0.014, 0.0155], [-0.024, -0.014, 0.008]]) {
        const glint = new THREE.SphereGeometry(r, 8, 6);
        glint.scale(0.5, 1, 1);
        glint.translate(0.016, y, w);
        this.mesh(glint, { color: "#ffffff", id: 63, glow: 1, line: 0 }, p);
      }
      p.position.set(0.036, 0, -z * 0.012);
      eye.add(p);
      this.pupils.push(p);
      g.add(on(eye, z * 0.36, 0.1, 0.97));
      const brow = new THREE.CapsuleGeometry(0.0135, 0.062, 4, 8);
      brow.rotateX(Math.PI / 2);
      const bg = new THREE.Group();
      this.mesh(brow, { color: "#a3173c", id: 64 }, bg);
      g.add(on(bg, z * 0.36, 0.52, 1.1));
      this.brows.push({ m: bg, side: z });
      const cheek = new THREE.SphereGeometry(0.04, 12, 8);
      cheek.scale(0.25, 0.72, 1);
      g.add(on(this.mesh(cheek, { color: "#ff9fae", id: 60, glow: 0.3, line: 0 }, g), z * 0.8, -0.24, 0.985));
      this.antennae.push(
        this.limb(
          [{ t: 0, r: 0.02, c: red }, { t: 1, r: 0.016, c: red }, { t: 2, r: 0.014, c: red }],
          66,
        ),
      );
      this.bobbles.push(this.mesh(new THREE.SphereGeometry(0.056, 18, 14), { color: "#ffc94a", id: 67, jelly: 1 }, this.body));
      // two little sugar-paper wings, far too small to fly with
      const film = new THREE.CircleGeometry(1, 28);
      film.scale(0.135, 0.2, 1);
      film.translate(z * 0.1, 0.17, 0);
      const fg = new THREE.Group();
      this.mesh(film, { color: "#dff6ff", id: 38, side: THREE.DoubleSide, glow: 0.45 }, fg);
      this.body.add(fg);
      this.wings.push({ film: fg, side: z });
    }
    // a grin with one tooth when it is winning, a small round "oh" when it is not
    const grin = new THREE.SphereGeometry(0.066, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
    grin.scale(0.32, 0.95, 1.25);
    const gg = new THREE.Group();
    this.mesh(grin, { color: "#7a1030", id: 65, glow: 0.3, side: THREE.DoubleSide }, gg);
    const lid = new THREE.CircleGeometry(0.066, 20);
    lid.rotateX(-Math.PI / 2);
    lid.scale(0.32, 1, 1.25);
    this.mesh(lid, { color: "#7a1030", id: 65, glow: 0.3, side: THREE.DoubleSide, line: 0 }, gg);
    const tooth = new THREE.BoxGeometry(0.016, 0.026, 0.03);
    tooth.translate(0.018, -0.014, 0.016);
    this.mesh(tooth, { color: "#ffffff", id: 65, glow: 0.5, line: 0 }, gg);
    g.add(on(gg, 0, -0.3, 0.965));
    const oh = new THREE.SphereGeometry(0.034, 16, 12);
    oh.scale(0.4, 1.2, 1);
    const og = this.mesh(oh, { color: "#7a1030", id: 65, glow: 0.3 }, g);
    on(og, 0, -0.38, 0.985);
    this.mouth = { grin: gg, oh: og };
  }

  /** The blade tip for a pose without building the body: used for trails and for the whip of the blade. */
  tipAt(p: Pose, at: Placement, target: Target, out: THREE.Vector3, base: THREE.Vector3) {
    const hand = V(p.px + p.hand[0], p.py + p.hand[1], p.pz + p.hand[2]);
    const dir = this.bladeDir(p, at, hand, target);
    base.copy(hand).addScaledVector(dir, 0.34);
    out.copy(hand).addScaledVector(dir, BLADE + 0.05);
    for (const v of [out, base]) v.applyAxisAngle(UP, at.yaw).add(V(at.x, at.y ?? 0, at.z ?? 0));
  }

  private bladeDir(p: Pose, at: Placement, hand: THREE.Vector3, target: Target) {
    const dir = V(...p.blade).normalize();
    if (target && p.aim > 0) {
      const t = target.clone().sub(V(at.x, at.y ?? 0, at.z ?? 0)).applyAxisAngle(UP, -at.yaw).sub(hand).normalize();
      dir.lerp(t, p.aim).normalize();
    }
    return dir;
  }

  /** `time` drives breathing only; everything else comes from the pose. */
  update(p: Pose, at: Placement, target: Target, time: number, act: Acting = {}) {
    const g = this.group;
    const { d } = this;
    const bug = this.kind === "bug", me = this.kind === "panos";
    const ex = act.explode ?? 0;
    g.position.set(at.x, at.y ?? 0, at.z ?? 0);
    g.rotation.y = at.yaw;
    const beat = Math.sin(time * 5.2 + (bug ? 1.3 : 0));
    const P = V(p.px, p.py + p.idle * 0.018 * beat, p.pz);
    const spineDir = V(Math.sin(p.lean), Math.cos(p.lean), p.side).normalize();
    const axis = (yaw: number) => V(Math.sin(yaw), 0, Math.cos(yaw)); // weapon side
    const hipX = axis(p.twist * 0.55);
    const chX = axis(p.twist);
    const N = P.clone().addScaledVector(spineDir, d.spine);
    const front = V().crossVectors(spineDir, chX).normalize();

    // legs
    const leg = (limb: Limb, foot: THREE.Object3D, f: Pose["ff"], pitch: number, side: number, yaw: number) => {
      const hip = P.clone().addScaledVector(hipX, side * d.hip).add(V(0, -0.02, 0));
      const heel = V(f[0], f[1] + 0.08 + Math.abs(pitch) * 0.04, f[2]);
      const pole = V(Math.cos(yaw) + 0.1, 0.35, -Math.sin(yaw));
      const knee = V(), ank = V();
      reach(hip, heel, d.thigh, d.shin, pole, knee, ank);
      limb.update(hip, knee, ank, V(Math.sin(yaw), 0, Math.cos(yaw)));
      foot.position.set(ank.x, ank.y - 0.08, ank.z);
      foot.rotation.set(0, yaw, pitch, "YXZ");
    };
    const wide = Math.min(1, Math.abs(p.ff[0] - p.bf[0]) / 0.6);
    leg(this.legF, this.footF, p.ff, p.fp, 1, 0);
    leg(this.legB, this.footB, p.bf, p.bp, -1, lerp(0.15, 1.35, wide));

    // torso
    const sq = act.squash ?? 0;
    const breathe = 1 + p.idle * 0.014 * Math.sin(time * 2.6);
    const ring = (t: number) => {
      const w = clamp(t);
      const x = hipX.clone().lerp(chX, w).normalize();
      const k = p.lean * (0.55 + 0.45 * w);
      const bend = V(Math.sin(k), Math.cos(k), p.side).normalize();
      return { c: P.clone().addScaledVector(bend, t * d.spine), x, z: V().crossVectors(bend, x).normalize() };
    };
    this.stops.forEach((s, i) => this.torso.set(i, { ...ring(s.t), rx: s.rx * breathe * (1 + sq), rz: s.rz * breathe * (1 + sq) }));
    this.torso.done();
    if (this.hips) {
      const H = [[-0.34, 0.02, 0.02], [-0.3, 0.13, 0.11], [-0.2, 0.172, 0.142], [-0.06, 0.176, 0.15], [0.06, 0.165, 0.138], [0.12, 0.1, 0.1]];
      H.forEach(([t, rx, rz], i) => this.hips!.set(i, { ...ring(t), rx, rz }));
      this.hips.done();
    }

    // arms
    const S = N.clone().addScaledVector(spineDir, bug ? -0.14 : -0.066);
    const shW = S.clone().addScaledVector(chX, d.sh);
    const shO = S.clone().addScaledVector(chX, -d.sh);
    // shoulders reach with the hands
    const pull = (sh: THREE.Vector3, h: THREE.Vector3) => sh.addScaledVector(h.clone().sub(sh).normalize(), 0.045);
    const hw = P.clone().add(V(...p.hand));
    const ho = P.clone().add(V(...p.off));
    pull(shW, hw);
    pull(shO, ho);
    const el = V(), wr = V();
    reach(shW, hw, d.upper, d.fore, V(-0.35, -0.8, 0.55), el, wr);
    this.armW.update(shW, el, wr, V(0.2, 0.2, 1));
    const dir = this.bladeDir(p, at, wr, target);
    const palm = wr.clone().addScaledVector(V().subVectors(wr, el).normalize(), 0.04);
    const gripAt = palm.clone().addScaledVector(KIT.sabre, ex);
    palm.addScaledVector(KIT.glove, ex);
    this.sabre.position.copy(gripAt);
    // the guard faces away from the wrist
    const out = V().subVectors(palm, wr).normalize().lerp(V(1, 0, 0.4), 0.45);
    const qx = out.addScaledVector(dir, -out.dot(dir));
    if (qx.lengthSq() < 0.02) qx.set(0, 0, 1).addScaledVector(dir, -dir.z);
    qx.normalize();
    const qz = V().crossVectors(qx, dir).normalize();
    this.sabre.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(qx, dir, qz));
    this.handW.position.copy(palm);
    if (this.kind === "referee") {
      const fd = V().subVectors(wr, el).normalize();
      this.handW.quaternion.setFromUnitVectors(UP, fd);
    } else this.handW.quaternion.copy(this.sabre.quaternion);
    const lag = V();
    if (act.lag) lag.copy(act.lag).applyAxisAngle(UP, -at.yaw);
    const tipPos = V();
    if (this.blade) {
      const curve = (t: number, o: THREE.Vector3) => o.copy(gripAt).addScaledVector(dir, 0.03 + t * (BLADE + 0.02)).addScaledVector(lag, t * t);
      this.blade.update(curve);
      curve(1, tipPos);
    }

    const el2 = V(), wr2 = V();
    reach(shO, ho, d.upper, d.fore, V(-0.5, -0.5, -0.6), el2, wr2);
    this.armO.update(shO, el2, wr2, V(0.2, 0.2, 1));
    const fo = V().subVectors(wr2, el2).normalize();
    this.handO.position.copy(wr2).addScaledVector(fo, 0.015);
    this.handO.quaternion.setFromUnitVectors(UP, fo);

    // head and mask: the eyes stay on the opponent while the body leans
    const hd = N.clone().addScaledVector(spineDir, bug ? 0.24 - sq * 0.3 : 0.152).add(V(0.025, 0.02, 0));
    this.headG.position.copy(hd);
    this.headG.rotation.set(p.side * 0.5, p.hy + (act.look ?? 0), p.hp * 0.8 - p.lean * 0.25, "YXZ");
    if (bug) this.headG.scale.set(1 + sq, 1 - sq, 1 + sq);
    const m = p.mask;
    const tucked = wr2.clone().add(V(0.05, 0.06, -0.12));
    const lift = Math.sin(Math.PI * Math.min(1, m)) * 0.22;
    this.maskG.position.lerpVectors(hd, tucked, m).add(V(lift, lift, 0)).addScaledVector(KIT.mask, ex);
    this.maskG.rotation.set(m * 0.5 + p.side * 0.5 * (1 - m), lerp(p.hy, 0.5, m) + ex * 0.4, this.headG.rotation.z + m * 0.7, "YXZ");
    if (me && this.faceMat) this.faceMat.uniforms.uMap.value = face(act.grin ? "grin" : "calm");

    if (this.cord) {
      const waist = P.clone().addScaledVector(front, -0.17).add(V(0, 0.02, 0));
      const c1 = waist.clone().add(V(-0.16, -0.52, 0));
      const c2 = V(p.bf[0] - 0.5, 0.02, -0.18);
      const end = V(p.bf[0] - 1.9, 0.014, -0.12);
      this.cord.update((t, o) => {
        const u = 1 - t;
        o.set(0, 0, 0).addScaledVector(waist, u * u * u).addScaledVector(c1, 3 * u * u * t).addScaledVector(c2, 3 * u * t * t).addScaledVector(end, t * t * t);
        o.y = Math.max(o.y, 0.012);
      });
      this.kit.cord.copy(waist).lerp(c1, 0.3);
    }
    if (bug) {
      const shock = act.shock ?? 0;
      const flap = act.wings ?? 0;
      const basis = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(chX, spineDir, V().crossVectors(chX, spineDir)));
      for (const w of this.wings) {
        w.film.position.copy(P).addScaledVector(spineDir, 0.5 * d.spine).addScaledVector(front, -0.27);
        const beatW = Math.sin(time * (flap > 0.1 ? 44 : 5)) * (0.1 + flap * 0.4);
        w.film.quaternion.copy(basis).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.25, w.side * (0.35 + beatW), -w.side * (0.75 - flap * 0.35))));
      }
      for (const l of this.brows) {
        l.m.rotation.x = l.side * lerp(-0.3, 0.38, shock);
        l.m.position.y = 0.262 * 0.95 * 1.1 * Math.sin(lerp(0.5, 0.66, shock));
      }
      const blink = Math.sin(time * 1.1) > 0.985 ? 0.12 : 1;
      for (const q of this.pupils) {
        q.scale.setScalar(lerp(1, 0.55, shock));
        q.scale.y *= blink;
      }
      this.mouth!.grin.visible = shock < 0.4;
      this.mouth!.oh.visible = shock >= 0.4;
      this.mouth!.oh.scale.setScalar(0.7 + shock * 0.9);
    }
    this.antennae.forEach((l, i) => {
      const s = i ? 1 : -1;
      const sw = Math.sin(time * 4 + i * 2) * 0.03;
      const whip = lag.x * 0.5;
      const a = hd.clone().add(V(0, 0.21 * (1 - sq), s * 0.1));
      const b = a.clone().add(V(whip * 0.4 - 0.01, 0.1, s * 0.05));
      const c = b.clone().add(V(0.05 + sw + whip, 0.09 + (act.shock ?? 0) * 0.05, s * (0.05 + sw)));
      l.update(a, b, c, V(0, 0, 1));
      this.bobbles[i].position.copy(c);
    });

    // world anchors
    const w = (v: THREE.Vector3, o: THREE.Vector3) => o.copy(v).applyAxisAngle(UP, at.yaw).add(g.position);
    w(this.blade ? tipPos : wr, this.tip);
    w(gripAt, this.guard);
    w(hd, this.head);
    w(N.clone().addScaledVector(spineDir, -0.2), this.chest);
    w(P, this.pelvis);
    w(this.maskG.position, this.kit.mask);
    w(gripAt.clone().addScaledVector(dir, 0.55), this.kit.sabre);
    w(palm, this.kit.glove);
    w(S.clone().addScaledVector(chX, -0.12), this.kit.jacket);
    if (this.cord) w(this.kit.cord.clone(), this.kit.cord);
  }

  /** Flat colour for the ghosts in the FencingRef study. */
  tint(hex: string, glow: number) {
    for (const m of this.mats) {
      m.uniforms.uColor.value.set(hex);
      m.uniforms.uGlow.value = glow;
    }
  }

  dispose() {
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
  }
}

/** The winning touch: the Bug bursts into a shower of square sweets, the pixels it was made of. */
export class Shatter {
  readonly mesh: THREE.InstancedMesh;
  private seeds: { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Vector3; s: number }[] = [];
  constructor(count = 760) {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    this.mesh = new THREE.InstancedMesh(geo, toon({ id: 80, jelly: 0.9, glow: 0.12, line: 0.35 }), count);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.layers.enable(CAST);
    const red = ["#ff4a63", "#ff6b7f", "#c81e4a"].map(col), cream = ["#ffd9b0", "#ffc94a", "#fff6ea"].map(col), dark = ["#ff4a63", "#ffc94a", "#3cff7a", "#6fd3e0"].map(col);
    for (let i = 0; i < count; i++) {
      // most of it body, some head, some legs: it still reads as the Bug for the first instant
      const k = hash(i + 9);
      const a = hash(i) * 6.283, u = hash(i + 0.31) * 2 - 1, q = Math.cbrt(0.4 + 0.6 * hash(i + 0.7));
      const s = Math.sqrt(1 - u * u);
      const p = k < 0.7 ? V(Math.cos(a) * s * 0.36 * q, 0.96 + u * 0.4 * q, Math.sin(a) * s * 0.33 * q) : k < 0.86 ? V(Math.cos(a) * s * 0.2 * q, 1.52 + u * 0.23 * q, Math.sin(a) * s * 0.18 * q) : V((hash(i + 3) - 0.5) * 0.7, hash(i + 5) * 0.6, (hash(i + 4) - 0.5) * 0.3);
      const pal = k > 0.7 ? dark : p.x < -0.12 ? cream : red;
      const v = V(1.0 + hash(i + 1.1) * 5.6, 0.8 + hash(i + 2.2) * 5.2 + u * 1.6, (hash(i + 3.3) - 0.5) * 6.4);
      this.seeds.push({ p, v, r: V(hash(i + 4) * 9, hash(i + 5) * 9, hash(i + 6) * 9), s: 0.055 + hash(i + 7) * 0.065 });
      this.mesh.setColorAt(i, pal[Math.floor(hash(i + 8) * pal.length)]);
    }
  }
  /** `t` in seconds since the hit. */
  update(t: number, at: THREE.Vector3) {
    this.mesh.visible = t > 0;
    if (t <= 0) return;
    const o = new THREE.Object3D();
    this.seeds.forEach((b, i) => {
      const drag = (1 - Math.exp(-1.5 * t)) / 1.5;
      let y = b.p.y + b.v.y * drag - 4.4 * t * t * 0.62;
      const land = b.s / 2 + 0.006;
      const down = y < land;
      if (down) y = land;
      o.position.set(at.x + b.p.x + b.v.x * drag, at.y + y, at.z + b.p.z + b.v.z * drag);
      if (down && (Math.abs(o.position.z) > 1.25 || o.position.x > 7.8)) o.position.y = -0.34 + land;
      const k = down ? 0 : Math.min(t, 2);
      o.rotation.set(b.r.x * k, b.r.y * k, b.r.z * k);
      o.scale.setScalar(b.s);
      o.updateMatrix();
      this.mesh.setMatrixAt(i, o.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
