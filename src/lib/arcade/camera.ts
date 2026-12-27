import * as THREE from "three";
import type { StopId } from "../en-garde/content";
import { BOARD_X, BOARD_Z, JOB_BOARDS, PISTE_LIFT, PODIUM, SCREEN_AT, TABLE } from "./hall";
import { approach, ease, ramp01, type Places, type Shot, type Touch } from "./moves";
import { SIDE } from "./stages";
import { rnd } from "./tex";

/** Vertical field of view, wide and tall pictures. */
const FIELD_OF_VIEW = { wide: 45, tall: 60 };
const MAX_TOUCH_DISTANCE = 9.6;
const MAX_TOUCH_YAW_TALL = 1.3;

type StageShot = Shot & { panel?: "l" | "r" };
type Subject = { creep: number; job: number; trophy: THREE.Object3D };
type Framing = { position: THREE.Vector3; lookAt: THREE.Vector3; offset: THREE.Vector2 };

const newFraming = (): Framing => ({ position: new THREE.Vector3(), lookAt: new THREE.Vector3(), offset: new THREE.Vector2() });

function stageShot(stage: StopId, wide: boolean, { creep, job, trophy }: Subject): StageShot {
  switch (stage) {
    case "title":
      return {
        at: [wide ? 0.1 : 0.04, (wide ? 1.44 : 1.36) + PISTE_LIFT, 0],
        yaw: 0.1,
        pitch: 0.03,
        width: wide ? 1.75 : 1.12,
        height: wide ? 0.94 : 1.04,
      };
    case "arena":
      return { at: [0, wide ? 3.25 : 2.7, -1.5], yaw: 0, pitch: 0.15, width: wide ? 9.3 : 3.6, height: 4.6 };
    // make room for the Bug when it comes creeping in
    case "about":
      return {
        at: [-1.42 + creep * 0.84, (wide ? 1.12 : 1.2) + PISTE_LIFT, 0.1],
        yaw: 0.3 - creep * 0.2,
        pitch: 0.03,
        width: 1.15 + creep * 0.8,
        height: wide ? 1.32 : 1.14,
        panel: SIDE.about,
      };
    case "experience":
      return {
        at: [BOARD_X[JOB_BOARDS[job]], 1.0, BOARD_Z],
        yaw: job ? -0.16 : 0.16,
        pitch: 0.07,
        width: 1.95,
        height: 1.3,
        panel: SIDE.experience,
      };
    case "projects":
      return {
        at: [0, SCREEN_AT.y + 0.25, SCREEN_AT.z],
        yaw: -0.05,
        pitch: -0.1,
        width: wide ? 4.2 : 2.95,
        height: 2.75,
        panel: SIDE.projects,
      };
    case "trophies": {
      const { x, y, z } = trophy.getWorldPosition(new THREE.Vector3());
      return { at: [x, y + 0.3, z], yaw: TABLE.yaw - 0.1, pitch: 0.14, width: 1.15, height: 0.76, panel: SIDE.trophies };
    }
    case "contact":
      return {
        at: [PODIUM.x, wide ? 1.7 : 1.8, PODIUM.z],
        yaw: PODIUM.yaw,
        pitch: 0.02,
        width: 2.35,
        height: 2.1,
        panel: SIDE.contact,
      };
  }
}

export class Camera {
  readonly lens = new THREE.PerspectiveCamera(FIELD_OF_VIEW.wide, 1, 0.1, 60);
  wide = true;
  picture = { width: 1, height: 1 };
  shake = 0;
  private pointer = { x: 0, y: 0, smoothX: 0, smoothY: 0 };
  private flight = { ...newFraming(), progress: 1, seconds: 1, lift: 0 };
  private current = { ...newFraming(), roll: 0 };

  constructor(private reducedMotion: boolean) {
    this.current.position.set(0, 1.5, 4);
  }

  get tanHalfView() {
    return Math.tan((this.lens.fov / 2) * (Math.PI / 180));
  }
  get flightProgress() {
    return this.flight.progress;
  }

  fit(width: number, height: number) {
    this.picture = { width, height };
    // same rule as the media query in arcade.css; a phone on its side counts as wide
    this.wide = width / height > 1 && (width >= 820 || height <= 480);
    this.lens.aspect = width / height;
    this.lens.fov = this.wide ? FIELD_OF_VIEW.wide : FIELD_OF_VIEW.tall;
  }

  pointAt(x: number, y: number) {
    this.pointer.x = x;
    this.pointer.y = y;
  }

  startFlight(seconds: number) {
    const { flight, current } = this;
    flight.position.copy(current.position);
    flight.lookAt.copy(current.lookAt);
    flight.offset.copy(current.offset);
    flight.seconds = seconds || 1;
    flight.progress = this.reducedMotion || !seconds ? 1 : 0;
    flight.lift = Math.min(1.2, flight.position.distanceTo(new THREE.Vector3(0, 2, 0)) * 0.1);
  }

  /** Stand far enough away that the shot fits in the part of the picture the menu leaves free. */
  private frame(shot: StageShot, stage: StopId, maxDistance = 99): Framing {
    const { position, lookAt, offset } = newFraming();
    const menuBeside = !!shot.panel && this.wide;
    const menuBelow = !!shot.panel && !this.wide;
    const freeWidth = menuBeside ? 0.54 : 1;
    const freeHeight = menuBelow ? 0.4 : 1;
    const distanceForHeight = shot.height / (this.tanHalfView * freeHeight);
    const distanceForWidth = shot.width / (this.tanHalfView * this.lens.aspect * freeWidth);
    const distance = Math.min(maxDistance, Math.max(distanceForHeight, distanceForWidth));

    lookAt.set(...shot.at);
    position.set(Math.sin(shot.yaw) * Math.cos(shot.pitch), Math.sin(shot.pitch), Math.cos(shot.yaw) * Math.cos(shot.pitch));
    position.multiplyScalar(distance).add(lookAt);
    position.y = Math.max(position.y, 0.25);

    if (menuBeside) offset.x = shot.panel === "r" ? 0.215 : -0.215;
    if (menuBelow) offset.y = 0.24;
    else if (stage === "arena" && !this.wide) offset.y = 0.05;
    return { position, lookAt, offset };
  }

  followTouch(touch: Touch, stage: StopId, places: Places, dt: number) {
    const { current } = this;
    const shot = touch.move.camera(touch.time, places.panos, places.bug);
    const { position, lookAt, offset } = this.frame(this.fitTouchShot(shot, touch), stage, MAX_TOUCH_DISTANCE);
    const nearStand = BOARD_Z + 0.4;
    if (position.z < nearStand) position.lerp(lookAt, 1 - nearStand / position.z);

    const isCut = shot.cut !== touch.cameraCut;
    const share = touch.time < 0.05 || isCut ? 1 : 1 - Math.exp(-dt * 14);
    touch.cameraCut = shot.cut;
    current.position.lerp(position, share);
    current.lookAt.lerp(lookAt, share);
    current.offset.lerp(offset, share);
    current.roll = approach(current.roll, shot.roll ?? 0, isCut ? 1 : 1 - Math.exp(-dt * 6));
  }

  private fitTouchShot(shot: Shot, touch: Touch): Shot {
    const zoom = this.touchZoom(touch);
    const [x, y, z] = shot.at;
    return {
      ...shot,
      at: [x, y + PISTE_LIFT, z],
      // never as far back as the near stand; a tall picture stands so far away that it cannot walk all the way round
      yaw: this.wide ? shot.yaw : Math.min(shot.yaw, MAX_TOUCH_YAW_TALL),
      // on a tall screen the action keeps its width by standing back, but not all the way
      width: (this.wide ? shot.width : shot.width * 0.72) * zoom,
      height: shot.height * zoom,
    };
  }

  private touchZoom({ move, time }: Touch) {
    if (move.houseLight) return 1;
    // wide while they stalk each other, closer for the strike, then back to see what it did
    const closing = ramp01(move.hit - 0.5, move.hit, time);
    const backingOff = ramp01(move.hit, move.hit + 0.4, time);
    return 1.32 - 0.24 * closing * closing + 0.28 * backingOff;
  }

  showStage(stage: StopId, subject: Subject, dt: number, time: number, speed: number) {
    const { current, flight } = this;
    const shot = stageShot(stage, this.wide, subject);
    current.roll *= Math.exp(-dt * 6);
    if (!this.reducedMotion) this.sway(shot, stage, dt, time);

    const { position, lookAt, offset } = this.frame(shot, stage);
    if (flight.progress === 1) {
      current.position.copy(position);
      current.lookAt.copy(lookAt);
      current.offset.copy(offset);
      return;
    }
    flight.progress = Math.min(1, flight.progress + (dt * Math.max(1, speed)) / flight.seconds);
    const share = ease(flight.progress);
    current.position.lerpVectors(flight.position, position, share);
    current.position.y += Math.sin(share * Math.PI) * flight.lift;
    current.lookAt.lerpVectors(flight.lookAt, lookAt, share);
    current.offset.lerpVectors(flight.offset, offset, share);
  }

  private sway(shot: StageShot, stage: StopId, dt: number, time: number) {
    const { pointer } = this;
    const share = Math.min(1, dt * 4);
    pointer.smoothX = approach(pointer.smoothX, pointer.x, share);
    pointer.smoothY = approach(pointer.smoothY, pointer.y, share);

    const pointerReach = stage === "arena" ? 0.32 : 0.09;
    const drift = stage === "title" || stage === "arena" ? 0.07 : 0.03;
    shot.yaw += pointer.smoothX * pointerReach + Math.sin(time * 0.4) * drift;
    shot.pitch -= pointer.smoothY * 0.04;
  }

  applyToLens(dt: number, time: number) {
    const { lens, current } = this;
    const { width, height } = this.picture;
    lens.position.copy(current.position);
    if (this.shake > 0) {
      const shakeFrame = Math.floor(time * 60);
      lens.position.x += (rnd(shakeFrame) - 0.5) * this.shake;
      lens.position.y += (rnd(shakeFrame + 99) - 0.5) * this.shake;
      this.shake = Math.max(0, this.shake - dt * 0.9);
    }
    lens.lookAt(current.lookAt);
    lens.rotateZ(current.roll);
    lens.setViewOffset(width, height, current.offset.x * width, current.offset.y * height, width, height);
    lens.updateMatrixWorld();
  }
}
