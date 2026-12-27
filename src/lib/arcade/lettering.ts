import * as THREE from "three";
import { GAME } from "../en-garde/content";
import type { Camera } from "./camera";
import { wordmark, type Tone } from "./hall";
import { ramp01 } from "./moves";

const DISTANCE = 2.2;
const LETTER_WIDTH = 8;
const LOGO_THICKENS_AT = 1.5;
const SHOUT_WAITS_FOR_CONTACT = 0.045;

type Shout = { mesh: THREE.Group; time: number; seconds: number };
type LogoState = { onTitle: boolean; reducedMotion: boolean; bootTime: number };

export class Lettering {
  private logos: Record<"wide" | "tall", THREE.Group>;
  private words = new Map<string, THREE.Group>();
  private current?: Shout;

  constructor(private camera: Camera) {
    this.logos = { wide: this.makeLogo(["FENCE THE BUG"]), tall: this.makeLogo(["FENCE", "THE BUG"]) };
  }

  private makeLogo(lines: string[]) {
    const logo = new THREE.Group();
    lines.forEach((words, lineIndex) => {
      const line = wordmark(words, "lime");
      line.position.y = -lineIndex * 10;
      for (const letter of line.children) letter.userData.order = lineIndex * 6 + letter.userData.i;
      logo.add(line);
    });
    logo.userData.width = Math.max(...lines.map((words) => words.length)) * LETTER_WIDTH;
    logo.visible = false;
    this.camera.lens.add(logo);
    return logo;
  }

  get shouting() {
    return !!this.current;
  }

  hush() {
    if (this.current) this.current.mesh.visible = false;
    this.current = undefined;
  }

  shout(words: string, tone: Tone, seconds: number) {
    const mesh = this.words.get(words) ?? this.makeShout(words, tone);
    this.current = { mesh, time: 0, seconds };
  }

  private makeShout(words: string, tone: Tone) {
    const mesh = wordmark(words, tone);
    // this one stays up for the whole touch, so it leaves room for the heads
    const spacing = words === GAME.shout.back ? 1.7 : 1;
    mesh.userData.width = words.length * LETTER_WIDTH * spacing;
    this.camera.lens.add(mesh);
    this.words.set(words, mesh);
    return mesh;
  }

  step(dt: number, time: number, { rewinding, ...logoState }: LogoState & { rewinding: boolean }) {
    this.stepLogo(time, logoState);
    if (this.current) this.stepShout(this.current, dt, time, rewinding);
  }

  private halfPicture() {
    const height = this.camera.tanHalfView * DISTANCE;
    return { width: height * this.camera.lens.aspect, height };
  }

  private stepLogo(time: number, { onTitle, reducedMotion, bootTime }: LogoState) {
    const { wide } = this.camera;
    const logo = wide ? this.logos.wide : this.logos.tall;
    const otherLogo = wide ? this.logos.tall : this.logos.wide;
    otherLogo.visible = false;
    logo.visible = onTitle;
    if (!onTitle) return;

    const half = this.halfPicture();
    logo.scale.setScalar((half.width * 2 * (wide ? 0.8 : 0.88)) / logo.userData.width);
    logo.position.set(0, half.height * (wide ? 0.68 : 0.76), -DISTANCE);
    logo.rotation.set(0.12, reducedMotion ? 0 : Math.sin(time * 0.7) * 0.16, 0);

    const letters = logo.children.flatMap((line) => line.children);
    for (const letter of letters) {
      const order: number = letter.userData.order;
      const start = 1.55 + order * 0.045;
      const unfolded = reducedMotion ? 1 : ramp01(start, start + 0.35, bootTime);
      const isFlat = bootTime < LOGO_THICKENS_AT;
      const wave = Math.max(0, Math.sin(time * 2.2 - order * 0.42) - 0.75) * 5;
      // flat while the picture is 8-bit, thick once it is not
      letter.scale.z = isFlat ? 0.02 : 0.3 + 0.7 * unfolded;
      letter.rotation.y = isFlat ? 0 : (1 - unfolded) * Math.PI * 2;
      letter.position.y = reducedMotion || unfolded < 1 ? 0 : wave;
    }
  }

  private stepShout(shout: Shout, dt: number, time: number, rewinding: boolean) {
    const { mesh, seconds } = shout;
    const half = this.halfPicture();
    shout.time += dt;
    mesh.visible = shout.time > SHOUT_WAITS_FOR_CONTACT;
    const arrival = Math.min(1, shout.time / 0.14);
    const departure = Math.max(0, Math.min(1, (shout.time - seconds) / 0.18));
    const widthToFill = half.width * 2 * (this.camera.wide ? 0.62 : 0.86);
    const size = Math.min(widthToFill / mesh.userData.width, half.height * 0.055);

    mesh.scale.setScalar(size * (1 + (1 - arrival) * 1.1) * (1 - departure) + 1e-5);
    mesh.position.set(0, half.height * (rewinding ? 0.6 : 0.54), -DISTANCE);
    mesh.rotation.set(0.1, (1 - arrival) * 1.2 + Math.sin(time * 5) * 0.08, -0.05);
    if (departure === 1) this.hush();
  }
}
