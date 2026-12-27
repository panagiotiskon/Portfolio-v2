// The choreography: five touches for him, one cheap shot for the Bug. Times in seconds, x in metres.
import type { StopId } from "../en-garde/content";
import { POSES, mixPose, moveFoot, type Pose, type PoseName } from "./rig";

type Ease = "inOut" | "out" | "in" | "linear";
type Key = [time: number, x: number, pose: PoseName, ease?: Ease];
export type Shot = {
  at: [number, number, number];
  yaw: number;
  pitch: number;
  width: number;
  height: number;
  roll?: number;
  /** A new number is a hard cut; the same one, and the camera swings over. */
  cut?: number;
};
type Span = [from: number, to: number];
export type Move = {
  panos: Key[];
  bug: Key[];
  hit: number;
  end: number;
  /** Blades meeting: star, sparks, noise. */
  clash: number[];
  /** Where they meet, measured from his feet. Left out: between the two of them, at head height. */
  meet?: [number, number, number];
  /** The Bug on the floor, and once more. */
  thuds?: number[];
  /** Extra lift and spin of the bodies. */
  panosJump?: [number, number, number];
  bugJump?: [number, number, number];
  bugSpin?: [number, number, number];
  /** Head over heels round his middle: from, to, turns. */
  bugTumble?: [number, number, number];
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
  /** When the word goes up and the hall goes mad. Left out, there is no word but TOUCH. */
  ko?: number;
  /** His mask comes off here: the bout is over. */
  unmask?: number;
  /** Where the referee stands, if not in the middle: out from behind his head. */
  refereeX?: number;
  /** He turns to the hall: from, to, angle. */
  panosTurn?: [number, number, number];
  /** The Bug's sabre leaves its hand and comes down point first. */
  disarm?: { from: [number, number, number]; to: [number, number, number]; during: Span; height: number; turns: number };
  /** Light outside the spot, instead of the usual dark-then-bright. Its camera also does its own closing in. */
  houseLight?: (time: number) => number;
  rate?: (time: number) => number;
  camera: (time: number, panosX: number, bugX: number) => Shot;
};

export type Places = { panos: number; bug: number };
/** A touch being played, forwards or (scrolling back) in reverse. */
export type Touch = {
  move: Move;
  direction: 1 | -1;
  time: number;
  startPoses: { panos: Pose; bug: Pose };
  startPlaces: Places;
  played: Set<string>;
  leadsTo: number;
  cameraCut?: number;
};
export type Reactions = { panos: number; bug: number; referee: number; duck: number; screen: number };
export type Moment = {
  stage: StopId;
  time: number;
  touch: Touch | null;
  places: Places;
  score: [number, number];
  reactions: Reactions;
  lamp: 0 | 1 | null;
  robbed: boolean;
  ended: boolean;
  reducedMotion: boolean;
  repaint: boolean;
};

const EASE: Record<Ease, (progress: number) => number> = {
  linear: (progress) => progress,
  inOut: (progress) => progress * progress * (3 - 2 * progress),
  out: (progress) => 1 - (1 - progress) ** 3,
  in: (progress) => progress * progress,
};

const STANCES = new Set<PoseName>([
  "guard", "bob", "prep", "coil", "windup", "parry", "quinte", "quinteUp", "lock", "fling", "beaten", "vow", "scytheBack",
]);
const STEP_LENGTH = 0.45;

function stepFeet(pose: Pose, distance: number, progress: number) {
  const steps = Math.max(1, Math.round(Math.abs(distance) / STEP_LENGTH));
  const stride = distance / steps;
  const inStep = (progress * steps) % 1;
  const firstFoot = ramp01(0, 0.55, inStep);
  const secondFoot = ramp01(0.45, 1, inStep);
  const [front, back] = stride > 0 ? [firstFoot, secondFoot] : [secondFoot, firstFoot];
  const height = Math.min(0.07, Math.abs(stride) * 0.35);
  moveFoot(pose, "f", stride * (front - inStep), Math.sin(front * Math.PI) * height);
  moveFoot(pose, "b", stride * (back - inStep), Math.sin(back * Math.PI) * height);
}

export function sample(keys: Key[], time: number, startPose: Pose, startX: number, outPose: Pose, facing: 1 | -1) {
  let index = 0;
  while (index < keys.length - 1 && keys[index + 1][0] <= time) index++;

  const [keyTime, keyX, keyPose] = keys[index];
  const isLastKey = index === keys.length - 1;
  const [nextTime, nextX, nextPose, nextEase = "inOut"] = isLastKey ? keys[index] : keys[index + 1];
  const progress = isLastKey ? 1 : EASE[nextEase](ramp01(keyTime, nextTime, time));

  const fromPose = index === 0 ? startPose : POSES[keyPose];
  const fromX = index === 0 ? startX : keyX;
  mixPose(outPose, fromPose, POSES[nextPose], progress);
  if (STANCES.has(keyPose) && STANCES.has(nextPose)) stepFeet(outPose, (nextX - fromX) * facing, progress);
  return approach(fromX, nextX, progress);
}

export const approach = (current: number, target: number, share: number) => current + (target - current) * share;

export const ramp01 = (start: number, end: number, time: number) => Math.max(0, Math.min(1, (time - start) / (end - start)));

/** 0 → 1 → 0 over a window, scaled. */
export function arc(window: [start: number, end: number, scale: number] | undefined, time: number) {
  if (!window) return 0;
  const [start, end, scale] = window;
  if (time < start || time > end) return 0;
  return Math.sin(((time - start) / (end - start)) * Math.PI) * scale;
}

export const isDuring = (span: Span | undefined, time: number) => !!span && time > span[0] && time < span[1];

export const ease = (progress: number) => (progress < 0.5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2);

/** Slow motion between two moments. */
const slow = (start: number, end: number, rate: number) => (time: number) => (time > start && time < end ? rate : 1);
const slowParry = slow(0.64, 0.7, 0.25);
const slowRiposte = slow(0.94, 1.05, 0.3);

export const WALK_SECONDS = 0.75;
export const walkBetween = (from: Places, to: Places): { panos: Key[]; bug: Key[] } => ({
  panos: [[0, from.panos, "guard"], [WALK_SECONDS, to.panos, "guard"]],
  bug: [[0, from.bug, "guard"], [0.22, from.bug, "guard", "out"], [WALK_SECONDS, to.bug, "guard"]],
});

export const TOUCHES: Move[] = [
  // 1. advance, lunge; the Bug spins like a top
  {
    panos: [[0, -1.6, "guard"], [0.22, -1.5, "bob"], [0.42, -1.1, "prep"], [0.58, -0.9, "coil"], [0.76, -0.9, "reach", "in"], [0.88, -0.9, "lunge", "out"], [1.02, -0.88, "deep", "out"], [1.4, -0.88, "deep"], [1.7, -0.88, "guard"], [1.9, -0.88, "guard"]],
    bug: [[0, 1.6, "guard"], [0.4, 1.5, "bob"], [0.62, 1.42, "windup"], [0.88, 1.36, "windup"], [1.0, 1.6, "hit", "out"], [1.45, 2.7, "hit", "out"], [1.62, 2.8, "down", "in"], [1.9, 2.8, "down"]],
    hit: 0.88, end: 1.9, clash: [], thuds: [1.6, 1.74], bugJump: [0.9, 1.5, 0.45], bugSpin: [0.9, 1.5, 3],
    rate: slow(0.8, 0.91, 0.3),
    camera: (time, panosX, bugX) => ({
      at: [(panosX + bugX) / 2 + 0.2, 1.05, 0],
      yaw: -0.4 + time * 0.12,
      pitch: 0.02,
      roll: 0.05,
      width: 2.3,
      height: 1.25,
    }),
  },
  // 2. quinte: he waits, blocks the cut above his head, and answers on the Bug's
  {
    panos: [[0, -1.5, "guard"], [0.26, -1.2, "bob"], [0.5, -1.05, "guard"], [0.65, -1.08, "quinte", "out"], [0.72, -1.08, "quinte"], [0.8, -1.04, "quinteUp", "out"], [0.9, -0.98, "molinet"], [1.02, -0.62, "headcut", "in"], [1.18, -0.62, "lunge", "out"], [1.55, -0.62, "lunge"], [1.88, -0.62, "guard"], [2.1, -0.62, "guard"]],
    bug: [[0, 1.6, "guard"], [0.3, 1.5, "windup"], [0.52, 1.34, "windup"], [0.65, 0.81, "cutDown", "in"], [0.72, 0.81, "cutDown"], [0.86, 0.96, "beaten", "out"], [1.02, 1.0, "beaten"], [1.14, 1.35, "hit", "out"], [1.62, 2.35, "down", "in"], [2.1, 2.35, "down"]],
    hit: 1.02, end: 2.1, clash: [0.65], meet: [0.5, 1.6, -0.06], bugJump: [1.06, 1.6, 0.35], thuds: [1.6, 1.74], refereeX: 3.3,
    rate: (time) => slowParry(time) * slowRiposte(time),
    // close on the block, then round to the other side as the answer goes in
    camera: (time, panosX, bugX) => {
      const close = ramp01(0.4, 0.65, time) * (1 - ramp01(0.76, 0.95, time));
      const around = ramp01(0.74, 1.05, time);
      return {
        at: [(panosX + bugX) / 2, 1.15 + close * 0.12, 0],
        yaw: 0.6 - around * 0.85,
        pitch: 0.02 - close * 0.06,
        roll: -0.06 + around * 0.12,
        width: 2.35 - close * 0.5,
        height: 1.3 - close * 0.15,
      };
    },
  },
  // 3. it is 1999, so time stops and the camera walks around them
  {
    panos: [[0, -1.6, "guard"], [0.3, -1.4, "coil"], [0.42, -1.35, "coil"], [0.56, -1.15, "reach", "in"], [0.64, -0.88, "fly", "out"], [0.9, -0.7, "deep"], [1.12, -0.7, "deep"], [1.4, -0.7, "guard"], [1.5, -0.7, "guard"]],
    bug: [[0, 1.6, "guard"], [0.3, 1.45, "coil"], [0.42, 1.4, "coil"], [0.56, 1.4, "windup"], [0.64, 1.42, "windup"], [0.75, 1.52, "hit", "out"], [1.0, 2.4, "down", "in"], [1.5, 2.4, "down"]],
    hit: 0.64, end: 1.5, clash: [], panosJump: [0.42, 0.86, 0.5], bugJump: [0.42, 1, 0.8], thuds: [1, 1.14],
    rate: slow(0.66, 0.76, 0.075),
    camera: (time, panosX, bugX) => ({
      at: [(panosX + bugX) / 2, 1.35, 0],
      yaw: -0.5 + ramp01(0.6, 0.78, time) * 2.45,
      pitch: 0.06 + arc([0.6, 0.8, 0.32], time),
      width: 2.1 + arc([0.6, 0.8, 0.9], time),
      height: 1.35,
    }),
  },
  // 4. the flying lunge
  {
    panos: [[0, -2.3, "guard"], [0.3, -2.1, "bob"], [0.5, -1.8, "coil"], [0.66, -1.75, "coil"], [0.84, -1.3, "fly", "out"], [1.08, -0.86, "fly", "linear"], [1.24, -0.7, "deep", "in"], [1.5, -0.7, "deep"], [1.8, -0.7, "guard"], [2, -0.7, "guard"]],
    bug: [[0, 1.5, "guard"], [0.7, 1.35, "parry"], [1.08, 1.3, "parry"], [1.18, 1.5, "hit", "out"], [1.55, 2.3, "down", "in"], [2, 2.3, "down"]],
    hit: 1.08, end: 2, clash: [], panosJump: [0.66, 1.24, 0.75], bugSpin: [1.1, 1.5, 1], thuds: [1.55, 1.69],
    rate: slow(0.92, 1.1, 0.35),
    camera: (_time, panosX, bugX) => ({
      at: [(panosX + bugX) / 2, 1.2, 0],
      yaw: 0.95,
      pitch: -0.05,
      roll: -0.09,
      width: 2.15,
      height: 1.45,
    }),
  },
  // 5. la belle. He is driven to his knees in the bind and fights his way up; they break, the hall goes dark;
  // the Bug's cut goes over his head and he is already underneath it
  {
    panos: [[0, -1.3, "guard"], [0.24, -0.7, "lock", "in"], [0.62, -1.02, "lockLow"], [0.8, -1.06, "lockLow"], [1.1, -0.62, "lockPush", "in"], [1.2, -0.6, "fling", "out"], [1.42, -1.6, "bob", "out"], [1.6, -1.75, "guard"], [1.86, -1.75, "guard"], [2.0, -1.75, "vow", "out"], [2.2, -1.75, "vow"], [2.34, -1.68, "coil"], [2.44, -1.62, "reach", "in"], [2.54, -1.58, "under", "out"], [2.62, -1.31, "under", "in"], [3.55, -1.31, "under"], [3.95, -0.42, "stand"], [4.12, -0.4, "stand"], [4.32, -0.38, "cheer", "out"], [5.3, -0.38, "cheer"]],
    bug: [[0, 1.3, "guard"], [0.24, 0.7, "lock", "in"], [0.62, 0.38, "lockLoom"], [0.8, 0.34, "lockLoom"], [1.1, 0.78, "lock", "in"], [1.2, 0.95, "beaten", "out"], [1.42, 1.7, "beaten", "out"], [1.64, 1.75, "windup"], [2.2, 1.7, "windup"], [2.36, 1.65, "scytheBack"], [2.44, 1.58, "scytheBack"], [2.51, 1.38, "scythe", "in"], [2.58, 1.52, "scythed", "out"], [2.62, 1.55, "scythed"], [2.74, 1.7, "hit", "out"], [3.35, 3.2, "hit", "linear"], [3.5, 3.45, "down"], [3.95, 3.8, "down", "out"], [5.3, 3.8, "down"]],
    hit: 2.62, end: 5.3, clash: [0.24, 1.12],
    grind: [0.28, 1.1], glint: [2.02, 2.18], slash: [2.4, 2.62], ink: true, hush: [1.2, 3.5],
    bugJump: [2.66, 3.5, 2.3], bugTumble: [2.68, 3.46, -2], thuds: [3.5, 3.78], ko: 3.5, unmask: 3.98, panosTurn: [3.6, 4.2, -0.95], refereeX: 2.3,
    disarm: { from: [1.05, 1.9, -0.1], to: [0.85, 0, -0.45], during: [2.64, 3.92], height: 2.6, turns: 5 },
    rate: (time) => {
      if (time > 2.44 && time < 2.55) return 0.2;
      if (time >= 2.55 && time < 2.62) return 0.4;
      if (time >= 2.62 && time < 2.7) return 0.2;
      return 1;
    },
    houseLight: (time) => {
      if (time < 0.24) return 0.26;
      if (time < 1.2) return 0.12;
      if (time < 2.62) return 0.03;
      if (time < 3.5) return 0.16;
      return 1;
    },
    // he is the subject of every shot; the Bug is whatever else happens to be in it
    camera: (time, panosX) => {
      // the bind: in on him, down with him and up again
      if (time < 1.3) {
        const close = ramp01(0.1, 0.8, time);
        const low = ramp01(0.24, 0.62, time) * (1 - ramp01(0.8, 1.1, time));
        return {
          at: [panosX + 0.55 - close * 0.16, 1.42 - low * 0.18, 0],
          yaw: 0.52 - time * 0.2,
          pitch: 0.02 - low * 0.08,
          roll: low * 0.1,
          width: 1.8 - close * 0.55,
          height: 1.15 - close * 0.27,
        };
      }
      // his feet dig in, then his mask behind the blade
      if (time < 1.66) {
        return { cut: 1, at: [panosX + 0.06, 0.32, 0], yaw: 0.55, pitch: 0.05, roll: -0.06, width: 1.15, height: 0.6 };
      }
      if (time < 2.2) {
        const sinceCut = time - 1.66;
        return {
          cut: 2,
          at: [panosX + 0.2, 1.62, 0],
          yaw: 0.62,
          pitch: 0.02,
          roll: 0.06,
          width: 0.95 - sinceCut * 0.4,
          height: 0.86 - sinceCut * 0.36,
        };
      }
      // side on and low, so the blade can be seen going over him
      if (time < 2.72) {
        const close = ramp01(2.2, 2.6, time);
        return {
          cut: 3,
          at: [panosX + 1.3 - close * 0.05, 1.2 - close * 0.15, 0],
          yaw: 0.25 - close * 0.33,
          pitch: -0.02,
          roll: close * 0.05,
          width: 2.9 - close * 0.75,
          height: 1.5 - close * 0.2,
        };
      }
      // round behind him while the Bug comes down in the distance, then to his face as he gets up
      const behind = ramp01(2.72, 3.4, time);
      const rise = EASE.inOut(ramp01(3.58, 4.15, time));
      const portrait = EASE.inOut(ramp01(4.2, 4.95, time));
      return {
        cut: 3,
        at: [panosX + 1.25 - behind * 0.35 - rise * 0.8 + portrait * 0.1, 1.05 + behind * 0.2 + rise * 0.6 - portrait * 0.15, 0],
        yaw: -0.08 - behind * 0.5 + rise * 1.02,
        pitch: -0.02 - rise * 0.1,
        roll: 0.05 * (1 - rise),
        width: 2.15 + behind * 0.2 - portrait * 1.05,
        height: 1.3 + behind * 0.25 + rise * 1.1 - portrait * 1.45,
      };
    },
  },
];

/** While he shows off, the Bug tiptoes in. `panos` is unused: he keeps whatever he was doing until it lands. */
export const STEAL: { bug: Key[]; hit: number; end: number } = {
  bug: [[0, 1.6, "guard"], [0.35, 1.45, "sneak"], [0.65, 1.2, "sneak2"], [0.95, 1.0, "sneak"], [1.25, 0.75, "sneak2"], [1.55, 0.6, "sneak"], [1.95, 0.6, "sneak"], [2.06, 0.5, "lunge", "in"], [2.3, 0.5, "lunge"], [2.5, 0.5, "cheer", "out"], [2.7, 0.5, "cheer2"], [2.9, 0.5, "cheer"], [3.1, 0.5, "cheer2"], [3.3, 0.5, "cheer"], [3.9, 1.6, "guard"]],
  hit: 2.06, end: 3.9,
};
