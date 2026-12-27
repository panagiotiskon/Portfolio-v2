// The console. Owns the renderer, the loop, the camera and the state of the bout.
// React tells it which stage to show; it reports back what the menus need to know.
import * as THREE from "three";
import { GAME, TIMELINE, type StopId } from "../en-garde/content";
import { BOARD_X, BOARD_Z, buildHall, JOB_BOARDS, PISTE_Y, PODIUM, SCREEN_AT, TABLE, TROPHIES, wordmark, type Hall, type Tone } from "./hall";
import { arc, ramp01, sample, STEAL, TOUCHES, type Move, type Shot } from "./moves";
import { mat, Screen, U, type Mat } from "./ps1";
import { makeBug, makePanos, makeRef, POSES, Rig, type Pose, type PoseName } from "./rig";
import { BigScreen, type Show } from "./screen";
import { Sfx } from "./sfx";
import { flare, loadLettering, rnd, toTexture } from "./tex";

export const STOPS: StopId[] = ["title", "arena", "about", "experience", "projects", "trophies", "contact"];
/** Where the menu window sits on a wide screen. */
export const SIDE: Partial<Record<StopId, "l" | "r">> = { about: "l", experience: "r", projects: "r", trophies: "r", contact: "l" };
export type View = {
  stop: StopId;
  /** The camera has arrived: menus may open. */
  open: boolean;
  score: readonly [number, number];
  lamp: 0 | 1 | null;
  steal: string;
  shout: string;
  /** Console generation during the boot. */
  gen: 0 | 1 | 2;
};
export type Hit = { stop?: StopId; job?: number; row?: number; act?: string; tip: string };
type Hot = { o: THREE.Mesh; hit: Hit; mats: Mat[]; when?: (s: StopId) => boolean };
/** A touch being played, forwards or (scrolling back) in reverse. `to` is the stage it leads to. */
type Act = { m: Move; dir: 1 | -1; t: number; from: [Pose, Pose]; x: [number, number]; done: Set<string>; to: number; cut?: number };

/** Vertical field of view, wide and tall pictures. */
const FOV = [45, 60];
/** Shots, sparks and pins are written for a piste 0.14 high: this carries them up with the real one. */
const UP = PISTE_Y - 0.14;
/** Stages that show his face. Everywhere else, and in every touch, the mask is on. */
const BARE: StopId[] = ["title", "arena", "about", "contact"];
/** Light outside the spot, stage by stage. The spot itself is on whatever the stage shows. */
const HOUSE: Record<StopId, number> = { title: 0.36, arena: 0.9, about: 0.45, experience: 0.55, projects: 0.6, trophies: 0.45, contact: 0.45 };
const v = new THREE.Vector3();
/** Let the page breathe between two long jobs. */
const breath = () => new Promise<void>((r) => setTimeout(r));
type Options = {
  still: boolean; stop: number; onView: (v: View) => void; pin: (id: StopId) => HTMLElement | null; onMove: (at: number, dir: number) => void;
  /** The page has moved on: stop building. */
  gone: () => boolean;
};
type Trail = { o: THREE.Mesh; pts: number[]; tint: [number, number, number] };
type Parts = { r: THREE.WebGLRenderer; scene: THREE.Scene; big: BigScreen; bigTex: THREE.CanvasTexture; pan: ReturnType<typeof makePanos>; bug: ReturnType<typeof makeBug>; ref: Rig; cup: THREE.Mesh; hall: Hall };
const M = new THREE.Matrix4(), A = new THREE.Vector3();
const ease = (u: number) => (u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2);

export class Game {
  readonly sfx = new Sfx();
  private r: THREE.WebGLRenderer;
  private screen = new Screen();
  private scene: THREE.Scene;
  private cam = new THREE.PerspectiveCamera(FOV[0], 1, 0.1, 60);
  private hall: Hall;
  private big: BigScreen;
  private bigTex: THREE.CanvasTexture;
  private pan: Parts["pan"];
  private bug: Parts["bug"];
  private ref: Rig;
  private cup: THREE.Mesh;
  private star: THREE.Mesh;
  private sparks: { o: THREE.Mesh; vx: number; vy: number; vz: number; life: number }[] = [];
  private trail: Trail;
  /** The Bug's own, for one cut. */
  private slash: Trail;
  /** His sabre once it has left his hand. */
  private loose: THREE.Group;
  private rain = 99;
  private ink = 0;
  private hots: Hot[] = [];
  private ray = new THREE.Raycaster();
  private logos: Record<"wide" | "tall", THREE.Group>;
  private words = new Map<string, THREE.Group>();
  private shout?: { g: THREE.Group; t: number; len: number };

  private t = 0;
  private raf = 0;
  private last = 0;
  private due = 0;
  private dirty = true;
  private live = true;
  private wide = true;
  private css = { w: 1, h: 1 };
  private get tan() { return Math.tan((this.cam.fov / 2) * (Math.PI / 180)); }
  private stop = 0;
  private score: [number, number] = [0, 0];
  private act: Act | null = null;
  private steal: { t: number; x: number; from: Pose; done: boolean } | null = null;
  private since = 0;
  private x: [number, number] = [-0.74, 0.82];
  private freeze = 0;
  /** The visitor's hand on the scroll wheel: it plays the fight faster, slower, or holds it still. */
  private hand = { v: 0, idle: 9, held: false, rush: false, tempo: 1 };
  private creep = 0;
  /** The mask: 0 on, 1 off. */
  private bare = 1;
  private shake = 0;
  private hype = 0.3;
  private side = 0;
  private wave = -99;
  private party = 99;
  private stun = 0;
  private jig = { pan: 0, bug: 0, ref: 0, duck: 0, screen: 0 };
  private show: Show = { kind: "versus" };
  private job = 0;
  private project = 0;
  private row = 3;
  private ptr = { x: 0, y: 0, sx: 0, sy: 0 };
  private fly = { u: 1, len: 1, pos: new THREE.Vector3(), look: new THREE.Vector3(), off: new THREE.Vector2(), lift: 0 };
  private eye = { pos: new THREE.Vector3(0, 1.5, 4), look: new THREE.Vector3(), off: new THREE.Vector2(), roll: 0 };
  private boot = 0;
  private view: View = { stop: "title", open: false, score: [0, 0], lamp: null, steal: "", shout: "", gen: 2 };

  /** Builds everything in small helpings, so the page stays responsive meanwhile. Null if it is no longer wanted. */
  static async create(canvas: HTMLCanvasElement, o: Options) {
    await loadLettering();
    if (o.gone()) return null;
    const r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    const quit = () => { r.dispose(); return null; };
    // materials draw in the order they are made, so keep this one
    const scene = new THREE.Scene(), big = new BigScreen();
    await breath();
    const pan = makePanos();
    await breath();
    const bug = makeBug(), ref = makeRef();
    await breath();
    if (o.gone()) return quit();
    const cup = new THREE.Mesh(TROPHIES[3]().place(new THREE.Matrix4().makeScale(0.8, 0.8, 0.8)).build(), mat());
    scene.add(cup);
    const bigTex = toTexture(big.cv) as THREE.CanvasTexture, hall = buildHall(scene, bigTex);
    await breath();
    if (o.gone()) return quit();
    const g = new Game(canvas, o, { r, scene, big, bigTex, pan, bug, ref, cup, hall });
    await g.warm();
    g.start();
    return g;
  }
  private constructor(private canvas: HTMLCanvasElement, private o: Options, p: Parts) {
    this.r = p.r;
    this.scene = p.scene;
    this.big = p.big;
    this.bigTex = p.bigTex;
    this.pan = p.pan;
    this.bug = p.bug;
    this.ref = p.ref;
    this.cup = p.cup;
    this.hall = p.hall;
    this.r.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.r.autoClear = false;
    this.r.setClearColor(U.uFog.value, 1);
    this.scene.add(this.pan.rig.root, this.bug.rig.root, this.ref.root, this.cam);
    this.ref.root.position.set(0.1, 0, -1.75);
    this.ref.root.rotation.y = -Math.PI / 2;
    this.ref.root.scale.setScalar(1.02);

    for (const r of [this.pan.rig, this.bug.rig, this.ref]) this.scene.add(this.blob(r));
    this.star = this.makeStar();
    this.trail = this.makeTrail([0.35, 1, 0.55]);
    this.slash = this.makeTrail([1, 0.3, 0.4]);
    // the same blade and hilt, without the hand
    this.loose = new THREE.Group();
    this.loose.add(...this.bug.rig.weapon!.children.slice(0, 2).map((c) => c.clone()));
    this.loose.visible = false;
    this.scene.add(this.loose);
    this.logos = { wide: this.makeLogo(["FENCE THE BUG"]), tall: this.makeLogo(["FENCE", "THE BUG"]) };
    this.makeHots();

    this.stop = o.stop;
    this.view.stop = STOPS[o.stop];
    this.boot = o.still || o.stop ? 9 : 0;
    if (!this.boot) this.view.gen = 0;
    this.settle();
    this.resize();
    this.aim(0);
    this.hall.big.updateWorldMatrix(true, true);
  }
  /** Shaders are compiled off the main thread where the browser can. Not worth waiting for long: the first frame would do it. */
  private async warm() {
    this.r.setRenderTarget(this.screen.rt);
    const done = this.r.compileAsync(this.scene, this.cam).catch(() => null);
    this.r.setRenderTarget(null);
    await Promise.race([done, new Promise((r) => setTimeout(r, 1500))]);
  }
  private start() {
    if (this.o.gone()) return;
    this.resize();
    this.raf = requestAnimationFrame(this.loop);
  }

  // ---------------------------------------------------------------- props that move
  private shadows: { o: THREE.Mesh; r: Rig }[] = [];
  private blob(r: Rig) {
    const g = new THREE.CircleGeometry(0.46, 8).rotateX(-Math.PI / 2);
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
    const m = mat({ color: "#1a1046", lit: 0, fog: 0.6 });
    // a screen-door shadow: every other pixel
    m.fragmentShader = m.fragmentShader.replace("vec4 c = vec4(vL, 1.);", "if (mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.) < .5) discard; vec4 c = vec4(vL, 1.);");
    const o = new THREE.Mesh(g, m);
    this.shadows.push({ o, r });
    return o;
  }
  private makeStar() {
    const o = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat({ map: flare(), add: true, lit: 0 }));
    o.geometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array(12).fill(1), 3));
    (o.material as Mat).depthTest = false;
    o.renderOrder = 5;
    this.scene.add(o);
    for (let i = 0; i < 14; i++) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.05), mat({ color: i % 3 ? "#ffe36b" : "#ffffff", lit: 0, fog: 0 }));
      s.geometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array(72).fill(1), 3));
      s.visible = false;
      this.scene.add(s);
      this.sparks.push({ o: s, vx: 0, vy: 0, vz: 0, life: 0 });
    }
    return o;
  }
  private makeTrail(tint: Trail["tint"]): Trail {
    const g = new THREE.BufferGeometry(), n = 9;
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array((n - 1) * 18), 3));
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array((n - 1) * 18), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array((n - 1) * 18), 3));
    g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array((n - 1) * 12), 2));
    const o = new THREE.Mesh(g, mat({ add: true, lit: 0, side: THREE.DoubleSide }));
    o.frustumCulled = false;
    this.scene.add(o);
    return { o, pts: [], tint };
  }
  private makeLogo(lines: string[]) {
    const g = new THREE.Group();
    lines.forEach((s, i) => {
      const w = wordmark(s, "lime");
      w.position.y = -i * 10;
      w.children.forEach((c) => { c.userData.n = i * 6 + c.userData.i; });
      g.add(w);
    });
    g.userData.w = Math.max(...lines.map((s) => s.length)) * 8;
    this.cam.add(g);
    g.visible = false;
    return g;
  }
  private makeHots() {
    const box = (w: number, h: number, d: number, p: THREE.Object3D, hit: Hit, mats: THREE.Object3D[], at: [number, number, number] = [0, h / 2, 0], when?: Hot["when"]) => {
      const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d));
      o.visible = false;
      o.position.set(...at);
      p.add(o);
      const ms = new Set<Mat>();
      mats.forEach((m) => m.traverse((c) => { const k = (c as THREE.Mesh).material as Mat | undefined; if (k?.uniforms) ms.add(k); }));
      this.hots.push({ o, hit, mats: [...ms], when });
    };
    const H = this.hall, S = GAME.stops;
    const away = (id: StopId) => (s: StopId) => s !== id;
    box(0.9, 1.9, 0.9, this.pan.rig.root, { stop: "about", act: "pan", tip: S.about.thing }, [this.pan.rig.root]);
    box(1.1, 1.7, 1.1, this.bug.rig.root, { act: "bug", tip: "The Bug" }, [this.bug.rig.root]);
    box(0.8, 1.9, 0.8, this.ref.root, { act: "ref", tip: "The referee" }, [this.ref.root]);
    H.boards.forEach((b, i) => box(3.05, 1, 0.3, b, { stop: "experience", job: JOB_BOARDS.indexOf(i) < 0 ? undefined : JOB_BOARDS.indexOf(i), tip: S.experience.thing }, [b], [0, 0.5, 0]));
    box(6.6, 4.6, 0.8, H.big, { stop: "projects", act: "screen", tip: S.projects.thing }, [H.big], [0, 0.3, 0]);
    box(3.5, 1.9, 1.1, H.table, { stop: "trophies", tip: S.trophies.thing }, [H.table], [0, 0.95, 0], away("trophies"));
    H.trophies.forEach((o, i) => box(0.34, 0.6, 0.36, o, { row: i, tip: TIMELINE[i].title }, [o], [0, 0.3, 0], (s) => s === "trophies"));
    box(0.8, 0.8, 0.8, H.duck, { act: "duck", tip: "Third place: the rubber duck" }, [H.duck], [0, 0.3, 0]);
    box(3.8, 1.5, 1.3, H.podium, { stop: "contact", tip: S.contact.thing }, H.podium.children.filter((c) => c !== H.duck), [0, 0.7, 0], away("contact"));
    box(26, 5, 6, this.scene, { act: "crowd", tip: "The crowd" }, [], [0, 3.4, BOARD_Z - 4.5]);
  }

  // ---------------------------------------------------------------- commands
  private emit(p: Partial<View>) {
    this.view = { ...this.view, ...p };
    this.dirty = true;
    this.o.onView(this.view);
  }
  /** Touches he has landed on reaching a stage. */
  private static touches = (stop: number) => Math.max(0, stop - 1);

  go(to: number) {
    if (to === this.stop) return;
    if (this.boot < 1.5) this.boot = 1.5;
    const a = this.act;
    // a change of mind in the middle of a touch turns the tape around
    if (a && to === (a.dir > 0 ? a.to - 1 : a.to)) { a.dir = a.dir > 0 ? -1 : 1; this.stop = to; this.hand.rush = false; this.tape(); this.emit({ stop: STOPS[to], open: false }); return; }
    const from = this.stop, k = Game.touches(to), id = STOPS[to];
    this.stop = to;
    this.steal = null;
    this.bug.rig.yaw = 0;
    this.hand.rush = false;
    this.sfx.play("whoosh");
    if (to === from - 1 && from > 1 && !this.o.still && !a) return this.rewind(from);
    // one stage forward is one touch; anything else is a plain walk
    if (to === from + 1 && k > 0 && !this.o.still && !this.act) {
      this.score = [k - 1, k - 1];
      this.act = { m: TOUCHES[k - 1], dir: 1, t: 0, from: [this.pan.rig.now.slice(), this.bug.rig.now.slice()], x: [TOUCHES[k - 1].p[0][1], TOUCHES[k - 1].b[0][1]], done: new Set(), to };
      this.square();
      this.emit({ stop: id, open: false, lamp: null, steal: "", score: this.score });
      this.say(k === 1 ? GAME.shout.go : "", "gold", 0.5);
      return;
    }
    this.act = null;
    this.tape();
    this.settle();
    this.emit({ stop: id, open: false });
    this.aim(from === 0 ? 1.5 : 0.95);
    if (from === 0 && !this.o.still) { this.star.userData.k = 0; U.uFlash.value.w = 0; }
    if (from === 0 && to === 1 && !this.o.still) { this.burstAt(v.set(0, 1.5 + UP, 0.2)); this.sfx.play("clash"); this.say(GAME.shout.go, "gold", 1.1); }
  }
  /** One stage back: the touch that led here, in reverse, until the point is off the board again. */
  private rewind(from: number) {
    const m = TOUCHES[from - 2], k = from - 1;
    this.score = [k, k - 1];
    this.act = { m, dir: -1, t: m.end, from: [POSES[m.p[0][2]].slice(), POSES[m.b[0][2]].slice()], x: [m.p[0][1], m.b[0][1]], done: new Set(["hit", "ko", "slash", "glint", "stick", ...m.clash.map((_, i) => "c" + i), ...(m.thuds ?? []).map((_, i) => "d" + i)]), to: from };
    this.square();
    this.tape();
    this.bug.mood("ouch");
    this.emit({ stop: STOPS[this.stop], open: false, lamp: null, steal: "", score: this.score });
  }
  private square() {
    this.pan.rig.yaw = this.pan.rig.nod = 0;
    this.stun = 0;
    for (const r of [this.pan.rig, this.bug.rig]) r.root.rotation.set(0, 0, 0);
  }
  private tape() {
    if (this.act?.dir === -1) this.say(GAME.shout.back, "gold", 99);
    else if (this.view.shout === GAME.shout.back) this.say("", "gold");
  }
  /** Scrolling: `s` seconds of fight, as a distance. `held` is a finger on the glass, which can also stop time. */
  push(s: number, held = false) {
    const h = this.hand;
    h.v = Math.min(4, h.v + Math.abs(s) / 0.1);
    h.idle = 0;
    h.held = held;
  }
  release() { this.hand.held = false; }
  rush() { this.hand.rush = true; }
  private tempo(dt: number) {
    const h = this.hand;
    h.idle += dt;
    const to = h.rush ? 2.6 : h.held ? Math.min(2.4, h.v) : h.idle < 0.14 ? Math.max(0.35, Math.min(2.4, h.v)) : 1;
    h.tempo += (to - h.tempo) * (1 - Math.exp(-dt * 16));
    h.v *= Math.exp(-dt / 0.1);
  }
  private home(): [number, number] {
    const id = STOPS[this.stop];
    // clear of the boards while those are being read
    return id === "title" ? [-0.74, 0.82] : id === "arena" ? [-1.25, 1.25] : id === "experience" ? [2.3, 4.3] : [-1.6, 1.6];
  }
  private settle() {
    const k = Game.touches(this.stop), id = STOPS[this.stop];
    this.score = [k, Math.max(0, k - 1)];
    this.since = 0;
    this.freeze = 0;
    this.bug.mood("smug");
    if (this.o.still) { this.star.userData.k = 0; U.uFlash.value.w = 0; }
    for (const r of [this.pan.rig, this.bug.rig]) { r.root.rotation.set(0, 0, 0); r.squash = 1; r.root.position.y = PISTE_Y; r.root.position.z = 0; }
    this.x = [...this.home()];
    if (id === "contact") this.party = 0; else this.party = 99;
    this.show = id === "projects" ? { kind: "project", i: this.project, at: this.o.still ? -9 : this.t } : id === "contact" ? { kind: "ko", at: this.t } : { kind: "versus" };
    this.hype = id === "projects" ? 0.9 : id === "contact" ? 1.2 : 0.3;
    this.side = id === "contact" ? -1 : 0;
    this.emit({ score: this.score, lamp: null, steal: "" });
  }
  setJob(i: number) { if (i !== this.job) { this.job = i; this.sfx.play("blip"); if (STOPS[this.stop] === "experience" && !this.act) this.aim(0.5); } }
  setProject(i: number) {
    if (i === this.project) return;
    this.project = i;
    this.sfx.play("blip");
    if (this.show.kind === "project") { this.show = { kind: "project", i, at: this.o.still ? -9 : this.t }; this.hype = 0.8; this.dirty = true; }
  }
  setRow(i: number) { if (i !== this.row) { this.row = i; this.sfx.play("blip"); if (STOPS[this.stop] === "trophies" && !this.act) this.aim(0.55); } }
  sound(on: boolean) { this.sfx.toggle(on); if (on) this.sfx.play("boot"); }
  skip() {
    if (this.boot < 2) this.boot = 2;
    if (this.act) this.arrive();
  }

  pointer(x: number, y: number) { this.ptr.x = x; this.ptr.y = y; }
  private pick(x: number, y: number): Hot | null {
    if (this.stop === 0 || this.act) return null;
    this.ray.setFromCamera(new THREE.Vector2(x, y), this.cam);
    const id = STOPS[this.stop], on = this.hots.filter((h) => !h.when || h.when(id));
    const o = this.ray.intersectObjects(on.map((h) => h.o), false)[0]?.object;
    return on.find((h) => h.o === o) ?? null;
  }
  private lit: Hot | null = null;
  hover(x: number, y: number): Hit | null {
    const h = this.pick(x, y);
    if (h !== this.lit) {
      this.lit?.mats.forEach((m) => { m.uniforms.uHi.value = 0; });
      h?.mats.forEach((m) => { m.uniforms.uHi.value = 1; });
      this.lit = h;
      this.dirty = true;
    }
    return h?.hit ?? null;
  }
  press(x: number, y: number): Hit | null {
    if (this.act || this.boot < 2) { this.skip(); return null; }
    const h = this.pick(x, y)?.hit ?? null;
    if (!h) return null;
    const a = h.act;
    if (a === "duck") { this.jig.duck = 0.8; this.sfx.play("quack"); }
    if (a === "bug") { this.jig.bug = 0.9; this.bug.mood("ouch"); this.sfx.play("steal"); }
    if (a === "pan") { this.jig.pan = 1.4; this.sfx.play("blip"); }
    if (a === "ref") { this.jig.ref = 1.2; this.sfx.play("blip"); }
    if (a === "screen") { this.jig.screen = 1; this.sfx.play("cheer"); }
    if (a === "crowd") { this.wave = -13; this.sfx.play("cheer"); }
    return h;
  }

  // ---------------------------------------------------------------- camera
  private shot(): Shot & { panel?: "l" | "r" } {
    const id = STOPS[this.stop], wide = this.wide;
    switch (id) {
      case "title": return { at: [wide ? 0.1 : 0.04, (wide ? 1.44 : 1.36) + UP, 0], yaw: 0.1, pitch: 0.03, w: wide ? 1.75 : 1.12, h: wide ? 0.94 : 1.04 };
      case "arena": return { at: [0, wide ? 3.25 : 2.7, -1.5], yaw: 0, pitch: 0.15, w: wide ? 9.3 : 3.6, h: 4.6 };
      case "about": {
        // make room for the Bug when it comes creeping in
        const k = this.creep;
        return { at: [-1.42 + k * 0.84, (wide ? 1.12 : 1.2) + UP, 0.1], yaw: 0.3 - k * 0.2, pitch: 0.03, w: 1.15 + k * 0.8, h: wide ? 1.32 : 1.14, panel: "l" };
      }
      case "experience": return { at: [BOARD_X[JOB_BOARDS[this.job]], 1.0, BOARD_Z], yaw: this.job ? -0.16 : 0.16, pitch: 0.07, w: 1.95, h: 1.3, panel: "r" };
      case "projects": return { at: [0, SCREEN_AT.y + 0.25, SCREEN_AT.z], yaw: -0.05, pitch: -0.1, w: wide ? 4.2 : 2.95, h: 2.75, panel: "r" };
      case "trophies": {
        this.hall.trophies[this.row].getWorldPosition(v);
        return { at: [v.x, v.y + 0.3, v.z], yaw: TABLE.yaw - 0.1, pitch: 0.14, w: 1.15, h: 0.76, panel: "r" };
      }
      case "contact": return { at: [PODIUM.x, wide ? 1.7 : 1.8, PODIUM.z], yaw: PODIUM.yaw, pitch: 0.02, w: 2.35, h: 2.1, panel: "l" };
    }
  }
  /** Stand far enough away that the shot fits in the part of the picture the menu leaves free. */
  private frame(s: Shot & { panel?: "l" | "r" }, pos: THREE.Vector3, look: THREE.Vector3, off: THREE.Vector2, far = 99) {
    const tan = this.tan, fw = s.panel && this.wide ? 0.54 : 1, fh = s.panel && !this.wide ? 0.4 : 1;
    const d = Math.min(far, Math.max(s.h / (tan * fh), s.w / (tan * this.cam.aspect * fw)));
    look.set(...s.at);
    pos.set(Math.sin(s.yaw) * Math.cos(s.pitch), Math.sin(s.pitch), Math.cos(s.yaw) * Math.cos(s.pitch)).multiplyScalar(d).add(look);
    pos.y = Math.max(pos.y, 0.25);
    off.set(!s.panel || !this.wide ? 0 : s.panel === "r" ? 0.215 : -0.215, s.panel && !this.wide ? 0.24 : STOPS[this.stop] === "arena" && !this.wide ? 0.05 : 0);
  }
  private aim(len: number) {
    const f = this.fly;
    f.pos.copy(this.eye.pos);
    f.look.copy(this.eye.look);
    f.off.copy(this.eye.off);
    f.len = len || 1;
    f.u = this.o.still || !len ? 1 : 0;
    f.lift = Math.min(1.2, f.pos.distanceTo(v.set(0, 2, 0)) * 0.1);
    this.dirty = true;
    if (f.u === 1 && !this.view.open) this.emit({ open: true });
  }
  private arrive() {
    // a photographer's flash between the last touch and the podium
    if (this.act?.m.ko && this.act.dir > 0) this.flash = this.screen.u.uWhite.value = 1;
    this.act = null;
    this.tape();
    this.settle();
    this.aim(0.95);
  }
  private camera(dt: number) {
    const e = this.eye, f = this.fly;
    if (this.act) {
      const p = this.pan.rig.root.position.x, b = this.bug.rig.root.position.x, s = this.act.m.cam(this.act.t, p, b);
      // on a tall screen the action keeps its width by standing back, but not all the way
      const pos = new THREE.Vector3(), look = new THREE.Vector3(), off = new THREE.Vector2();
      // wide while they stalk each other, closer for the strike, then back to see what it did
      const { hit, house } = this.act.m, u = ramp01(hit - 0.5, hit, this.act.t), z = house ? 1 : 1.32 - 0.24 * u * u + 0.28 * ramp01(hit, hit + 0.4, this.act.t);
      // never as far back as the near stand; a tall picture stands so far away that it cannot walk all the way round
      this.frame({ ...s, yaw: this.wide ? s.yaw : Math.min(s.yaw, 1.3), at: [s.at[0], s.at[1] + UP, s.at[2]], w: (this.wide ? s.w : s.w * 0.72) * z, h: s.h * z }, pos, look, off, 9.6);
      if (pos.z < BOARD_Z + 0.4) pos.lerp(look, 1 - (BOARD_Z + 0.4) / pos.z);
      const cut = s.cut !== this.act.cut, k = this.act.t < 0.05 || cut ? 1 : 1 - Math.exp(-dt * 14);
      this.act.cut = s.cut;
      e.pos.lerp(pos, k);
      e.look.lerp(look, k);
      e.off.lerp(off, k);
      e.roll += ((s.roll ?? 0) - e.roll) * (cut ? 1 : 1 - Math.exp(-dt * 6));
    } else {
      const pos = new THREE.Vector3(), look = new THREE.Vector3(), off = new THREE.Vector2();
      const s = this.shot();
      e.roll *= Math.exp(-dt * 6);
      if (!this.o.still) {
        const deep = STOPS[this.stop] === "arena" ? 0.32 : 0.09;
        this.ptr.sx += (this.ptr.x - this.ptr.sx) * Math.min(1, dt * 4);
        this.ptr.sy += (this.ptr.y - this.ptr.sy) * Math.min(1, dt * 4);
        s.yaw += this.ptr.sx * deep + Math.sin(this.t * 0.4) * (this.stop < 2 ? 0.07 : 0.03);
        s.pitch += this.ptr.sy * -0.04;
      }
      this.frame(s, pos, look, off);
      if (f.u < 1) {
        f.u = Math.min(1, f.u + (dt * Math.max(1, this.hand.tempo)) / f.len);
        if (f.u === 1) this.hand.rush = false;
        const u = ease(f.u);
        e.pos.lerpVectors(f.pos, pos, u).y += Math.sin(u * Math.PI) * f.lift;
        e.look.lerpVectors(f.look, look, u);
        e.off.lerpVectors(f.off, off, u);
        if (f.u > 0.6 && !this.view.open) this.emit({ open: true });
      } else { e.pos.copy(pos); e.look.copy(look); e.off.copy(off); }
    }
    this.cam.position.copy(e.pos);
    if (this.shake > 0) {
      this.cam.position.x += (rnd(Math.floor(this.t * 60)) - 0.5) * this.shake;
      this.cam.position.y += (rnd(Math.floor(this.t * 60) + 99) - 0.5) * this.shake;
      this.shake = Math.max(0, this.shake - dt * 0.9);
    }
    this.cam.lookAt(e.look);
    this.cam.rotateZ(e.roll);
    const { w, h } = this.css;
    this.cam.setViewOffset(w, h, e.off.x * w, e.off.y * h, w, h);
    this.cam.updateMatrixWorld();
  }

  // ---------------------------------------------------------------- the bout
  private burstAt(at: THREE.Vector3, power = 1.5, col = "#ffffff") {
    U.uFlashCol.value.set(col);
    U.uFlash.value.set(at.x, at.y, at.z + 0.4, power);
    this.star.position.copy(at);
    this.star.userData.k = 1;
    this.sparks.forEach((s, i) => {
      s.o.position.copy(at);
      s.o.scale.setScalar(1);
      const a = rnd(i + Math.floor(this.t * 100)) * 6.28, p = 1.4 + rnd(i * 3 + 1) * 2.6;
      s.vx = Math.cos(a) * p; s.vy = Math.sin(a) * p + 1; s.vz = rnd(i * 9) * 2 - 0.6; s.life = 0.55 + rnd(i) * 0.3;
    });
  }
  private say(s: string, tone: Tone, len = 0.9) {
    if (this.shout) this.shout.g.visible = false;
    this.shout = undefined;
    if (!s || this.o.still) return;
    let g = this.words.get(s);
    if (!g) {
      g = wordmark(s, tone);
      // this one stays up for the whole touch, so it leaves room for the heads
      g.userData.w = s.length * 8 * (s === GAME.shout.back ? 1.7 : 1);
      this.cam.add(g);
      this.words.set(s, g);
    }
    g.visible = true;
    this.shout = { g, t: 0, len };
    this.emit({ shout: s });
  }
  private poseTo(r: Rig, p: PoseName, dt: number, k = 12) {
    const to = POSES[p], a = this.o.still ? 1 : 1 - Math.exp(-dt * k);
    for (let i = 0; i < 36; i++) r.now[i] += (to[i] - r.now[i]) * a;
  }
  private fight(dt: number) {
    const P = this.pan.rig, B = this.bug.rig, id = STOPS[this.stop], beat = Math.floor(this.t * 3.4) % 2, still = this.o.still;
    this.stun = Math.max(0, this.stun - dt);
    for (const k of Object.keys(this.jig) as (keyof typeof this.jig)[]) {
      const was = this.jig[k];
      this.jig[k] = Math.max(0, was - dt);
      if (k === "bug" && was > 0 && !this.jig.bug && !this.act) this.bug.mood("smug");
    }
    if (this.act) {
      const a = this.act, m = a.m, own = m.rate?.(a.t) ?? 1, hand = this.hand;
      a.t = Math.max(0, a.t + a.dir * dt * own * (a.dir < 0 ? 2 : 1) * (own < 1 && !hand.held ? Math.max(1, hand.tempo) : hand.tempo));
      this.x = [sample(m.p, a.t, a.from[0], a.x[0], P.now), sample(m.b, a.t, a.from[1], a.x[1], B.now)];
      P.root.position.set(this.x[0], PISTE_Y + arc(m.jumpP, a.t), 0);
      const [d0, d1] = m.thuds ?? [];
      B.root.position.set(this.x[1], PISTE_Y + arc(m.jumpB, a.t) + (d1 ? arc([d0, d1, 0.3], a.t) : 0), 0);
      const sp = m.spinB;
      B.root.rotation.y = sp && a.t > sp[0] && a.t < sp[1] ? ((a.t - sp[0]) / (sp[1] - sp[0])) * Math.PI * 2 * sp[2] : 0;
      if (m.turnP) P.root.rotation.y = ease(ramp01(m.turnP[0], m.turnP[1], a.t)) * m.turnP[2];
      if (m.tumbleB) {
        // over backwards, round his middle and not round his shoes
        const [from, to, n] = m.tumbleB, r = ramp01(from, to, a.t) * Math.PI * 2 * n;
        B.root.rotation.z = r;
        B.root.position.x += Math.sin(r) * 0.9;
        B.root.position.y += (1 - Math.cos(r)) * 0.9;
      }
      const meet = () => (m.meet ? v.set(this.x[0] + m.meet[0], m.meet[1] + UP, m.meet[2]) : v.set((this.x[0] + this.x[1]) / 2, 1.62 + UP, 0.15));
      m.clash.forEach((c, i) => {
        if (a.t >= c && !a.done.has("c" + i)) { a.done.add("c" + i); this.burstAt(meet()); this.sfx.play("clash"); this.shake = 0.07; this.freeze = 0.05; }
        if (a.t < c && a.done.delete("c" + i)) this.burstAt(meet(), 0.8);
      });
      if (a.t < m.hit && a.done.delete("hit")) {
        // un-hit: the point goes back too
        const k = Game.touches(a.to);
        this.score = [k - 1, k - 1];
        this.bug.mood("smug");
        this.show = { kind: "versus" };
        this.burstAt(v.set(this.x[1] - 0.35, (m.land ?? 1) + UP, 0.2), 0.8);
        this.emit({ score: this.score, lamp: null });
      }
      if (a.t >= m.hit && !a.done.has("hit")) {
        a.done.add("hit");
        const k = Game.touches(a.to), last = !!m.ko;
        this.score = [k, k - 1];
        this.bug.mood("ouch");
        this.burstAt(v.set(this.x[1] - 0.35, (m.land ?? 1) + UP, 0.2), 3, "#c8ffd9");
        if (!last) U.uHouse.value = 1.25;
        this.shake = last ? 0.3 : 0.2;
        this.freeze = last ? 0.34 : 0.13;
        if (m.ink) this.ink = 0.14;
        this.hype = 1.3;
        this.side = -1;
        this.show = { kind: "touch", side: 0, at: this.t };
        this.sfx.play("touch");
        // the last one is not called before the Bug is down
        if (!last) this.say(GAME.shout.touch, "lime", 1);
        this.emit({ score: this.score, lamp: 0 });
      }
      this.finale(a);
      if (a.dir > 0 ? a.t >= m.end : a.t <= 0) this.arrive();
      return;
    }
    if (id === "title") {
      const push = Math.floor(this.t * 1.1) % 2 && !still;
      this.poseTo(P, push ? "lockPush" : "lock", dt, 9);
      this.poseTo(B, push ? "lock" : "lockPush", dt, 9);
      this.x = this.home();
      this.star.position.set(0.04, 1.6 + UP, 0.16);
      this.star.userData.k = still ? 0.42 : 0.36 + 0.12 * Math.abs(Math.sin(this.t * 7)) + (push ? 0.08 : 0);
      U.uFlash.value.set(0, 1.6 + UP, 0.9, still ? 0.4 : 0.35 + 0.2 * Math.abs(Math.sin(this.t * 7)));
    } else if (id === "contact") {
      // the ceremony: both look at the camera, wherever they were looking before
      P.yaw = B.yaw = 0;
      const up = this.hall.podium;
      const place = (r: Rig, x: number, h: number) => { up.localToWorld(v.set(x, h, 0)); r.root.position.copy(v); r.root.rotation.y = PODIUM.yaw + (r === B ? Math.PI / 2 + 0.25 : -Math.PI / 2); };
      place(P, 0, 0.8 + (beat && !still ? 0.02 : 0));
      place(B, -1.2, 0.54);
      this.poseTo(P, "cup", dt);
      this.poseTo(B, this.jig.bug ? "cheer" : "sulk", dt);
      if (!this.jig.bug) this.bug.mood("ouch");
      return;
    } else {
      if (this.steal) this.sneak(dt);
      else {
        this.poseTo(B, this.jig.bug ? "hit" : beat && !still ? "bob" : "guard", dt);
        const drift = still ? 0 : Math.sin(this.t * 0.9) * 0.22;
        const home = this.home();
        if (id === "arena") { home[0] += drift; home[1] += drift; }
        const k = still ? 1 : Math.min(1, dt * 5);
        this.x[0] += (home[0] - this.x[0]) * k;
        this.x[1] += (home[1] - this.x[1]) * k;
      }
      const posing = id === "about" || this.jig.pan > 0;
      this.poseTo(P, this.stun > 0.5 ? "hit" : this.jig.pan > 0 ? (this.jig.pan > 0.5 ? "salute" : "swish") : posing ? "pose" : beat && !still ? "guard" : "bob", dt, this.stun > 0.5 ? 26 : 10);
    }
    P.root.position.set(this.x[0], PISTE_Y + (this.stun > 0.6 ? 0.16 : 0), 0);
    B.root.position.set(this.x[1], PISTE_Y + (this.jig.bug ? Math.abs(Math.sin(this.jig.bug * 9)) * 0.3 : 0), 0);
    P.root.rotation.y = id === "about" ? -0.75 : 0;
    B.yaw = id === "title" ? -0.85 : 0;
    P.yaw += ((id === "about" ? (this.stun ? 0.7 : -0.42) : id === "title" ? -0.6 : 0) - P.yaw) * Math.min(1, still ? 1 : dt * 8);
    B.root.rotation.y = this.jig.bug * 7;

    this.creep += ((this.steal ? 1 : 0) - this.creep) * Math.min(1, dt * 2.6);
    this.since += dt;
    if (!still && !this.steal && this.stop > 1 && this.stop < 6 && this.score[1] < this.score[0] && this.since > 3.2) this.steal = { t: 0, x: this.x[1], from: B.now.slice(), done: false };
  }
  /** What only the last touch has. Everything is read off its clock, so it also runs backwards. */
  private finale({ m, t, done }: Act) {
    const P = this.pan.rig, B = this.bug.rig, star = this.star, during = (s?: readonly number[]) => !!s && t > s[0] && t < s[1];
    const once = (k: string, at: number | undefined, play: () => void, undo?: () => void) => {
      if (at === undefined) return;
      if (t >= at && !done.has(k)) { done.add(k); play(); } else if (t < at && done.delete(k)) undo?.();
    };
    if (during(m.grind)) {
      // where the blades cross, about a third of the way up both
      v.copy(P.hilt).lerp(P.tip, 0.35).add(A.copy(B.hilt).lerp(B.tip, 0.35)).multiplyScalar(0.5);
      const n = Math.floor(this.t * 24);
      star.position.copy(v);
      star.userData.k = Math.max(star.userData.k, 0.16 + rnd(n) * 0.14);
      U.uFlashCol.value.set("#ffe0a0");
      U.uFlash.value.set(v.x, v.y, v.z + 0.35, Math.max(U.uFlash.value.w, 0.55 + rnd(n + 7) * 0.35));
      const s = this.sparks[n % this.sparks.length];
      if (s.life <= 0.1) {
        s.o.position.copy(v);
        s.o.scale.setScalar(0.45);
        s.vx = (rnd(n * 3) - 0.5) * 2.4; s.vy = 0.6 + rnd(n * 5) * 1.6; s.vz = -rnd(n * 7) * 1.2; s.life = 0.45;
        if (n % 3 === 0) this.sfx.play("grind");
      }
    }
    once("glint", m.glint?.[0], () => this.sfx.play("glint"));
    if (during(m.glint)) {
      const u = ramp01(m.glint![0], m.glint![1], t);
      star.position.copy(P.hilt).lerp(P.tip, u);
      star.userData.k = 0.12 + Math.sin(u * Math.PI) * 0.12;
    }
    once("slash", m.slash?.[0], () => this.sfx.play("slash"));
    m.thuds?.forEach((at, i) => once("d" + i, at, () => { this.shake = i ? 0.08 : 0.3; this.sfx.play("thud"); }));
    once("ko", m.ko, () => {
      this.show = { kind: "ko", at: this.t };
      U.uHouse.value = 1.4;
      this.hype = 1.7;
      this.wave = -13;
      this.freeze = 0.08;
      this.sfx.play("ko");
      this.say(GAME.shout.ko, "gold", 0.8);
    }, () => { this.show = { kind: "touch", side: 0, at: this.t }; });
    once("stick", m.disarm?.t[1], () => this.sfx.play("stick"));
  }
  private sneak(dt: number) {
    const s = this.steal!, B = this.bug.rig;
    s.t += dt;
    this.x[1] = sample(STEAL.b, s.t, s.from, s.x, B.now);
    if (s.t >= STEAL.hit && !s.done) {
      s.done = true;
      const k = this.score[0];
      this.score = [k, k];
      this.stun = 1.1;
      this.side = 1;
      this.hype = 0.9;
      this.sfx.play("steal");
      if (STOPS[this.stop] === "about") { this.burstAt(v.set(this.x[0] + 0.35, 1.05 + UP, 0.2), 0.8, "#ff8a95"); this.shake = 0.05; }
      this.emit({ score: this.score, lamp: 1, steal: GAME.steals[STOPS[this.stop]] ?? "" });
    }
    if (s.t >= STEAL.end) { this.steal = null; this.emit({ lamp: null }); }
  }

  // ---------------------------------------------------------------- the rest of the hall
  /** Dark before the blade lands, bright when it does. Between touches the spot is on what the stage shows. */
  private lights(dt: number) {
    const H = this.hall, id = STOPS[this.stop], a = this.act, [p, b] = this.x, cut = this.o.still;
    const at: Record<StopId, [number, number, number]> = {
      title: [0, 0, 1.6], arena: [0, 0, 3], about: [p, 0, 1.1], experience: [BOARD_X[JOB_BOARDS[this.job]], BOARD_Z, 1.9],
      projects: [0, SCREEN_AT.z, 2.8], trophies: [TABLE.x, TABLE.z, 1.7], contact: [PODIUM.x, PODIUM.z, 1.9],
    };
    const [x, z, r] = a ? [(p + b) / 2, 0, Math.min(3, Math.abs(b - p) / 2 + 0.7)] : at[id];
    const k = cut ? 1 : Math.min(1, dt * 5), house = !a ? HOUSE[id] : a.m.house ? a.m.house(a.t) : a.t < a.m.hit ? 0.26 : 0.75;
    U.uHouse.value += (house - U.uHouse.value) * (cut ? 1 : Math.min(1, dt * (a && a.t > a.m.hit ? 2 : 5)));
    U.uSpot.value.lerp(v.set(x, z, r), k);
    // follow spots: one on each fighter during a touch; between touches they also find the trophies and the podium
    const to = a ? [[p, 0], [b, 0]] : [id === "trophies" ? [TABLE.x, TABLE.z] : [-5.2, -0.2], id === "contact" ? [PODIUM.x, PODIUM.z] : [5.2, -0.2]];
    H.beams.forEach((o, i) => { o.position.x += (to[i][0] - o.position.x) * k; o.position.z += (to[i][1] - o.position.z) * k; });
    // the scoreboard glows by itself, so on the title it steps back for the logo
    const glow = id === "title" && !a ? 0.4 : 1;
    (H.screen.material as Mat).uniforms.uColor.value.setScalar(glow);
    H.sign.uniforms.uColor.value.setScalar(glow);
    const blink = Math.floor(this.t * 5) % 2;
    H.bulbs.forEach((m, i) => { m.uniforms.uColor.value.set(blink === i ? "#fff3b0" : "#8a4a1a").multiplyScalar(glow); });
  }
  private world(dt: number) {
    const H = this.hall, t = this.t, still = this.o.still, id = STOPS[this.stop];
    this.hype += ((id === "contact" ? 0.8 : 0.16) - this.hype) * Math.min(1, dt * 0.7);
    H.crowd.u.uHype.value = still ? 0 : this.hype;
    H.crowd.u.uSide.value = this.side;
    const shown = this.act?.m === TOUCHES[2];
    H.near.visible = shown;
    H.crowd.near(shown);
    this.lights(dt);
    this.ref.root.position.x = this.act ? (this.act.m.ref ?? 0.1) : id === "experience" ? 3.3 : id === "title" ? -6 : 0.1;
    this.wave += this.wave < 40 ? dt * 9 : 0;
    H.crowd.u.uWave.value = this.wave;
    if (this.party < 20) this.party += dt;
    H.confetti.u.uAge.value = still || id !== "contact" || this.party > 90 ? 99 : this.party % 7;
    // over the piste from the fall on; what is still in the air when the podium comes up keeps falling
    const ko = this.act?.m.ko;
    this.rain = ko ? (this.act!.t > ko - 0.5 ? (this.act!.t - ko + 0.5) * 1.15 : 99) : this.act || id !== "contact" ? 99 : Math.min(99, this.rain + dt);
    H.rain.u.uAge.value = still ? 99 : this.rain;
    const ended = id === "contact" && !this.act;
    H.hands[1].visible = !ended;
    H.star.rotation.y = still ? 0 : t * (this.jig.screen ? 9 : 1.8);
    const won = this.view.lamp;
    H.hands.forEach((h, i) => {
      const on = won === i || this.jig.screen > 0 || (id === "contact" && i === 0);
      const y = -1.6 + (on ? 0.9 + (still ? 0 : Math.abs(Math.sin(t * 8)) * 0.35) : 0);
      h.position.y += (y - h.position.y) * Math.min(1, still ? 1 : dt * 10);
      h.rotation.z = still ? 0 : Math.sin(t * (on ? 10 : 1.6) + i * 2) * (on ? 0.28 : 0.08);
    });
    H.signs.forEach((s, i) => { s.o.position.y = s.y + (still ? 0 : Math.abs(Math.sin(t * 4 + i * 2)) * (0.05 + this.hype * 0.12)); s.o.rotation.z = Math.sin(t * 2 + i) * 0.08; });
    H.trophies.forEach((o, i) => {
      const on = id === "trophies" && i === this.row;
      o.rotation.y = on && !still ? o.rotation.y + dt * 2.2 : 0;
      o.scale.setScalar(on ? 1.25 : 1);
    });
    H.duck.scale.set(1, 1 - Math.sin(this.jig.duck * 12) * this.jig.duck * 0.35, 1);
    H.duck.rotation.y = -Math.PI / 2 + this.jig.duck * 8;
    const c = this.view.lamp;
    this.poseTo(this.ref, this.jig.ref ? "refCard" : this.act && this.act.t < 0.4 ? "refGo" : c === 0 ? "refL" : c === 1 ? "refR" : "ref", dt, 14);
    this.ref.yaw = still ? 0 : Math.sin(t * 0.8) * 0.4;
    const win = id === "contact" && !this.act;
    this.pan.rig.weapon!.visible = !win;
    this.bug.rig.weapon!.visible = !this.disarmed() && !win;
    this.cup.visible = win;
    if (win) this.pan.rig.at("fh", this.cup.position).add(this.pan.rig.at("rh", v)).multiplyScalar(0.5);
    this.cup.rotation.y = PODIUM.yaw;
    const off = (this.act ? this.act.t > (this.act.m.bareP ?? 99) : BARE.includes(id)) ? 1 : 0, m = this.pan.mask;
    this.bare = still ? off : off ? Math.min(1, this.bare + dt / 0.35) : Math.max(0, this.bare - dt / 0.2);
    m.visible = this.bare < 1;
    m.position.set(-0.1 * this.bare, 0.5 * this.bare, 0);
    m.rotation.z = this.bare * 0.9;
    m.scale.setScalar(1 - 0.6 * this.bare ** 3);
    const act = this.act, air = act?.m.jumpB;
    this.bug.live(t, dt, act ? act.t > act.m.hit && !!air && act.t < air[1] : this.jig.bug > 0 || !!this.steal?.done, still);
    for (const r of [this.pan.rig, this.bug.rig, this.ref]) r.apply();
    this.shadows.forEach(({ o, r }) => {
      r.at("hip", v);
      const floor = r === this.ref ? 0 : win ? (r === this.pan.rig ? 0.83 : 0.56) : PISTE_Y;
      o.position.set(v.x, floor + 0.02, v.z);
      o.scale.setScalar(Math.max(0.3, (r === this.bug.rig ? 1.15 : 0.9) - (r.root.position.y - floor) * 0.3));
    });

    const k = this.star.userData.k ?? 0, s = Math.max(0.001, k) * (id === "title" && !this.act ? 1.5 : 2.1);
    this.star.visible = k > 0.03;
    this.star.scale.set(s, s, s);
    this.star.quaternion.copy(this.cam.quaternion);
    this.star.rotateZ(still ? 0 : Math.floor(t * 12) * 0.13);
    if (id !== "title" || this.act) { this.star.userData.k = Math.max(0, k - dt * 4.2); U.uFlash.value.w = Math.max(0, U.uFlash.value.w - dt * 9); }
    this.sparks.forEach((p) => {
      p.life -= dt;
      p.o.visible = p.life > 0;
      if (p.life <= 0) return;
      p.vy -= dt * 7;
      p.o.position.x += p.vx * dt; p.o.position.y += p.vy * dt; p.o.position.z += p.vz * dt;
      p.o.rotation.x += dt * 9;
    });
    this.sweep(this.trail, this.pan.rig, !!act);
    const cut = act?.m.slash;
    this.sweep(this.slash, this.bug.rig, !!cut && act!.t > cut[0] && act!.t < cut[1]);

    if (Math.floor(t * 10) !== Math.floor((t - dt) * 10) || this.dirty) this.next = { show: this.show, score: this.score, t };
    // painted when the camera can see it; coming back into the picture it has what it would have had
    if (this.next && this.sees(H.screen)) { this.big.draw(this.next.show, this.next.score, this.next.t); this.next = null; this.bigTex.needsUpdate = true; }
  }
  /** The scoreboard picture that is due. */
  private next: { show: Show; score: [number, number]; t: number } | null = null;
  private frustum = new THREE.Frustum();
  private sees(o: THREE.Mesh) {
    return this.frustum.setFromProjectionMatrix(M.multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse)).intersectsObject(o);
  }
  /** The Bug's sabre on its own: up, over and over, and into the piste, where it goes on humming for a while. */
  private disarmed() {
    const a = this.act, d = a?.m.disarm, o = this.loose;
    o.visible = !!d && a!.t > d.t[0];
    if (!o.visible) return false;
    const u = ramp01(d!.t[0], d!.t[1], a!.t), rest = Math.PI + 0.24, late = Math.max(0, a!.t - d!.t[1]);
    const r = rest - (1 - u) * d!.turns * Math.PI * 2 + (late ? Math.sin(late * 55) * 0.13 * Math.exp(-late * 5) : 0);
    // the point goes 6cm in; the group's origin is the hand
    const len = 0.86;
    o.rotation.z = r;
    A.set(d!.to[0] + Math.sin(r) * len, PISTE_Y - Math.cos(r) * len, d!.to[2]);
    o.position.set(d!.from[0], d!.from[1] + UP, d!.from[2]).lerp(A, u).y += Math.sin(u * Math.PI) * d!.up;
    return true;
  }
  private sweep(trail: Trail, R: Rig, on: boolean) {
    const p = trail.pts, [cr, cg, cb] = trail.tint;
    trail.o.visible = on;
    if (!on) { p.length = 0; return; }
    p.unshift(R.hilt.x, R.hilt.y, R.hilt.z, R.tip.x, R.tip.y, R.tip.z);
    p.length = Math.min(p.length, 54);
    const n = p.length / 6 - 1, pos = trail.o.geometry.attributes.position as THREE.BufferAttribute, col = trail.o.geometry.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < 8; i++) {
      const a = Math.min(i, n) * 6, b = Math.min(i + 1, n) * 6, f = (1 - i / 8) * 0.55;
      [[a, 0], [a, 3], [b, 3], [a, 0], [b, 3], [b, 0]].forEach(([o, e], j) => {
        pos.setXYZ(i * 6 + j, p[o + e], p[o + e + 1], p[o + e + 2]);
        const g = e ? f : f * 0.2;
        col.setXYZ(i * 6 + j, g * cr, g * cg, g * cb);
      });
    }
    pos.needsUpdate = col.needsUpdate = true;
  }
  private lettering(dt: number) {
    const tan = this.tan, D = 2.2, H = tan * D, W = H * this.cam.aspect, t = this.t, still = this.o.still;
    const g = this.wide ? this.logos.wide : this.logos.tall;
    (this.wide ? this.logos.tall : this.logos.wide).visible = false;
    g.visible = this.stop === 0;
    if (g.visible) {
      const s = (W * 2 * (this.wide ? 0.8 : 0.88)) / g.userData.w;
      g.scale.setScalar(s);
      g.position.set(0, H * (this.wide ? 0.68 : 0.76), -D);
      g.rotation.set(0.12, still ? 0 : Math.sin(t * 0.7) * 0.16, 0);
      g.children.forEach((w) => w.children.forEach((c) => {
        const n = c.userData.n as number, u = still ? 1 : Math.max(0, Math.min(1, (this.boot - 1.55 - n * 0.045) / 0.35));
        // flat while the picture is 8-bit, thick once it is not
        c.scale.z = this.boot < 1.5 ? 0.02 : 0.3 + 0.7 * u;
        c.rotation.y = this.boot < 1.5 || u === 1 ? 0 : (1 - u) * Math.PI * 2;
        c.position.y = still || u < 1 ? 0 : Math.max(0, Math.sin(t * 2.2 - n * 0.42) - 0.75) * 5;
      }));
    }
    const w = this.shout;
    if (w) {
      w.t += dt;
      const u = Math.min(1, w.t / 0.14), out = Math.max(0, (w.t - w.len) / 0.18), s = Math.min((W * 2 * (this.wide ? 0.62 : 0.86)) / w.g.userData.w, H * 0.055);
      w.g.scale.setScalar(s * (1 + (1 - u) * 1.1) * (1 - Math.min(1, out)) + 1e-5);
      w.g.position.set(0, H * (this.act?.dir === -1 ? 0.6 : 0.54), -D);
      w.g.rotation.set(0.1, (1 - u) * 1.2 + Math.sin(t * 5) * 0.08, -0.05);
      if (out >= 1) { w.g.visible = false; this.shout = undefined; }
    }
  }
  /** Where each label was last put. */
  private put = new WeakMap<HTMLElement, string>();
  private pins() {
    const on = STOPS[this.stop] === "arena" && this.view.open;
    if (!on) return;
    const at: [StopId, number, number, number][] = [
      ["about", this.x[0], 2.35 + UP, 0], ["experience", BOARD_X[1], 1.15, BOARD_Z], ["projects", 0, SCREEN_AT.y - 1.4, SCREEN_AT.z + 0.4],
      ["trophies", TABLE.x, this.wide ? 2.2 : -0.3, this.wide ? TABLE.z : 1.6], ["contact", PODIUM.x, this.wide ? 1.75 : -0.3, this.wide ? PODIUM.z : 1.6],
    ];
    const { w, h } = this.css, put: [number, number, number][] = [];
    const short = this.wide && h <= 480; // a phone on its side: the prompt is one line on top, and the floor is lower
    // measure them all, then move them all: taking turns makes the browser lay out the page every time
    const els = at.map(([id]) => { const el = this.o.pin(id); return el && { el, w: el.offsetWidth, h: el.offsetHeight }; });
    for (const [i, [, x, y, z]] of at.entries()) {
      const e = els[i];
      if (!e) continue;
      v.set(x, y, z).project(this.cam);
      const half = e.w / 2 + 8;
      const inside = (x: number) => Math.max(half, Math.min(w - half, x));
      let px = inside((v.x * 0.5 + 0.5) * w);
      let py = Math.max(130, Math.min(h - (short ? 100 : 170), (0.5 - v.y * 0.5) * h));
      // labels never sit on each other: the later one moves up, or aside when there is no room above
      for (const [ox, oy, oh] of put) {
        if (Math.abs(ox - px) >= half + oh || Math.abs(oy - py) >= e.h + 12) continue;
        py = Math.max(short ? 130 : e.h + 64, oy - e.h - 14);
        if (Math.abs(oy - py) < e.h + 12) px = inside(ox + (px < ox ? -1 : 1) * (half + oh));
      }
      put.push([px, py, half]);
      const to = `translate(${Math.round(px)}px, ${Math.round(py)}px) translate(-50%, -100%)`;
      if (this.put.get(e.el) !== to) { this.put.set(e.el, to); e.el.style.transform = to; }
    }
  }

  // ---------------------------------------------------------------- loop
  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
    if (!w || !h) return;
    this.css = { w, h };
    // same rule as the media query in arcade.css; a phone on its side counts as wide
    this.wide = w / h > 1 && (w >= 820 || h <= 480);
    // whole device pixels per game pixel, about 240 lines on the short side
    const px = Math.max(1, Math.round((Math.min(w, h) * dpr) / 236)), lw = Math.ceil((w * dpr) / px), lh = Math.ceil((h * dpr) / px);
    this.screen.size(lw, lh);
    this.r.setPixelRatio(1);
    this.r.setSize(lw * px, lh * px, false);
    this.cam.aspect = w / h;
    this.cam.fov = FOV[this.wide ? 0 : 1];
    this.dirty = true;
  }
  awake(on: boolean) { this.live = on; this.last = 0; }

  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop);
    if (!this.live) return;
    if (this.o.still && !this.dirty) return;
    // thirty frames a second, like the original hardware on a good day
    if (now < this.due) return;
    this.due = Math.max(this.due + 1000 / 30, now - 1000 / 30) ;
    const dt = this.last ? Math.min(0.06, (now - this.last) / 1000) : 1 / 30;
    this.last = now;
    this.tick(dt);
  };
  tick(dt: number) {
    const still = this.o.still;
    const real = dt, quiet = this.act?.m.hush, at = this.act?.t ?? 0;
    this.sfx.hush = !!quiet && at > quiet[0] && at < quiet[1];
    if (this.freeze > 0) { this.freeze -= dt; dt *= 0.05; }
    this.t += dt;
    U.uTime.value = still ? 0 : this.t;
    if (this.boot < 9) {
      this.boot += dt;
      const g = this.boot < 0.85 ? 0 : this.boot < 1.5 ? 1 : 2;
      if (g !== this.view.gen) { this.emit({ gen: g }); this.flash = 0.7; }
    }
    this.flash = Math.max(0, this.flash - dt * 3.4);
    this.ink = Math.max(0, this.ink - real);
    this.screen.u.uInk.value = this.ink > 0 ? 1 : 0;
    this.screen.u.uWhite.value = this.flash;
    this.screen.u.uGen.value = this.view.gen;
    this.tempo(dt);
    this.fight(dt);
    const a = this.act, back = a?.dir === -1 ? 1 : 0;
    this.screen.u.uRew.value += (back - this.screen.u.uRew.value) * Math.min(1, dt * 12);
    this.o.onMove(a ? a.to - 1 + Math.min(1, a.t / a.m.end) : this.stop, a?.dir ?? 0);
    this.camera(dt);
    this.world(dt);
    this.lettering(dt);
    this.pins();
    this.screen.draw(this.r, this.scene, this.cam, this.stop === 0 || !!this.shout);
    this.dirty = false;
  }
  private flash = 0;

  dispose() {
    cancelAnimationFrame(this.raf);
    this.sfx.dispose();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const k = m.material as Mat | undefined;
      (k?.uniforms?.uMap?.value as THREE.Texture | undefined)?.dispose();
      k?.dispose?.();
    });
    this.screen.rt.dispose();
    this.r.dispose();
  }
}
