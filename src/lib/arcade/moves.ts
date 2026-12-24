// The choreography: five touches for him, one cheap shot for the Bug. Times in seconds, x in metres.
import { POSES, mixPose, type Pose, type PoseName } from "./rig";

type Ease = "io" | "out" | "in" | "lin";
type Key = [t: number, x: number, pose: PoseName, ease?: Ease];
export type Shot = { at: [number, number, number]; yaw: number; pitch: number; w: number; h: number; roll?: number;
  /** A new number is a hard cut; the same one, and the camera swings over. */
  cut?: number };
type Span = [from: number, to: number];
export type Move = {
  p: Key[]; b: Key[];
  hit: number; end: number;
  /** Blades meeting: star, sparks, noise. */
  clash: number[];
  /** Where they meet, measured from his feet. Left out: between the two of them, at head height. */
  meet?: [number, number, number];
  /** Height of the touch on the Bug, 1 (the body) if left out. */
  land?: number;
  /** Extra lift and spin of the bodies. */
  jumpP?: [number, number, number]; jumpB?: [number, number, number];
  spinB?: [number, number, number];
  /** Head over heels round his middle: from, to, turns. */
  tumbleB?: [number, number, number];
  // ---- only the last touch has these
  /** Blade on blade: sparks trickle from where they cross. */
  grind?: Span;
  /** Light runs up his blade. */
  glint?: Span;
  /** The Bug's blade leaves a trail too. */
  slash?: Span;
  /** The frame of the touch is printed in the four inks of the 2D original. */
  ink?: boolean;
  /** The music holds its breath. */
  hush?: Span;
  /** The Bug on the floor, and once more. */
  thuds?: number[];
  /** When the word goes up and the hall goes mad. Left out, there is no word but TOUCH. */
  ko?: number;
  /** His mask comes off here: the bout is over. */
  bareP?: number;
  /** Where the referee stands, if not in the middle: out from behind his head. */
  ref?: number;
  /** He turns to the hall: from, to, angle. */
  turnP?: [number, number, number];
  /** The Bug's sabre leaves its hand and comes down point first. */
  disarm?: { from: [number, number, number]; to: [number, number, number]; t: Span; up: number; turns: number };
  /** Light outside the spot, instead of the usual dark-then-bright. Its camera also does its own closing in. */
  house?: (t: number) => number;
  rate?: (t: number) => number;
  cam: (t: number, p: number, b: number) => Shot;
};

const EASE: Record<Ease, (u: number) => number> = { lin: (u) => u, io: (u) => u * u * (3 - 2 * u), out: (u) => 1 - (1 - u) ** 3, in: (u) => u * u };
export function sample(keys: Key[], t: number, from: Pose, fromX: number, out: Pose) {
  let i = 0;
  while (i < keys.length - 1 && keys[i + 1][0] <= t) i++;
  const a = keys[i], b = keys[Math.min(i + 1, keys.length - 1)];
  const u = a === b ? 1 : EASE[b[3] ?? "io"](Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0]))));
  mixPose(out, i === 0 ? from : POSES[a[2]], POSES[b[2]], u);
  const x0 = i === 0 ? fromX : a[1];
  return x0 + (b[1] - x0) * u;
}
/** 0 → 1 → 0 over a window, scaled. */
export const arc = (w: [number, number, number] | undefined, t: number) => (!w || t < w[0] || t > w[1] ? 0 : Math.sin(((t - w[0]) / (w[1] - w[0])) * Math.PI) * w[2]);
export const ramp01 = (a: number, b: number, t: number) => Math.max(0, Math.min(1, (t - a) / (b - a)));
/** Slow motion between two moments. */
const slow = (a: number, b: number, k: number) => (t: number) => (t > a && t < b ? k : 1);
const QUINTE = slow(0.64, 0.7, 0.25), RIPOSTE = slow(0.94, 1.05, 0.3);

export const TOUCHES: Move[] = [
  // 1. advance, lunge; the Bug spins like a top
  {
    p: [[0, -1.6, "guard"], [0.22, -1.5, "bob"], [0.42, -1.25, "prep"], [0.58, -1.2, "coil"], [0.76, -1.05, "reach", "in"], [0.88, -0.75, "lunge", "out"], [1.02, -0.68, "deep", "out"], [1.9, -0.68, "deep"]],
    b: [[0, 1.6, "guard"], [0.4, 1.5, "bob"], [0.62, 1.42, "windup"], [0.86, 1.36, "windup"], [0.98, 1.6, "hit", "out"], [1.45, 2.7, "hit", "out"], [1.62, 2.8, "down", "in"], [1.9, 2.8, "down"]],
    hit: 0.88, end: 1.9, clash: [], jumpB: [0.9, 1.5, 0.45], spinB: [0.9, 1.5, 3],
    rate: slow(0.8, 0.91, 0.3),
    cam: (t, p, b) => ({ at: [(p + b) / 2 + 0.2, 1.05, 0], yaw: -0.4 + t * 0.12, pitch: 0.02, roll: 0.05, w: 2.3, h: 1.25 }),
  },
  // 2. quinte: he waits, blocks the cut above his head, and answers on the Bug's
  {
    p: [[0, -1.5, "guard"], [0.26, -1.2, "bob"], [0.5, -1.05, "guard"], [0.65, -1.08, "quinte", "out"], [0.72, -1.08, "quinte"], [0.8, -1.04, "quinteUp", "out"], [0.9, -0.98, "molinet"], [1.02, -0.62, "headcut", "in"], [1.18, -0.54, "lunge", "out"], [2.1, -0.54, "lunge"]],
    b: [[0, 1.6, "guard"], [0.3, 1.5, "windup"], [0.52, 1.34, "windup"], [0.65, 0.81, "cutDown", "in"], [0.72, 0.81, "cutDown"], [0.86, 0.96, "beaten", "out"], [1.02, 1.0, "beaten"], [1.14, 1.35, "hit", "out"], [1.62, 2.35, "down", "in"], [2.1, 2.35, "down"]],
    hit: 1.02, end: 2.1, clash: [0.65], meet: [0.5, 1.6, -0.06], land: 1.55, jumpB: [1.06, 1.6, 0.35],
    rate: (t) => QUINTE(t) * RIPOSTE(t),
    // close on the block, then round to the other side as the answer goes in
    cam: (t, p, b) => {
      const u = ramp01(0.4, 0.65, t) * (1 - ramp01(0.76, 0.95, t)), r = ramp01(0.74, 1.05, t);
      return { at: [(p + b) / 2, 1.15 + u * 0.12, 0], yaw: 0.6 - r * 0.85, pitch: 0.02 - u * 0.06, roll: -0.06 + r * 0.12, w: 2.35 - u * 0.5, h: 1.3 - u * 0.15 };
    },
  },
  // 3. it is 1999, so time stops and the camera walks around them
  {
    p: [[0, -1.6, "guard"], [0.3, -1.4, "coil"], [0.42, -1.35, "coil"], [0.56, -1.05, "reach", "in"], [0.64, -0.75, "fly", "out"], [0.9, -0.55, "deep"], [1.5, -0.55, "deep"]],
    b: [[0, 1.6, "guard"], [0.3, 1.45, "coil"], [0.42, 1.4, "coil"], [0.56, 1.3, "windup"], [0.66, 1.4, "hit", "out"], [1.0, 2.4, "down", "in"], [1.5, 2.4, "down"]],
    hit: 0.64, end: 1.5, clash: [], jumpP: [0.42, 0.86, 0.5], jumpB: [0.42, 1, 0.8],
    rate: slow(0.66, 0.76, 0.075),
    cam: (t, p, b) => ({ at: [(p + b) / 2, 1.35, 0], yaw: -0.5 + ramp01(0.6, 0.78, t) * 2.45, pitch: 0.06 + arc([0.6, 0.8, 0.32], t), w: 2.1 + arc([0.6, 0.8, 0.9], t), h: 1.35 }),
  },
  // 4. the flying lunge
  {
    p: [[0, -2.3, "guard"], [0.3, -2.1, "bob"], [0.5, -1.8, "coil"], [0.66, -1.75, "coil"], [0.84, -1.3, "fly", "out"], [1.08, -0.72, "fly", "lin"], [1.24, -0.5, "deep", "in"], [2, -0.5, "deep"]],
    b: [[0, 1.5, "guard"], [0.7, 1.35, "parry"], [1.06, 1.3, "parry"], [1.16, 1.5, "hit", "out"], [1.55, 2.3, "down", "in"], [2, 2.3, "down"]],
    hit: 1.08, end: 2, clash: [], jumpP: [0.66, 1.24, 0.75], spinB: [1.1, 1.5, 1],
    rate: slow(0.92, 1.1, 0.35),
    cam: (t, p, b) => ({ at: [(p + b) / 2, 1.2, 0], yaw: 0.95, pitch: -0.05, roll: -0.09, w: 2.15, h: 1.45 }),
  },
  // 5. la belle. He is driven to his knees in the bind and fights his way up; they break, the hall goes dark;
  // the Bug's cut goes over his head and he is already underneath it
  {
    p: [[0, -1.3, "guard"], [0.24, -0.7, "lock", "in"], [0.62, -1.02, "lockLow"], [0.8, -1.06, "lockLow"], [1.1, -0.62, "lockPush", "in"], [1.2, -0.6, "fling", "out"], [1.42, -1.6, "bob", "out"], [1.6, -1.75, "guard"], [1.86, -1.75, "guard"], [2.0, -1.75, "vow", "out"], [2.2, -1.75, "vow"], [2.34, -1.65, "coil"], [2.44, -1.4, "reach", "in"], [2.54, -1.12, "under", "out"], [2.62, -1.05, "under"], [3.55, -1.05, "under"], [3.95, -0.16, "stand"], [4.12, -0.14, "stand"], [4.32, -0.12, "cheer", "out"], [5.3, -0.12, "cheer"]],
    b: [[0, 1.3, "guard"], [0.24, 0.7, "lock", "in"], [0.62, 0.38, "lockLoom"], [0.8, 0.34, "lockLoom"], [1.1, 0.78, "lock", "in"], [1.2, 0.95, "beaten", "out"], [1.42, 1.7, "beaten", "out"], [1.64, 1.75, "windup"], [2.2, 1.7, "windup"], [2.36, 1.65, "scytheBack"], [2.44, 1.58, "scytheBack"], [2.51, 1.45, "scythe", "in"], [2.58, 1.4, "scythed", "out"], [2.62, 1.4, "scythed"], [2.74, 1.55, "hit", "out"], [3.35, 3.2, "hit", "lin"], [3.5, 3.45, "down"], [3.95, 3.8, "down", "out"], [5.3, 3.8, "down"]],
    hit: 2.62, end: 5.3, clash: [0.24, 1.12], land: 1.38,
    grind: [0.28, 1.1], glint: [2.02, 2.18], slash: [2.4, 2.62], ink: true, hush: [1.2, 3.5],
    jumpB: [2.66, 3.5, 2.3], tumbleB: [2.68, 3.46, -2], thuds: [3.5, 3.78], ko: 3.5, bareP: 3.98, turnP: [3.6, 4.2, -0.95], ref: 2.3,
    disarm: { from: [1.05, 1.9, -0.1], to: [0.85, 0, -0.45], t: [2.64, 3.92], up: 2.6, turns: 5 },
    rate: (t) => (t > 2.44 && t < 2.55 ? 0.2 : t >= 2.55 && t < 2.62 ? 0.4 : t >= 2.62 && t < 2.7 ? 0.2 : 1),
    house: (t) => (t < 0.24 ? 0.26 : t < 1.2 ? 0.12 : t < 2.62 ? 0.03 : t < 3.5 ? 0.16 : 1),
    // he is the subject of every shot; the Bug is whatever else happens to be in it
    cam: (t, p) => {
      // the bind: in on him, down with him and up again
      if (t < 1.3) {
        const u = ramp01(0.1, 0.8, t), low = ramp01(0.24, 0.62, t) * (1 - ramp01(0.8, 1.1, t));
        return { at: [p + 0.55 - u * 0.16, 1.42 - low * 0.18, 0], yaw: 0.52 - t * 0.2, pitch: 0.02 - low * 0.08, roll: low * 0.1, w: 1.8 - u * 0.55, h: 1.15 - u * 0.27 };
      }
      // his feet dig in, then his mask behind the blade
      if (t < 1.66) return { cut: 1, at: [p + 0.06, 0.32, 0], yaw: 0.55, pitch: 0.05, roll: -0.06, w: 1.15, h: 0.6 };
      if (t < 2.2) return { cut: 2, at: [p + 0.2, 1.62, 0], yaw: 0.62, pitch: 0.02, roll: 0.06, w: 0.95 - (t - 1.66) * 0.4, h: 0.86 - (t - 1.66) * 0.36 };
      // side on and low, so the blade can be seen going over him
      if (t < 2.72) { const u = ramp01(2.2, 2.6, t); return { cut: 3, at: [p + 1.3 - u * 0.4, 1.2 - u * 0.15, 0], yaw: 0.25 - u * 0.33, pitch: -0.02, roll: u * 0.05, w: 2.9 - u * 0.75, h: 1.5 - u * 0.2 }; }
      // round behind him while the Bug comes down in the distance, then to his face as he gets up
      const u = ramp01(2.72, 3.4, t), d = ramp01(3.58, 4.15, t), e = ramp01(4.2, 4.95, t), q = d * d * (3 - 2 * d), c = e * e * (3 - 2 * e);
      return { cut: 3, at: [p + 0.9 - q * 0.8 + c * 0.1, 1.05 + u * 0.2 + q * 0.6 - c * 0.15, 0], yaw: -0.08 - u * 0.5 + q * 1.02, pitch: -0.02 - q * 0.1, roll: 0.05 * (1 - q), w: 2.15 + u * 0.2 - c * 1.05, h: 1.3 + u * 0.25 + q * 1.1 - c * 1.45 };
    },
  },
];

/** While he shows off, the Bug tiptoes in. `p` is unused: he keeps whatever he was doing until it lands. */
export const STEAL: { b: Key[]; hit: number; end: number } = {
  b: [[0, 1.6, "guard"], [0.35, 1.45, "sneak"], [0.65, 1.2, "sneak2"], [0.95, 1.0, "sneak"], [1.25, 0.75, "sneak2"], [1.55, 0.6, "sneak"], [1.95, 0.6, "sneak"], [2.06, 0.35, "lunge", "in"], [2.3, 0.35, "lunge"], [2.5, 0.5, "cheer", "out"], [2.7, 0.5, "cheer2"], [2.9, 0.5, "cheer"], [3.1, 0.5, "cheer2"], [3.3, 0.5, "cheer"], [3.9, 1.6, "guard"]],
  hit: 2.06, end: 3.9,
};
