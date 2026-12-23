// The pose library. Local space: the fencer faces +x, y is up, the weapon (right) side is +z.
// Hands are measured from the pelvis, feet from the point on the piste under the fencer.
import { lerp, mix3, type V3 } from "./math";

export type Pose = {
  /** Pelvis offset from the root. */
  px: number; py: number; pz: number;
  ff: V3; bf: V3;
  /** Toe lift, radians. */
  fp: number; bp: number;
  lean: number; side: number; twist: number;
  hand: V3; blade: V3;
  off: V3;
  /** Head pitch (up is positive) and turn. */
  hp: number; hy: number;
  /** How much the blade homes in on its target. */
  aim: number;
  /** Idle bounce and breathing. */
  idle: number;
  /** Mask: 0 worn, 1 tucked under the back arm. */
  mask: number;
};

const EG: Pose = {
  px: 0, py: 0.8, pz: 0,
  ff: [0.36, 0, 0.03], bf: [-0.36, 0, -0.05],
  fp: 0, bp: 0,
  lean: 0.07, side: 0, twist: 0.8,
  hand: [0.44, 0.24, 0.2], blade: [0.62, 0.78, -0.1],
  off: [-0.24, 0.1, -0.24],
  hp: 0, hy: 0, aim: 0, idle: 1, mask: 0,
};
const from = (b: Pose, p: Partial<Pose>): Pose => ({ ...b, ...p });

const STAND = from(EG, {
  py: 0.93, ff: [0.1, 0, 0.12], bf: [-0.08, 0, -0.12], lean: 0, twist: 0.35,
  hand: [0.2, 0.02, 0.34], blade: [0.72, -0.62, 0.3], off: [-0.04, -0.06, -0.34], idle: 0.35,
});

export const POSES = {
  eg: EG,
  stand: STAND,
  /** Salute: guard to the chin, blade straight up. */
  salute: from(STAND, { hand: [0.26, 0.6, 0.06], blade: [0.06, 1, 0], hp: 0.05 }),
  saluteOut: from(STAND, { hand: [0.5, 0.42, 0.3], blade: [0.85, 0.3, 0.42] }),
  crouch: from(EG, { py: 0.72, ff: [0.42, 0, 0.03], bf: [-0.4, 0, -0.05], lean: 0.16, hand: [0.4, 0.26, 0.2] }),
  prep: from(EG, { py: 0.78, lean: 0.12, hand: [0.36, 0.62, 0.24], blade: [-0.12, 0.98, 0.16], idle: 0.2 }),
  lunge: from(EG, {
    px: 0.62, py: 0.5, ff: [1.2, 0, 0.03], bf: [-0.42, 0, -0.06], bp: 0.12, lean: 0.34, twist: 0.95,
    hand: [0.86, 0.5, 0.08], blade: [0.98, 0.1, -0.1], off: [-0.6, 0.12, -0.34], aim: 1, idle: 0,
  }),
  /** The front foot still in the air. */
  reach: from(EG, {
    px: 0.24, py: 0.68, ff: [0.82, 0.16, 0.03], bf: [-0.4, 0, -0.06], fp: 0.5, lean: 0.3, twist: 0.9,
    hand: [0.74, 0.6, 0.14], blade: [0.7, 0.68, 0.05], off: [-0.4, 0.2, -0.32], aim: 0.15, idle: 0,
  }),
  parry5: from(EG, { py: 0.72, lean: -0.05, hand: [0.4, 0.74, 0.3], blade: [0.3, 0.16, -0.95], idle: 0 }),
  parry3: from(EG, { py: 0.74, lean: 0.0, hand: [0.42, 0.24, 0.48], blade: [0.42, 0.9, 0.14], idle: 0 }),
  parry4: from(EG, { py: 0.76, lean: 0.0, hand: [0.42, 0.26, -0.14], blade: [0.42, 0.9, -0.16], idle: 0 }),
  riposte: from(EG, {
    px: 0.14, py: 0.7, ff: [0.52, 0, 0.03], lean: 0.24, hand: [0.7, 0.56, 0.12], blade: [0.9, 0.4, -0.1],
    off: [-0.46, 0.16, -0.32], aim: 1, idle: 0,
  }),
  /** The flying lunge. In sabre the back foot may not cross, so you leave the ground instead. */
  flunge: from(EG, {
    px: 0.5, py: 1.24, ff: [0.9, 0.62, 0.06], bf: [-0.62, 0.66, -0.1], fp: 0.3, bp: -0.9, lean: 0.78, twist: 0.95,
    hand: [0.86, 0.5, 0.12], blade: [0.9, -0.3, -0.1], off: [-0.62, 0.3, -0.42], aim: 1, idle: 0, hp: 0.35,
  }),
  land: from(EG, { px: 0.3, py: 0.62, ff: [0.72, 0, 0.1], bf: [-0.2, 0, -0.14], lean: 0.4, idle: 0 }),
  hit: from(EG, {
    px: -0.16, py: 0.74, ff: [0.3, 0.06, 0.1], bf: [-0.46, 0, -0.08], fp: 0.5, lean: -0.34, side: 0.1, twist: 0.4,
    hand: [0.34, 0.62, 0.52], blade: [0.1, 0.9, 0.45], off: [-0.12, 0.44, -0.56], hp: 0.35, idle: 0,
  }),
  short: from(EG, {
    px: 0.4, py: 0.58, ff: [0.94, 0, 0.03], bf: [-0.42, 0, -0.06], lean: 0.36, hand: [0.78, 0.42, 0.14],
    blade: [0.96, -0.2, 0.1], off: [-0.5, 0.14, -0.32], idle: 0,
  }),
  /** A head cut coming down onto a raised blade. */
  chop: from(EG, {
    px: 0.42, py: 0.6, ff: [0.96, 0, 0.03], bf: [-0.42, 0, -0.06], lean: 0.32, twist: 0.9, hand: [0.7, 0.84, 0.1],
    blade: [0.98, 0.1, -0.34], off: [-0.5, 0.14, -0.32], idle: 0,
  }),
  // The Bug winds up for each cut long enough to be read.
  windHead: from(EG, { py: 0.72, lean: -0.08, hand: [0.2, 1.0, 0.14], blade: [-0.62, 0.78, 0.05], off: [-0.34, 0.3, -0.4], hp: 0.1, idle: 0 }),
  windChest: from(EG, { py: 0.7, lean: 0.02, twist: 1.35, hand: [0.14, 0.5, 0.62], blade: [-0.1, 0.66, 0.75], off: [-0.1, 0.24, -0.5], idle: 0 }),
  windFlank: from(EG, { py: 0.7, lean: 0.06, twist: 0.15, hand: [0.42, 0.46, -0.36], blade: [-0.08, 0.66, -0.75], off: [-0.44, 0.2, -0.3], idle: 0 }),
  cutChest: from(EG, {
    px: 0.42, py: 0.6, ff: [0.96, 0, 0.03], bf: [-0.42, 0, -0.06], lean: 0.3, twist: 0.8, hand: [0.74, 0.5, 0.26],
    blade: [0.94, 0.24, -0.2], off: [-0.5, 0.14, -0.32], idle: 0,
  }),
  cutFlank: from(EG, {
    px: 0.42, py: 0.6, ff: [0.96, 0, 0.03], bf: [-0.42, 0, -0.06], lean: 0.3, twist: 0.6, hand: [0.76, 0.46, -0.16],
    blade: [0.92, 0.2, -0.34], off: [-0.5, 0.14, -0.32], idle: 0,
  }),
  /** Knocked back off the front foot. */
  reel: from(EG, {
    px: -0.26, py: 0.72, ff: [0.34, 0.26, 0.12], bf: [-0.5, 0, -0.08], fp: 0.9, lean: -0.52, side: 0.16, twist: 0.2,
    hand: [0.2, 0.86, 0.6], blade: [-0.3, 0.9, 0.5], off: [0.02, 0.66, -0.6], hp: 0.5, idle: 0,
  }),
  /** Both hands up, on its toes. */
  cheer: from(STAND, {
    py: 0.95, ff: [0.08, 0.02, 0.2], bf: [-0.06, 0.02, -0.2], fp: -0.3, bp: -0.3, lean: -0.1, twist: 0,
    hand: [0.1, 0.9, 0.46], blade: [0.1, 0.9, 0.3], off: [0.1, 0.9, -0.46], hp: 0.3, idle: 1,
  }),
  slump: from(STAND, { py: 0.86, lean: 0.24, hp: -0.5, hand: [0.24, -0.12, 0.3], blade: [0.5, -0.85, 0.1], off: [0.06, -0.12, -0.3] }),
  roar: from(EG, {
    py: 0.76, ff: [0.3, 0, 0.24], bf: [-0.3, 0, -0.24], lean: -0.22, twist: 0.1,
    hand: [0.1, 0.72, 0.66], blade: [0.05, 0.96, 0.3], off: [0.06, 0.62, -0.68], hp: 0.45, idle: 0.4,
  }),
  win: from(STAND, {
    py: 0.94, ff: [0.05, 0, 0.17], bf: [-0.05, 0, -0.17], lean: -0.05, twist: 0, hand: [0.1, 0.98, 0.36], blade: [0.05, 0.98, 0.14],
    off: [0.12, 0.08, -0.36], hp: 0.12, mask: 1, idle: 0.5,
  }),
  unmask: from(STAND, {
    twist: 0.1, hand: [0.1, -0.04, 0.4], blade: [0.5, -0.8, 0.3], off: [0.3, 0.62, -0.1], hp: 0.1, idle: 0.2,
  }),
  // the referee
  refIdle: from(STAND, { twist: 0, hand: [0.12, -0.06, 0.3], off: [0.12, -0.06, -0.3], blade: [0, -1, 0], idle: 0.3 }),
  refRight: from(STAND, { twist: 0, hand: [0.1, 0.62, 0.66], off: [0.12, -0.06, -0.3], idle: 0.3 }),
  refLeft: from(STAND, { twist: 0, hand: [0.12, -0.06, 0.3], off: [0.1, 0.62, -0.66], idle: 0.3 }),
  /** Draws the screen in the air: "video". */
  refVideo: from(STAND, { twist: 0, hand: [0.36, 0.56, 0.2], off: [0.36, 0.56, -0.2], idle: 0.3 }),
} satisfies Record<string, Pose>;

export type PoseName = keyof typeof POSES;

export function mixPose(a: Pose, b: Pose, t: number): Pose {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const n = (k: "px" | "py" | "pz" | "fp" | "bp" | "lean" | "side" | "twist" | "hp" | "hy" | "aim" | "idle" | "mask") => lerp(a[k], b[k], t);
  return {
    px: n("px"), py: n("py"), pz: n("pz"),
    ff: mix3(a.ff, b.ff, t), bf: mix3(a.bf, b.bf, t),
    fp: n("fp"), bp: n("bp"), lean: n("lean"), side: n("side"), twist: n("twist"),
    hand: mix3(a.hand, b.hand, t), blade: mix3(a.blade, b.blade, t), off: mix3(a.off, b.off, t),
    hp: n("hp"), hy: n("hy"), aim: n("aim"), idle: n("idle"), mask: n("mask"),
  };
}
