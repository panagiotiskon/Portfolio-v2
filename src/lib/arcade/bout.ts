import * as THREE from "three";
import { GAME } from "../en-garde/content";
import type { Camera } from "./camera";
import type { Cast } from "./cast";
import type { Effects } from "./effects";
import { PISTE_LIFT, PISTE_Y, PODIUM, type Tone } from "./hall";
import type { Lettering } from "./lettering";
import {
  approach,
  arc,
  ease,
  isDuring,
  ramp01,
  sample,
  STEAL,
  TOUCHES,
  WALK_SECONDS,
  walkBetween,
  type Move,
  type Places,
  type Reactions,
  type Touch,
} from "./moves";
import { POSES, type Pose, type PoseName, type Rig } from "./rig";
import type { Sfx } from "./sfx";
import { STOPS, type View } from "./stages";
import { Tempo } from "./tempo";
import type { Venue } from "./venue";

/** Touches he has landed on reaching a stage. */
const touchesLanded = (stageIndex: number) => Math.max(0, stageIndex - 1);

const SECONDS_BEFORE_THEFT = 3.2;
const point = new THREE.Vector3();
const bugBlade = new THREE.Vector3();

type Crew = {
  reducedMotion: boolean;
  cast: Cast;
  effects: Effects;
  camera: Camera;
  lettering: Lettering;
  venue: Venue;
  sfx: Sfx;
  tell: (change: Partial<View>) => void;
  aimCamera: (seconds: number) => void;
};
type Walk = ReturnType<typeof walkBetween> & { time: number; startPoses: Touch["startPoses"]; from: Places };
type Theft = { time: number; startX: number; startPose: Pose; landed: boolean };

export class Bout {
  time = 0;
  score: [number, number] = [0, 0];
  touch: Touch | null = null;
  places: Places = { panos: -0.74, bug: 0.82 };
  reactions: Reactions = { panos: 0, bug: 0, referee: 0, duck: 0, screen: 0 };
  creep = 0;
  readonly tempo = new Tempo();
  private theft: Theft | null = null;
  private homecoming: Walk | null = null;
  private sinceArrival = 0;
  private freeze = 0;
  private stun = 0;
  private lastShout = "";

  constructor(
    private crew: Crew,
    public stageIndex: number,
  ) {}

  get stage() {
    return STOPS[this.stageIndex];
  }
  get robbed() {
    return !!this.theft?.landed;
  }
  private get onBeat() {
    return Math.floor(this.time * 3.4) % 2 === 1 && !this.crew.reducedMotion;
  }

  go(to: number) {
    // a change of mind in the middle of a touch turns the tape around
    if (this.touch && to === this.stageBehind(this.touch)) return this.turnAround(this.touch, to);

    const from = this.stageIndex;
    const canFight = !this.crew.reducedMotion && !this.touch;
    this.stageIndex = to;
    this.theft = null;
    this.homecoming = null;
    this.crew.cast.bug.rig.yaw = 0;
    this.tempo.hurrying = false;
    this.crew.sfx.play("whoosh");

    if (canFight && to === from - 1 && from > 1) return this.startRewind(from);
    // one stage forward is one touch; anything else is a plain walk
    if (canFight && to === from + 1 && touchesLanded(to) > 0) return this.startTouch(to);
    this.walk(from, to);
  }

  private stageBehind(touch: Touch) {
    return touch.direction > 0 ? touch.leadsTo - 1 : touch.leadsTo;
  }

  private turnAround(touch: Touch, to: number) {
    touch.direction = touch.direction > 0 ? -1 : 1;
    this.stageIndex = to;
    this.tempo.hurrying = false;
    this.updateRewindShout();
    this.crew.tell({ stop: this.stage, open: false });
  }

  private walk(from: number, to: number) {
    const { reducedMotion, effects, sfx, tell, aimCamera } = this.crew;
    const leavingTitle = from === 0;
    this.touch = null;
    this.updateRewindShout();
    this.settle(this.isOnPiste(from) && this.isOnPiste(to));
    tell({ stop: this.stage, open: false });
    aimCamera(leavingTitle ? 1.5 : 0.95);

    if (!leavingTitle || reducedMotion) return;
    effects.dim();
    if (to === 1) {
      effects.burst(point.set(0, 1.5 + PISTE_LIFT, 0.2), this.time);
      sfx.play("clash");
      this.shout(GAME.shout.go, "gold", 1.1);
    }
  }

  private startTouch(to: number) {
    const { panos, bug } = this.crew.cast;
    const touchNumber = touchesLanded(to);
    const move = TOUCHES[touchNumber - 1];
    this.score = [touchNumber - 1, touchNumber - 1];
    this.touch = {
      move,
      direction: 1,
      time: 0,
      startPoses: { panos: panos.rig.now.slice(), bug: bug.rig.now.slice() },
      startPlaces: { panos: move.panos[0][1], bug: move.bug[0][1] },
      played: new Set(),
      leadsTo: to,
    };
    this.faceEachOther();
    this.crew.tell({ stop: this.stage, open: false, lamp: null, steal: "", score: this.score });
    this.shout(touchNumber === 1 ? GAME.shout.go : "", "gold", 0.5);
  }

  /** One stage back: the touch that led here, in reverse, until the point is off the board again. */
  private startRewind(from: number) {
    const touchNumber = touchesLanded(from);
    const move = TOUCHES[touchNumber - 1];
    const [, panosX, panosPose] = move.panos[0];
    const [, bugX, bugPose] = move.bug[0];
    this.score = [touchNumber, touchNumber - 1];
    this.touch = {
      move,
      direction: -1,
      time: move.end,
      startPoses: { panos: POSES[panosPose].slice(), bug: POSES[bugPose].slice() },
      startPlaces: { panos: panosX, bug: bugX },
      played: this.everyCue(move),
      leadsTo: from,
    };
    this.faceEachOther();
    this.updateRewindShout();
    this.crew.cast.bug.mood("ouch");
    this.crew.tell({ stop: this.stage, open: false, lamp: null, steal: "", score: this.score });
  }

  private everyCue(move: Move) {
    const clashes = move.clash.map((_, i) => `clash${i}`);
    const thuds = (move.thuds ?? []).map((_, i) => `thud${i}`);
    return new Set(["hit", "ko", "slash", "glint", "stick", ...clashes, ...thuds]);
  }

  private faceEachOther() {
    this.crew.cast.panos.rig.yaw = 0;
    this.stun = 0;
    this.crew.cast.faceEachOther();
  }

  finishTouch() {
    // a photographer's flash between the last touch and the podium
    if (this.touch?.move.ko && this.touch.direction > 0) this.crew.effects.photo();
    this.touch = null;
    this.updateRewindShout();
    this.settle(this.isOnPiste(this.stageIndex));
    this.crew.aimCamera(0.95);
  }

  private isOnPiste(stageIndex: number) {
    return STOPS[stageIndex] !== "title" && STOPS[stageIndex] !== "contact";
  }

  settle(onFoot = false) {
    const { cast, effects, venue, reducedMotion, tell } = this.crew;
    const landed = touchesLanded(this.stageIndex);
    this.score = [landed, Math.max(0, landed - 1)];
    this.sinceArrival = 0;
    this.freeze = 0;
    cast.bug.mood("smug");
    if (reducedMotion) effects.dim();
    cast.standUp();
    if (onFoot && !reducedMotion) this.walkHome();
    else this.places = this.restingPlaces();
    venue.settle(this.stage, this.time, reducedMotion);
    tell({ score: this.score, lamp: null, steal: "" });
  }

  private walkHome() {
    const { panos, bug } = this.crew.cast;
    this.homecoming = {
      ...walkBetween(this.places, this.restingPlaces()),
      time: 0,
      from: this.places,
      startPoses: { panos: panos.rig.now.slice(), bug: bug.rig.now.slice() },
    };
  }

  private restingPlaces(): Places {
    switch (this.stage) {
      case "title":
        return { panos: -0.74, bug: 0.82 };
      case "arena":
        return { panos: -1.25, bug: 1.25 };
      // clear of the boards while those are being read
      case "experience":
        return { panos: 2.3, bug: 4.3 };
      default:
        return { panos: -1.6, bug: 1.6 };
    }
  }

  private shout(words: string, tone: Tone, seconds = 0.9) {
    this.crew.lettering.hush();
    if (!words || this.crew.reducedMotion) return;
    this.crew.lettering.shout(words, tone, seconds);
    this.lastShout = words;
    this.crew.tell({ shout: words });
  }

  private updateRewindShout() {
    if (this.touch?.direction === -1) this.shout(GAME.shout.back, "gold", 99);
    else if (this.lastShout === GAME.shout.back) this.shout("", "gold");
  }

  advanceClock(dt: number) {
    if (this.freeze > 0) {
      this.freeze -= dt;
      dt *= 0.05;
    }
    this.time += dt;
    return dt;
  }

  step(dt: number) {
    this.tempo.step(dt);
    this.stun = Math.max(0, this.stun - dt);
    this.stepReactions(dt);
    if (this.touch) this.playTouch(this.touch, dt);
    else if (this.stage === "contact") this.holdCeremony(dt);
    else this.waitForVisitor(dt);
  }

  private stepReactions(dt: number) {
    const bugWasReacting = this.reactions.bug > 0;
    for (const name of Object.keys(this.reactions) as (keyof Reactions)[]) {
      this.reactions[name] = Math.max(0, this.reactions[name] - dt);
    }
    if (bugWasReacting && !this.reactions.bug && !this.touch) this.crew.cast.bug.mood("smug");
  }

  private playTouch(touch: Touch, dt: number) {
    const { move, startPoses, startPlaces } = touch;
    const panos = this.crew.cast.panos.rig;
    const bug = this.crew.cast.bug.rig;

    touch.time = this.nextTouchTime(touch, dt);
    this.places = {
      panos: sample(move.panos, touch.time, startPoses.panos, startPlaces.panos, panos.now, 1),
      bug: sample(move.bug, touch.time, startPoses.bug, startPlaces.bug, bug.now, -1),
    };
    this.placeFighters(touch);
    this.playClashes(touch);
    this.playHit(touch);
    this.playFinale(touch);

    const finished = touch.direction > 0 ? touch.time >= move.end : touch.time <= 0;
    if (finished) this.finishTouch();
  }

  private nextTouchTime(touch: Touch, dt: number) {
    const { move, time, direction } = touch;
    const next = Math.max(0, time + direction * dt * this.playbackSpeed(touch));
    const landsThisFrame = time < move.hit && next > move.hit;
    return landsThisFrame ? move.hit : next;
  }

  private playbackSpeed({ move, time, direction }: Touch) {
    const moveRate = move.rate?.(time) ?? 1;
    const rewindRate = direction < 0 ? 2 : 1;
    const inSlowMotion = moveRate < 1 && !this.tempo.held;
    const tempo = inSlowMotion ? Math.max(1, this.tempo.value) : this.tempo.value;
    return moveRate * rewindRate * tempo;
  }

  private placeFighters({ move, time }: Touch) {
    const panos = this.crew.cast.panos.rig.root;
    const bug = this.crew.cast.bug.rig.root;

    panos.position.set(this.places.panos, PISTE_Y + arc(move.panosJump, time), 0);
    if (move.panosTurn) {
      const [start, end, angle] = move.panosTurn;
      panos.rotation.y = ease(ramp01(start, end, time)) * angle;
    }

    const [firstThud, secondThud] = move.thuds ?? [];
    const bounce = secondThud ? arc([firstThud, secondThud, move.ko ? 0.3 : 0.09], time) : 0;
    bug.position.set(this.places.bug, PISTE_Y + arc(move.bugJump, time) + bounce, 0);
    bug.rotation.y = 0;
    if (move.bugSpin) {
      const [start, end, turns] = move.bugSpin;
      if (time > start && time < end) bug.rotation.y = ((time - start) / (end - start)) * Math.PI * 2 * turns;
    }
    if (move.bugTumble) {
      // over backwards, round his middle and not round his shoes
      const [start, end, turns] = move.bugTumble;
      const angle = ramp01(start, end, time) * Math.PI * 2 * turns;
      bug.rotation.z = angle;
      bug.position.x += Math.sin(angle) * 0.9;
      bug.position.y += (1 - Math.cos(angle)) * 0.9;
    }
  }

  private playClashes(touch: Touch) {
    const { camera, effects, sfx } = this.crew;
    touch.move.clash.forEach((at, i) => {
      this.cue(
        touch,
        `clash${i}`,
        at,
        () => {
          effects.burst(this.bladesMeet(touch.move), this.time);
          sfx.play("clash");
          camera.shake = 0.07;
          this.freeze = 0.05;
        },
        () => effects.burst(this.bladesMeet(touch.move), this.time, 0.8),
      );
    });
  }

  private bladesMeet({ meet }: Move) {
    const { panos, bug } = this.places;
    if (meet) return point.set(panos + meet[0], meet[1] + PISTE_LIFT, meet[2]);
    return point.set((panos + bug) / 2, 1.62 + PISTE_LIFT, 0.15);
  }

  private playHit(touch: Touch) {
    this.cue(
      touch,
      "hit",
      touch.move.hit,
      () => this.scoreHit(touch),
      () => this.takeBackHit(touch),
    );
  }

  private cue(touch: Touch, name: string, at: number | undefined, play: () => void, undo?: () => void) {
    if (at === undefined) return;
    if (touch.time >= at && !touch.played.has(name)) {
      touch.played.add(name);
      play();
    } else if (touch.time < at && touch.played.delete(name)) {
      undo?.();
    }
  }

  private bladeTip(rig: Rig) {
    rig.apply();
    return point.copy(rig.tip).setZ(rig.tip.z + 0.15);
  }

  private scoreHit(touch: Touch) {
    const { cast, effects, camera, venue, sfx, tell } = this.crew;
    const landed = touchesLanded(touch.leadsTo);
    const isLastTouch = !!touch.move.ko;

    this.score = [landed, landed - 1];
    cast.bug.mood("ouch");
    effects.burst(this.bladeTip(cast.panos.rig), this.time, 3, "#c8ffd9");
    if (!isLastTouch) venue.blaze(1.25);
    camera.shake = isLastTouch ? 0.3 : 0.2;
    this.freeze = isLastTouch ? 0.34 : 0.13;
    if (touch.move.ink) effects.printInInk();
    venue.hype = 1.3;
    venue.cheeringSide = -1;
    venue.show = { kind: "touch", side: 0, at: this.time };
    sfx.play("touch");
    // the last one is not called before the Bug is down
    if (!isLastTouch) this.shout(GAME.shout.touch, "lime", 1);
    tell({ score: this.score, lamp: 0 });
  }

  private takeBackHit(touch: Touch) {
    const { cast, effects, venue, tell } = this.crew;
    const landed = touchesLanded(touch.leadsTo);
    // un-hit: the point goes back too
    this.score = [landed - 1, landed - 1];
    cast.bug.mood("smug");
    venue.show = { kind: "versus" };
    effects.burst(this.bladeTip(cast.panos.rig), this.time, 0.8);
    tell({ score: this.score, lamp: null });
  }

  /** What only the last touch has. Everything is read off its clock, so it also runs backwards. */
  private playFinale(touch: Touch) {
    const { cast, effects, camera, venue, sfx } = this.crew;
    const { move, time } = touch;

    if (isDuring(move.grind, time) && effects.grind(this.bladesCross(), this.time)) sfx.play("grind");

    this.cue(touch, "glint", move.glint?.[0], () => sfx.play("glint"));
    if (move.glint && isDuring(move.glint, time)) effects.glint(cast.panos.rig, ramp01(move.glint[0], move.glint[1], time));

    this.cue(touch, "slash", move.slash?.[0], () => sfx.play("slash"));
    move.thuds?.forEach((at, i) => {
      this.cue(touch, `thud${i}`, at, () => {
        camera.shake = i > 0 ? 0.08 : move.ko ? 0.3 : 0.12;
        sfx.play("thud");
      });
    });
    this.cue(
      touch,
      "ko",
      move.ko,
      () => this.callKnockout(),
      () => {
        venue.show = { kind: "touch", side: 0, at: this.time };
      },
    );
    this.cue(touch, "stick", move.disarm?.during[1], () => sfx.play("stick"));
  }

  private bladesCross() {
    const panos = this.crew.cast.panos.rig;
    const bug = this.crew.cast.bug.rig;
    // where the blades cross, about a third of the way up both
    bugBlade.copy(bug.hilt).lerp(bug.tip, 0.35);
    return point.copy(panos.hilt).lerp(panos.tip, 0.35).add(bugBlade).multiplyScalar(0.5);
  }

  private callKnockout() {
    const { venue, sfx } = this.crew;
    venue.show = { kind: "ko", at: this.time };
    venue.blaze(1.4);
    venue.hype = 1.7;
    venue.startWave();
    this.freeze = 0.08;
    sfx.play("ko");
    this.shout(GAME.shout.ko, "gold", 0.8);
  }

  private holdCeremony(dt: number) {
    const { cast } = this.crew;
    const panos = cast.panos.rig;
    const bug = cast.bug.rig;
    const bugReacting = this.reactions.bug > 0;
    // the ceremony: both look at the camera, wherever they were looking before
    panos.yaw = 0;
    bug.yaw = 0;
    this.standOnPodium(panos, 0, 0.8 + (this.onBeat ? 0.02 : 0), -Math.PI / 2);
    this.standOnPodium(bug, -1.2, 0.54, Math.PI / 2 + 0.25);
    cast.pose(panos, "cup", dt);
    cast.pose(bug, bugReacting ? "cheer" : "sulk", dt);
    if (!bugReacting) cast.bug.mood("ouch");
  }

  private standOnPodium({ root }: Rig, x: number, height: number, turn: number) {
    this.crew.venue.hall.podium.localToWorld(root.position.set(x, height, 0));
    root.rotation.y = PODIUM.yaw + turn;
  }

  private waitForVisitor(dt: number) {
    const { cast, reducedMotion } = this.crew;
    const panos = cast.panos.rig;
    const bug = cast.bug.rig;
    const bugReaction = this.reactions.bug;

    if (this.stage === "title") this.crossBlades(dt);
    else if (this.homecoming) this.playHomecoming(this.homecoming, dt);
    else this.spar(dt);

    const knockedUp = this.stun > 0.6 ? 0.16 : 0;
    const bugHop = Math.abs(Math.sin(bugReaction * 9)) * 0.3;
    panos.root.position.set(this.places.panos, PISTE_Y + knockedUp, 0);
    bug.root.position.set(this.places.bug, PISTE_Y + bugHop, 0);
    const turned = this.stage === "about" && !this.homecoming ? -0.75 : 0;
    panos.root.rotation.y = approach(panos.root.rotation.y, turned, reducedMotion ? 1 : Math.min(1, dt * 9));
    bug.root.rotation.y = bugReaction * 7;
    panos.yaw = approach(panos.yaw, this.panosLooksAt(), reducedMotion ? 1 : Math.min(1, dt * 8));
    bug.yaw = this.stage === "title" ? -0.85 : 0;

    this.creep = approach(this.creep, this.theft ? 1 : 0, Math.min(1, dt * 2.6));
    this.sinceArrival += dt;
    if (this.bugMaySteal()) this.theft = { time: 0, startX: this.places.bug, startPose: bug.now.slice(), landed: false };
  }

  private panosLooksAt() {
    if (this.stage === "about") return this.stun ? 0.7 : -0.42;
    return this.stage === "title" ? -0.6 : 0;
  }

  private bugMaySteal() {
    const [panosScore, bugScore] = this.score;
    const isReadingStage = this.stageIndex > 1 && this.stageIndex < 6;
    const isBehind = bugScore < panosScore;
    return !this.crew.reducedMotion && !this.theft && isReadingStage && isBehind && this.sinceArrival > SECONDS_BEFORE_THEFT;
  }

  private crossBlades(dt: number) {
    const { cast, effects, reducedMotion } = this.crew;
    const panosPushes = Math.floor(this.time * 1.1) % 2 === 1 && !reducedMotion;
    cast.pose(cast.panos.rig, panosPushes ? "lockPush" : "lock", dt, 9);
    cast.pose(cast.bug.rig, panosPushes ? "lock" : "lockPush", dt, 9);
    this.places = this.restingPlaces();
    effects.crossedBlades(this.time, reducedMotion, panosPushes);
  }

  private playHomecoming(walk: Walk, dt: number) {
    const { panos, bug } = this.crew.cast;
    walk.time += dt * Math.max(1, this.tempo.value);
    this.places = {
      panos: sample(walk.panos, walk.time, walk.startPoses.panos, walk.from.panos, panos.rig.now, 1),
      bug: sample(walk.bug, walk.time, walk.startPoses.bug, walk.from.bug, bug.rig.now, -1),
    };
    if (walk.time >= WALK_SECONDS) this.homecoming = null;
  }

  private spar(dt: number) {
    const { cast } = this.crew;
    if (this.theft) this.playTheft(this.theft, dt);
    else this.bounceOnGuard(dt);
    cast.pose(cast.panos.rig, this.panosSparringPose(), dt, this.stun > 0.5 ? 26 : 10);
  }

  private bounceOnGuard(dt: number) {
    const { cast, reducedMotion } = this.crew;
    const guard = this.onBeat ? "bob" : "guard";
    cast.pose(cast.bug.rig, this.reactions.bug ? "hit" : guard, dt);

    const home = this.restingPlaces();
    const drift = this.stage === "arena" && !reducedMotion ? Math.sin(this.time * 0.9) * 0.22 : 0;
    const share = reducedMotion ? 1 : Math.min(1, dt * 5);
    this.places.panos = approach(this.places.panos, home.panos + drift, share);
    this.places.bug = approach(this.places.bug, home.bug + drift, share);
  }

  private panosSparringPose(): PoseName {
    if (this.stun > 0.5) return "hit";
    if (this.reactions.panos > 0.5) return "salute";
    if (this.reactions.panos > 0) return "swish";
    if (this.stage === "about") return "pose";
    return this.onBeat ? "guard" : "bob";
  }

  private playTheft(theft: Theft, dt: number) {
    theft.time += dt;
    this.places.bug = sample(STEAL.bug, theft.time, theft.startPose, theft.startX, this.crew.cast.bug.rig.now, -1);
    if (theft.time >= STEAL.hit && !theft.landed) {
      theft.landed = true;
      this.scoreTheft();
    }
    if (theft.time >= STEAL.end) {
      this.theft = null;
      this.crew.tell({ lamp: null });
    }
  }

  private scoreTheft() {
    const { effects, camera, venue, sfx, tell } = this.crew;
    const [panosScore] = this.score;
    this.score = [panosScore, panosScore];
    this.stun = 1.1;
    venue.cheeringSide = 1;
    venue.hype = 0.9;
    sfx.play("steal");
    if (this.stage === "about") {
      const bug = this.crew.cast.bug.rig;
      bug.root.position.x = this.places.bug;
      effects.burst(this.bladeTip(bug), this.time, 0.8, "#ff8a95");
      camera.shake = 0.05;
    }
    tell({ score: this.score, lamp: 1, steal: GAME.steals[this.stage] ?? "" });
  }
}
