// Owns the renderer and the frame. Give it a target T and it chases it; everything else follows.
import * as THREE from "three";
import { Arena, Confetti, type Milestones } from "./arena";
import { Crowd } from "./crowd";
import { Fencer, Shatter } from "./fencer";
import { bump, clamp, lerp, ss } from "./math";
import { U } from "./materials";
import { Post } from "./post";
import { Field, Network, Star, Trail } from "./setpieces";
import { disposeTextures, setFonts, tifo } from "./textures";
import { bugAt, camAt, END, HITS, lampAt, moodAt, panosAt, refAt, scoreAt } from "./timeline";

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
  milestones: Milestones;
  fonts: { pixel: string; vt: string };
  reduced: boolean;
  low: boolean;
  onFrame: (f: Frame) => void;
  onHit: (e: HitEvent) => void;
};

const EVENTS: [number, HitEvent][] = [
  [HITS.t1, "panos"], [HITS.b1, "bug"], [29.4, "parry"], [HITS.t2, "panos"], [HITS.b2, "bug"], [HITS.t3, "panos"],
  [HITS.b3, "bug"], [HITS.t4, "panos"], [HITS.b4, "bug"], [90.3, "parry"], [HITS.t5, "win"],
];
const REFZ = -3.1;

export class Bout {
  T = 0;
  target = 0;
  /** 0 to 1: the visitor's own switch back to pixels. */
  retro = false;
  pointer = { x: 0, y: 0 };
  readonly cam = new THREE.PerspectiveCamera(34, 1, 0.1, 120);

  private r: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private post = new Post();
  private arena: Arena;
  private crowd: Crowd;
  private panos = new Fencer("panos", { shadows: true });
  private bug = new Fencer("bug", { shadows: true });
  private ref = new Fencer("referee");
  private ghosts: { f: Fencer; back: number }[] = [];
  private shatter = new Shatter();
  private confetti: Confetti;
  private field = new Field();
  private net: Network;
  private trailP = new Trail("#3cff7a");
  private trailB = new Trail("#ff3b4e");
  private star = new Star("#ffc94a", "#ffffff", 100);
  private starR = new Star("#ff3b4e", "#ffe0e4", 102);
  private raf = 0;
  private last = 0;
  private time = 0;
  private w = 1;
  private h = 1;
  private dpr = 1;
  private maxDpr: number;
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
    this.maxDpr = o.low ? 1.5 : 2;
    this.arena = new Arena(o.milestones);
    this.crowd = new Crowd(o.low ? 0.6 : 1);
    this.net = new Network(this.crowd.heads);
    this.confetti = new Confetti(o.low ? 350 : 800);
    for (const [kind, back] of [["panos", 0.45], ["panos", 0.95], ["bug", 0.45], ["bug", 0.95]] as const) {
      const f = new Fencer(kind, { ghost: 0.62 });
      f.tint(kind === "panos" ? "#3cff7a" : "#ff3b4e", 0.75);
      f.group.visible = false;
      this.ghosts.push({ f, back });
    }
    this.scene.add(
      this.arena.group, this.crowd.group, this.panos.group, this.bug.group, this.ref.group, this.shatter.mesh, this.confetti.mesh,
      this.field.group, this.net.group, this.trailP.mesh, this.trailB.mesh, this.star.group, this.starR.group, ...this.ghosts.map((g) => g.f.group),
    );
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
    this.post.setSize(Math.floor(w * this.dpr), Math.floor(h * this.dpr));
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
    if (this.slow > 45 && this.maxDpr > 0.75) {
      this.maxDpr = Math.max(0.75, Math.min(this.maxDpr, this.dpr) * 0.8);
      this.resize(this.w, this.h);
    }
    this.slow = this.ok = 0;
  }

  wave() {
    this.waveT = 0;
    this.cheer = Math.max(this.cheer, 0.5);
  }

  tick(dt: number) {
    const before = this.T;
    this.time += this.o.reduced ? 0 : dt;
    // a long jump is a cut, not a fast-forward through every touch
    if (Math.abs(this.target - this.T) > 7) {
      this.T = this.target;
      this.fade = 0;
    }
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

  render(speed = 0) {
    const { T, time } = this;
    const s = this.place(T);
    const mood = moodAt(T);

    // ---- people
    const kit = bump(16, 18, 21, 22.4, T);
    this.panos.update(s.p, s.P, s.aimP, time, kit);
    const gone = T >= HITS.t5 + 0.16;
    this.bug.group.visible = !gone;
    if (!gone) this.bug.update(s.b, s.B, s.aimB, time);
    this.shatter.update((T - HITS.t5 - 0.16) * 0.62, new THREE.Vector3(s.B.x + 0.1, 0, 0));
    this.ref.update(refAt(T).pose, { x: 0, y: -0.34, z: REFZ, yaw: -Math.PI / 2 }, null, time);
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
    const tp = Math.max(near(HITS.t1, 0.7, 5), near(HITS.t2, 0.7, 3), near(HITS.t3, 0.7, 13), near(HITS.t4, 0.8, 5), near(HITS.t5, 0.7, 1.4));
    const tb = Math.max(near(HITS.b1, 0.6, 0.8), near(HITS.b2, 0.6, 0.8), near(HITS.t3, 0.7, 13), near(HITS.b3, 0.6, 0.8), near(HITS.b4, 0.6, 0.8), near(29.4, 0.6, 0.6), near(90.3, 0.6, 0.8));
    // during a freeze the trail stays where the cut left it
    const hold = (t: number) => {
      for (const h of [HITS.t1, HITS.t2, HITS.t3, HITS.t4]) if (t > h && t < h + 14) return h;
      return t;
    };
    const step = 0.028;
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

    // ---- set pieces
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
    cu0.uBase.value.setScalar(lerp(0.5, 1, ss(2.6, 6, T)));

    // ---- crowd
    const cu = this.crowd.uniforms;
    const quiet = 1 - bump(83, 84.4, 91.4, 92, T);
    cu.uExcite.value = clamp((0.16 + this.cheer * 0.85) * quiet + 0.55 * bump(4, 7, 9, 11, T) + ss(HITS.t5, HITS.t5 + 0.5, T) * 0.75);
    const wv = this.waveT >= 0 ? this.waveT : -1;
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

    // ---- light
    U.uTime.value = time;
    U.uHouse.value.set(mood.house);
    U.uShade.value.set(mood.shade);
    U.uRimCol.value.set(mood.rim);
    U.uFog.value.set(mood.fog);
    // the key light keeps its angle to the lens, so faces and jackets always model well
    const az = Math.atan2(this.cam.position.z, this.cam.position.x) - 0.75;
    U.uKey.value.set(Math.cos(az) * 0.62, 0.7, Math.sin(az) * 0.62).normalize();
    U.uRimDir.value.set(-Math.cos(az + 0.4), 0.35, -Math.sin(az + 0.4)).normalize();
    U.uSpot.value.set(0, 0, mood.radius, mood.spot);
    this.r.setClearColor(new THREE.Color(mood.fog), 0);
    const lamp = lampAt(T);
    const score = scoreAt(T);
    this.arena.board.draw({ ...score, lamp, line: T >= HITS.t5 ? "VICTORY" : T > 46.9 && T < 60.6 ? "VIDEO REVIEW" : T > HITS.b4 ? "LA BELLE" : "SABRE FINAL" });
    this.arena.update(time, {
      beam: new THREE.Color(mood.beam), power: mood.power, strip: new THREE.Color(mood.strip), lamp,
      sweep: this.o.reduced ? 0 : 0.25 + this.cheer * 0.6 + bump(92, 93, 98, 100, T) * 0.8, focus: bump(83, 84.4, 91.4, 92, T),
    });

    // ---- picture
    const u = this.post.u;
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
    const half = Math.tan((c.f * Math.PI) / 360) * Math.max(1, Math.pow(1.55 / aspect, 0.72)) * (1 + 0.42 * tall * bump(82, 84, 88, 89.4, T));
    this.cam.fov = Math.min(98, (Math.atan(half) * 360) / Math.PI);
    this.cam.aspect = aspect;
    // the title view stands inside the near stand: clip it away
    this.cam.near = Math.max(0.1, T < 7 ? p.z - 9.4 : 0.1);
    this.cam.updateProjectionMatrix();
    const m = this.cam.projectionMatrix;
    m.elements[8] -= c.sx * (1 - tall) * clamp((aspect - 0.9) / 0.6);
    m.elements[9] -= c.sy + tall * 0.3 * ss(2.6, 8, T) + tall * 0.12;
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
    disposeTextures();
    this.r.dispose();
  }
}
export { END };
