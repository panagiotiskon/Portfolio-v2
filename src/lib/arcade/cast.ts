import * as THREE from "three";
import type { StopId } from "../en-garde/content";
import { makeShadow } from "./effects";
import { PISTE_LIFT, PISTE_Y, PODIUM } from "./hall";
import { ramp01, type Moment, type Touch } from "./moves";
import { POSES, type makeBug, type makePanos, type PoseName, type Rig } from "./rig";

/** Stages that show his face. Everywhere else, and in every touch, the mask is on. */
const BARE: StopId[] = ["title", "arena", "about", "contact"];
const REFEREE_X = 0.1;
const POSE_NUMBERS = 36;
const point = new THREE.Vector3();

export type Players = { panos: ReturnType<typeof makePanos>; bug: ReturnType<typeof makeBug>; referee: Rig; cup: THREE.Mesh };

export class Cast {
  readonly panos: Players["panos"];
  readonly bug: Players["bug"];
  readonly referee: Rig;
  private cup: THREE.Mesh;
  /** His sabre once it has left his hand. */
  private flyingSabre = new THREE.Group();
  private shadows: { mesh: THREE.Mesh; rig: Rig }[];
  /** The mask: 0 on, 1 off. */
  private maskOff = 1;

  constructor(
    scene: THREE.Scene,
    { panos, bug, referee, cup }: Players,
    private reducedMotion: boolean,
  ) {
    this.panos = panos;
    this.bug = bug;
    this.referee = referee;
    this.cup = cup;
    scene.add(panos.rig.root, bug.rig.root, referee.root);
    referee.root.position.set(REFEREE_X, 0, -1.75);
    referee.root.rotation.y = -Math.PI / 2;
    referee.root.scale.setScalar(1.02);
    this.shadows = [panos.rig, bug.rig, referee].map((rig) => ({ mesh: makeShadow(), rig }));
    // the same blade and hilt, without the hand
    const bladeAndHilt = bug.rig.weapon!.children.slice(0, 2);
    this.flyingSabre.add(...bladeAndHilt.map((part) => part.clone()));
    this.flyingSabre.visible = false;
    scene.add(...this.shadows.map(({ mesh }) => mesh), this.flyingSabre);
  }

  pose(rig: Rig, name: PoseName, dt: number, speed = 12) {
    const target = POSES[name];
    const share = this.reducedMotion ? 1 : 1 - Math.exp(-dt * speed);
    for (let i = 0; i < POSE_NUMBERS; i++) rig.now[i] += (target[i] - rig.now[i]) * share;
  }

  faceEachOther() {
    this.panos.rig.root.rotation.set(0, 0, 0);
    this.bug.rig.root.rotation.set(0, 0, 0);
  }

  standUp() {
    this.faceEachOther();
    for (const rig of [this.panos.rig, this.bug.rig]) {
      rig.squash = 1;
      rig.root.position.y = PISTE_Y;
      rig.root.position.z = 0;
    }
  }

  step(dt: number, now: Moment) {
    const { stage, time, touch, ended } = now;
    this.stepReferee(dt, now);
    this.stepSabres(touch, ended);
    this.stepCup(ended);
    this.stepMask(dt, touch ? touch.time > (touch.move.unmask ?? 99) : BARE.includes(stage));
    this.bug.live(time, dt, this.bugWingsOpen(now), this.reducedMotion);
    for (const rig of [this.panos.rig, this.bug.rig, this.referee]) rig.apply();
    for (const { mesh, rig } of this.shadows) this.placeShadow(mesh, rig, ended);
  }

  private stepReferee(dt: number, now: Moment) {
    this.referee.root.position.x = this.refereeX(now);
    this.pose(this.referee, this.refereePose(now), dt, 14);
    this.referee.yaw = this.reducedMotion ? 0 : Math.sin(now.time * 0.8) * 0.4;
  }

  private refereeX({ stage, touch }: Moment) {
    if (touch) return touch.move.refereeX ?? REFEREE_X;
    if (stage === "experience") return 3.3;
    return stage === "title" ? -6 : REFEREE_X;
  }

  private refereePose({ reactions, touch, lamp }: Moment): PoseName {
    if (reactions.referee) return "refCard";
    if (touch && touch.time < 0.4) return "refGo";
    if (lamp === 0) return "refL";
    return lamp === 1 ? "refR" : "ref";
  }

  private stepSabres(touch: Touch | null, ended: boolean) {
    const disarmed = this.flySabre(touch);
    this.panos.rig.weapon!.visible = !ended;
    this.bug.rig.weapon!.visible = !disarmed && !ended;
  }

  /** The Bug's sabre on its own: up, over and over, and into the piste, where it goes on humming for a while. */
  private flySabre(touch: Touch | null) {
    const sabre = this.flyingSabre;
    const disarm = touch?.move.disarm;
    if (!touch || !disarm || touch.time <= disarm.during[0]) {
      sabre.visible = false;
      return false;
    }
    const [start, landing] = disarm.during;
    const progress = ramp01(start, landing, touch.time);
    const sinceLanding = Math.max(0, touch.time - landing);
    const humming = Math.sin(sinceLanding * 55) * 0.13 * Math.exp(-sinceLanding * 5);
    const restingAngle = Math.PI + 0.24;
    const angle = restingAngle - (1 - progress) * disarm.turns * Math.PI * 2 + humming;

    // the point goes 6cm in; the group's origin is the hand
    const handToFloor = 0.86;
    const [toX, , toZ] = disarm.to;
    const [fromX, fromY, fromZ] = disarm.from;
    point.set(toX + Math.sin(angle) * handToFloor, PISTE_Y - Math.cos(angle) * handToFloor, toZ);
    sabre.visible = true;
    sabre.rotation.z = angle;
    sabre.position.set(fromX, fromY + PISTE_LIFT, fromZ).lerp(point, progress);
    sabre.position.y += Math.sin(progress * Math.PI) * disarm.height;
    return true;
  }

  private stepCup(ended: boolean) {
    const { cup } = this;
    const { rig } = this.panos;
    cup.visible = ended;
    cup.rotation.y = PODIUM.yaw;
    if (ended) rig.at("fh", cup.position).add(rig.at("rh", point)).multiplyScalar(0.5);
  }

  private stepMask(dt: number, takeOff: boolean) {
    const { mask } = this.panos;
    if (this.reducedMotion) this.maskOff = takeOff ? 1 : 0;
    else if (takeOff) this.maskOff = Math.min(1, this.maskOff + dt / 0.35);
    else this.maskOff = Math.max(0, this.maskOff - dt / 0.2);

    mask.visible = this.maskOff < 1;
    mask.position.set(-0.1 * this.maskOff, 0.5 * this.maskOff, 0);
    mask.rotation.z = this.maskOff * 0.9;
    mask.scale.setScalar(1 - 0.6 * this.maskOff ** 3);
  }

  private bugWingsOpen({ touch, reactions, robbed }: Moment) {
    if (!touch) return reactions.bug > 0 || robbed;
    const { hit, bugJump } = touch.move;
    return !!bugJump && touch.time > hit && touch.time < bugJump[1];
  }

  private placeShadow(mesh: THREE.Mesh, rig: Rig, ended: boolean) {
    const floor = this.floorUnder(rig, ended);
    const size = rig === this.bug.rig ? 1.15 : 0.9;
    const heightAboveFloor = rig.root.position.y - floor;
    rig.at("hip", point);
    mesh.position.set(point.x, floor + 0.02, point.z);
    mesh.scale.setScalar(Math.max(0.3, size - heightAboveFloor * 0.3));
  }

  private floorUnder(rig: Rig, ended: boolean) {
    if (rig === this.referee) return 0;
    if (!ended) return PISTE_Y;
    return rig === this.panos.rig ? 0.83 : 0.56;
  }
}
