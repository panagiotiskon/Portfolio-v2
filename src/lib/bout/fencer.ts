// The rig and the three characters on it: Panagiotis, the Bug and the referee.
import * as THREE from "three";
import type { Kit, PartName } from "./kit";
import { curve, densify, Limb, Loft, merge, reach, Rod, type Stop } from "./loft";
import { clamp, hash, lerp } from "./math";
import { light, toon, type ToonOpts } from "./materials";
import type { Pose } from "./poses";
import { gummyMap, jacketMap, legMap, maskMesh, sleeveMap } from "./textures";

export type Kind = "panos" | "bug" | "referee";
type Placement = { x: number; y?: number; z?: number; yaw: number };
export type Target = THREE.Vector3 | null;
/** What a pose does not cover: whip of the blade, the exploded kit, the Bug's mood. */
export type Acting = { lag?: THREE.Vector3; explode?: number; shock?: number; wings?: number; squash?: number; grin?: boolean; look?: number; gaze?: number };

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

const HT = [-0.34, -0.3, -0.2, -0.06, 0.06, 0.12];
const HIP = { rx: curve(HT, [0.02, 0.12, 0.17, 0.176, 0.165, 0.1]), rz: curve(HT, [0.02, 0.1, 0.14, 0.15, 0.138, 0.1]) };

/** Light in the shape of a body: bright at the edges, scan lines running up it. */
const hologram = (hex: string, body: number) => {
  const m = light(
    `uniform vec3 uHolo; uniform float uBody; void main(){ float e = 1. - abs(dot(normalize(vN), normalize(vV)));
      float a = pow(e, 1.5) * 1.25 + uBody + .09 * step(.6, fract(gl_FragCoord.y * .16 - uTime * 2.));
      o0 = vec4(uHolo * a, a * .28); o1 = vec4(0.); }`,
    { uHolo: { value: new THREE.Color(hex) }, uBody: { value: body } },
    undefined,
    true,
  );
  // dark glass: most of what is behind it is held back
  m.blendDst = m.blendDstAlpha = THREE.ConstantAlphaFactor;
  return m;
};

/** Where the spine of the Bug is cut into frames: heights above the hips in the sculpt. */
const JELLY = { lo: -0.25, hi: 0.42, n: 9, head: 0.58, eye: 0.63 };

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
  private eyes: THREE.Object3D[] = [];
  private skull: { geo: THREE.BufferGeometry; rest: Float32Array; smile: Float32Array; k: number } | null = null;
  private jelly: { geo: THREE.BufferGeometry; pos: Float32Array; nor: Float32Array } | null = null;
  /** His own hand, when the glove has lifted off it. */
  private bare: THREE.Object3D | null = null;
  private antennae: Limb[] = [];
  private d: { thigh: number; shin: number; upper: number; fore: number; spine: number; sh: number; hip: number };
  private cord: Rod | null = null;

  /** `ghost`: a hologram in this colour, built from fewer rings. */
  constructor(readonly kind: Kind, private art: Kit, private opt: { ghost?: string; shadows?: boolean; mirror?: boolean } = {}) {
    const bug = kind === "bug", me = kind === "panos";
    this.d = bug
      ? { thigh: 0.41, shin: 0.43, upper: 0.35, fore: 0.35, spine: 0.5, sh: 0.22, hip: 0.15 }
      : { thigh: 0.47, shin: 0.47, upper: 0.31, fore: 0.28, spine: 0.52, sh: 0.185, hip: 0.09 };
    this.group.add(this.body);

    const skin = this.skins(kind);
    const fine = !this.opt.ghost;
    this.legF = this.limb(skin.leg, 10, { map: me ? legMap() : null, seed: 0.4 });
    this.legB = this.limb(skin.leg, me ? 10 : 12, { map: me ? legMap() : null, seed: 2.3 });
    this.armW = this.limb(skin.arm, 14, { map: me ? sleeveMap() : null, seed: 1.1 });
    this.armO = this.limb(skin.arm, 15, { map: me ? sleeveMap() : null, seed: 3.7 });

    if (bug) {
      const src = art.parts["bug-body"];
      const geo = src.clone();
      this.jelly = { geo, pos: src.attributes.position.array as Float32Array, nor: src.attributes.normal.array as Float32Array };
      this.mesh(geo, { id: 34, jelly: 1, map: gummyMap(), vertexColors: true }, this.body);
      this.stops = [];
      this.torso = new Loft(2, 3);
    } else {
      const rough = TORSO[kind];
      const ts = fine ? densify(rough.map((s) => s.t), 0.026) : rough.map((s) => s.t);
      const order = rough.map((_, i) => i);
      // the turned-under hem runs down before it runs up, so the curve reads by index
      const rx = curve(order, rough.map((s) => s.rx)), rz = curve(order, rough.map((s) => s.rz));
      const where = (k: number) => {
        // position of ring k between the authored rings
        let seen = -1;
        for (let i = 0, j = 0; i < rough.length; i++) {
          const next = i + 1 < rough.length && fine ? Math.max(1, Math.ceil((rough[i + 1].t - rough[i].t) / 0.026)) : 1;
          if (k < j + next) { seen = i + (k - j) / next; break; }
          j += next;
        }
        return seen < 0 ? rough.length - 1 : seen;
      };
      this.stops = ts.map((t, k) => ({ t, rx: rx(where(k)), rz: rz(where(k)) }));
      const collar = me ? 0.985 : 9;
      this.torso = new Loft(
        this.stops.length, fine ? 44 : 20, undefined,
        (i, u) => {
          const t = this.stops[i].t;
          if (me) return col(t > 1.121 ? SKIN : t > collar ? WHITE : "#ffffff");
          const f = Math.abs(u - 0.25);
          if (t > 1.065) return col("#cf9670");
          if (t > 0.98) return col(WHITE);
          if (t > 0.15 && f < 0.035 + (t - 0.15) * 0.09) return col(f < 0.02 ? "#c8102e" : WHITE);
          return col("#3a3768");
        },
        // the neck borrows a plain patch of the print
        this.stops.map((s) => (s.t > 1.121 ? 0.45 : (s.t + 0.15) / 1.15)),
      );
      this.mesh(this.torso.geo, { id: 16, vertexColors: true, metal: me ? 0.12 : 0, map: me ? jacketMap() : null }, this.body);
      this.hips = new Loft(fine ? 16 : 6, fine ? 32 : 16, undefined, () => col(me ? WHITE : "#2b2a4c"));
      this.mesh(this.hips.geo, { id: 10, vertexColors: true }, this.body);
    }

    this.footF = this.part(bug ? "bug-shoe" : me ? "shoe" : "ref-shoe", { id: 18, jelly: bug ? 0.35 : 0 });
    this.footB = this.part(bug ? "bug-shoe" : me ? "shoe" : "ref-shoe", { id: 19, jelly: bug ? 0.35 : 0 });
    this.body.add(this.footF, this.footB);
    this.handW.add(this.part(bug ? "bug-fist" : me ? "glove" : "ref-hand", { id: 22, line: 0.7, skin: me || bug ? 0 : 1 }));
    this.handO.add(this.part(bug ? "bug-hand" : me ? "hand" : "ref-hand", { id: 23, line: 0.7, skin: bug ? 0 : 1 }));
    this.body.add(this.handW, this.handO, this.headG, this.maskG, this.sabre);
    if (me) {
      if (fine) this.body.add((this.bare = this.part("hand", { id: 23, line: 0.7, skin: 1 })));
      this.manHead("panos-head", "panos-hair", art.faces.panos, "#2a160e");
      this.maskShape("#ffffff", WHITE, maskMesh(), 0.156);
      if (fine) {
        this.cord = new Rod(24, () => 0.0085, 6);
        this.mesh(this.cord.loft.geo, { id: 30, color: "#ffc94a", metal: 0.5 }, this.body);
      }
    }
    if (kind === "referee") this.manHead("referee-head", "referee-hair", art.faces.referee, "#3c4a68");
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
        leg: [{ t: 0, r: 0.098, c: tr, f: 0.6 }, { t: 0.5, r: 0.09, c: tr, f: 1 }, { t: 1, r: 0.074, c: tr, f: 1 }, { t: 1.5, r: 0.068, c: tr, f: 1 }, { t: 1.93, r: 0.072, c: tr, f: 1 }, { t: 1.98, r: 0.076, c: tr }, { t: 2, r: 0.05, c: tr }] as Stop[],
        arm: [
          { t: 0, r: 0.062, c: s }, { t: 0.1, r: 0.076, c: s, f: 0.4 }, { t: 0.5, r: 0.066, c: s, f: 1 }, { t: 1, r: 0.06, c: s, f: 1 }, { t: 1.82, r: 0.052, c: s, f: 0.6 }, { t: 1.84, r: 0.044, c: WHITE }, { t: 1.96, r: 0.042, c: WHITE }, { t: 2, r: 0.03, c: "#c98d68" },
        ] as Stop[],
        shoe: "#14122a", sole: "#0b0a17", glove: "#c98d68",
      };
    }
    const w = WHITE, a = LAME, cuff = "#ffffff";
    return {
      // loose breeches gathered under the knee, then long socks with a navy band
      leg: [
        { t: 0, r: 0.108, c: w, f: 0.6 }, { t: 0.15, r: 0.114, c: w, f: 1 }, { t: 0.45, r: 0.103, c: w, f: 1.2 }, { t: 0.72, r: 0.09, c: w, f: 1.2 }, { t: 1, r: 0.082, c: w, f: 1.2 }, { t: 1.12, r: 0.083, c: w, f: 1 },
        { t: 1.19, r: 0.072, c: w, f: 0.3 }, { t: 1.205, r: 0.061, c: NAVY }, { t: 1.27, r: 0.066, c: NAVY }, { t: 1.272, r: 0.067, c: w }, { t: 1.31, r: 0.07, c: w }, { t: 1.312, r: 0.07, c: NAVY },
        { t: 1.36, r: 0.0715, c: NAVY }, { t: 1.362, r: 0.0715, c: w }, { t: 1.46, r: 0.069, c: w }, { t: 1.62, r: 0.057, c: w }, { t: 1.8, r: 0.045, c: w }, { t: 1.92, r: 0.042, c: w }, { t: 2, r: 0.044, c: w },
      ] as Stop[],
      // sleeve with folds at the elbow, then the glove's flared cuff over it
      arm: [
        { t: 0, r: 0.066, c: a }, { t: 0.1, r: 0.08, c: a, f: 0.2 }, { t: 0.3, r: 0.075, c: a, f: 0.9 }, { t: 0.6, r: 0.067, c: a, f: 1 }, { t: 0.9, r: 0.063, c: a, f: 1 },
        { t: 1.1, r: 0.062, c: a, f: 1 }, { t: 1.24, r: 0.058, c: a, f: 0.8 }, { t: 1.44, r: 0.054, c: a, f: 0.2 }, { t: 1.46, r: 0.074, c: cuff }, { t: 1.5, r: 0.075, c: cuff }, { t: 1.76, r: 0.05, c: cuff }, { t: 1.92, r: 0.04, c: cuff }, { t: 2, r: 0.038, c: cuff },
      ] as Stop[],
      shoe: "#f4f1fb", sole: "#2f62e8", glove: "#ffffff",
    };
  }

  private mesh(geo: THREE.BufferGeometry, o: ToonOpts, parent: THREE.Object3D) {
    const ghost = this.opt.ghost;
    const m = ghost ? hologram(ghost, o.glow ? 0.9 : 0.1) : toon(o);
    const mesh = new THREE.Mesh(geo, m);
    mesh.frustumCulled = false;
    if (ghost) mesh.renderOrder = 18;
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
  /** A sculpted part in a group of its own. */
  private part(name: PartName, o: ToonOpts) {
    const g = new THREE.Group();
    this.mesh(this.art.parts[name], { vertexColors: true, ...o }, g);
    return g;
  }

  private limb(stops: Stop[], id: number, o: { map?: THREE.Texture | null; seed?: number } = {}) {
    const l = new Limb(stops, this.opt.ghost ? 10 : 22, !this.opt.ghost, o.seed);
    this.mesh(l.loft.geo, { id, vertexColors: true, map: o.map, jelly: this.kind === "bug" ? 0.8 : 0 }, this.body);
    return l;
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
    this.mesh(bell, { color: steel, id: 28, metal: 1.5, side: THREE.DoubleSide }, g);
    const bow = new THREE.TorusGeometry(0.076, 0.009, 6, 18, Math.PI * 0.98);
    bow.rotateZ(-Math.PI / 2);
    bow.scale(0.98, 1.0, 3.2);
    bow.translate(0.012, -0.036, 0);
    this.mesh(bow, { color: steel, id: 28, metal: 1.5 }, g);
  }

  private maskShape(main: string, trim: string, map: THREE.Texture, r: number) {
    const g = this.maskG;
    const s = new THREE.SphereGeometry(r, 48, 36);
    const p = s.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) / r, y = p.getY(i) / r, z = p.getZ(i) / r;
      // the mesh comes to a soft keel in front and runs down to the chin
      const keel = x > 0 ? 1.08 + 0.12 * Math.exp(-z * z * 5) : 0.98;
      const jaw = y < 0 ? 1 + 0.2 * -y : 1;
      p.setXYZ(i, r * (x * keel + (y < 0 ? 0.12 * -y : 0)), r * y * 1.16 * jaw, r * z * (0.88 - (y < 0 ? 0.08 * -y : 0)));
    }
    s.computeVertexNormals();
    this.mesh(s, { color: main, id: 40, map, metal: 0.35 }, g);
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

  private manHead(head: PartName, hair: PartName, face: THREE.Texture, iris: string) {
    const g = this.headG;
    const src = this.art.parts[head];
    const geo = src.clone();
    const rest = src.attributes.position.array as Float32Array;
    // a smile is the corners of the mouth going up and back, and the cheeks with them
    const smile = new Float32Array(rest.length);
    for (let i = 0; i < rest.length; i += 3) {
      const [x, y, z] = [rest[i], rest[i + 1], rest[i + 2]];
      if (x < 0.02) continue;
      const near = (cy: number, cz: number, r: number) => Math.exp(-((y - cy) ** 2 + (Math.abs(z) - cz) ** 2) / (r * r));
      const corner = near(-0.066, 0.026, 0.015), cheek = near(-0.034, 0.042, 0.02);
      smile[i] = -0.005 * corner + 0.004 * cheek;
      smile[i + 1] = 0.0095 * corner + 0.0045 * cheek;
      smile[i + 2] = Math.sign(z) * 0.0055 * corner;
    }
    this.skull = { geo, rest, smile, k: 0 };
    this.mesh(geo, { id: 50, map: face, vertexColors: true, line: 0.6, skin: 1 }, g);
    this.mesh(this.art.parts[hair], { id: 51, vertexColors: true, line: 0.6, metal: 0.1 }, g);
    for (const z of [-1, 1]) {
      const e = new THREE.Group();
      e.position.set(0.0765, 0, z * 0.036);
      this.mesh(new THREE.SphereGeometry(0.0186, 20, 14), { color: "#f3ecec", id: 52, line: 0.2 }, e);
      const disc = (r: number, x: number, c: string, glow = 0, y = 0, dz = 0) => {
        const d = new THREE.SphereGeometry(r, 16, 12);
        d.scale(0.34, 1, 1);
        d.translate(x, y, dz);
        this.mesh(d, { color: c, id: 52, line: 0, glow }, e);
      };
      disc(0.0092, 0.0168, iris, 0.25);
      disc(0.0048, 0.0192, "#0a0610", 0.4);
      disc(0.0021, 0.0205, "#ffffff", 1, 0.0032, 0.003);
      this.eyes.push(e);
      g.add(e);
    }
  }

  private bugParts() {
    const g = this.headG;
    const R = 0.285;
    const red = "#ff4a63";
    /** Point on the face: `a` turns to the side, `b` up; `out` lifts it off the skin. */
    const on = (m: THREE.Object3D, a: number, b: number, out = 1) => {
      const d = V(Math.cos(b) * Math.cos(a), Math.sin(b) * 0.92, Math.cos(b) * Math.sin(a) * 1.115);
      m.position.copy(d).multiplyScalar(R * out).add(V(-0.012, 0.02, 0));
      m.rotation.set(0, -a, b, "YXZ");
      return m;
    };
    // sweatband: this one trains
    const band = new THREE.TorusGeometry(R * 0.86, 0.03, 10, 40);
    band.rotateX(Math.PI / 2);
    band.scale(1.0, 1.5, 1.115);
    band.translate(-0.012, R * 0.5 + 0.02, 0);
    this.mesh(band, { color: "#fff6ea", id: 61 }, g);
    const stripe = new THREE.TorusGeometry(R * 0.86 + 0.021, 0.011, 8, 40);
    stripe.rotateX(Math.PI / 2);
    stripe.scale(1.0, 1.5, 1.115);
    stripe.translate(-0.012, R * 0.5 + 0.02, 0);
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
    // a bow tie: it dressed up for the final
    const tie = new THREE.Group();
    for (const s of [-1, 1]) {
      const w = new THREE.SphereGeometry(0.06, 16, 12);
      const a = w.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < a.count; i++) {
        const k = clamp((a.getX(i) * s) / 0.06 * 0.5 + 0.5);
        a.setXYZ(i, a.getX(i) * 1.15 + s * 0.066, a.getY(i) * (0.35 + k * 0.85), a.getZ(i) * 0.5);
      }
      w.rotateY(Math.PI / 2);
      w.computeVertexNormals();
      this.mesh(w, { color: "#ffc94a", id: 68, jelly: 0.5 }, tie);
    }
    const knot = new THREE.SphereGeometry(0.028, 14, 10);
    knot.scale(0.8, 1.1, 1);
    this.mesh(knot, { color: "#ff9a2e", id: 69, jelly: 0.5 }, tie);
    tie.position.set(0.222, -0.265, 0);
    g.add(tie);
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

  /** Bends the one-piece sculpt of the Bug along its spine; the head end follows the head. */
  private setJelly(p: Pose, act: Acting, P: THREE.Vector3, spineDir: THREE.Vector3, ring: (t: number) => { c: THREE.Vector3; x: THREE.Vector3; z: THREE.Vector3 }, breathe: number) {
    const { geo, pos, nor } = this.jelly!;
    const sq = act.squash ?? 0;
    const { lo, hi, n, head, eye } = JELLY;
    const frames: number[][] = [];
    for (let i = 0; i < n; i++) {
      const y = lo + ((hi - lo) * i) / (n - 1);
      const r = ring(y / this.d.spine);
      const up = V().crossVectors(r.z, r.x).normalize().negate();
      const w = breathe * (1 + sq * (0.6 + 0.4 * Math.sin(i)));
      frames.push([r.z.x * w, r.z.y * w, r.z.z * w, up.x, up.y, up.z, r.x.x * w, r.x.y * w, r.x.z * w, r.c.x, r.c.y, r.c.z, y]);
    }
    const hd = P.clone().addScaledVector(spineDir, this.d.spine + 0.13 - sq * 0.3).add(V(0.025, 0.02, 0));
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(p.side * 0.5, p.hy + (act.look ?? 0), p.hp * 0.8 - p.lean * 0.25, "YXZ")).elements;
    const a = 1 + sq, b = 1 - sq;
    frames.push([m[0] * a, m[1] * a, m[2] * a, m[4] * b, m[5] * b, m[6] * b, m[8] * a, m[9] * a, m[10] * a, hd.x, hd.y, hd.z, eye]);
    const at = geo.attributes.position.array as Float32Array, an = geo.attributes.normal.array as Float32Array;
    for (let i = 0; i < pos.length; i += 3) {
      const x = pos[i], y = pos[i + 1], z = pos[i + 2];
      let k: number, u: number;
      if (y >= head) { k = n - 1; u = 1; }
      else if (y >= hi) { k = n - 1; u = (y - hi) / (head - hi); u = u * u * (3 - 2 * u); }
      else { const q = Math.max(0, ((y - lo) / (hi - lo)) * (n - 1)); k = Math.min(n - 2, Math.floor(q)); u = q - k; }
      const F = frames[k], G = frames[k + 1], v = 1 - u, yf = y - F[12], yg = y - G[12];
      const nx = nor[i], ny = nor[i + 1], nz = nor[i + 2];
      for (let c = 0; c < 3; c++) {
        at[i + c] = v * (F[c] * x + F[3 + c] * yf + F[6 + c] * z + F[9 + c]) + u * (G[c] * x + G[3 + c] * yg + G[6 + c] * z + G[9 + c]);
        an[i + c] = v * (F[c] * nx + F[3 + c] * ny + F[6 + c] * nz) + u * (G[c] * nx + G[3 + c] * ny + G[6 + c] * nz);
      }
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.normal.needsUpdate = true;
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
    if (this.jelly) this.setJelly(p, act, P, spineDir, ring, breathe);
    else {
      const me = this.kind === "panos", { torso } = this;
      // the side the body folds towards, in the frame of the chest
      const nod = clamp(Math.abs(p.lean) * 1.5 + Math.abs(p.twist) * 0.25, 0, 1);
      this.stops.forEach((s, i) => {
        torso.set(i, { ...ring(s.t), rx: s.rx * breathe, rz: s.rz * breathe });
        if (this.opt.ghost || s.t > 0.97) return;
        for (let j = 0; j <= torso.seg; j++) {
          const u = (j / torso.seg) * Math.PI * 2, cs = Math.cos(u), sn = Math.sin(u);
          // squarer than an ellipse across the shoulders, a chest in front, a hollow down the back
          const top = Math.exp(-(((s.t - 0.74) / 0.2) ** 2));
          let d = 0.011 * top * Math.abs(Math.sin(2 * u));
          d += 0.016 * top * Math.max(0, sn) * Math.exp(-((cs / 0.62) ** 2)) - 0.012 * Math.exp(-(((s.t - 0.5) / 0.3) ** 2)) * Math.max(0, -sn) * Math.exp(-((cs / 0.2) ** 2));
          if (s.t > -0.12) {
            const waist = Math.exp(-(((s.t - 0.16) / 0.17) ** 2)), pit = Math.exp(-(((s.t - 0.7) / 0.14) ** 2)) * Math.abs(cs) ** 3;
            const wob = Math.sin(u * 3 + 1) * 0.6 + Math.sin(u * 2) * 0.8;
            d += waist * (0.25 + nod * (0.4 + 0.6 * Math.max(0, sn))) * (1 - 2 * Math.abs(Math.sin(s.t * 21 + wob))) * 0.0085;
            d += pit * (1 - 2 * Math.abs(Math.sin(s.t * 15 + u * 2.4))) * 0.0065;
            if (me && s.t < 0.02) d += Math.sin(u * 9) * 0.004;
          }
          torso.push(i, j, d);
        }
      });
      if (!this.opt.ghost) torso.resurface();
      torso.done();
    }
    if (this.hips) {
      const n = this.hips.rings;
      for (let i = 0; i < n; i++) {
        const t = -0.34 + (i / (n - 1)) * 0.46;
        const k = ring(t);
        this.hips.set(i, { ...k, rx: HIP.rx(t), rz: HIP.rz(t) });
      }
      this.hips.resurface();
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
    const root = (side: number) => (bug ? undefined : S.clone().addScaledVector(chX, side * 0.085).addScaledVector(spineDir, -0.012));
    this.armW.update(shW, el, wr, V(0.2, 0.2, 1), root(1));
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
    this.handW.scale.setScalar(1 + ex * 0.5);
    if (this.bare) {
      const fd = V().subVectors(wr, el).normalize();
      this.bare.visible = ex > 0.03;
      this.bare.position.copy(wr).addScaledVector(fd, 0.01);
      this.bare.quaternion.setFromUnitVectors(UP, fd);
    }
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
    this.armO.update(shO, el2, wr2, V(0.2, 0.2, 1), root(-1));
    const fo = V().subVectors(wr2, el2).normalize();
    this.handO.position.copy(wr2).addScaledVector(fo, 0.015);
    this.handO.quaternion.setFromUnitVectors(UP, fo);

    // head and mask: the eyes stay on the opponent while the body leans
    const hd = N.clone().addScaledVector(spineDir, bug ? 0.13 - sq * 0.3 : 0.152).add(V(0.025, 0.02, 0));
    this.headG.position.copy(hd);
    this.headG.rotation.set(p.side * 0.5, p.hy + (act.look ?? 0), p.hp * 0.8 - p.lean * 0.25, "YXZ");
    if (bug) this.headG.scale.set(1 + sq, 1 - sq, 1 + sq);
    const m = p.mask;
    const tucked = wr2.clone().add(V(0.05, 0.06, -0.12));
    const lift = Math.sin(Math.PI * Math.min(1, m)) * 0.22;
    this.maskG.position.lerpVectors(hd, tucked, m).add(V(lift, lift, 0)).addScaledVector(KIT.mask, ex);
    this.maskG.rotation.set(m * 0.5 + p.side * 0.5 * (1 - m), lerp(p.hy, 0.5, m) + ex * 0.4, this.headG.rotation.z + m * 0.7, "YXZ");
    // under the mask there is nobody to see, and no hair to poke through the mesh
    if (me) this.headG.visible = m > 0.03 || ex > 0.05;
    if (this.skull) {
      const k = act.grin ? 1 : 0;
      if (k !== this.skull.k) {
        const { geo, rest, smile } = this.skull;
        this.skull.k = k;
        const a = geo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < rest.length; i++) (a.array as Float32Array)[i] = rest[i] + smile[i] * k;
        a.needsUpdate = true;
        geo.computeVertexNormals();
      }
      const blink = Math.sin(time * 0.9) > 0.99 ? 0.1 : 1;
      const dart = Math.sin(Math.floor(time * 0.7) * 12.9) * 0.12;
      for (const e of this.eyes) e.rotation.set(0, dart + (act.gaze ?? 0), blink < 1 ? -0.9 : 0.02);
    }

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
        l.m.position.y = 0.02 + 0.285 * 0.92 * 1.1 * Math.sin(lerp(0.5, 0.66, shock));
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
