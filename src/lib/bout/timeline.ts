// The script. Everything on the piste is a pure function of one number, T: seconds of authored bout.
// Scrolling moves T; the "next" button plays it at real speed.
import { bump, clamp, EASE, lerp, ss, type Ease, type V3 } from "./math";
import { mixPose, POSES, type Pose, type PoseName } from "./poses";

/** Where each touch lands. */
export const HITS = { t1: 15, b1: 25.6, t2: 30.4, b2: 42.4, t3: 47, b3: 64.6, t4: 69, b4: 81.6, t5: 92 } as const;
export const END = 106;

export type StopId = "title" | "about" | "experience" | "projects" | "trophies" | "belle" | "contact";
/** Resting points for the menu and the next button. */
export const STOPS: { id: StopId; label: string; at: number }[] = [
  { id: "title", label: "Start", at: 0 },
  { id: "about", label: "About", at: 18.4 },
  { id: "experience", label: "Experience", at: 33 },
  { id: "projects", label: "Projects", at: 51.7 },
  { id: "trophies", label: "Trophies", at: 73 },
  { id: "belle", label: "La belle", at: 86 },
  { id: "contact", label: "Contact", at: END },
];
/** Where the "next" button rests, and what it says on the way there. */
export const BEATS: [number, string][] = [
  [0, ""], [8.2, "Enter the arena"], [18.4, "First touch"], [33, "Second touch"], [38.2, "Previous job"], [51.7, "Third touch"], [55, "Next project"],
  [60, "Next project"], [73, "Fourth touch"], [78, "More trophies"], [86, "Fifth touch"], [END, "To the podium"],
];

export type CardId = "kit" | "kotsovolos" | "logicea" | "p0" | "p1" | "p2" | "trophies" | "belle" | "contact";
/** When each caption is on screen. */
export const WINDOWS: Record<CardId, [number, number]> = {
  kit: [16.4, 21.6],
  kotsovolos: [31.6, 35.4],
  logicea: [36.4, 40.4],
  p0: [48.4, 52.7],
  p1: [53.4, 57.4],
  p2: [58.4, 62.6],
  trophies: [70.4, 79.2],
  belle: [84.4, 87.6],
  contact: [103.8, 999],
};

/** Words that stand in the hall: [in from, in until, out from, out until]. */
export type WordId = "title" | "about" | "p0" | "p1" | "p2" | "win" | "talk";
export const WORDS: Record<WordId, [number, number, number, number]> = {
  title: [-9, -8, 3.6, 6.4],
  about: [16.2, 18.2, 21.4, 23.2],
  p0: [47.6, 50, 52.5, 53.8],
  p1: [53, 55, 57.2, 58.6],
  p2: [58, 60, 62.2, 63.6],
  win: [92.5, 94.6, 96.4, 98],
  talk: [101.8, 104.6, 999, 1000],
};

type Key = { t: number; x: number; p: PoseName; e?: Ease; /** footwork steps taken on the way here */ s?: number; tw?: Partial<Pose> };
const k = (t: number, x: number, p: PoseName, e: Ease = "io", s = 0, tw?: Partial<Pose>): Key => ({ t, x, p, e, s, tw });

/** The coil before an attack, and the overshoot after it. */
const LOAD: Partial<Pose> = { py: 0.62, px: -0.1, lean: 0.24 };
const DEEP: Partial<Pose> = { px: 0.68, py: 0.46, lean: 0.4 };

// Panagiotis fences from the left. x is where he stands on the piste, in metres.
const PANOS: Key[] = [
  k(0, -1.55, "eg"), k(3, -1.55, "eg"), k(4.4, -2.2, "stand", "io", 2),
  k(5.6, -2.2, "salute"), k(6.6, -2.2, "salute"), k(7.2, -2.2, "saluteOut", "out"), k(8.4, -2, "eg"), k(10.4, -2, "eg"),
  // 1: two advances and a lunge to the flank
  k(11.6, -1.72, "crouch", "io", 1), k(12.6, -1.4, "prep", "io", 1), k(13.6, -1.02, "prep", "io", 1), k(14.42, -1.08, "crouch", "io", 0, LOAD), k(14.72, -0.94, "reach", "in"), k(HITS.t1, -0.78, "lunge", "out"),
  k(15.22, -0.75, "lunge", "out", 0, DEEP), k(16, -0.75, "lunge"), k(21.8, -0.74, "lunge", "lin"),
  k(23.4, -1.7, "eg", "io", 2), k(24.6, -1.9, "crouch", "io", 1), k(25.2, -2.0, "parry4", "out", 1), k(HITS.b1, -2.1, "hit", "out"), k(26.6, -2, "eg"),
  // 2: draws the attack, parries quinte, ripostes
  k(28.2, -1.6, "crouch", "io", 1), k(29.1, -1.66, "crouch", "io", 1), k(29.4, -1.72, "parry5", "snap"), k(29.95, -1.74, "parry5", "io", 0, { py: 0.66 }), k(HITS.t2, -1.52, "riposte", "in"), k(30.62, -1.5, "riposte", "out", 0, { px: 0.2, py: 0.66, lean: 0.3 }),
  k(41, -1.5, "riposte", "lin"), k(41.6, -1.9, "crouch", "io", 1), k(42.1, -2.05, "parry5", "out", 1), k(HITS.b2, -2.15, "hit", "out"), k(43.6, -2, "eg"),
  // 3: both attack, both lamps, the referee goes to video
  k(45, -1.6, "prep", "io", 1), k(46.5, -1.5, "crouch", "io", 0, LOAD), k(46.74, -1.42, "reach", "in"), k(HITS.t3, -1.32, "lunge", "out", 0, { px: 0.5, py: 0.56 }),
  k(62.8, -1.3, "lunge", "lin", 0, { px: 0.5, py: 0.56 }), k(63.8, -1.8, "eg", "io", 1), k(64.3, -1.95, "parry4", "out", 1), k(HITS.b3, -2.1, "hit", "out"), k(65.6, -2.2, "eg"),
  // 4: the flying lunge
  k(66.8, -1.9, "crouch", "io", 1), k(67.7, -1.5, "crouch", "io", 1), k(68.36, -1.52, "crouch", "io", 0, { py: 0.5, lean: 0.42, hand: [0.1, 0.1, 0.3], off: [-0.5, 0.3, -0.3] }), k(HITS.t4, -1.0, "flunge", "out"),
  k(79.6, -0.9, "flunge", "lin"), k(80.4, -1.1, "land", "in"), k(81.2, -1.9, "parry5", "out", 1), k(HITS.b4, -2.1, "hit", "out"), k(83, -2, "eg", "io", 1),
  // 5: la belle
  k(88, -1.9, "crouch"), k(89.4, -1.86, "crouch", "io", 1), k(90.3, -1.8, "parry5", "out"), k(91, -1.8, "parry5"), k(91.46, -1.86, "crouch", "io", 0, LOAD), k(91.72, -1.72, "reach", "in"),
  k(HITS.t5, -1.6, "lunge", "out"), k(92.3, -1.56, "lunge", "out", 0, DEEP), k(94.6, -1.56, "lunge", "lin"),
  k(96.2, -1.2, "roar", "out", 1), k(98.4, -1.2, "roar"), k(99.6, -1.1, "unmask"), k(100.2, -1.1, "unmask"),
  k(101.4, -1.1, "win"), k(200, -1.1, "win"),
];
// The Bug comes from the right. x counts away from the centre, mirrored.
const BUG: Key[] = [
  k(0, -1.55, "eg"), k(3, -1.55, "eg"), k(4.4, -2.2, "stand", "io", 2), k(6.2, -2.2, "salute"), k(6.8, -2.2, "salute"), k(7.4, -2.2, "saluteOut", "out"), k(8.4, -2, "eg"), k(10.4, -2, "eg"),
  k(12, -1.8, "crouch", "io", 1), k(13.8, -2.0, "crouch", "io", 1), k(14.6, -2.12, "parry5", "out"), k(HITS.t1, -2.2, "hit", "out"), k(15.5, -2.42, "reel", "out"), k(21.8, -2.46, "reel", "lin"),
  k(23.4, -1.5, "eg", "io", 2), k(24.8, -1.1, "windHead", "io", 1), k(25.28, -1.06, "windHead"), k(HITS.b1, -0.74, "lunge", "out"), k(26.3, -1.0, "cheer", "out"), k(26.7, -1.02, "cheer"), k(27.3, -1.4, "eg", "io", 1),
  k(28.3, -1.3, "windHead", "io", 1), k(29.04, -1.26, "windHead"), k(29.4, -0.62, "chop", "out"), k(29.9, -0.64, "chop"), k(HITS.t2, -0.94, "hit", "in"), k(30.9, -1.2, "reel", "out"), k(41, -1.22, "reel", "lin"),
  k(41.8, -1.3, "reach", "io", 1), k(HITS.b2, -0.8, "lunge", "out"), k(43.1, -1.0, "cheer", "out"), k(43.6, -1.02, "cheer"), k(44.2, -1.6, "eg", "io", 1),
  k(45, -1.5, "prep", "io", 1), k(46.5, -1.5, "crouch", "io", 0, LOAD), k(46.74, -1.42, "reach", "in"), k(HITS.t3, -1.32, "lunge", "out", 0, { px: 0.5, py: 0.58 }), k(62.8, -1.3, "lunge", "lin", 0, { px: 0.5, py: 0.58 }),
  k(63.6, -1.4, "reach", "io", 1), k(HITS.b3, -0.76, "lunge", "out"), k(65.3, -1.0, "cheer", "out"), k(65.7, -1.02, "cheer"), k(66.3, -1.4, "eg", "io", 1),
  k(67, -1.5, "crouch", "io", 1), k(68.4, -1.9, "parry5", "out", 1), k(HITS.t4, -1.95, "hit", "out", 0, { py: 0.62 }), k(79.6, -1.98, "hit", "lin", 0, { py: 0.62 }),
  k(80.4, -1.9, "prep", "io", 1), k(81, -1.2, "reach", "io", 1), k(HITS.b4, -0.76, "lunge", "out"), k(82.3, -1.0, "cheer", "out"), k(82.8, -1.02, "cheer"), k(83.8, -2, "eg", "io", 2),
  k(88, -1.9, "prep", "io"), k(89.3, -1.4, "windHead", "io", 1), k(89.92, -1.36, "windHead"), k(90.3, -0.7, "chop", "out"), k(91, -0.72, "chop"), k(HITS.t5, -1.3, "hit", "out"), k(200, -1.3, "hit"),
];
const REF: Key[] = [
  k(0, 0, "refIdle"), k(8.4, 0, "refIdle"), k(HITS.t1 + 0.6, 0, "refIdle"), k(HITS.t1 + 1.4, 0, "refLeft", "out"), k(21, 0, "refLeft"), k(22, 0, "refIdle"),
  k(HITS.b1 + 0.2, 0, "refIdle"), k(HITS.b1 + 0.7, 0, "refRight", "out"), k(27.4, 0, "refIdle"),
  k(HITS.t2 + 0.6, 0, "refIdle"), k(HITS.t2 + 1.4, 0, "refLeft", "out"), k(40, 0, "refLeft"), k(41, 0, "refIdle"), k(42.6, 0, "refIdle"), k(43, 0, "refRight", "out"), k(44, 0, "refIdle"),
  k(HITS.t3 + 0.3, 0, "refIdle"), k(HITS.t3 + 1, 0, "refVideo", "out"), k(60, 0, "refVideo"), k(61, 0, "refLeft", "out"), k(62.6, 0, "refLeft"), k(63.4, 0, "refIdle"),
  k(64.8, 0, "refIdle"), k(65.2, 0, "refRight", "out"), k(66.4, 0, "refIdle"), k(HITS.t4 + 1, 0, "refIdle"), k(HITS.t4 + 1.6, 0, "refLeft", "out"), k(79, 0, "refLeft"), k(80, 0, "refIdle"),
  k(HITS.t5 + 0.6, 0, "refIdle"), k(HITS.t5 + 1.2, 0, "refLeft", "out"), k(99, 0, "refLeft"), k(100, 0, "refIdle"),
];

const resolved = new WeakMap<Key, Pose>();
const poseOf = (key: Key): Pose => {
  if (!key.tw) return POSES[key.p];
  let p = resolved.get(key);
  if (!p) resolved.set(key, (p = { ...POSES[key.p], ...key.tw }));
  return p;
};

/** Footwork: the leading foot goes first, the other catches up. */
function act(track: Key[], T: number): { x: number; pose: Pose } {
  let i = 0;
  while (i < track.length - 1 && track[i + 1].t <= T) i++;
  const a = track[i];
  const b = track[Math.min(i + 1, track.length - 1)];
  if (a === b) return { x: a.x, pose: poseOf(a) };
  const u = clamp((T - a.t) / (b.t - a.t));
  const f = EASE[b.e ?? "io"](u);
  const pose = mixPose(poseOf(a), poseOf(b), f);
  const x = lerp(a.x, b.x, f);
  if (!b.s) return { x, pose };
  const n = b.s;
  const s = clamp(u * n, 0, n - 1e-6);
  const c = Math.floor(s), q = s - c;
  const lead = (c + ss(0, 0.55, q)) / n;
  const trail = (c + ss(0.45, 1, q)) / n;
  const D = b.x - a.x;
  const fwd = D >= 0;
  const ff = (fwd ? lead : trail) * D + a.x - x;
  const bf = (fwd ? trail : lead) * D + a.x - x;
  const up = (p: number, q0: number, q1: number) => Math.sin(Math.PI * clamp((p - q0) / (q1 - q0))) * 0.09;
  const lf = fwd ? up(q, 0, 0.55) : up(q, 0.45, 1);
  const lb = fwd ? up(q, 0.45, 1) : up(q, 0, 0.55);
  return {
    x,
    pose: { ...pose, ff: [pose.ff[0] + ff, pose.ff[1] + lf, pose.ff[2]], bf: [pose.bf[0] + bf, pose.bf[1] + lb * 0.7, pose.bf[2]], fp: pose.fp + lf * 4 },
  };
}
export const panosAt = (T: number) => act(PANOS, T);
export const bugAt = (T: number) => act(BUG, T);
export const refAt = (T: number) => act(REF, T);

export function scoreAt(T: number) {
  const left = [HITS.t1, HITS.t2, 60.6, HITS.t4, HITS.t5].filter((t) => T >= t).length;
  const right = [HITS.b1, HITS.b2, HITS.b3, HITS.b4].filter((t) => T >= t).length;
  return { left, right };
}
export function lampAt(T: number): "" | "l" | "r" | "both" {
  const on = (t: number, d: number) => T >= t && T < t + d;
  if (on(HITS.t3, 13.6)) return "both";
  if (on(HITS.t1, 6.4) || on(HITS.t2, 10) || on(60.6, 2) || on(HITS.t4, 10) || on(HITS.t5, 99)) return "l";
  if (on(HITS.b1, 1.4) || on(HITS.b2, 1.4) || on(HITS.b3, 1.4) || on(HITS.b4, 1.4)) return "r";
  return "";
}

/** Playback speed for the "next" button: the blade lands in slow motion. */
export const tempo = (T: number) => {
  let v = 1;
  for (const h of [HITS.t1, HITS.t2, HITS.t3, HITS.t5]) v = Math.min(v, 1 - 0.72 * bump(h - 0.26, h - 0.08, h + 0.3, h + 0.9, T));
  v = Math.min(v, 1 - 0.74 * bump(HITS.t4 - 0.5, HITS.t4 - 0.3, HITS.t4 + 0.2, HITS.t4 + 0.8, T));
  return Math.min(v, 1 - 0.5 * bump(29.3, 29.42, 29.6, 29.8, T), 1 - 0.5 * bump(90.2, 90.32, 90.7, 91, T));
};

// ------------------------------------------------------------------ camera
export type Cam = { p: V3; l: V3; f: number; r: number; /** push the subject off centre, in half-frames */ sx: number; sy: number };
type CamKey = Partial<Omit<Cam, "p" | "l">> & { t: number; p: V3; l: V3; cut?: boolean; e?: Ease };
const c = (t: number, p: V3, l: V3, f = 34, o: Partial<CamKey> = {}): CamKey => ({ t, p, l, f, ...o });

const CUT = { cut: true };
const CAMS: CamKey[] = [
  // flat side view: the original pixel game
  c(0, [0, 1.75, 21], [0, 2.55, 0], 17), c(2.6, [0, 1.75, 21], [0, 2.55, 0], 17),
  // it turns out to be a place
  c(6.2, [-9.5, 4.6, 9.4], [0.4, 1.9, -1], 46, { r: 0.02 }), c(8.4, [-5.4, 1.5, 5.4], [0.3, 1.75, -0.6], 46), c(10.6, [-4.6, 1.3, 3.6], [0.8, 1.25, 0], 40),
  c(13.4, [-3.6, 0.9, 3.1], [0.6, 1.1, 0], 40), c(HITS.t1, [-1.3, 0.75, 2.9], [0.85, 1.12, 0], 42),
  // About: round to the front of him while the kit lifts off
  c(18.2, [1.0, 1.5, -3.5], [0.1, 1.42, 0], 40, { sx: 0.36 }), c(21.6, [1.6, 1.62, -3.3], [0.1, 1.42, 0], 40, { sx: 0.36 }),
  c(23.8, [0.6, 1.8, 6.4], [-0.1, 1.1, 0], 38), c(HITS.b1, [1.4, 1.0, 4.2], [-0.9, 1.1, 0], 38), c(26.8, [1.0, 1.2, 4.8], [-0.4, 1.1, 0], 38),
  c(29.3, [0.7, 0.7, 2.7], [-0.3, 1.25, 0], 42),
  // the clash close up, then the answer from behind the Bug
  c(29.36, [0.25, 1.3, 1.9], [-0.55, 1.42, 0], 40, CUT), c(29.98, [0.05, 1.34, 1.75], [-0.55, 1.44, 0], 40),
  c(30, [1.9, 0.6, 3.4], [-0.35, 1.2, 0], 42, CUT), c(31.2, [2.2, 0.5, 3.3], [-0.15, 1.2, 0], 42),
  // Experience: low and wide, the far stand is the screen
  c(33, [-0.5, 0.35, 5.6], [0, 4.3, -9], 54, { sx: 0.3 }), c(40.4, [0.7, 0.45, 5.4], [0.2, 4.3, -9], 54, { sx: 0.3 }),
  c(41.8, [1.6, 1.0, 4.4], [-0.6, 1.1, 0], 40), c(HITS.b2, [1.8, 1.0, 3.6], [-0.9, 1.1, 0], 40), c(44, [0, 1.6, 6], [0, 1.1, 0], 38),
  c(46, [0, 1.1, 4.2], [0, 1.1, 0], 38), c(HITS.t3, [0, 1.15, 3.5], [0, 1.2, 0], 38),
  // Projects: one stop each
  c(50, [-7.2, 6.4, 10.4], [0.6, 0.3, 0.2], 40, { sx: 0.34 }), c(52.4, [-5.4, 6.6, 11.2], [0.6, 0.3, 0.2], 40, { sx: 0.34 }),
  c(55, [1.9, 1.5, 4.1], [-0.2, 1.25, 0], 38, { sx: -0.36 }), c(57.4, [2.7, 1.6, 3.6], [-0.2, 1.25, 0], 38, { sx: -0.36 }),
  c(60, [2.4, 0.9, 5.4], [0.2, 5, -12], 50, { sx: 0.3 }), c(62.4, [1.2, 1, 4.8], [0.2, 5, -12], 50, { sx: 0.3 }),
  c(64, [0.8, 1.2, 4.6], [-0.6, 1.1, 0], 38), c(HITS.b3, [1.2, 1, 4], [-0.8, 1.1, 0], 38), c(66.6, [-3.6, 0.6, 3.4], [-0.4, 1.2, 0], 42),
  c(68.3, [-3.3, 0.5, 2.9], [-0.4, 1.2, 0], 42),
  // from the floor, as he leaves it
  c(68.32, [1.3, 0.24, 3.1], [0.05, 1.45, 0], 52, { ...CUT, r: -0.07 }), c(70.4, [0.8, 0.22, 3.4], [0.25, 1.5, 0], 52, { r: -0.04 }),
  // Trophies: up past the frozen leap and along the banners
  c(72.6, [-7.6, 11.6, -1.2], [-6.2, 13.6, -8.6], 46, { sy: 0.1 }), c(78.4, [7.0, 12.0, -1.2], [6.2, 13.6, -8.6], 46, { sy: 0.1 }),
  c(80.6, [2.6, 2.6, 6], [-0.4, 1.2, 0], 40), c(HITS.b4, [1.4, 1, 4.2], [-0.8, 1.1, 0], 38),
  // La belle: close, quiet
  c(84.4, [0, 1.25, 5.2], [0, 1.2, 0], 34), c(87.8, [0, 1.2, 4.5], [0, 1.2, 0], 34), c(89.6, [-3.4, 1.55, 1.5], [0.2, 1.3, 0], 38), c(90.2, [-3.2, 1.5, 1.6], [0.1, 1.32, 0], 38),
  c(90.26, [0.1, 1.25, 2.0], [-0.6, 1.45, 0], 40, CUT), c(90.98, [-0.05, 1.28, 1.85], [-0.62, 1.42, 0], 40),
  c(91.02, [-1.3, 0.55, 3.9], [-0.15, 1.15, 0], 44, CUT), c(92.5, [-0.9, 0.45, 3.1], [0.3, 1.22, 0], 44), c(94.4, [-3.2, 1.2, 4.6], [1.0, 1.4, 0], 46),
  c(96.4, [1.7, 0.7, 1.9], [-1.1, 1.35, 0], 40), c(98.6, [2.3, 0.8, 0.6], [-1.1, 1.4, 0], 40), c(100.2, [0.6, 1.9, 1.7], [-1.1, 2.1, 0], 38),
  c(101.5, [-0.62, 2.95, 1.5], [-1.06, 2.86, 0], 34), c(102.4, [-0.72, 2.9, 1.42], [-1.06, 2.86, 0], 34), c(104.6, [0.5, 1.5, 6.2], [-1.1, 2.7, -2], 46, { sx: -0.34 }), c(END, [0.2, 1.6, 6.5], [-1.1, 2.7, -2], 46, { sx: -0.34 }),
];
export function camAt(T: number): Cam {
  let i = 0;
  while (i < CAMS.length - 1 && CAMS[i + 1].t <= T) i++;
  const a = CAMS[i], b = CAMS[Math.min(i + 1, CAMS.length - 1)];
  const u = a === b ? 0 : clamp((T - a.t) / (b.t - a.t));
  // monotone cubic through the keys, so the camera does not stop at every one
  const g = (get: (q: CamKey) => number) => {
    const v = (j: number) => get(CAMS[clamp(j, 0, CAMS.length - 1)]);
    const t = (j: number) => CAMS[clamp(j, 0, CAMS.length - 1)].t;
    if (b.cut) return v(i);
    const h = Math.max(b.t - a.t, 1e-3);
    const d = (v(i + 1) - v(i)) / h;
    const d0 = a.cut ? d : i > 0 ? (v(i) - v(i - 1)) / Math.max(1e-3, t(i) - t(i - 1)) : 0;
    const d1 = CAMS[i + 2]?.cut ? d : i + 2 < CAMS.length ? (v(i + 2) - v(i + 1)) / Math.max(1e-3, t(i + 2) - t(i + 1)) : 0;
    const m = (p: number, q: number) => (p * q <= 0 ? 0 : (2 * p * q) / (p + q));
    const m0 = m(d0, d), m1 = m(d, d1);
    const u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * v(i) + (u3 - 2 * u2 + u) * h * m0 + (-2 * u3 + 3 * u2) * v(i + 1) + (u3 - u2) * h * m1;
  };
  return {
    p: [g((q) => q.p[0]), g((q) => q.p[1]), g((q) => q.p[2])],
    l: [g((q) => q.l[0]), g((q) => q.l[1]), g((q) => q.l[2])],
    f: g((q) => q.f ?? 34), r: g((q) => q.r ?? 0), sx: g((q) => q.sx ?? 0), sy: g((q) => q.sy ?? 0),
  };
}

// ------------------------------------------------------------------ mood
export type Mood = { house: string; shade: string; rim: string; beam: string; strip: string; fog: string; power: number; spot: number; radius: number };
const M = (house: string, shade: string, rim: string, beam: string, strip: string, fog: string, power = 0.5, spot = 1, radius = 11): Mood => ({ house, shade, rim, beam, strip, fog, power, spot, radius });
const MOODS: [number, Mood][] = [
  [0, M("#5a52ac", "#7a72c4", "#3cff7a", "#6f66d8", "#3cff7a", "#0f0c26", 0.3)],
  [8, M("#5a52ac", "#7a72c4", "#3cff7a", "#8f86ff", "#3cff7a", "#151133", 0.5)],
  [16, M("#2f3f86", "#6a78c8", "#3cff7a", "#4bd88a", "#3cff7a", "#0d1a33", 0.45)],
  [23, M("#5a52ac", "#7a72c4", "#3cff7a", "#8f86ff", "#3cff7a", "#151133", 0.5)],
  [31.6, M("#6a2a4c", "#a0608c", "#ff6b7f", "#ff5d74", "#ff3b4e", "#2a0d20", 0.35)],
  [35.6, M("#6a2a4c", "#a0608c", "#ff6b7f", "#ff5d74", "#ff3b4e", "#2a0d20", 0.35)],
  [36.8, M("#5136a8", "#8a6cd8", "#b39bff", "#9b78ff", "#b39bff", "#1c1040", 0.4)],
  [40.6, M("#5136a8", "#8a6cd8", "#b39bff", "#9b78ff", "#b39bff", "#1c1040", 0.4)],
  [42, M("#5a52ac", "#7a72c4", "#3cff7a", "#8f86ff", "#3cff7a", "#151133", 0.5)],
  [48.4, M("#5b3350", "#9a7090", "#ff9a4d", "#ff9a4d", "#ff9a4d", "#24101f", 0.22, 1, 15)],
  [52.6, M("#5b3350", "#9a7090", "#ff9a4d", "#ff9a4d", "#ff9a4d", "#24101f", 0.22, 1, 15)],
  [54, M("#4a3a5c", "#8a7a9c", "#ffc94a", "#ffd98a", "#ffc94a", "#1a1328", 0.3)],
  [57.6, M("#4a3a5c", "#8a7a9c", "#ffc94a", "#ffd98a", "#ffc94a", "#1a1328", 0.3)],
  [59, M("#1f5068", "#5f9ab0", "#6fd3e0", "#6fd3e0", "#6fd3e0", "#0a1e2c", 0.3)],
  [62.6, M("#1f5068", "#5f9ab0", "#6fd3e0", "#6fd3e0", "#6fd3e0", "#0a1e2c", 0.3)],
  [64, M("#5a52ac", "#7a72c4", "#3cff7a", "#8f86ff", "#3cff7a", "#151133", 0.5)],
  [71, M("#5b4a86", "#9a86b8", "#ffc94a", "#ffd98a", "#ffc94a", "#1d1636", 0.5, 1, 20)],
  [79, M("#5b4a86", "#9a86b8", "#ffc94a", "#ffd98a", "#ffc94a", "#1d1636", 0.5, 1, 20)],
  [82.4, M("#3a3478", "#7a72c4", "#ff3b4e", "#ff5d74", "#ff3b4e", "#120e2c", 0.4)],
  [84.4, M("#141130", "#5d58a0", "#c8ffd9", "#dfe3ff", "#ece8f5", "#060512", 0.3, 1, 6)],
  [91.4, M("#141130", "#5d58a0", "#c8ffd9", "#dfe3ff", "#ece8f5", "#060512", 0.3, 1, 6)],
  [HITS.t5 + 0.2, M("#7a74d8", "#8a86d8", "#3cff7a", "#3cff7a", "#3cff7a", "#1a1a44", 0.8, 1, 16)],
  [97, M("#5f6ad8", "#8a92e0", "#ffc94a", "#9fb4ff", "#ffc94a", "#141a44", 0.6, 1, 14)],
];
const hexMix = (a: string, b: string, t: number) => {
  const n = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return "#" + [0, 1, 2].map((i) => Math.round(lerp(n(a, i), n(b, i), t)).toString(16).padStart(2, "0")).join("");
};
export function moodAt(T: number): Mood {
  let i = 0;
  while (i < MOODS.length - 1 && MOODS[i + 1][0] <= T) i++;
  const [ta, a] = MOODS[i], [tb, b] = MOODS[Math.min(i + 1, MOODS.length - 1)];
  const t = a === b ? 0 : ss(ta, tb, T);
  const h = (key: "house" | "shade" | "rim" | "beam" | "strip" | "fog") => hexMix(a[key], b[key], t);
  return { house: h("house"), shade: h("shade"), rim: h("rim"), beam: h("beam"), strip: h("strip"), fog: h("fog"), power: lerp(a.power, b.power, t), spot: lerp(a.spot, b.spot, t), radius: lerp(a.radius, b.radius, t) };
}
