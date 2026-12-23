// The rig and the three characters on it: Panagiotis, the Bug and the referee.
import * as THREE from "three";
import { Limb, Loft, reach, type Stop } from "./loft";
import { hash, lerp } from "./math";
import { shadowMaterial, toon, type ToonOpts } from "./materials";
import type { Pose } from "./poses";
import { backNumber, maskMesh, shellMap } from "./textures";

export type Kind = "panos" | "bug" | "referee";
type Placement = { x: number; y?: number; z?: number; yaw: number };
export type Target = THREE.Vector3 | null;

const BLADE = 0.9;
const UP = new THREE.Vector3(0, 1, 0);
const col = (h: string) => new THREE.Color(h);

const WHITE = "#f4f1fb";
const LAME = "#c3c7dc";
const NAVY = "#1d2a6b";
const SKIN = "#d9a27c";

/** Exploded-view offsets for the kit in the About touch, in fencer space. */
const KIT: Record<string, [number, number, number]> = {
  mask: [0.05, 0.62, 0],
  sabre: [0.7, 0.42, 0.1],
  glove: [0.42, 0.02, 0.18],
};

export class Fencer {
  readonly group = new THREE.Group();
  /** World-space anchors for labels and effects. */
  readonly tip = new THREE.Vector3();
  readonly guard = new THREE.Vector3();
  readonly head = new THREE.Vector3();
  readonly chest = new THREE.Vector3();
  readonly pelvis = new THREE.Vector3();
  readonly kit = { mask: new THREE.Vector3(), sabre: new THREE.Vector3(), glove: new THREE.Vector3(), jacket: new THREE.Vector3(), cord: new THREE.Vector3() };

  private body = new THREE.Group();
  private torso: Loft;
  private torsoStops: { t: number; rx: number; rz: number }[];
  private legF: Limb;
  private legB: Limb;
  private armW: Limb;
  private armO: Limb;
  private footF: THREE.Object3D;
  private footB: THREE.Object3D;
  private handW: THREE.Object3D;
  private handO: THREE.Object3D;
  private headG = new THREE.Group();
  private maskG = new THREE.Group();
  private sabre = new THREE.Group();
  private extra: { limb: Limb; side: number; h: number; seed: number }[] = [];
  private antennae: Limb[] = [];
  private mats: THREE.ShaderMaterial[] = [];
  private d: { thigh: number; shin: number; upper: number; fore: number; spine: number; sh: number; hip: number };
  private cord: Limb | null = null;

  constructor(readonly kind: Kind, private opt: { ghost?: number; shadows?: boolean } = {}) {
    const bug = kind === "bug";
    this.d = bug
      ? { thigh: 0.44, shin: 0.47, upper: 0.34, fore: 0.34, spine: 0.56, sh: 0.25, hip: 0.13 }
      : { thigh: 0.46, shin: 0.46, upper: 0.31, fore: 0.29, spine: 0.52, sh: 0.185, hip: 0.1 };
    this.group.add(this.body);

    const skin = this.skins(kind);
    this.legF = this.limb(skin.leg, 10);
    this.legB = this.limb(skin.leg, 12);
    this.armW = this.limb(skin.arm, 14, kind === "panos" ? 1 : 0);
    this.armO = this.limb(skin.arm, 14, kind === "panos" ? 1 : 0);

    this.torsoStops = bug
      ? [
          { t: -0.3, rx: 0.01, rz: 0.01 }, { t: -0.26, rx: 0.13, rz: 0.12 }, { t: -0.12, rx: 0.24, rz: 0.24 }, { t: 0.1, rx: 0.31, rz: 0.33 },
          { t: 0.35, rx: 0.34, rz: 0.37 }, { t: 0.6, rx: 0.32, rz: 0.34 }, { t: 0.82, rx: 0.25, rz: 0.26 }, { t: 0.98, rx: 0.15, rz: 0.15 }, { t: 1.06, rx: 0.01, rz: 0.01 },
        ]
      : kind === "panos"
        ? [
            { t: -0.24, rx: 0.02, rz: 0.02 }, { t: -0.2, rx: 0.15, rz: 0.13 }, { t: -0.04, rx: 0.178, rz: 0.152 }, { t: 0.14, rx: 0.165, rz: 0.135 },
            { t: 0.36, rx: 0.165, rz: 0.13 }, { t: 0.62, rx: 0.2, rz: 0.15 }, { t: 0.82, rx: 0.226, rz: 0.142 }, { t: 0.94, rx: 0.185, rz: 0.115 },
            { t: 1.02, rx: 0.085, rz: 0.08 }, { t: 1.16, rx: 0.07, rz: 0.072 }, { t: 1.2, rx: 0.01, rz: 0.01 },
          ]
        : [
            { t: -0.24, rx: 0.02, rz: 0.02 }, { t: -0.2, rx: 0.19, rz: 0.15 }, { t: 0.1, rx: 0.18, rz: 0.14 }, { t: 0.6, rx: 0.21, rz: 0.145 },
            { t: 0.86, rx: 0.21, rz: 0.13 }, { t: 0.98, rx: 0.1, rz: 0.09 }, { t: 1.14, rx: 0.06, rz: 0.06 }, { t: 1.2, rx: 0.01, rz: 0.01 },
          ];
    this.torso = new Loft(this.torsoStops.length, 24, undefined, skin.torso);
    this.mesh(this.torso.geo, { id: bug ? 34 : 14, vertexColors: true, metal: bug ? 0.7 : 0.35, map: kind === "panos" ? backNumber() : bug ? shellMap() : null }, this.body);

    this.footF = this.shoe(skin.shoe, skin.sole);
    this.footB = this.shoe(skin.shoe, skin.sole);
    this.handW = this.glove(skin.glove);
    this.handO = this.glove(kind === "panos" ? SKIN : skin.glove);
    this.body.add(this.headG, this.maskG, this.sabre);
    if (kind === "panos") this.panosHead();
    if (kind === "bug") this.bugHead();
    if (kind === "referee") this.refHead();
    if (kind !== "referee") this.buildSabre(bug);
    if (kind === "panos") {
      this.cord = this.limb([0, 0.3, 0.6, 1, 1.4, 1.7, 2].map((t) => ({ t, r: 0.008, c: "#ffc94a" })), 30);
    }
    if (bug) {
      for (const [side, h] of [[1, 0.42], [-1, 0.42], [1, 0.16], [-1, 0.16]] as const) {
        const limb = this.limb(
          [
            { t: 0, r: 0.045, c: "#5a0f22" }, { t: 0.7, r: 0.035, c: "#5a0f22" }, { t: 1, r: 0.05, c: "#7d1730" }, { t: 1.3, r: 0.03, c: "#5a0f22" },
            { t: 1.8, r: 0.024, c: "#3d0a18" }, { t: 2, r: 0.004, c: "#3d0a18" },
          ],
          38,
        );
        this.extra.push({ limb, side, h, seed: side * 3 + h * 9 });
      }
    }
  }

  private skins(kind: Kind) {
    const arm = (c: string, r: number, cuff: string): Stop[] => [
      { t: 0, r: 0.004, c }, { t: 0.02, r: r * 0.7, c }, { t: 0.09, r: r * 1.12, c }, { t: 0.25, r: r * 1.12, c }, { t: 0.6, r: r, c }, { t: 0.85, r: r * 0.92, c }, { t: 1, r: r * 0.94, c }, { t: 1.2, r: r * 0.92, c },
      { t: 1.5, r: r * 0.8, c }, { t: 1.56, r: r * 0.8, c: cuff }, { t: 1.6, r: r * 1.02, c: cuff }, { t: 1.85, r: r * 0.72, c: cuff }, { t: 2, r: r * 0.62, c: cuff },
    ];
    if (kind === "bug") {
      const c = "#5a0f22", hi = "#7d1730", sock = "#f4f1fb";
      return {
        leg: [
          { t: 0, r: 0.1, c }, { t: 0.4, r: 0.085, c }, { t: 0.8, r: 0.06, c }, { t: 1, r: 0.082, c: hi }, { t: 1.15, r: 0.06, c },
          { t: 1.3, r: 0.052, c }, { t: 1.32, r: 0.064, c: sock }, { t: 1.6, r: 0.066, c: sock }, { t: 2, r: 0.05, c: sock },
        ],
        arm: [
          { t: 0, r: 0.004, c }, { t: 0.02, r: 0.05, c }, { t: 0.1, r: 0.07, c }, { t: 0.5, r: 0.055, c }, { t: 0.86, r: 0.046, c }, { t: 1, r: 0.068, c: hi }, { t: 1.16, r: 0.046, c },
          { t: 1.5, r: 0.04, c }, { t: 1.54, r: 0.075, c: sock }, { t: 1.85, r: 0.055, c: sock }, { t: 2, r: 0.045, c: sock },
        ],
        torso: (i: number) => col(i > 6 ? "#3d0a18" : "#ffffff"),
        shoe: "#f4f1fb", sole: "#ff3b4e", glove: "#f4f1fb",
      };
    }
    if (kind === "referee") {
      const s = "#2b2a4c";
      return {
        leg: [{ t: 0, r: 0.1, c: s }, { t: 0.5, r: 0.09, c: s }, { t: 1, r: 0.075, c: s }, { t: 1.5, r: 0.07, c: s }, { t: 1.95, r: 0.075, c: s }, { t: 2, r: 0.06, c: s }],
        arm: [{ t: 0, r: 0.07, c: s }, { t: 0.5, r: 0.065, c: s }, { t: 1, r: 0.058, c: s }, { t: 1.8, r: 0.05, c: s }, { t: 1.82, r: 0.046, c: WHITE }, { t: 2, r: 0.04, c: WHITE }],
        torso: (i: number, u: number) => col(i > 5 ? SKIN : i > 2 && Math.abs(u - 0.25) < 0.07 ? WHITE : s),
        shoe: "#14122a", sole: "#0b0a17", glove: SKIN,
      };
    }
    return {
      // breeches to the knee, then socks with a blue band
      leg: [
        { t: 0, r: 0.118, c: WHITE }, { t: 0.2, r: 0.12, c: WHITE }, { t: 0.55, r: 0.102, c: WHITE }, { t: 0.86, r: 0.08, c: WHITE }, { t: 1, r: 0.078, c: WHITE },
        { t: 1.14, r: 0.072, c: WHITE }, { t: 1.2, r: 0.074, c: WHITE }, { t: 1.2, r: 0.06, c: NAVY }, { t: 1.27, r: 0.066, c: NAVY }, { t: 1.27, r: 0.066, c: WHITE },
        { t: 1.31, r: 0.069, c: WHITE }, { t: 1.31, r: 0.069, c: NAVY }, { t: 1.36, r: 0.07, c: NAVY }, { t: 1.36, r: 0.07, c: WHITE }, { t: 1.55, r: 0.064, c: WHITE },
        { t: 1.8, r: 0.046, c: WHITE }, { t: 2, r: 0.042, c: WHITE },
      ],
      arm: arm(LAME, 0.066, WHITE),
      torso: (i: number) => col(i < 3 ? WHITE : i > 8 ? WHITE : LAME),
      shoe: "#2f4bd0", sole: "#f4f1fb", glove: WHITE,
    };
  }

  private mesh(geo: THREE.BufferGeometry, o: ToonOpts, parent: THREE.Object3D) {
    const m = toon({ ...o, holes: this.opt.ghost ?? 0, line: this.opt.ghost ? 0.5 : (o.line ?? 1) });
    this.mats.push(m);
    const mesh = new THREE.Mesh(geo, m);
    mesh.frustumCulled = false;
    parent.add(mesh);
    if (this.opt.shadows) {
      const mir = new THREE.Mesh(geo, toon(o, { mirror: true }));
      const s1 = new THREE.Mesh(geo, shadowMaterial(4, [0.34, 0.3]));
      const s2 = new THREE.Mesh(geo, shadowMaterial(4, [-0.46, 0.2]));
      for (const m2 of [mir, s1, s2]) {
        m2.frustumCulled = false;
        mesh.add(m2);
      }
      mir.renderOrder = 5;
    }
    return mesh;
  }

  private limb(stops: Stop[], id: number, metal = 0) {
    const l = new Limb(stops);
    this.mesh(l.loft.geo, { id, vertexColors: true, metal: metal * 0.35 + (this.kind === "bug" ? 0.5 : 0) }, this.body);
    return l;
  }

  private shoe(c: string, sole: string) {
    const g = new THREE.Group();
    const s = new THREE.SphereGeometry(1, 14, 10);
    const p = s.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      p.setXYZ(i, x * 0.155 + 0.05, Math.max(p.getY(i), -0.5) * (0.062 + 0.02 * (x < 0 ? 1 : 0)) + 0.036, p.getZ(i) * (0.052 + 0.008 * x));
    }
    s.computeVertexNormals();
    this.mesh(s, { color: c, id: 18 }, g);
    const b = new THREE.CylinderGeometry(1, 1, 0.024, 16);
    b.scale(0.168, 1, 0.062);
    b.translate(0.05, 0.012, 0);
    this.mesh(b, { color: sole, id: 20 }, g);
    this.body.add(g);
    return g;
  }

  private glove(c: string) {
    const g = new THREE.Group();
    const s = new THREE.SphereGeometry(1, 12, 9);
    s.scale(0.05, 0.062, 0.045);
    this.mesh(s, { color: c, id: 22 }, g);
    this.body.add(g);
    return g;
  }

  private buildSabre(bug: boolean) {
    const g = this.sabre; // blade runs along +y
    const glow = bug ? "#ff8a95" : "#eafff1";
    const blade = new THREE.CylinderGeometry(0.009, 0.017, BLADE, 6, 8);
    blade.translate(0, BLADE / 2 + 0.05, 0);
    this.mesh(blade, { color: glow, id: 26, glow: 0.8, line: 0 }, g);
    const button = new THREE.SphereGeometry(0.017, 8, 6);
    button.translate(0, BLADE + 0.05, 0);
    this.mesh(button, { color: glow, id: 26, glow: 0.9, line: 0 }, g);
    const grip = new THREE.CylinderGeometry(0.016, 0.018, 0.15, 8);
    grip.translate(0, -0.03, 0);
    this.mesh(grip, { color: "#1b1530", id: 27 }, g);
    // the bell and the knuckle bow
    const bell = new THREE.SphereGeometry(0.075, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.42);
    bell.scale(1, 0.6, 1);
    bell.translate(0.018, 0.012, 0);
    this.mesh(bell, { color: bug ? "#ff3b4e" : "#dfe3f4", id: 28, metal: 1, side: THREE.DoubleSide }, g);
    const bow = new THREE.TorusGeometry(0.075, 0.011, 6, 14, Math.PI * 0.98);
    bow.rotateZ(-Math.PI / 2);
    bow.scale(0.95, 1.05, 2.2);
    bow.translate(0.012, -0.03, 0);
    this.mesh(bow, { color: bug ? "#ff3b4e" : "#dfe3f4", id: 28, metal: 1 }, g);
  }

  private maskShape(main: string, trim: string, tex: THREE.Texture, r: number) {
    const g = this.maskG;
    const s = new THREE.SphereGeometry(r, 26, 20);
    const p = s.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) / r, y = p.getY(i) / r, z = p.getZ(i) / r;
      const jaw = y < 0 ? 1 + 0.16 * -y : 1;
      p.setXYZ(i, r * (x * (x > 0 ? 1.06 : 0.98) + (y < 0 ? 0.1 * -y : 0)), r * y * 1.16 * jaw, r * z * 0.88);
    }
    s.computeVertexNormals();
    this.mesh(s, { color: main, id: 40, map: tex }, g);
    const rim = new THREE.TorusGeometry(r * 1.03, r * 0.075, 8, 30);
    rim.scale(0.9, 1.2, 1);
    rim.rotateY(Math.PI / 2);
    rim.translate(-r * 0.12, -r * 0.05, 0);
    this.mesh(rim, { color: trim, id: 42 }, g);
    // bib
    const bib = new THREE.CylinderGeometry(r * 0.62, r * 0.92, r * 0.72, 18, 1, true, 0, Math.PI);
    bib.scale(1, 1, 0.92);
    bib.translate(r * 0.1, -r * 1.36, 0);
    this.mesh(bib, { color: trim, id: 43, side: THREE.DoubleSide }, g);
  }

  private panosHead() {
    const g = this.headG;
    const hair = "#1c1622";
    const beard = "#33262b";
    const s = new THREE.SphereGeometry(0.112, 26, 20);
    const p = s.attributes.position as THREE.BufferAttribute;
    const c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) / 0.112, y = p.getY(i) / 0.112, z = p.getZ(i) / 0.112;
      const chin = y < -0.2 ? 1 - (-y - 0.2) * 0.22 : 1;
      p.setXYZ(i, 0.112 * x * 0.98 * (y < 0 ? 1 - y * -0.04 : 1), 0.112 * y * 1.24, 0.112 * z * 0.84 * chin);
      const jawline = x > -0.15 && y < -0.42 - 0.25 * Math.max(0, x - 0.55) + 0.55 * Math.abs(z) * (x < 0.75 ? 1 : 0.3);
      const k = col(jawline ? beard : SKIN);
      c.set([k.r, k.g, k.b], i * 3);
    }
    s.setAttribute("color", new THREE.BufferAttribute(c, 3));
    s.computeVertexNormals();
    this.mesh(s, { id: 50, vertexColors: true, line: 0.7 }, g);
    // hair: short on the sides, a touch longer on top
    const h = new THREE.SphereGeometry(0.12, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.62);
    const q = h.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < q.count; i++) {
      const x = q.getX(i) / 0.12, y = q.getY(i) / 0.12, z = q.getZ(i) / 0.12;
      const front = x > 0.2 && y < 0.62 ? 0 : 1; // open the face
      const f = front ? 1 : 0.86;
      q.setXYZ(i, 0.12 * x * f + (front ? 0 : -0.012), 0.12 * (y < 0.62 && x > 0.2 ? Math.max(y, 0.5) : y) * 1.26, 0.12 * z * 0.87 * f);
    }
    h.computeVertexNormals();
    this.mesh(h, { color: hair, id: 51, side: THREE.DoubleSide }, g);
    const add = (geo: THREE.BufferGeometry, color: string, id: number, line = 0.4) => this.mesh(geo, { color, id, line }, g);
    for (const z of [-1, 1]) {
      const brow = new THREE.BoxGeometry(0.012, 0.011, 0.04);
      brow.rotateX(z * 0.12);
      brow.translate(0.103, 0.04, z * 0.036);
      add(brow, hair, 52);
      const eye = new THREE.SphereGeometry(0.0125, 10, 8);
      eye.scale(0.6, 1, 1.15);
      eye.translate(0.101, 0.014, z * 0.036);
      add(eye, "#120d18", 53, 0);
      const ear = new THREE.SphereGeometry(0.024, 10, 8);
      ear.scale(0.8, 1.3, 0.5);
      ear.translate(-0.004, 0.0, z * 0.096);
      add(ear, SKIN, 54);
    }
    const nose = new THREE.ConeGeometry(0.016, 0.05, 8);
    nose.scale(1.2, 1, 1);
    nose.translate(0.112, -0.012, 0);
    add(nose, SKIN, 55, 0.5);
    const tash = new THREE.BoxGeometry(0.014, 0.014, 0.056);
    tash.translate(0.104, -0.048, 0);
    add(tash, beard, 56, 0);
    const mouth = new THREE.TorusGeometry(0.02, 0.0045, 6, 12, Math.PI);
    mouth.rotateZ(Math.PI);
    mouth.rotateY(Math.PI / 2);
    mouth.translate(0.102, -0.062, 0);
    add(mouth, "#f4f1fb", 57, 0);
    this.maskShape("#ffffff", WHITE, maskMesh("greece"), 0.152);
  }

  private bugHead() {
    const g = this.headG;
    const s = new THREE.SphereGeometry(0.12, 18, 14);
    this.mesh(s, { color: "#3d0a18", id: 60 }, g);
    this.maskShape("#ffffff", "#ff3b4e", maskMesh("bug"), 0.19);
    for (const z of [-1, 1]) {
      const eye = new THREE.SphereGeometry(0.066, 14, 10);
      eye.scale(0.42, 1.12, 1);
      eye.rotateY(-z * 0.42);
      eye.translate(0.18, 0.03, z * 0.08);
      this.mesh(eye, { color: "#ffd84a", id: 62, glow: 0.9 }, this.maskG);
      const lid = new THREE.BoxGeometry(0.045, 0.032, 0.135);
      lid.rotateX(-z * 0.42);
      lid.rotateY(-z * 0.42);
      lid.translate(0.186, 0.098, z * 0.076);
      this.mesh(lid, { color: "#5a0f22", id: 63 }, this.maskG);
      this.antennae.push(
        this.limb(
          [{ t: 0, r: 0.014, c: "#3d0a18" }, { t: 0.8, r: 0.011, c: "#3d0a18" }, { t: 1.4, r: 0.009, c: "#3d0a18" }, { t: 1.86, r: 0.01, c: "#3d0a18" }, { t: 1.88, r: 0.03, c: "#ff3b4e" }, { t: 1.95, r: 0.034, c: "#ff3b4e" }, { t: 2, r: 0.006, c: "#ff3b4e" }],
          64,
        ),
      );
    }
  }

  private refHead() {
    const s = new THREE.SphereGeometry(0.11, 18, 14);
    s.scale(0.98, 1.2, 0.85);
    this.mesh(s, { color: "#c98d68", id: 70 }, this.headG);
    const h = new THREE.SphereGeometry(0.118, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
    h.scale(1, 1.2, 0.88);
    h.rotateZ(0.35);
    this.mesh(h, { color: "#8d8aa8", id: 71 }, this.headG);
  }

  /** The blade tip for a pose without building the body: used to draw the trail of a cut. */
  tipAt(p: Pose, at: Placement, target: Target, out: THREE.Vector3, base: THREE.Vector3) {
    const hand = new THREE.Vector3(p.px + p.hand[0], p.py + p.hand[1], p.pz + p.hand[2]);
    const dir = this.bladeDir(p, at, hand, target);
    base.copy(hand).addScaledVector(dir, 0.34);
    out.copy(hand).addScaledVector(dir, BLADE + 0.05);
    for (const v of [out, base]) v.applyAxisAngle(UP, at.yaw).add(new THREE.Vector3(at.x, at.y ?? 0, at.z ?? 0));
  }

  private bladeDir(p: Pose, at: Placement, hand: THREE.Vector3, target: Target) {
    const dir = new THREE.Vector3(...p.blade).normalize();
    if (target && p.aim > 0) {
      const t = target.clone().sub(new THREE.Vector3(at.x, at.y ?? 0, at.z ?? 0)).applyAxisAngle(UP, -at.yaw).sub(hand).normalize();
      dir.lerp(t, p.aim).normalize();
    }
    return dir;
  }

  /** `explode` pulls the kit apart (0 to 1). `time` drives breathing only. */
  update(p: Pose, at: Placement, target: Target, time: number, explode = 0) {
    const g = this.group;
    const { d } = this;
    g.position.set(at.x, at.y ?? 0, at.z ?? 0);
    g.rotation.y = at.yaw;
    const beat = Math.sin(time * 5.2 + (this.kind === "bug" ? 1.3 : 0));
    const bob = p.idle * 0.016 * beat;
    const P = new THREE.Vector3(p.px, p.py + bob, p.pz);
    const spineDir = new THREE.Vector3(Math.sin(p.lean), Math.cos(p.lean), p.side).normalize();
    const axis = (yaw: number) => new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)); // weapon side
    const hipX = axis(p.twist * 0.55);
    const chX = axis(p.twist);
    const N = P.clone().addScaledVector(spineDir, d.spine);

    // legs
    const leg = (limb: Limb, foot: THREE.Object3D, f: Pose["ff"], pitch: number, side: number, yaw: number) => {
      const hip = P.clone().addScaledVector(hipX, side * d.hip).add(new THREE.Vector3(0, -0.02, 0));
      const heel = new THREE.Vector3(f[0], f[1] + 0.075 + Math.abs(pitch) * 0.04, f[2]);
      const pole = new THREE.Vector3(Math.cos(yaw) + 0.1, 0.35, -Math.sin(yaw));
      const knee = new THREE.Vector3();
      const ank = new THREE.Vector3();
      reach(hip, heel, d.thigh, d.shin, pole, knee, ank);
      limb.update(hip, knee, ank, new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)));
      foot.position.set(ank.x, ank.y - 0.075, ank.z);
      foot.rotation.set(0, yaw, pitch, "YXZ");
    };
    const wide = Math.min(1, Math.abs(p.ff[0] - p.bf[0]) / 0.6);
    leg(this.legF, this.footF, p.ff, p.fp, 1, 0);
    leg(this.legB, this.footB, p.bf, p.bp, -1, lerp(0.15, 1.35, wide));

    // torso
    const ex = explode;
    const kit = (k: keyof typeof KIT) => new THREE.Vector3(...KIT[k]).multiplyScalar(ex);
    const breathe = 1 + p.idle * 0.012 * Math.sin(time * 2.6);
    this.torsoStops.forEach((s, i) => {
      const w = Math.min(1, Math.max(0, s.t));
      const x = hipX.clone().lerp(chX, w).normalize();
      const bend = new THREE.Vector3(Math.sin(p.lean * (0.6 + 0.4 * w)), Math.cos(p.lean * (0.6 + 0.4 * w)), p.side).normalize();
      const c = P.clone().addScaledVector(bend, s.t * d.spine);
      const z = new THREE.Vector3().crossVectors(bend, x).normalize();
      this.torso.set(i, { c, x, z, rx: s.rx * breathe, rz: s.rz * breathe });
    });
    this.torso.done();

    // arms
    const S = N.clone().addScaledVector(spineDir, this.kind === "bug" ? -0.14 : -0.075);
    const shW = S.clone().addScaledVector(chX, d.sh);
    const shO = S.clone().addScaledVector(chX, -d.sh);
    const hw = P.clone().add(new THREE.Vector3(...p.hand));
    const ho = P.clone().add(new THREE.Vector3(...p.off));
    const el = new THREE.Vector3();
    const wr = new THREE.Vector3();
    reach(shW, hw, d.upper, d.fore, new THREE.Vector3(-0.35, -0.8, 0.55), el, wr);
    this.armW.update(shW, el, wr, new THREE.Vector3(0.2, 0.2, 1));
    const dir = this.bladeDir(p, at, wr, target);
    const palm = wr.clone().addScaledVector(new THREE.Vector3().subVectors(wr, el).normalize(), 0.035).add(kit("glove"));
    this.handW.position.copy(palm);
    this.sabre.position.copy(palm).add(kit("sabre")).sub(kit("glove"));
    // guard faces away from the wrist
    const qx = new THREE.Vector3(1, 0, 0.4).addScaledVector(dir, -(dir.x + dir.z * 0.4)).normalize();
    if (qx.lengthSq() < 0.1) qx.set(0, 1, 0);
    const qz = new THREE.Vector3().crossVectors(qx, dir).normalize();
    this.sabre.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(qx, dir, qz));
    this.handW.quaternion.copy(this.sabre.quaternion);

    const el2 = new THREE.Vector3();
    const wr2 = new THREE.Vector3();
    reach(shO, ho, d.upper, d.fore, new THREE.Vector3(-0.5, -0.5, -0.6), el2, wr2);
    this.armO.update(shO, el2, wr2, new THREE.Vector3(0.2, 0.2, 1));
    this.handO.position.copy(wr2).addScaledVector(new THREE.Vector3().subVectors(wr2, el2).normalize(), 0.035);

    // head and mask
    const hd = N.clone().addScaledVector(spineDir, this.kind === "bug" ? 0.13 : 0.17).add(new THREE.Vector3(0.025, 0.02, 0));
    this.headG.position.copy(hd);
    this.headG.rotation.set(0, p.hy, p.hp * 0.8 - p.lean * 0.25, "YXZ");
    const m = p.mask;
    const tucked = wr2.clone().add(new THREE.Vector3(0.05, 0.06, -0.12));
    const lift = Math.sin(Math.PI * Math.min(1, m)) * 0.22;
    this.maskG.position.lerpVectors(hd, tucked, m).add(new THREE.Vector3(lift, lift, 0)).add(kit("mask"));
    this.maskG.rotation.set(m * 0.5, lerp(p.hy, 0.5, m) + ex * 0.4, this.headG.rotation.z + m * 0.7, "YXZ");

    if (this.cord) {
      const waist = P.clone().addScaledVector(hipX, -0.02).add(new THREE.Vector3(-0.17, 0.05, 0));
      const floor = new THREE.Vector3(p.bf[0] - 0.9, 0.012, -0.12);
      this.cord.update(waist, new THREE.Vector3(waist.x - 0.24, 0.12 + ex * 0.25, -0.06), floor, new THREE.Vector3(0, 0, 1));
      this.kit.cord.set(waist.x - 0.24, 0.26 + ex * 0.2, -0.06);
    }
    for (const e of this.extra) {
      const wig = Math.sin(time * 6 + e.seed) * 0.05 * (0.3 + p.idle);
      const a = P.clone().addScaledVector(spineDir, e.h * d.spine).addScaledVector(chX, e.side * 0.28);
      const f = new THREE.Vector3(Math.cos(p.twist), 0, -Math.sin(p.twist));
      const mid = a.clone().addScaledVector(chX, e.side * 0.2).add(new THREE.Vector3(0, 0.08 + wig, 0)).addScaledVector(f, 0.12);
      const end = mid.clone().addScaledVector(f, 0.2 + wig).addScaledVector(chX, -e.side * 0.04).add(new THREE.Vector3(0, -0.13 + wig * 2 + p.idle * 0.02, 0));
      e.limb.update(a, mid, end, UP);
    }
    this.antennae.forEach((l, i) => {
      const s = i ? 1 : -1;
      const sw = Math.sin(time * 4 + i * 2) * 0.03;
      const a = hd.clone().add(new THREE.Vector3(0.04, 0.2, s * 0.06));
      const b = a.clone().add(new THREE.Vector3(0.02 + p.lean * 0.1, 0.17, s * 0.08));
      const c = b.clone().add(new THREE.Vector3(0.14 + sw - p.lean * 0.4, 0.07, s * (0.07 + sw)));
      l.update(a, b, c, new THREE.Vector3(0, 0, 1));
    });

    // world anchors
    const w = (v: THREE.Vector3, out: THREE.Vector3) => out.copy(v).applyAxisAngle(UP, at.yaw).add(g.position);
    w(this.sabre.position.clone().addScaledVector(dir, BLADE + 0.05), this.tip);
    w(this.sabre.position, this.guard);
    w(hd, this.head);
    w(N.clone().addScaledVector(spineDir, -0.2), this.chest);
    w(P, this.pelvis);
    w(this.maskG.position, this.kit.mask);
    w(this.sabre.position.clone().addScaledVector(dir, 0.55), this.kit.sabre);
    w(palm, this.kit.glove);
    w(S.clone().addScaledVector(chX, -0.12), this.kit.jacket);
    if (this.cord) w(this.kit.cord.clone(), this.kit.cord);
  }

  /** Hide the mask the bug drops, tint ghosts, and so on. */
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

/** Bits for the winning touch: the Bug comes apart into the pixels it was made of. */
export class Shatter {
  readonly mesh: THREE.InstancedMesh;
  private seeds: { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Vector3; s: number }[] = [];
  constructor(count = 620) {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    this.mesh = new THREE.InstancedMesh(geo, toon({ id: 80, metal: 0.2, glow: 0.25 }), count);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    const pal = ["#ff3b4e", "#ff3b4e", "#c8102e", "#7d1730", "#3d0a18", "#ffd84a", "#f4f1fb"].map(col);
    for (let i = 0; i < count; i++) {
      const a = hash(i) * 6.283, u = hash(i + 0.31) * 2 - 1, q = Math.cbrt(hash(i + 0.7));
      const s = Math.sqrt(1 - u * u);
      const p = new THREE.Vector3(Math.cos(a) * s * 0.36 * q, 1.08 + u * 0.72 * q, Math.sin(a) * s * 0.36 * q);
      const v = new THREE.Vector3(1.2 + hash(i + 1.1) * 5.2, 0.6 + hash(i + 2.2) * 5.4 + u * 1.5, (hash(i + 3.3) - 0.5) * 6);
      this.seeds.push({ p, v, r: new THREE.Vector3(hash(i + 4) * 9, hash(i + 5) * 9, hash(i + 6) * 9), s: 0.035 + hash(i + 7) * 0.05 });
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
      if (Math.abs(o.position.z) > 1.05 && down) o.position.y = -0.34 + land;
      const k = down ? 0 : Math.min(t, 2);
      o.rotation.set(b.r.x * k, b.r.y * k, b.r.z * k);
      o.scale.setScalar(b.s);
      o.updateMatrix();
      this.mesh.setMatrixAt(i, o.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
