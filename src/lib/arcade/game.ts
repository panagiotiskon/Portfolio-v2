// The console. Owns the renderer and the loop.
// React tells it which stage to show; it reports back what the menus need to know.
import * as THREE from "three";
import type { StopId } from "../en-garde/content";
import { Bout } from "./bout";
import { Camera } from "./camera";
import { Cast, type Players } from "./cast";
import { Effects } from "./effects";
import { buildHall, TROPHIES } from "./hall";
import { Hotspots } from "./hotspots";
import { Lettering } from "./lettering";
import { approach, isDuring, type Moment, type Reactions } from "./moves";
import { Pins } from "./pins";
import { mat, Screen, U, type Mat } from "./ps1";
import { makeBug, makePanos, makeRef } from "./rig";
import { BigScreen } from "./screen";
import { Sfx, type Cue } from "./sfx";
import { STOPS, type Hit, type View } from "./stages";
import { loadLettering, toTexture } from "./tex";
import { Venue } from "./venue";

const FRAME_MS = 1000 / 30;
const SHORT_SIDE_LINES = 236;
const BOOT = { sixteenBit: 0.85, polygons: 1.5, done: 2, over: 9 };
const REACTIONS: Record<keyof Reactions, { seconds: number; sound: Cue }> = {
  panos: { seconds: 1.4, sound: "blip" },
  bug: { seconds: 0.9, sound: "steal" },
  referee: { seconds: 1.2, sound: "blip" },
  duck: { seconds: 0.8, sound: "quack" },
  screen: { seconds: 1, sound: "cheer" },
};
const isReaction = (action: string): action is keyof Reactions => action in REACTIONS;

type Options = {
  reducedMotion: boolean;
  stop: number;
  onView: (view: View) => void;
  pin: (stage: StopId) => HTMLElement | null;
  onMove: (at: number, direction: number) => void;
  /** The page has moved on: stop building. */
  gone: () => boolean;
};
type Parts = { renderer: THREE.WebGLRenderer; scene: THREE.Scene; players: Players; venue: Venue };

/** Let the page breathe between two long jobs. */
const breath = () => new Promise<void>((resolve) => setTimeout(resolve));

export class Game {
  readonly sfx = new Sfx();
  private renderer: THREE.WebGLRenderer;
  private screen = new Screen();
  private scene: THREE.Scene;
  private venue: Venue;
  private camera: Camera;
  private cast: Cast;
  private effects: Effects;
  private lettering: Lettering;
  private hotspots: Hotspots;
  private pins: Pins;
  private bout: Bout;

  private animationFrame = 0;
  private lastFrameAt = 0;
  private nextFrameAt = 0;
  private needsRepaint = true;
  private isAwake = true;
  private bootTime: number;
  private view: View;

  /** Builds everything in small helpings, so the page stays responsive meanwhile. Null if it is no longer wanted. */
  static async create(canvas: HTMLCanvasElement, options: Options) {
    await loadLettering();
    if (options.gone()) return null;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    const quit = () => {
      renderer.dispose();
      return null;
    };
    // materials draw in the order they are made, so keep this one
    const scene = new THREE.Scene();
    const bigScreen = new BigScreen();
    await breath();
    const panos = makePanos();
    await breath();
    const bug = makeBug();
    const referee = makeRef();
    await breath();
    if (options.gone()) return quit();
    const smallScale = new THREE.Matrix4().makeScale(0.8, 0.8, 0.8);
    const cup = new THREE.Mesh(TROPHIES[3]().place(smallScale).build(), mat());
    scene.add(cup);
    const bigScreenTexture = toTexture(bigScreen.cv);
    const venue = new Venue(buildHall(scene, bigScreenTexture), bigScreen, bigScreenTexture);
    await breath();
    if (options.gone()) return quit();
    const game = new Game(canvas, options, { renderer, scene, players: { panos, bug, referee, cup }, venue });
    await game.compileShaders();
    game.start();
    return game;
  }

  private constructor(
    private canvas: HTMLCanvasElement,
    private options: Options,
    { renderer, scene, players, venue }: Parts,
  ) {
    const { reducedMotion, stop } = options;
    this.renderer = renderer;
    this.scene = scene;
    this.venue = venue;
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.autoClear = false;
    renderer.setClearColor(U.uFog.value, 1);

    this.camera = new Camera(reducedMotion);
    scene.add(this.camera.lens);
    this.cast = new Cast(scene, players, reducedMotion);
    this.effects = new Effects(scene, this.screen.u);
    this.lettering = new Lettering(this.camera);
    this.hotspots = new Hotspots(scene, venue.hall, this.cast);
    this.pins = new Pins(options.pin);

    const skipBoot = reducedMotion || stop > 0;
    this.bootTime = skipBoot ? BOOT.over : 0;
    this.view = { stop: STOPS[stop], open: false, score: [0, 0], lamp: null, steal: "", shout: "", gen: skipBoot ? 2 : 0 };
    this.bout = new Bout(
      {
        reducedMotion,
        cast: this.cast,
        effects: this.effects,
        camera: this.camera,
        lettering: this.lettering,
        venue,
        sfx: this.sfx,
        tell: (change) => this.updateView(change),
        aimCamera: (seconds) => this.aimCamera(seconds),
      },
      stop,
    );
    this.bout.settle();
    this.resize();
    this.aimCamera(0);
  }

  /** Shaders are compiled off the main thread where the browser can. Not worth waiting for long: the first frame would do it. */
  private async compileShaders() {
    this.renderer.setRenderTarget(this.screen.rt);
    const compiled = this.renderer.compileAsync(this.scene, this.camera.lens).catch(() => null);
    this.renderer.setRenderTarget(null);
    const timeout = new Promise((resolve) => setTimeout(resolve, 1500));
    await Promise.race([compiled, timeout]);
  }

  private start() {
    if (this.options.gone()) return;
    this.resize();
    this.animationFrame = requestAnimationFrame(this.loop);
  }

  private updateView(change: Partial<View>) {
    this.view = { ...this.view, ...change };
    this.needsRepaint = true;
    this.options.onView(this.view);
  }

  private aimCamera(seconds: number) {
    this.camera.startFlight(seconds);
    this.needsRepaint = true;
    if (this.camera.flightProgress === 1 && !this.view.open) this.updateView({ open: true });
  }

  go(to: number) {
    if (to === this.bout.stageIndex) return;
    this.bootTime = Math.max(this.bootTime, BOOT.polygons);
    this.bout.go(to);
  }

  /** Scrolling: `seconds` of fight, as a distance. `held` is a finger on the glass, which can also stop time. */
  push(seconds: number, held = false) {
    this.bout.tempo.push(seconds, held);
  }
  release() {
    this.bout.tempo.held = false;
  }
  rush() {
    this.bout.tempo.hurrying = true;
  }
  skip() {
    this.bootTime = Math.max(this.bootTime, BOOT.done);
    if (this.bout.touch) this.bout.finishTouch();
  }

  setJob(job: number) {
    if (job === this.venue.job) return;
    this.venue.job = job;
    this.sfx.play("blip");
    if (this.bout.stage === "experience" && !this.bout.touch) this.aimCamera(0.5);
  }

  setProject(project: number) {
    const { venue } = this;
    if (project === venue.project) return;
    venue.project = project;
    this.sfx.play("blip");
    if (venue.show.kind !== "project") return;
    venue.showProject(this.bout.time, this.options.reducedMotion);
    venue.hype = 0.8;
    this.needsRepaint = true;
  }

  setRow(row: number) {
    if (row === this.venue.trophyRow) return;
    this.venue.trophyRow = row;
    this.sfx.play("blip");
    if (this.bout.stage === "trophies" && !this.bout.touch) this.aimCamera(0.55);
  }

  sound(on: boolean) {
    this.sfx.toggle(on);
    if (on) this.sfx.play("boot");
  }

  pointer(x: number, y: number) {
    this.camera.pointAt(x, y);
  }

  private hotspotAt(x: number, y: number) {
    if (this.bout.stage === "title" || this.bout.touch) return null;
    return this.hotspots.pick(x, y, this.camera.lens, this.bout.stage);
  }

  hover(x: number, y: number): Hit | null {
    const hotspot = this.hotspotAt(x, y);
    if (this.hotspots.highlight(hotspot)) this.needsRepaint = true;
    return hotspot?.hit ?? null;
  }

  press(x: number, y: number): Hit | null {
    if (this.bout.touch || this.bootTime < BOOT.done) {
      this.skip();
      return null;
    }
    const hit = this.hotspotAt(x, y)?.hit ?? null;
    if (hit?.act) this.react(hit.act);
    return hit;
  }

  private react(action: string) {
    if (action === "crowd") {
      this.venue.startWave();
      this.sfx.play("cheer");
    }
    if (!isReaction(action)) return;
    const { seconds, sound } = REACTIONS[action];
    this.bout.reactions[action] = seconds;
    if (action === "bug") this.cast.bug.mood("ouch");
    this.sfx.play(sound);
  }

  // ---------------------------------------------------------------- loop
  resize() {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    if (!width || !height) return;
    this.camera.fit(width, height);
    // whole device pixels per game pixel, about 240 lines on the short side
    const deviceRatio = Math.min(2, window.devicePixelRatio || 1);
    const pixelSize = Math.max(1, Math.round((Math.min(width, height) * deviceRatio) / SHORT_SIDE_LINES));
    const columns = Math.ceil((width * deviceRatio) / pixelSize);
    const lines = Math.ceil((height * deviceRatio) / pixelSize);
    this.screen.size(columns, lines);
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(columns * pixelSize, lines * pixelSize, false);
    this.needsRepaint = true;
  }

  awake(on: boolean) {
    this.isAwake = on;
    this.lastFrameAt = 0;
  }

  private loop = (now: number) => {
    this.animationFrame = requestAnimationFrame(this.loop);
    if (!this.isAwake) return;
    if (this.options.reducedMotion && !this.needsRepaint) return;
    // thirty frames a second, like the original hardware on a good day
    if (now < this.nextFrameAt) return;
    this.nextFrameAt = Math.max(this.nextFrameAt + FRAME_MS, now - FRAME_MS);
    const dt = this.lastFrameAt ? Math.min(0.06, (now - this.lastFrameAt) / 1000) : FRAME_MS / 1000;
    this.lastFrameAt = now;
    this.tick(dt);
  };

  tick(realDt: number) {
    const { bout, camera, effects, lettering, screen } = this;
    const { reducedMotion } = this.options;
    this.sfx.hush = !!bout.touch && isDuring(bout.touch.move.hush, bout.touch.time);

    const dt = bout.advanceClock(realDt);
    U.uTime.value = reducedMotion ? 0 : bout.time;
    this.stepBoot(dt);
    effects.stepFilm(dt, realDt);
    screen.u.uGen.value = this.view.gen;

    bout.step(dt);
    const rewinding = bout.touch?.direction === -1;
    const onTitle = bout.stage === "title";
    screen.u.uRew.value = approach(screen.u.uRew.value, rewinding ? 1 : 0, Math.min(1, dt * 12));
    this.reportProgress();

    this.stepCamera(dt);
    this.stepWorld(dt);
    lettering.step(dt, bout.time, { onTitle, reducedMotion, bootTime: this.bootTime, rewinding });
    if (bout.stage === "arena" && this.view.open) this.pins.place(camera, bout.places.panos);
    screen.draw(this.renderer, this.scene, camera.lens, onTitle || lettering.shouting);
    this.needsRepaint = false;
  }

  private stepBoot(dt: number) {
    if (this.bootTime >= BOOT.over) return;
    this.bootTime += dt;
    const generation = this.consoleGeneration();
    if (generation === this.view.gen) return;
    this.updateView({ gen: generation });
    this.effects.blink();
  }

  private consoleGeneration() {
    if (this.bootTime < BOOT.sixteenBit) return 0;
    return this.bootTime < BOOT.polygons ? 1 : 2;
  }

  private reportProgress() {
    const { touch, stageIndex } = this.bout;
    if (!touch) return this.options.onMove(stageIndex, 0);
    const progress = Math.min(1, touch.time / touch.move.end);
    this.options.onMove(touch.leadsTo - 1 + progress, touch.direction);
  }

  private stepCamera(dt: number) {
    const { bout, camera, cast } = this;
    if (bout.touch) {
      const places = { panos: cast.panos.rig.root.position.x, bug: cast.bug.rig.root.position.x };
      camera.followTouch(bout.touch, bout.stage, places, dt);
    } else {
      this.stepFlight(dt);
    }
    camera.applyToLens(dt, bout.time);
  }

  private stepFlight(dt: number) {
    const { bout, camera, venue } = this;
    const wasFlying = camera.flightProgress < 1;
    const subject = { creep: bout.creep, job: venue.job, trophy: venue.hall.trophies[venue.trophyRow] };
    camera.showStage(bout.stage, subject, dt, bout.time, bout.tempo.value);
    if (!wasFlying) return;
    if (camera.flightProgress === 1) bout.tempo.hurrying = false;
    if (camera.flightProgress > 0.6 && !this.view.open) this.updateView({ open: true });
  }

  private stepWorld(dt: number) {
    const { bout, camera, cast, effects, venue } = this;
    const { stage, time, touch, places, score, reactions, robbed } = bout;
    const { reducedMotion } = this.options;
    const now: Moment = {
      stage,
      time,
      touch,
      places,
      score,
      reactions,
      robbed,
      reducedMotion,
      lamp: this.view.lamp,
      ended: stage === "contact" && !touch,
      repaint: this.needsRepaint,
    };
    venue.step(dt, now, camera.lens);
    cast.step(dt, now);
    effects.step(dt, time, { reducedMotion, onTitle: stage === "title" && !touch, lens: camera.lens });
    const bugSlashes = !!touch && isDuring(touch.move.slash, touch.time);
    effects.drawTrails(cast.panos.rig, !!touch, cast.bug.rig, bugSlashes);
  }

  dispose() {
    cancelAnimationFrame(this.animationFrame);
    this.sfx.dispose();
    this.scene.traverse((object) => {
      const { geometry, material } = object as THREE.Mesh<THREE.BufferGeometry, Mat>;
      geometry?.dispose();
      const texture: THREE.Texture | undefined = material?.uniforms?.uMap?.value;
      texture?.dispose();
      material?.dispose?.();
    });
    this.screen.rt.dispose();
    this.renderer.dispose();
  }
}
