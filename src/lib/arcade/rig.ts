// The cast. Their skeleton is the 2D original's: the same twelve joints, in the same art pixels,
// lifted off the page. Each bone carries one stiff low-poly piece, as in 1999.
import * as THREE from "three";
import { EG, I1, L1, L2, LX, type Pose as Flat } from "../en-garde/pixel";
import { mat, type Mat } from "./ps1";
import { headWrap, Mesher, type V3 } from "./mesh";
import { cuff, fist, openHand, sabre, trainer, type HandLook, type ShoeLook } from "./kit";
import * as T from "./tex";

const JOINTS = ["hip", "neck", "head", "fe", "fh", "tip", "re", "rh", "fk", "ff", "bk", "bf"] as const;
type Joint = (typeof JOINTS)[number];
/** Metres per art pixel. The original's floor line is y 45. */
const U = 0.045;
const DEPTH: Record<Joint, number> = { hip: 0, neck: 0, head: 0, fe: 0.24, fh: 0.2, tip: 0.06, re: -0.25, rh: -0.27, fk: 0.12, ff: 0.1, bk: -0.13, bf: -0.13 };
export type Pose = Float32Array;

const lift = (p: Flat, z: Partial<Record<Joint, number>> = {}): Pose => {
  const a = new Float32Array(36);
  JOINTS.forEach((j, i) => a.set([(p[j][0] - 20) * U, (45 - p[j][1]) * U, z[j] ?? DEPTH[j]], i * 3));
  return a;
};
const STAND: Flat = { hip: [20, 25], neck: [20, 13], head: [21, 8], fe: [23, 20], fh: [28, 24], tip: [42, 38], re: [17, 20], rh: [17, 27], fk: [22, 34], ff: [22, 44], bk: [19, 34], bf: [18, 44] };
const s = (o: Partial<Flat>): Flat => ({ ...STAND, ...o });

export const POSES = {
  guard: lift(EG),
  bob: lift(I1),
  prep: lift(L1),
  reach: lift(L2),
  lunge: lift({ ...LX, fe: [37, 25], fh: [43, 23], tip: [60, 22.5] }),
  deep: lift({ ...LX, hip: [30, 37], neck: [36, 28], head: [39, 25], fe: [42, 27], fh: [48, 25], tip: [66, 23], fk: [38, 35], ff: [40, 44], bk: [21, 41] }),
  stand: lift(STAND),
  salute: lift(s({ fe: [25, 19], fh: [26, 12], tip: [27, -7] })),
  swish: lift(s({ fe: [27, 18], fh: [33, 23], tip: [49, 35] })),
  lock: lift({ hip: [17, 29], neck: [21, 18], head: [23.5, 13], fe: [26, 24], fh: [31, 20], tip: [40.5, 3], re: [13, 22], rh: [9, 16], fk: [26, 34], ff: [29, 44], bk: [12, 37], bf: [6, 44] }, { fh: 0.16, tip: 0.1, fe: 0.26 }),
  lockPush: lift({ hip: [18, 29], neck: [23, 19], head: [25.5, 14], fe: [27, 25], fh: [32, 20.5], tip: [41.5, 3.5], re: [14, 23], rh: [10, 18], fk: [27, 34], ff: [29, 44], bk: [13, 37], bf: [6, 44] }, { fh: 0.16, tip: 0.1, fe: 0.26 }),
  windup: lift({ ...EG, neck: [19, 19], head: [20, 14], fe: [21, 13], fh: [16, 6], tip: [0, -4] }),
  parry: lift({ ...EG, hip: [20, 31], neck: [20, 21], head: [20, 17], fe: [27, 16], fh: [31, 9], tip: [14, 3] }, { tip: 0.3 }),
  // the second touch. Quinte: the blade lies across, over his head, hand on his weapon side
  quinte: lift({ ...EG, hip: [20, 31], neck: [20.5, 21], head: [21, 17], fe: [26, 18], fh: [27, 12], tip: [36, 7] }, { fe: 0.36, fh: 0.34, tip: -0.5 }),
  quinteUp: lift({ ...EG, hip: [21, 29], neck: [22, 19], head: [22.5, 15], fe: [27.5, 15], fh: [29, 9], tip: [38, 3] }, { fe: 0.36, fh: 0.34, tip: -0.5 }),
  // then the blade goes round behind him and comes down on the Bug's head
  molinet: lift({ ...EG, hip: [22, 31], neck: [24, 21], head: [25.5, 17], fe: [28, 14], fh: [29, 7], tip: [14, -1], fk: [29, 34], ff: [32, 42] }, { fe: 0.32, fh: 0.3, tip: 0.36 }),
  headcut: lift({ ...LX, fe: [37, 23], fh: [42.5, 19], tip: [58, 9] }),
  cutDown: lift({ ...LX, hip: [25, 33], neck: [30, 22], head: [32, 18], fe: [36, 19], fh: [38, 13], tip: [57, 7], fk: [34, 34], ff: [35, 44] }, { fh: 0.16, tip: -0.3 }),
  // his cut bounced: arm thrown up and back, weight on the wrong foot
  beaten: lift({ ...EG, hip: [18, 28], neck: [16, 18], head: [14, 14], fe: [21, 9], fh: [17, 1], tip: [2, -14], re: [10, 20], rh: [6, 12], fk: [25, 34], ff: [30, 41], bk: [14, 37], bf: [9, 44] }, { fh: 0.3, tip: 0.4 }),
  // la belle. The bind: hands and blades stay where `lock` has them, the bodies fight over them
  lockLow: lift({ hip: [14, 34], neck: [16.5, 23.5], head: [17.5, 19], fe: [24, 26], fh: [31, 20], tip: [40.5, 3], re: [9, 27], rh: [4, 22], fk: [25, 35], ff: [29, 44], bk: [8, 39], bf: [2, 44] }, { fh: 0.16, tip: 0.1, fe: 0.26 }),
  lockLoom: lift({ hip: [20, 27], neck: [24, 17], head: [27, 13], fe: [28, 23], fh: [31, 20], tip: [40.5, 3], re: [16, 20], rh: [11, 13], fk: [28, 34], ff: [30, 44], bk: [14, 36], bf: [6, 44] }, { fh: 0.16, tip: 0.1, fe: 0.26 }),
  fling: lift({ hip: [21, 28], neck: [24, 17], head: [25.5, 12.5], fe: [30, 13], fh: [34, 6], tip: [44, -10], re: [17, 21], rh: [11, 21], fk: [28, 34], ff: [31, 44], bk: [15, 36], bf: [8, 44] }, { fh: 0.16, tip: 0.1, fe: 0.26 }),
  // blade upright before the mask: the salute before the last touch
  vow: lift({ ...EG, fe: [26, 23], fh: [29, 19], tip: [30, 0] }, { fe: 0.26, fh: 0.12, tip: 0.1 }),
  // passata sotto: down under the cut, free arm stretched out behind, point going up
  under: lift({ hip: [31, 37.5], neck: [38, 31], head: [41, 29], fe: [44, 29], fh: [49, 27], tip: [66, 18], re: [32, 30], rh: [26, 26], fk: [41, 36], ff: [43, 44], bk: [21, 41.5], bf: [12, 44] }),
  // the Bug's cut goes flat, from behind his shoulder right across
  scytheBack: lift({ ...EG, hip: [21, 30], neck: [20, 19], head: [22, 15], fe: [20, 18], fh: [15, 17], tip: [0, 14] }, { fe: 0.5, fh: 0.56, tip: 0.95 }),
  scythe: lift({ ...LX, hip: [24, 33], neck: [28, 22], head: [31, 18], fe: [34, 20], fh: [40, 18], tip: [60, 18] }, { fh: 0.22, tip: 0.1 }),
  scythed: lift({ ...LX, hip: [25, 33], neck: [30, 23], head: [33, 20], fe: [36, 21], fh: [38, 18], tip: [44, 15] }, { fe: 0.12, fh: -0.12, tip: -1 }),
  hit: lift({ hip: [16, 29], neck: [10, 20], head: [6, 16], fe: [17, 15], fh: [22, 9], tip: [24, -10], re: [5, 22], rh: [0, 15], fk: [24, 33], ff: [30, 40], bk: [14, 37], bf: [10, 44] }),
  down: lift({ hip: [13, 41], neck: [3, 39], head: [-2, 38], fe: [5, 33], fh: [3, 26], tip: [18, 16], re: [-2, 42], rh: [-7, 43], fk: [20, 34], ff: [27, 38], bk: [19, 37], bf: [26, 43] }),
  coil: lift({ ...EG, hip: [20, 33], neck: [24, 24], head: [26, 20], fe: [27, 29], fh: [30, 30], tip: [46, 25], fk: [28, 37], ff: [28, 44], bk: [14, 39] }),
  fly: lift({ hip: [26, 20], neck: [34, 13], head: [38, 10], fe: [40, 15], fh: [46, 16], tip: [63, 24], re: [27, 19], rh: [20, 22], fk: [31, 28], ff: [24, 33], bk: [18, 25], bf: [8, 29] }),
  sneak: lift({ hip: [20, 27], neck: [24, 17], head: [27, 13], fe: [28, 21], fh: [31, 14], tip: [46, 9], re: [20, 21], rh: [25, 15], fk: [28, 31], ff: [28, 42], bk: [17, 36], bf: [13, 44] }),
  sneak2: lift({ hip: [21, 28], neck: [25, 18], head: [28, 14], fe: [29, 22], fh: [32, 15], tip: [47, 10], re: [21, 22], rh: [26, 16], fk: [26, 36], ff: [28, 44], bk: [21, 34], bf: [17, 41] }),
  cheer: lift(s({ fe: [25, 7], fh: [26, -1], tip: [30, -20], re: [16, 7], rh: [15, -1] }), { fe: 0.36, fh: 0.42, tip: 0.5, re: -0.36, rh: -0.42, ff: 0.18, bf: -0.2, fk: 0.16, bk: -0.17 }),
  cheer2: lift(s({ hip: [20, 23], neck: [20, 11], head: [21, 6], fe: [25, 9], fh: [27, 2], tip: [36, -15], re: [16, 9], rh: [15, 2], fk: [24, 31], ff: [22, 41], bk: [17, 32], bf: [17, 42] }), { fe: 0.36, fh: 0.46, tip: 0.6, re: -0.36, rh: -0.46, ff: 0.18, bf: -0.2 }),
  pose: lift(s({ hip: [20, 26], neck: [19, 14], head: [20, 9], fe: [25, 20], fh: [28, 16], tip: [16, 2], re: [16, 20], rh: [19, 26], fk: [25, 34], ff: [27, 44], bk: [16, 35], bf: [14, 44] }), { fe: 0.34, fh: 0.36, tip: 0.3, re: -0.38, rh: -0.16 }),
  sulk: lift(s({ hip: [20, 26], neck: [22, 15], head: [25, 12], fe: [23, 23], fh: [24, 31], tip: [38, 43], re: [21, 23], rh: [23, 31] }), { ff: 0.19, bf: -0.21, fk: 0.16, bk: -0.18 }),
  cup: lift(s({ fe: [22.5, 9], fh: [24, 0], tip: [24, 0], re: [22.5, 9], rh: [24, 0] }), { fe: 0.33, fh: 0.2, re: -0.33, rh: -0.2, ff: 0.16, bf: -0.18 }),
  // the referee, facing the camera: +z is his weapon side
  ref: lift(s({ fe: [20, 20], fh: [21, 27], tip: [21, 27], re: [20, 20], rh: [21, 27] }), { fe: 0.28, fh: 0.3, re: -0.28, rh: -0.3 }),
  refL: lift(s({ fe: [21, 14], fh: [21, 11], tip: [21, 11], re: [20, 20], rh: [21, 27] }), { fe: 0.5, fh: 0.82, re: -0.28, rh: -0.3 }),
  refR: lift(s({ fe: [20, 20], fh: [21, 27], tip: [21, 27], re: [21, 14], rh: [21, 11] }), { fe: 0.28, fh: 0.3, re: -0.5, rh: -0.82 }),
  refGo: lift(s({ fe: [26, 16], fh: [31, 13], tip: [31, 13], re: [26, 16], rh: [31, 13] }), { fe: 0.24, fh: 0.1, re: -0.24, rh: -0.1 }),
  refCard: lift(s({ fe: [22, 9], fh: [22, 0], tip: [22, 0], re: [20, 20], rh: [21, 27] }), { fe: 0.3, fh: 0.3, re: -0.28, rh: -0.3 }),
} satisfies Record<string, Pose>;
export type PoseName = keyof typeof POSES;

export const mixPose = (out: Pose, a: Pose, b: Pose, t: number) => {
  for (let i = 0; i < 36; i++) out[i] = a[i] + (b[i] - a[i]) * t;
  return out;
};

export function moveFoot(pose: Pose, side: "f" | "b", forward: number, up: number) {
  const foot = JOINTS.indexOf(`${side}f`) * 3;
  const knee = JOINTS.indexOf(`${side}k`) * 3;
  pose[foot] += forward;
  pose[foot + 1] += up;
  pose[knee] += forward / 2;
  pose[knee + 1] += up / 2;
}

// ---------------------------------------------------------------- pieces
/** Closed and rounded at both ends, so a bent knee or elbow shows no hole. */
const limb = (r0: number, r1: number, lo: string, hi: string, bulge = 1.12) =>
  new Mesher().lathe([[0, -r0 * 0.95, lo], [r0 * 0.72, -r0 * 0.7, lo], [r0, 0, lo], [((r0 + r1) / 2) * bulge, 0.4, lo], [r1, 1, hi], [r1 * 0.72, 1 + r1 * 0.7, hi], [0, 1 + r1 * 0.95, hi]], 6);

type Look = {
  thigh: [number, number, string, string]; shin: [number, number, string, string];
  upper: [number, number, string, string]; fore: [number, number, string, string];
  shoe: ShoeLook;
  /** Weapon hand, then the free one. `size` and `fingers` go for both. */
  hands: { f: HandLook; b: HandLook; size: number; fingers: number };
  /** A sock over the end of the shin: cloth and stripe. */
  sock?: [string, string];
  limbMap?: THREE.Texture; body: THREE.Object3D; head: THREE.Object3D; pelvis?: THREE.Object3D;
  /** Shoulder and hip half-widths, and how far the head sits above its joint. */
  sho: number; hipW: number; headY: number; sabre?: [guard: string, dark: string];
  neck: string;
  /** Torso stretches with the pose (person) or keeps its size (the Bug). */
  stretch: boolean;
};

const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), M = new THREE.Matrix4();
/** Lay a unit piece along the bone from a to b. */
function bone(o: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, len?: number) {
  Y.subVectors(b, a);
  const l = Y.length() || 1e-3;
  Y.multiplyScalar(1 / l);
  Z.set(0, 0, 1).addScaledVector(Y, -Y.z);
  if (Z.lengthSq() < 0.02) Z.set(0, 1, 0).addScaledVector(Y, -Y.y);
  Z.normalize();
  X.crossVectors(Y, Z);
  o.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, Z));
  o.position.copy(a);
  o.scale.y = len ?? l;
}

export class Rig {
  readonly root = new THREE.Group();
  readonly now: Pose = POSES.guard.slice();
  readonly weapon?: THREE.Group;
  yaw = 0;
  squash = 1;
  readonly hilt = new THREE.Vector3();
  readonly tip = new THREE.Vector3();
  private p = new Map<string, THREE.Object3D>();

  constructor(readonly look: Look) {
    const skin = mat({ map: look.limbMap });
    const put = (k: string, o: THREE.Object3D) => { this.p.set(k, o); this.root.add(o); return o; };
    const mesh = (g: THREE.BufferGeometry, m = skin) => new THREE.Mesh(g, m);
    const plain = mat();
    const shin = limb(...look.shin), w = look.shin[1];
    if (look.sock) {
      const [a, b] = look.sock;
      shin.lathe([[w, 0.24, a], [w * 1.45, 0.26, a], [w * 1.45, 0.34, a], [w * 1.45, 0.34, b], [w * 1.4, 0.41, b], [w * 1.4, 0.41, a], [w * 1.3, 1, a]], 7);
    }
    const limbs = { thigh: limb(...look.thigh).build(), shin: shin.build(), upper: limb(...look.upper).build(), fore: limb(...look.fore).build() };
    const feet = trainer(look.shoe), { size, fingers } = look.hands;
    for (const side of ["f", "b"] as const) {
      put(side + "thigh", mesh(limbs.thigh, plain));
      put(side + "shin", mesh(limbs.shin, plain));
      put(side + "shoe", mesh(feet, plain));
      put(side + "upper", mesh(limbs.upper));
      put(side + "fore", mesh(limbs.fore));
      put(side + "cuff", mesh(cuff(look.hands[side], size), plain));
      // palms face each other
      put(side + "hand", mesh(openHand(look.hands[side].ink, size, fingers), plain)).scale.z = side === "f" ? 1 : -1;
    }
    put("neck", mesh(limb(0.075, 0.07, look.neck, look.neck, 1).build(), plain));
    put("body", look.body);
    put("head", look.head);
    if (look.pelvis) put("pelvis", look.pelvis);
    if (look.sabre) this.weapon = put("sabre", sabre(...look.sabre, size, fist(look.hands.f.ink, size, fingers))) as THREE.Group;
    this.root.traverse((o) => { o.frustumCulled = false; });
  }
  private j(k: Joint, out: THREE.Vector3) { return out.fromArray(this.now, JOINTS.indexOf(k) * 3); }

  apply() {
    const L = this.look, hip = this.j("hip", new THREE.Vector3()), neck = this.j("neck", new THREE.Vector3()), up = new THREE.Vector3().subVectors(neck, hip).normalize();
    const g = (k: string) => this.p.get(k)!;
    // en garde the back foot stands across the front one; upright, both turn out a little
    this.j("ff", A);
    this.j("bf", B);
    const wide = Math.max(0, Math.min(1, (Math.abs(A.x - B.x) - 0.2) / 0.35));
    for (const [s, sgn, knee, foot, elbow, hand] of [["f", 1, "fk", "ff", "fe", "fh"], ["b", -1, "bk", "bf", "re", "rh"]] as const) {
      A.copy(hip).z += sgn * L.hipW;
      this.j(knee, B);
      bone(g(s + "thigh"), A, B);
      this.j(foot, A);
      bone(g(s + "shin"), B, A);
      const sh = g(s + "shoe");
      sh.position.copy(A).y -= 0.03;
      // toes drop when the heel is off the floor behind
      sh.rotation.z = A.y > 0.12 ? (s === "f" ? 0.35 : -0.5) : 0;
      sh.rotation.y = s === "b" ? 0.3 + wide * 0.9 : (wide - 1) * 0.3;
      A.copy(neck).addScaledVector(up, -0.09).z += sgn * L.sho;
      this.j(elbow, B);
      bone(g(s + "upper"), A, B);
      this.j(hand, A);
      const fore = g(s + "fore");
      bone(fore, B, A, Math.max(0.05, A.distanceTo(B) - 0.08 * L.hands.size));
      for (const k of ["cuff", "hand"]) {
        g(s + k).position.copy(A);
        g(s + k).quaternion.copy(fore.quaternion);
      }
    }
    bone(g("body"), hip, neck, L.stretch ? undefined : this.squash);
    if (!L.stretch) g("body").position.addVectors(hip, neck).multiplyScalar(0.5);
    this.j("head", A).addScaledVector(up, L.headY);
    B.copy(neck).addScaledVector(up, -0.05);
    bone(g("neck"), B, A);
    if (L.pelvis) g("pelvis").position.copy(hip);
    const head = g("head");
    this.j("head", head.position).addScaledVector(up, L.headY * this.squash);
    head.rotation.set(0, this.yaw, Math.atan2(up.y, up.x) - Math.PI / 2 + 0.12, "YXZ");
    // the closed hand belongs to the sabre; without one it opens
    g("fhand").visible = !this.weapon?.visible;
    if (this.weapon) {
      this.j("fh", A);
      this.j("tip", B);
      bone(this.weapon, A, B, 1);
      this.weapon.updateWorldMatrix(true, false);
      this.hilt.set(0, 0.11, 0).applyMatrix4(this.weapon.matrixWorld);
      this.tip.set(0, 0.92, 0).applyMatrix4(this.weapon.matrixWorld);
    }
  }
  at(k: Joint, out = new THREE.Vector3()) {
    return this.root.localToWorld(this.j(k, out));
  }
}

// ---------------------------------------------------------------- the cast
const HEAD: [number, number][] = [[0.05, -0.2], [0.1, -0.18], [0.145, -0.1], [0.165, 0], [0.168, 0.08], [0.15, 0.16], [0.09, 0.21], [0, 0.225]];
function skull(face: THREE.Texture, ear: string, nose: string) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new Mesher().lathe(HEAD.map(([r, y]) => [r, y, "#fff"]), 10, { sx: 1.1, sz: 0.96, wrap: headWrap }).build(), mat({ map: face })));
  g.add(new THREE.Mesh(
    new Mesher()
      .box(-0.01, -0.01, 0.165, 0.05, 0.09, 0.03, ear).box(-0.01, -0.01, -0.165, 0.05, 0.09, 0.03, ear)
      .tri([0.175, -0.06, 0.03], [0.225, -0.05, 0], [0.18, 0.05, 0], nose).tri([0.225, -0.05, 0], [0.175, -0.06, -0.03], [0.18, 0.05, 0], nose).tri([0.175, -0.06, -0.03], [0.225, -0.05, 0], [0.175, -0.06, 0.03], ear)
      .build(), mat()));
  return g;
}
const person = (tex: THREE.Texture, w: number) =>
  new THREE.Mesh(new Mesher().lathe([[w * 0.78, 0, "#fff"], [w * 0.86, 0.25, "#fff"], [w * 1.06, 0.62, "#fff"], [w * 0.98, 0.86, "#fff"], [w * 0.42, 1.02, "#fff"], [0, 1.03, "#fff"]], 8, { sx: 0.88, sz: 1.2 }).build(), mat({ map: tex }));

export function makePanos() {
  const head = skull(T.facePanos(), "#c98a5e", "#e6ac7e");
  const mask = new THREE.Group();
  mask.add(new THREE.Mesh(new Mesher().lathe([[0.12, -0.3, "#fff"], [0.19, -0.2, "#fff"], [0.225, -0.04, "#fff"], [0.215, 0.12, "#fff"], [0.13, 0.24, "#fff"], [0, 0.27, "#fff"]], 9, { sx: 1.12, wrap: headWrap }).build(), mat({ map: T.maskMesh() })));
  mask.visible = false;
  head.add(mask);
  const rig = new Rig({
    thigh: [0.125, 0.085, "#c9cdea", "#ffffff"], shin: [0.075, 0.05, "#ffffff", "#e8ebff"], upper: [0.092, 0.068, "#fff", "#fff"], fore: [0.066, 0.056, "#fff", "#fff"],
    shoe: { side: "#1fbf57", light: "#4df088", tongue: "#0f7a3a", stripe: "#ffffff", toe: "#6dff9c", sole: "#ffffff", tread: "#aab2dc", k: 1.12 },
    // a glove on the weapon hand only, as on any piste
    hands: { f: { ink: ["#6a72a8", "#cdd3ec", "#ffffff"], edge: "#3cff7a", glove: true }, b: { ink: ["#a4623f", "#c98a5e", "#e6ac7e"], edge: "#f2f4ff", glove: false }, size: 1.12, fingers: 4 },
    limbMap: T.lame(), body: person(T.lame("GRE"), 0.2), head,
    pelvis: new THREE.Mesh(new Mesher().lathe([[0.1, -0.14, "#c9cdea"], [0.175, -0.04, "#dfe2f6"], [0.17, 0.08, "#ffffff"]], 8, { sz: 1.15 }).build(), mat()),
    sho: 0.2, hipW: 0.09, headY: 0.035, sabre: ["#ffc94a", "#b8741a"], neck: "#c98a5e", stretch: true,
  });
  return { rig, mask };
}

type Ring = [r: number, y: number, col: string];
/** Part of a turned shape, between two angles that may change from ring to ring. u runs from `to` back to `from`. */
function slice(m: Mesher, rings: Ring[], from: (k: number) => number, to: number, n: number) {
  const y0 = rings[0][1], y1 = rings[rings.length - 1][1];
  const at = (k: number, i: number) => from(k) + (to - from(k)) * (i / n);
  const P = (k: number, i: number): V3 => [Math.cos(at(k, i)) * rings[k][0], rings[k][1], Math.sin(at(k, i)) * rings[k][0]];
  const N = (k: number, i: number): V3 => {
    const lo = rings[Math.max(k - 1, 0)], hi = rings[Math.min(k + 1, rings.length - 1)], s = Math.atan2(hi[1] - lo[1], lo[0] - hi[0]);
    return [Math.cos(at(k, i)) * Math.sin(s), Math.cos(s), Math.sin(at(k, i)) * Math.sin(s)];
  };
  const T = (k: number, i: number): [number, number] => [1 - i / n, (rings[k][1] - y0) / (y1 - y0)];
  for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < n; i++) {
    const a = rings[k][2], b = rings[k + 1][2];
    m.tri(P(k, i), P(k + 1, i), P(k, i + 1), [a, b, a], [T(k, i), T(k + 1, i), T(k, i + 1)], [N(k, i), N(k + 1, i), N(k, i + 1)]);
    m.tri(P(k, i + 1), P(k + 1, i), P(k + 1, i + 1), [a, b, b], [T(k, i + 1), T(k + 1, i), T(k + 1, i + 1)], [N(k, i + 1), N(k + 1, i), N(k + 1, i + 1)]);
  }
  return { m, P };
}

/** A ladybird: soft purple body, cream belly, and two wing cases that can open. */
function bugBody() {
  const g = new THREE.Group(), lo = "#3a1650", hi = "#6a3180";
  const soft = new Mesher().lathe([[0, -0.4, lo], [0.15, -0.38, lo], [0.33, -0.27, lo], [0.41, -0.06, hi], [0.39, 0.14, hi], [0.24, 0.31, hi], [0, 0.36, hi]], 11);
  const A = "#f0c08c", B = "#ffe0b4", line = "#c98a5e", R = 1.07;
  const belly: Ring[] = [[0.17, -0.372, A], [0.33, -0.27, A], [0.375, -0.17, B], [0.375, -0.17, line], [0.382, -0.15, line], [0.382, -0.15, A], [0.41, -0.05, B], [0.41, -0.05, line], [0.409, -0.03, line], [0.409, -0.03, A], [0.399, 0.08, B], [0.399, 0.08, line], [0.396, 0.1, line], [0.396, 0.1, A], [0.33, 0.21, B], [0.25, 0.3, B]];
  slice(soft, belly.map(([r, y, c]) => [r * R, y, c]), () => -1.02, 1.02, 6);
  // the plate behind the head, dark with a pale patch on each side
  soft.lathe([[0.27, 0.25, "#1b0c28"], [0.335, 0.275, "#2a1038"], [0.27, 0.35, "#3a1650"], [0.12, 0.39, "#3a1650"]], 11);
  for (const s of [-1, 1]) slice(soft, [[0.337, 0.279, "#e0b88a"], [0.286, 0.338, "#ffe0b4"]], () => s * 1.1 - 0.24, s * 1.1 + 0.24, 2);
  g.add(new THREE.Mesh(soft.build(), mat()));

  const skin = mat({ map: T.wingCase(), side: THREE.DoubleSide }), rim = mat({ side: THREE.DoubleSide });
  const rings: Ring[] = [[0.13, -0.43, "#b06a86"], [0.27, -0.36, "#c08098"], [0.4, -0.22, "#dba4b4"], [0.46, -0.04, "#fff"], [0.44, 0.13, "#fff"], [0.35, 0.26, "#fff"], [0.2, 0.34, "#fff"]];
  const front = (k: number) => 1.12 + 0.05 * k;
  const pivot = 0.3;
  const wings = [1, -1].map((s) => {
    const { m, P } = slice(new Mesher(), rings.map(([r, y, c]) => [r, y - pivot, c]), front, Math.PI, 5), edge = new Mesher();
    const inner = ([x, y, z]: V3): V3 => [x * 0.9, y, z * 0.9];
    for (let k = 0; k < rings.length - 1; k++) edge.quad(P(k, 0), inner(P(k, 0)), inner(P(k + 1, 0)), P(k + 1, 0), "#7c1236", "#c4203f");
    for (let i = 0; i < 5; i++) edge.quad(P(0, i), P(0, i + 1), inner(P(0, i + 1)), inner(P(0, i)), "#5a0c28");
    const side = new THREE.Matrix4().makeScale(1, 1, s), w = new THREE.Group();
    w.add(new THREE.Mesh(m.place(side).build(), skin), new THREE.Mesh(edge.place(side).build(), rim));
    w.position.y = pivot;
    g.add(w);
    return w;
  });
  /** 0 shut, 1 wide open. */
  const open = (u: number) => wings.forEach((w, i) => { const s = i ? 1 : -1; w.rotation.set(s * u * 0.75, -s * u * 0.35, -u * 0.35); });
  return { g, open };
}

/** Two stalks that bend forward, each with a round tip. */
function feelers() {
  const m = new Mesher();
  for (const s of [1, -1]) {
    const path: V3[] = [[0, -0.03, 0.09], [-0.03, 0.1, 0.13], [-0.01, 0.21, 0.17], [0.07, 0.29, 0.2]];
    m.loft(path.map(([x, y, z], i): V3[] => { const w = 0.021 - i * 0.003, q = z * s; return [[x - w, y, q + w], [x + w, y, q + w], [x + w, y, q - w], [x - w, y, q - w]]; }), (side, k) => (k > 1 ? "#a85cc0" : side % 2 ? "#4b1f5e" : "#7a3f92"));
    m.lathe([[0, -0.062, "#b8741a"], [0.05, -0.036, "#e09a20"], [0.062, 0.004, "#ffc94a"], [0.046, 0.042, "#ffe08a"], [0, 0.062, "#fff3b0"]], 7, { at: [0.09, 0.32, 0.205 * s] });
  }
  return new THREE.Mesh(m.build(), mat());
}

export function makeBug() {
  const faces = { smug: T.faceBug("smug"), blink: T.faceBug("blink"), ouch: T.faceBug("ouch") };
  const face: Mat = mat({ map: faces.smug });
  const head = new THREE.Group();
  const ball: Ring[] = [[0.08, -0.26, "#a88cc0"], [0.2, -0.2, "#c4aed6"], [0.275, -0.06, "#f0e6fa"], [0.285, 0.06, "#fff"], [0.22, 0.2, "#fff"], [0.1, 0.28, "#fff"], [0, 0.3, "#fff"]];
  head.add(new THREE.Mesh(new Mesher().lathe(ball, 10, { wrap: headWrap }).build(), face));
  // a towelling sweatband, thick enough to stand off the head
  const red = "#ff3b4e", white = "#ffffff";
  head.add(new THREE.Mesh(new Mesher().lathe([[0.25, 0.098, "#8f1230"], [0.292, 0.108, red], [0.29, 0.136, red], [0.29, 0.136, white], [0.279, 0.164, white], [0.279, 0.164, red], [0.262, 0.192, red], [0.2, 0.204, "#ff8a95"]], 10).build(), mat()));
  const horns = feelers();
  horns.position.set(0.03, 0.25, 0);
  head.add(horns);
  const { g: body, open } = bugBody();
  const rig = new Rig({
    thigh: [0.055, 0.045, "#4b1f5e", "#6a3180"], shin: [0.045, 0.045, "#4b1f5e", "#6a3180"], upper: [0.05, 0.042, "#4b1f5e", "#6a3180"], fore: [0.042, 0.045, "#4b1f5e", "#6a3180"],
    shoe: { side: "#e09a20", light: "#ffc94a", tongue: "#a8620f", stripe: "#ff3b4e", toe: "#ffe08a", sole: "#ffffff", tread: "#b8aed6", k: 1.45 },
    hands: { f: { ink: ["#7a6cb0", "#d8d2ea", "#ffffff"], edge: "#ff3b4e", glove: true }, b: { ink: ["#7a6cb0", "#d8d2ea", "#ffffff"], edge: "#ff3b4e", glove: true }, size: 1.4, fingers: 3 },
    sock: ["#ffffff", "#ff3b4e"], body, head, sho: 0.3, hipW: 0.15, headY: 0.17, sabre: ["#ff6b7a", "#a82440"], neck: "#4b1f5e", stretch: false,
  });
  rig.root.scale.x = -1;
  let mood: "smug" | "ouch" = "smug", wide = 0;
  return {
    rig,
    mood: (m: typeof mood) => { mood = m; },
    /** The small things: he blinks, his feelers sway, and his wing cases fly open when `up`. */
    live: (t: number, dt: number, up: boolean, still: boolean) => {
      face.uniforms.uMap.value = mood === "smug" && !still && t % 3.7 < 0.12 ? faces.blink : faces[mood];
      wide += ((up ? 1 : 0) - wide) * (still ? 1 : Math.min(1, dt * (up ? 16 : 7)));
      open(wide * (still ? 1 : 0.85 + 0.15 * Math.sin(t * 34)));
      horns.rotation.set(still ? 0 : Math.sin(t * 2.3) * 0.06, 0, still ? 0 : Math.sin(t * 3.1) * 0.08 + wide * 0.35);
    },
  };
}

export function makeRef() {
  return new Rig({
    thigh: [0.12, 0.09, "#3b3458", "#4d4570"], shin: [0.09, 0.08, "#332c4e", "#3b3458"], upper: [0.09, 0.07, "#267870", "#2f8f86"], fore: [0.07, 0.06, "#267870", "#2f8f86"],
    shoe: { side: "#1b1530", light: "#3a3458", tongue: "#0b0a17", stripe: "#3a3458", toe: "#4d4570", sole: "#0b0a17", tread: "#0b0a17", k: 1.1 },
    hands: { f: { ink: ["#a86a48", "#d6946c", "#efb98c"], edge: "#8ff5ee", glove: false }, b: { ink: ["#a86a48", "#d6946c", "#efb98c"], edge: "#8ff5ee", glove: false }, size: 1.05, fingers: 4 },
    body: person(T.suit(), 0.23), head: skull(T.faceRef(), "#c17f58", "#e0a07a"),
    pelvis: new THREE.Mesh(new Mesher().lathe([[0.13, -0.12, "#3b3458"], [0.2, 0.06, "#267870"]], 8, { sz: 1.15 }).build(), mat()),
    sho: 0.22, hipW: 0.1, headY: 0.09, neck: "#c17f58", stretch: true,
  });
}
