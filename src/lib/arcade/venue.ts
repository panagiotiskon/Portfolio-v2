import * as THREE from "three";
import type { StopId } from "../en-garde/content";
import { BOARD_X, BOARD_Z, JOB_BOARDS, PODIUM, SCREEN_AT, TABLE, type Hall } from "./hall";
import { approach, TOUCHES, type Moment } from "./moves";
import { U, type Mat } from "./ps1";
import type { BigScreen, Show } from "./screen";

/** Light outside the spot, stage by stage. The spot itself is on whatever the stage shows. */
const HOUSE: Record<StopId, number> = {
  title: 0.36,
  arena: 0.9,
  about: 0.45,
  experience: 0.55,
  projects: 0.6,
  trophies: 0.45,
  contact: 0.45,
};
const NO_CONFETTI = 99;
const TOUCH_SEEN_FROM_NEAR_STAND = TOUCHES[2];
const point = new THREE.Vector3();
const viewMatrix = new THREE.Matrix4();

type ScoreboardPicture = { show: Show; score: [number, number]; time: number };

export class Venue {
  job = 0;
  project = 0;
  trophyRow = 3;
  hype = 0.3;
  cheeringSide = 0;
  show: Show = { kind: "versus" };
  private wave = -99;
  private podiumConfetti = NO_CONFETTI;
  private pisteConfetti = NO_CONFETTI;
  /** The scoreboard picture that is due. */
  private nextPicture: ScoreboardPicture | null = null;
  private frustum = new THREE.Frustum();

  constructor(
    readonly hall: Hall,
    private bigScreen: BigScreen,
    private bigScreenTexture: THREE.CanvasTexture,
  ) {
    hall.big.updateWorldMatrix(true, true);
  }

  blaze(light: number) {
    U.uHouse.value = light;
  }
  startWave() {
    this.wave = -13;
  }

  settle(stage: StopId, time: number, reducedMotion: boolean) {
    this.podiumConfetti = stage === "contact" ? 0 : NO_CONFETTI;
    this.cheeringSide = stage === "contact" ? -1 : 0;
    if (stage === "projects") {
      this.showProject(time, reducedMotion);
      this.hype = 0.9;
    } else if (stage === "contact") {
      this.show = { kind: "ko", at: time };
      this.hype = 1.2;
    } else {
      this.show = { kind: "versus" };
      this.hype = 0.3;
    }
  }

  showProject(time: number, reducedMotion: boolean) {
    this.show = { kind: "project", i: this.project, at: reducedMotion ? -9 : time };
  }

  step(dt: number, now: Moment, lens: THREE.Camera) {
    this.stepCrowd(dt, now);
    this.stepHouseLight(dt, now);
    this.stepSpots(dt, now);
    this.stepGlow(now);
    this.stepConfetti(dt, now);
    this.stepHands(dt, now);
    this.stepProps(dt, now);
    this.stepScoreboard(dt, now, lens);
  }

  private stepCrowd(dt: number, { stage, time, touch, reducedMotion }: Moment) {
    const { crowd, near, signs } = this.hall;
    const nearStandVisible = touch?.move === TOUCH_SEEN_FROM_NEAR_STAND;
    this.hype = approach(this.hype, stage === "contact" ? 0.8 : 0.16, Math.min(1, dt * 0.7));
    if (this.wave < 40) this.wave += dt * 9;

    crowd.u.uHype.value = reducedMotion ? 0 : this.hype;
    crowd.u.uSide.value = this.cheeringSide;
    crowd.u.uWave.value = this.wave;
    near.visible = nearStandVisible;
    crowd.near(nearStandVisible);
    signs.forEach((sign, i) => {
      const bounce = Math.abs(Math.sin(time * 4 + i * 2)) * (0.05 + this.hype * 0.12);
      sign.o.position.y = sign.y + (reducedMotion ? 0 : bounce);
      sign.o.rotation.z = Math.sin(time * 2 + i) * 0.08;
    });
  }

  /** Dark before the blade lands, bright when it does. Between touches the spot is on what the stage shows. */
  private stepHouseLight(dt: number, now: Moment) {
    const { touch, reducedMotion } = now;
    const afterHit = !!touch && touch.time > touch.move.hit;
    const speed = afterHit ? 2 : 5;
    U.uHouse.value = approach(U.uHouse.value, this.houseLight(now), reducedMotion ? 1 : Math.min(1, dt * speed));
  }

  private houseLight({ stage, touch }: Moment) {
    if (!touch) return HOUSE[stage];
    if (touch.move.houseLight) return touch.move.houseLight(touch.time);
    return touch.time < touch.move.hit ? 0.26 : 0.75;
  }

  private stepSpots(dt: number, now: Moment) {
    const { stage, touch, places, reducedMotion } = now;
    const share = reducedMotion ? 1 : Math.min(1, dt * 5);
    U.uSpot.value.lerp(this.spot(now), share);

    // follow spots: one on each fighter during a touch; between touches they also find the trophies and the podium
    let leftTarget = { x: -5.2, z: -0.2 };
    let rightTarget = { x: 5.2, z: -0.2 };
    if (touch) {
      leftTarget = { x: places.panos, z: 0 };
      rightTarget = { x: places.bug, z: 0 };
    } else if (stage === "trophies") leftTarget = TABLE;
    else if (stage === "contact") rightTarget = PODIUM;
    this.hall.beams.forEach((beam, i) => {
      const target = i === 0 ? leftTarget : rightTarget;
      beam.position.x = approach(beam.position.x, target.x, share);
      beam.position.z = approach(beam.position.z, target.z, share);
    });
  }

  private spot({ stage, touch, places }: Moment) {
    if (touch) {
      const halfDistance = Math.abs(places.bug - places.panos) / 2;
      return point.set((places.panos + places.bug) / 2, 0, Math.min(3, halfDistance + 0.7));
    }
    const spots: Record<StopId, [x: number, z: number, radius: number]> = {
      title: [0, 0, 1.6],
      arena: [0, 0, 3],
      about: [places.panos, 0, 1.1],
      experience: [BOARD_X[JOB_BOARDS[this.job]], BOARD_Z, 1.9],
      projects: [0, SCREEN_AT.z, 2.8],
      trophies: [TABLE.x, TABLE.z, 1.7],
      contact: [PODIUM.x, PODIUM.z, 1.9],
    };
    return point.set(...spots[stage]);
  }

  private stepGlow({ stage, time, touch }: Moment) {
    const { screen, sign, bulbs } = this.hall;
    // the scoreboard glows by itself, so on the title it steps back for the logo
    const glow = stage === "title" && !touch ? 0.4 : 1;
    const litBulbs = Math.floor(time * 5) % 2;
    (screen.material as Mat).uniforms.uColor.value.setScalar(glow);
    sign.uniforms.uColor.value.setScalar(glow);
    bulbs.forEach((bulb, i) => {
      bulb.uniforms.uColor.value.set(i === litBulbs ? "#fff3b0" : "#8a4a1a").multiplyScalar(glow);
    });
  }

  private stepConfetti(dt: number, now: Moment) {
    const { confetti, rain } = this.hall;
    const { stage, reducedMotion } = now;
    if (this.podiumConfetti < 20) this.podiumConfetti += dt;
    const podiumFalls = !reducedMotion && stage === "contact" && this.podiumConfetti <= 90;
    confetti.u.uAge.value = podiumFalls ? this.podiumConfetti % 7 : NO_CONFETTI;
    this.pisteConfetti = this.pisteConfettiAge(dt, now);
    rain.u.uAge.value = reducedMotion ? NO_CONFETTI : this.pisteConfetti;
  }

  private pisteConfettiAge(dt: number, { stage, touch }: Moment) {
    const knockout = touch?.move.ko;
    // over the piste from the fall on; what is still in the air when the podium comes up keeps falling
    if (touch && knockout) {
      const sinceStart = touch.time - knockout + 0.5;
      return sinceStart > 0 ? sinceStart * 1.15 : NO_CONFETTI;
    }
    if (touch || stage !== "contact") return NO_CONFETTI;
    return Math.min(NO_CONFETTI, this.pisteConfetti + dt);
  }

  private stepHands(dt: number, { stage, time, lamp, reactions, ended, reducedMotion }: Moment) {
    const { hands } = this.hall;
    hands[1].visible = !ended;
    hands.forEach((hand, i) => {
      const raised = lamp === i || reactions.screen > 0 || (stage === "contact" && i === 0);
      const bounce = reducedMotion ? 0 : Math.abs(Math.sin(time * 8)) * 0.35;
      const height = raised ? -0.7 + bounce : -1.6;
      const wave = Math.sin(time * (raised ? 10 : 1.6) + i * 2) * (raised ? 0.28 : 0.08);
      hand.position.y = approach(hand.position.y, height, reducedMotion ? 1 : Math.min(1, dt * 10));
      hand.rotation.z = reducedMotion ? 0 : wave;
    });
  }

  private stepProps(dt: number, { stage, time, reactions, reducedMotion }: Moment) {
    const { star, trophies, duck } = this.hall;
    star.rotation.y = reducedMotion ? 0 : time * (reactions.screen ? 9 : 1.8);
    trophies.forEach((trophy, row) => {
      const selected = stage === "trophies" && row === this.trophyRow;
      trophy.rotation.y = selected && !reducedMotion ? trophy.rotation.y + dt * 2.2 : 0;
      trophy.scale.setScalar(selected ? 1.25 : 1);
    });
    duck.scale.set(1, 1 - Math.sin(reactions.duck * 12) * reactions.duck * 0.35, 1);
    duck.rotation.y = -Math.PI / 2 + reactions.duck * 8;
  }

  private stepScoreboard(dt: number, { time, score, repaint }: Moment, lens: THREE.Camera) {
    const isNewPicture = Math.floor(time * 10) !== Math.floor((time - dt) * 10);
    if (isNewPicture || repaint) this.nextPicture = { show: this.show, score, time };
    // painted when the camera can see it; coming back into the picture it has what it would have had
    if (!this.nextPicture || !this.canSeeScreen(lens)) return;
    this.bigScreen.draw(this.nextPicture.show, this.nextPicture.score, this.nextPicture.time);
    this.bigScreenTexture.needsUpdate = true;
    this.nextPicture = null;
  }

  private canSeeScreen(lens: THREE.Camera) {
    viewMatrix.multiplyMatrices(lens.projectionMatrix, lens.matrixWorldInverse);
    return this.frustum.setFromProjectionMatrix(viewMatrix).intersectsObject(this.hall.screen);
  }
}
