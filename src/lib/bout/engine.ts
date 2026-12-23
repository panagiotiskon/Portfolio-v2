// Owns the renderer and the frame. Give it a target T and it chases it; everything else follows.
import * as THREE from "three";
import { Arena, Confetti, type Milestones } from "./arena";
import { Courtside } from "./courtside";
import { Crowd } from "./crowd";
import { Duel, DUEL_X, type DuelState, type Line } from "./duel";
import type { Kit } from "./kit";
import { CAST, Fencer, Shatter, type Acting, type Target } from "./fencer";
import { bump, clamp, lerp, ss } from "./math";
import { depthMaterial, U } from "./materials";
import { POSES } from "./poses";
import { Post } from "./post";
import { Field, Letters, Network, Sparks, Star, Trail, type Sign } from "./setpieces";
import { disposeTextures, setFonts, tifo } from "./textures";
import { bugAt, camAt, END, HITS, lampAt, moodAt, panosAt, refAt, scoreAt, WORDS, type WordId } from "./timeline";

export type HitEvent = "panos" | "bug" | "parry" | "win";
export type Label = "mask" | "sabre" | "glove" | "jacket" | "cord" | "pin";
export type Frame = {
  T: number;
  score: { left: number; right: number };
  lamp: "" | "l" | "r" | "both";
  /** CSS pixels, or null when behind the camera. */
  at: (l: Label) => { x: number; y: number } | null;
  speed: number;
};
type Options = {
  kit: Kit;
  milestones: Milestones;
  fonts: { pixel: string; vt: string };
  reduced: boolean;
  low: boolean;
  onFrame: (f: Frame) => void;
  onHit: (e: HitEvent) => void;
  onDuel: (s: DuelState, event: string) => void;
};

const EVENTS: [number, HitEvent][] = [
  [HITS.t1, "panos"], [HITS.b1, "bug"], [29.4, "parry"], [HITS.t2, "panos"], [HITS.b2, "bug"], [HITS.t3, "panos"],
  [HITS.b3, "bug"], [HITS.t4, "panos"], [HITS.b4, "bug"], [90.3, "parry"], [HITS.t5, "win"],
];
const REFZ = -3.1;
/** The lettering in the hall. */
const SIGNS: Record<WordId, Sign> = {
  title: { lines: ["FENCE", "THE BUG"], at: [0, 4.02, -0.4], h: 0.78, color: "#22d865", top: "#a6ffc4" },
  about: { lines: ["FULL", "STACK"], at: [-0.35, 2.15, 2.5], yaw: Math.PI, h: 0.72, color: "#22d865", top: "#a6ffc4" },
  p0: { lines: ["myField"], at: [1.2, 1.5, -5.2], h: 1.5, color: "#ff7a2e", top: "#ffd0a0", tall: { at: [2.2, 1.4, -5], s: 0.72 } },
  p1: { lines: ["FencingRef"], at: [-0.35, 2.42, -2.4], h: 0.45, color: "#ffb21f", top: "#fff0b8", tall: { at: [-1.15, 2.75, -2.4], s: 0.62 } },
  p2: { lines: ["ConnectIn"], at: [0.4, 5.2, -10.2], h: 1.35, color: "#3cc4d8", top: "#d6fbff" },
  win: { lines: ["5-4"], at: [1.3, 2.45, -3], h: 1.35, color: "#ffb21f", top: "#fff0b8" },
  talk: { lines: ["LET'S", "TALK"], at: [2.6, 4.6, -4.6], h: 1.3, color: "#ff9a1f", top: "#ffe08a", tall: { at: [-1.3, 6.1, -4.6], s: 0.62 } },
};

export class Bout {
  T = 0;
  target = 0;
  /** 0 to 1: the visitor's own switch back to pixels. */
  retro = false;
  pointer = { x: 0, y: 0 };
  readonly cam = new THREE.PerspectiveCamera(34, 1, 0.1, 120);

  private r: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private post: Post;
  private arena: Arena;
  private crowd: Crowd;
  private panos: Fencer;
  private bug: Fencer;
  private ref: Fencer;
  private ghosts: { f: Fencer; back: number }[] = [];
  private shatter = new Shatter();
  private confetti: Confetti;
  private field = new Field();
  private net: Network;
  private trailP = new Trail("#3cff7a");
  private trailB = new Trail("#ff3b4e");
  private courtside = new Courtside();
  private words: { id: WordId; w: Letters }[];
  private sparks = new Sparks();
  /** When blades last met in the duel, on the clock of the hall. */
  private clash = -9;
  private duel: Duel | null = null;
  private star = new Star("#ffc94a", "#ffffff", 100);
  private starR = new Star("#ff3b4e", "#ffe0e4", 102);
  private sun = new THREE.OrthographicCamera(-7.5, 7.5, 3.75, -3.75, 1, 30);
  private sunMap = new THREE.WebGLRenderTarget(2048, 1024, { depthTexture: new THREE.DepthTexture(2048, 1024, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  private sunMat = depthMaterial();
  private raf = 0;
  private last = 0;
  private time = 0;
  private w = 1;
  private h = 1;
  private dpr = 1;
  private maxDpr: number;
  private samples: number;
  private retroK = 0;
  private px = 0;
  private py = 0;
  private shake = 0;
  private impact = 0;
  private fade = 0;
  private cheer = 0;
  private waveT = -1;
  private slow = 0;
  private ok = 0;
  private hidden = false;

  constructor(private canvas: HTMLCanvasElement, private o: Options) {
    setFonts(o.fonts);
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", stencil: false, depth: false });
    this.r.outputColorSpace = THREE.LinearSRGBColorSpace; // colours are authored in display space
    this.r.autoClear = true;
    this.post = new Post(this.r.extensions.has("EXT_color_buffer_float") || this.r.extensions.has("EXT_color_buffer_half_float"));
    this.panos = new Fencer("panos", o.kit, { shadows: true, mirror: true });
    this.bug = new Fencer("bug", o.kit, { shadows: true, mirror: true });
    this.ref = new Fencer("referee", o.kit, { shadows: true });
    this.maxDpr = o.low ? 1.5 : 2;
    this.words = (Object.keys(SIGNS) as WordId[]).map((id, i) => ({ id, w: new Letters(SIGNS[id], 104 + i) }));
    this.samples = o.low ? 0 : (window.devicePixelRatio || 1) > 1.4 ? 2 : 4;
    this.arena = new Arena(o.milestones);
    this.crowd = new Crowd(o.low ? 0.6 : 1);
    this.net = new Network(this.crowd.heads);
    this.confetti = new Confetti(o.low ? 350 : 800);
    for (const [kind, back] of [["panos", 0.45], ["panos", 0.95], ["bug", 0.45], ["bug", 0.95]] as const) {
      const f = new Fencer(kind, o.kit, { ghost: kind === "panos" ? "#3cff7a" : "#ff3b4e" });
      f.group.visible = false;
      this.ghosts.push({ f, back });
    }
    this.scene.add(
      this.arena.group, this.crowd.group, this.courtside.group, this.panos.group, this.bug.group, this.ref.group, this.shatter.mesh, this.confetti.mesh,
      this.field.group, this.net.group, this.trailP.mesh, this.trailB.mesh, this.star.group, this.starR.group, this.sparks.mesh, ...this.words.map((w) => w.w.mesh), ...this.ghosts.map((g) => g.f.group),
    );
    this.arena.podium.traverse((q) => q.layers.enable(CAST));
    this.sun.layers.set(CAST);
    U.uShMap.value = this.sunMap.depthTexture;
    this.crowd.uniforms.uTifoA.value = tifo("kotsovolos");
    this.crowd.uniforms.uTifoB.value = tifo("logicea");
  }

  resize(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.dpr = Math.min(window.devicePixelRatio || 1, this.maxDpr);
    // cap the pixel count, not just the ratio: a 4K window would otherwise shade 8M pixels
    const cap = this.o.low ? 1.3e6 : 3.2e6;
    this.dpr = Math.min(this.dpr, Math.sqrt(cap / (w * h)));
    this.r.setPixelRatio(this.dpr);
    this.r.setSize(w, h, false);
    this.post.setSize(Math.floor(w * this.dpr), Math.floor(h * this.dpr), this.samples);
  }

  start() {
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - this.last) / 1000 || 0.016);
      const raw = now - this.last;
      this.last = now;
      if (this.hidden) return;
      this.tick(dt);
      this.adapt(raw);
    };
    this.last = performance.now();
    this.raf = requestAnimationFrame(loop);
  }
  /** Stop drawing while the arena is off screen. */
  pause(p: boolean) {
    this.hidden = p;
  }

  /** Trade resolution for smoothness when the machine cannot keep up. */
  private adapt(ms: number) {
    if (ms > 250) return;
    if (ms > 24) this.slow++;
    else this.ok++;
    if (this.slow + this.ok < 90) return;
    if (this.slow > 45 && (this.samples || this.maxDpr > 0.75)) {
      if (this.samples) this.samples = 0;
      else this.maxDpr = Math.max(0.75, Math.min(this.maxDpr, this.dpr) * 0.8);
      this.resize(this.w, this.h);
    }
    this.slow = this.ok = 0;
  }

  wave() {
    this.waveT = 0;
    this.cheer = Math.max(this.cheer, 0.5);
  }

  /** Hand the last touch to the visitor. */
  startDuel() {
    this.T = this.target = 88.6;
    this.duel = new Duel((s, event) => {
      if (event === "parry" || event === "touch") {
        if (event === "parry") this.clash = this.time;
        this.shake = event === "parry" ? 0.55 : 0.9;
        this.impact = event === "parry" ? 0.6 : 0.35;
        this.cheer = Math.max(this.cheer, 0.45);
        this.o.onHit(event === "parry" ? "parry" : "bug");
      }
      if (event === "won") {
        this.duel = null;
        this.T = this.target = 90.29;
      }
      this.o.onDuel(s, event);
    });
  }
  stopDuel() {
    this.duel = null;
  }
  parry(line: Line) {
    this.duel?.parry(line);
  }

  tick(dt: number) {
    const before = this.T;
    this.time += this.o.reduced ? 0 : dt;
    // a long jump is a cut, not a fast-forward through every touch
    if (Math.abs(this.target - this.T) > 7) {
      this.T = this.target;
      this.fade = 0;
    }
    this.duel?.step(dt);
    this.fade = Math.min(1, this.fade + dt * 3.2);
    if (this.o.reduced) this.T = this.target;
    else this.T += (this.target - this.T) * (1 - Math.exp(-dt * 9));
    if (Math.abs(this.target - this.T) < 0.0005) this.T = this.target;
    for (const [t, e] of EVENTS)
      if (before < t && this.T >= t && this.T - before < 2) {
        if (!this.o.reduced) {
          this.shake = e === "parry" ? 0.5 : 1;
          this.impact = e === "bug" ? 0.35 : 1;
          this.cheer = e === "bug" ? 0.35 : e === "parry" ? 0.3 : 1;
        }
        this.o.onHit(e);
      }
    this.shake *= Math.exp(-dt * 6);
    this.impact = Math.max(0, this.impact - dt * 8);
    this.cheer *= Math.exp(-dt * 0.55);
    if (this.waveT >= 0) this.waveT += dt;
    if (this.waveT > 7) this.waveT = -1;
    this.retroK = lerp(this.retroK, this.retro ? 1 : 0, 1 - Math.exp(-dt * 5));
    this.px = lerp(this.px, this.pointer.x, 1 - Math.exp(-dt * 3));
    this.py = lerp(this.py, this.pointer.y, 1 - Math.exp(-dt * 3));
    this.render((this.T - before) / Math.max(dt, 1e-3));
  }

  private place(T: number) {
    const p = panosAt(T), b = bugAt(T);
    if (this.duel) {
      const d = this.duel.pose();
      p.pose = d.p; p.x = DUEL_X;
      b.pose = d.b; b.x = d.bx;
    }
    // it stands a little shorter than a person
    b.pose = { ...b.pose, py: b.pose.py - 0.07 * Math.min(1, b.pose.py) };
    const lift = ss(100.2, 100.9, T) * 1.2; // onto the top step
    const P = { x: p.x, y: lift, z: 0, yaw: 0 };
    const front = ss(99, 100.4, T);
    P.yaw = -front * 1.35;
    const B = { x: -b.x, y: 0, z: 0, yaw: Math.PI };
    const aimP = new THREE.Vector3(B.x - b.pose.px, b.pose.py + 0.36, 0.06);
    const aimB = new THREE.Vector3(P.x + p.pose.px, p.pose.py + 0.34, -0.02);
    if (T > 65 && T < 81) aimP.y += 0.5; // the flying lunge comes down on the mask
    return { p: p.pose, b: b.pose, P, B, aimP, aimB };
  }

  /** Whip of a blade: how far the point trails behind the hand. */
  private lag(f: Fencer, at: (t: number) => { p: Parameters<Fencer["tipAt"]>[0]; at: Parameters<Fencer["tipAt"]>[1]; aim: Target }, T: number) {
    const a = new THREE.Vector3(), b = new THREE.Vector3(), x = new THREE.Vector3();
    const q0 = at(T - 0.05), q1 = at(T + 0.02);
    f.tipAt(q0.p, q0.at, q0.aim, a, x);
    f.tipAt(q1.p, q1.at, q1.aim, b, x);
    return b.sub(a).multiplyScalar(-0.16).clampLength(0, 0.2);
  }

  /** The Bug's face and jelly: startled when hit, squashed and wobbling after every jolt. */
  private mood(T: number): Acting {
    let shock = 0, squash = 0;
    for (const h of [HITS.t1, HITS.t2, HITS.t3, HITS.t4, HITS.t5]) {
      const long = h === HITS.t1 ? 7.6 : h === HITS.t3 ? 14.4 : h === HITS.t5 ? 1 : 11;
      shock = Math.max(shock, bump(h - 0.25, h - 0.02, h + long, h + long + 0.8, T));
    }
    for (const h of [8, HITS.t1, HITS.b1, 29.4, HITS.t2, HITS.b2, HITS.t3, HITS.b3, HITS.t4, HITS.b4, 90.3, HITS.t5]) {
      const t = T - h;
      if (t > 0 && t < 2) squash += Math.sin(t * 17) * Math.exp(-t * 3.4) * 0.17;
    }
    return { shock, squash: squash + Math.sin(this.time * 5.2 + 1.3) * 0.012, wings: Math.max(shock * 0.6, bump(82, 84, 90, 91, T) * 0.4) };
  }

  /** 0 to 1 with a bounce: the Bug's return on the second step. */
  private back(T: number) {
    const t = clamp((T - 101.2) / 0.8);
    return t <= 0 ? 0 : 1 + Math.pow(2, -9 * t) * Math.sin((t * 9 - 0.75) * 2.09) * (t < 1 ? 1 : 0);
  }

  render(speed = 0) {
    const { T, time } = this;
    const s = this.place(T);
    const mood = moodAt(T);

    // ---- people
    const explode = bump(16, 18, 21, 22.4, T);
    this.panos.update(s.p, s.P, s.aimP, time, {
      explode, grin: T > 96, lag: this.lag(this.panos, (t) => { const q = this.place(t); return { p: q.p, at: q.P, aim: q.aimP }; }, T),
    });
    const gone = T >= HITS.t5 + 0.16;
    this.bug.group.visible = !gone;
    // it comes back for the ceremony, a size smaller and just as happy
    const back = this.back(T);
    if (back > 0) {
      this.bug.group.visible = true;
      this.bug.group.scale.setScalar(0.62 * back);
      this.bug.update(POSES.cheer, { x: s.P.x - 1.55, y: 0.7, z: 0, yaw: -1.3 }, null, time, { squash: Math.sin(time * 7) * 0.05, wings: 0.8 });
    } else this.bug.group.scale.setScalar(1);
    if (!gone)
      this.bug.update(s.b, s.B, s.aimB, time, {
        ...this.mood(T), lag: this.lag(this.bug, (t) => { const q = this.place(t); return { p: q.b, at: q.B, aim: q.aimB }; }, T),
      });
    this.shatter.update((T - HITS.t5 - 0.16) * 0.62, new THREE.Vector3(s.B.x + 0.1, 0, 0));
    this.ref.update(refAt(T).pose, { x: 0, y: -0.34, z: REFZ, yaw: -Math.PI / 2 }, null, time);
    this.ref.group.visible = Math.hypot(this.cam.position.x, this.cam.position.z - REFZ) > 2.3;
    const study = bump(53, 54.2, 57.2, 58, T);
    for (const g of this.ghosts) {
      g.f.group.visible = study > 0.05;
      if (!g.f.group.visible) continue;
      const q = this.place(HITS.t3 - g.back * 1.5 * study);
      if (g.f.kind === "panos") g.f.update(q.p, { ...q.P, z: 0 }, q.aimP, 0);
      else g.f.update(q.b, q.B, q.aimB, 0);
    }

    // ---- steel
    const near = (h: number, a: number, b: number) => bump(h - a, h - a * 0.4, h + b * 0.5, h + b, T);
    const tp = Math.max(near(HITS.t1, 0.7, 1.6), near(HITS.t2, 0.7, 1.4), near(HITS.t3, 0.7, 2), near(HITS.t4, 0.8, 2), near(HITS.t5, 0.7, 1.4));
    const tb = Math.max(near(HITS.b1, 0.6, 0.8), near(HITS.b2, 0.6, 0.8), near(HITS.t3, 0.7, 2), near(HITS.b3, 0.6, 0.8), near(HITS.b4, 0.6, 0.8), near(29.4, 0.6, 0.6), near(90.3, 0.6, 0.8));
    // during a freeze the trail stays where the cut left it
    const hold = (t: number) => {
      for (const h of [HITS.t1, HITS.t2, HITS.t3, HITS.t4]) if (t > h && t < h + 14) return h;
      return t;
    };
    const step = 0.014;
    this.trailP.update(this.o.reduced ? 0 : tp, (k, tip, base) => {
      const q = this.place(hold(T) - k * step);
      this.panos.tipAt(q.p, q.P, q.aimP, tip, base);
    });
    this.trailB.update(this.o.reduced ? 0 : tb, (k, tip, base) => {
      const q = this.place((T > HITS.t3 && T < HITS.t3 + 14 ? HITS.t3 : T) - k * step);
      this.bug.tipAt(q.b, q.B, q.aimB, tip, base);
    });
    const pop = (h: number, len: number) => (T < h ? 0 : (1 - Math.pow(1 - clamp((T - h) / 0.12), 3)) * (1 - ss(h + len * 0.5, h + len, T)));
    const sp = Math.max(pop(HITS.t1, 1.6), pop(HITS.t2, 1.6), pop(HITS.t3, 1.8), pop(HITS.t4, 1.8), pop(HITS.t5, 0.9) * 1.7, pop(29.4, 0.6) * 0.8, pop(90.3, 0.9));
    const parry = (T > 29.3 && T < 30.2) || (T > 90.2 && T < 91.4);
    this.camera(T);
    this.star.update(sp * 0.42, parry ? this.panos.kit.sabre.clone() : this.panos.tip.clone().lerp(s.aimP, 0.35), this.cam, T * 0.4);
    this.starR.update(Math.max(pop(HITS.b1, 0.9), pop(HITS.b2, 0.9), pop(HITS.t3, 1.8), pop(HITS.b3, 0.9), pop(HITS.b4, 0.9)) * 0.32, this.bug.tip, this.cam, -T * 0.4);

    // sparks where steel meets steel, and where he lands
    if (this.time - this.clash < 1.1) this.sparks.update(this.time - this.clash, this.panos.kit.sabre, "#ff9a2e");
    else {
      const h = [HITS.t1, 29.4, HITS.t2, HITS.t3, HITS.t4, 90.3, HITS.t5].filter((x) => T >= x).pop() ?? 999;
      const age = T - h;
      if (age >= 0 && age < 1.1 && !this.o.reduced) {
        const q = this.place(h), at = new THREE.Vector3(), base = new THREE.Vector3();
        this.panos.tipAt(q.p, q.P, q.aimP, at, base);
        if (h === 29.4 || h === 90.3) at.lerp(base, 0.45);
        this.sparks.update(age, at, h === 29.4 || h === 90.3 ? "#ff9a2e" : "#3cff7a");
      } else this.sparks.update(-1, U.uCam.value, "#fff");
    }

    // ---- set pieces
    for (const { id, w } of this.words) w.update(bump(...WORDS[id], T), time, this.o.reduced, clamp((1.25 - this.w / this.h) / 0.75));
    const cu0 = this.crowd.uniforms;
    this.field.update(bump(47.8, 50.4, 52.4, 53.6, T), ss(49, 52, T), time);
    this.net.update(bump(58, 61, 62.2, 63.2, T), time);
    const podium = T > 99.4;
    this.arena.podium.visible = podium;
    if (podium) {
      this.arena.podium.position.set(s.P.x, lerp(-1.6, 0, ss(99.6, 100.6, T)), 0);
      this.arena.podium.rotation.y = 0;
    }
    this.confetti.update(time, ss(HITS.t5 + 0.3, 95, T));
    this.arena.cube.visible = T > 3 && (T < 70.8 || T > 80);
    this.arena.banners.visible = T > 62;
    this.arena.cube.position.y = 8.4 + 7 * Math.max(bump(31, 32.6, 40.6, 42, T), bump(58, 60, 62.4, 63.6, T), ss(97, 101, T));
    cu0.uBase.value.setScalar(lerp(0.55, 1, ss(2.6, 6, T)));

    // ---- crowd
    const cu = this.crowd.uniforms;
    const quiet = 1 - bump(83, 84.4, 91.4, 92, T);
    cu.uExcite.value = clamp((0.16 + this.cheer * 0.85) * quiet + 0.55 * bump(4, 7, 9, 11, T) + ss(HITS.t5, HITS.t5 + 0.5, T) * 0.75);
    const wv = this.waveT >= 0 ? this.waveT : -1;
    cu.uPhones.value.set(0.35 + 0.65 * bump(82, 85, 91.4, 92, T) + 0.4 * ss(94, 97, T), 0.25 + this.cheer * 2.4 + ss(HITS.t5, HITS.t5 + 0.4, T) * 2);
    this.courtside.update(time, this.o.reduced ? 0 : clamp(this.cheer * 1.3 + bump(99, 101, 104, 106, T) * 0.7), this.cam);
    cu.uWave.value.set(wv * 1.5 - 2.4, wv >= 0 ? ss(0, 0.5, wv) * (1 - ss(5, 6.5, wv)) : 0);
    const work = bump(31, 32.8, 40.4, 41.8, T);
    const party = bump(HITS.t5 + 3.4, 98, 999, 1000, T);
    if (T < 70) {
      cu.uTifoA.value = tifo("kotsovolos");
      cu.uTifoB.value = tifo("logicea");
      cu.uTifo.value.set(ss(35.2, 37.2, T), work, 0);
    } else {
      cu.uTifoA.value = tifo("greece");
      cu.uTifoB.value = tifo("greece");
      cu.uTifo.value.set(0, party, 0);
    }

    // ---- the floor answers every touch
    const rings: [number, number, string][] = [];
    for (const [t, e] of EVENTS) if (T >= t && T - t < 2.4) rings.push([t, e === "parry" ? 0.55 : e === "win" ? 1.6 : 1, e === "parry" ? "#ffc94a" : e === "bug" ? "#ff3b4e" : "#3cff7a"]);
    for (let i = 0; i < 3; i++) {
      const g = rings[rings.length - 1 - i];
      const v = U.uRing.value[i];
      if (!g || this.o.reduced) { v.w = 0; continue; }
      const q = this.place(g[0]);
      v.set(g[2] === "#ff3b4e" ? q.P.x : g[2] === "#ffc94a" ? (q.P.x + q.B.x) / 2 : q.B.x, 0, T - g[0], g[1]);
      U.uRingCol.value[i].set(g[2]);
    }
    const flash = (hs: number[]) => Math.max(...hs.map((h) => bump(h, h + 0.08, h + 0.7, h + 2.2, T)));
    const led = this.arena.ledU;
    led.uSide.value.set(flash([HITS.t1, HITS.t2, HITS.t3, HITS.t4, HITS.t5]), flash([HITS.b1, HITS.b2, HITS.t3, HITS.b3, HITS.b4]));
    const mid2 = (p: { ff: readonly number[]; bf: readonly number[] }) => (p.ff[0] + p.bf[0]) / 2;
    led.uFeet.value.set(s.P.x + mid2(s.p), gone ? 99 : s.B.x - mid2(s.b), T > 99 ? 0 : 1, 0);
    cu.uSweep.value = this.o.reduced ? 0.3 : 0.55 + this.cheer * 0.9;

    // ---- light
    U.uTime.value = time;
    U.uHouse.value.set(mood.house);
    U.uShade.value.set(mood.shade);
    U.uRimCol.value.set(mood.rim);
    U.uFog.value.set(mood.fog);
    // the key hangs over the camera's side of the piste, and moves across only when the camera does
    const side = ss(-1.4, 0.3, this.cam.position.z) * 2 - 1;
    U.uKey.value.set(0.5 * side, 0.74, 0.5 * side + 0.06).normalize();
    U.uRimDir.value.set(-0.45 * side, 0.4, -0.8 * side).normalize();
    U.uCam.value.copy(this.cam.position);
    U.uSpot.value.set(0, 0, mood.radius, mood.spot);
    this.r.setClearColor(new THREE.Color(mood.fog), 0);
    const lamp = lampAt(T);
    const score = scoreAt(T);
    this.arena.board.draw({ ...score, lamp, line: T >= HITS.t5 ? "VICTORY" : T > 46.9 && T < 60.6 ? "VIDEO REVIEW" : T > HITS.b4 ? "LA BELLE" : "SABRE FINAL" });
    this.arena.update(time, {
      beam: new THREE.Color(mood.beam), power: mood.power, strip: new THREE.Color(mood.strip), lamp,
      sweep: this.o.reduced ? 0 : 0.25 + this.cheer * 0.6 + bump(92, 93, 98, 100, T) * 0.8, focus: bump(83, 84.4, 91.4, 92, T),
    });

    // ---- cast shadows
    const mid = podium ? s.P.x : (s.P.x + s.B.x) / 2;
    this.sun.position.copy(U.uKey.value).multiplyScalar(14).add(new THREE.Vector3(mid, 0.7, -0.6));
    this.sun.lookAt(mid, 0.7, -0.6);
    this.sun.updateMatrixWorld();
    U.uShMat.value.multiplyMatrices(this.sun.projectionMatrix, this.sun.matrixWorldInverse);
    this.scene.overrideMaterial = this.sunMat;
    this.r.setRenderTarget(this.sunMap);
    this.r.render(this.scene, this.sun);
    this.scene.overrideMaterial = null;

    // ---- picture
    const u = this.post.u;
    // keep the fencers sharp, let the stands go soft, unless the stands are the subject
    const eye = this.cam.position;
    const reach = Math.max(eye.distanceTo(this.panos.pelvis), gone ? 0 : eye.distanceTo(this.bug.pelvis)) + 1.6;
    u.uFocusZ.value.set(reach, reach * 1.6 + 7);
    u.uDof.value = 1 - Math.max(bump(30.8, 32, 40.8, 41.8, T), bump(58, 59.6, 62.6, 63.6, T), bump(70.4, 71.6, 79, 80.2, T), 1 - ss(3, 7, T), ss(103, 104.6, T) * 0.6);
    const intro = 1 - ss(3.2, 5.6, T);
    const k = Math.max(intro, this.retroK);
    const cell = Math.max(1, Math.round(this.dpr * 1.35));
    const big = Math.max(2, Math.round(Math.min(this.h / 215, this.w / 130) * this.dpr));
    u.uPix.value = k < 0.02 ? 1 : Math.max(1, Math.round(lerp(1, big, k)));
    U.uCell.value = Math.max(cell, u.uPix.value); // one dither step per big pixel
    u.uCell.value = cell;
    u.uRetro.value = ss(0.15, 0.75, k);
    u.uLineW.value = Math.max(1, this.dpr * 1.15);
    u.uTime.value = time;
    u.uImpact.value = this.impact > 0.45 ? 1 : 0;
    const rush = Math.max(...[HITS.t1, HITS.t2, HITS.t3, HITS.t4, HITS.t5].map((h) => bump(h - 0.55, h - 0.1, h + 0.1, h + 0.5, T)));
    u.uSpeed.value = this.o.reduced ? 0 : rush * clamp(Math.abs(speed) * 1.2);
    const f = this.panos.tip.clone().project(this.cam);
    u.uFocus.value.set(clamp(f.x * 0.5 + 0.5, 0.2, 0.8), clamp(f.y * 0.5 + 0.5, 0.2, 0.8));
    u.uFade.value = this.fade;
    u.uVig.value = 0.45 + 0.4 * bump(83, 84.4, 91.4, 92, T);
    this.post.zoom = this.o.reduced ? 0 : clamp(this.impact * 0.9 + rush * clamp(Math.abs(speed)) * 0.35);
    this.post.render(this.r, this.scene, this.cam);

    this.o.onFrame({ T, score, lamp, speed, at: this.label });
  }

  private label = (l: Label) => {
    const v = (l === "pin" ? this.field.pin : this.panos.kit[l]).clone();
    const z = v.clone().applyMatrix4(this.cam.matrixWorldInverse).z;
    if (z > -0.2) return null;
    v.project(this.cam);
    return { x: (v.x * 0.5 + 0.5) * this.w, y: (0.5 - v.y * 0.5) * this.h };
  };

  private camera(T: number) {
    const c = camAt(T);
    if (this.duel) {
      // over his shoulder
      const k = ss(0, 0.9, this.duel.age);
      const to = { p: [-3.62, 1.74, 0.98], l: [0.2, 1.24, -0.16] };
      for (const i of [0, 1, 2]) {
        c.p[i] = lerp(c.p[i], to.p[i], k);
        c.l[i] = lerp(c.l[i], to.l[i], k);
      }
      c.f = lerp(c.f, 40, k);
    }
    const aspect = this.w / this.h;
    const tall = clamp((1.25 - aspect) / 0.75);
    const p = new THREE.Vector3(...c.p);
    const l = new THREE.Vector3(...c.l);
    const free = ss(5, 8, T);
    const d = p.distanceTo(l);
    const side = new THREE.Vector3().subVectors(l, p).cross(new THREE.Vector3(0, 1, 0)).normalize();
    p.addScaledVector(side, this.px * d * 0.05 * free);
    p.y += -this.py * d * 0.035 * free;
    if (!this.o.reduced) {
      const q = this.shake * this.shake * 0.09 * Math.min(1, d / 4);
      p.x += Math.sin(this.time * 71) * q;
      p.y += Math.sin(this.time * 83 + 1) * q;
      p.y += Math.sin(this.time * 0.8) * 0.012 * free;
    }
    p.y = Math.max(p.y, 0.14);
    this.cam.position.copy(p);
    this.cam.up.set(Math.sin(c.r), Math.cos(c.r), 0);
    this.cam.lookAt(l);
    const half = Math.tan((c.f * Math.PI) / 360) * Math.max(1, Math.pow(1.55 / aspect, 0.72)) * (1 + 0.58 * tall * (this.duel ? 0 : bump(82, 84, 88, 89.4, T)));
    this.cam.fov = Math.min(98, (Math.atan(half) * 360) / Math.PI);
    this.cam.aspect = aspect;
    // the title view stands inside the near stand: clip it away
    this.cam.near = Math.max(0.1, T < 7 ? p.z - 9.4 : 0.1);
    this.cam.updateProjectionMatrix();
    const m = this.cam.projectionMatrix;
    m.elements[8] -= c.sx * (1 - tall) * clamp((aspect - 0.9) / 0.6);
    m.elements[9] -= c.sy + tall * 0.3 * ss(13.4, 16, T) + tall * 0.08;
    this.cam.projectionMatrixInverse.copy(m).invert();
    this.cam.updateMatrixWorld();
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.arena.dispose();
    this.crowd.dispose();
    [this.panos, this.bug, this.ref, ...this.ghosts.map((g) => g.f)].forEach((f) => f.dispose());
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
    this.post.dispose();
    this.sunMap.dispose();
    this.sunMat.dispose();
    disposeTextures();
    this.r.dispose();
  }
}
export { END };
