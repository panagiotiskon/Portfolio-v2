// The last touch, played by the visitor. The Bug makes three attacks; each one has a parry that stops it.
import { clamp, EASE, lerp, ss } from "./math";
import { mixPose, POSES, type Pose } from "./poses";

/** Where the cut is going, as the visitor sees it over his shoulder. */
export type Line = "head" | "chest" | "flank";
export const LINES: Line[] = ["chest", "head", "flank"];
export type DuelState = {
  phase: "ready" | "attack" | "parried" | "touched" | "won";
  /** Attacks stopped so far, out of three. */
  done: number;
  /** The line under attack, once the Bug has committed to it. */
  cue: Line | null;
  misses: number;
};

const WIND = { head: POSES.windHead, chest: POSES.windChest, flank: POSES.windFlank };
const CUT = { head: POSES.chop, chest: POSES.cutChest, flank: POSES.cutFlank };
const GUARD = { head: POSES.parry5, chest: POSES.parry4, flank: POSES.parry3 };
/** Seconds from the start of an attack to the blade arriving, attack by attack. */
const PACE = [2.0, 1.6, 1.3];
const LUNGE = 0.34;
/** How long the guard stays up. A parry only counts if it answers the cue, so guessing early does not work. */
const HOLD = 1.6;
const FAR = -1.95, NEAR = -0.7;
export const DUEL_X = -1.8;

export class Duel {
  state: DuelState = { phase: "ready", done: 0, cue: null, misses: 0 };
  age = 0;
  private t = 0;
  private line: Line;
  private guard: Line | null = null;
  private guardAt = -9;
  private cueAt = 0;
  private from: Pose = POSES.eg;

  constructor(private on: (s: DuelState, event: "cue" | "parry" | "touch" | "won" | "ready") => void) {
    this.line = Math.random() < 0.5 ? "chest" : "flank";
  }

  private set(p: Partial<DuelState>, event: "cue" | "parry" | "touch" | "won" | "ready") {
    this.state = { ...this.state, ...p };
    this.on(this.state, event);
  }
  /** Slower for anyone who keeps getting caught. */
  private get arrive() {
    return PACE[this.state.done] * (1 + Math.min(3, this.state.misses) * 0.18);
  }

  parry(line: Line) {
    if (this.state.phase !== "attack" || this.age - this.guardAt < 0.18) return;
    this.from = this.panos();
    this.guard = line;
    this.guardAt = this.age;
  }

  step(dt: number) {
    this.age += dt;
    this.t += dt;
    const { phase } = this.state;
    if (phase === "ready" && this.t > 0.9) this.begin();
    else if (phase === "attack") {
      // the cue is the wind-up: visible early at first, later on the last attack
      if (!this.state.cue && this.t > this.arrive - (1.25 - this.state.done * 0.22) * (1 + this.state.misses * 0.15)) {
        this.cueAt = this.age;
        this.set({ cue: this.line }, "cue");
      }
      if (this.t >= this.arrive) {
        const ok = this.guard === this.line && this.guardAt >= this.cueAt;
        this.t = 0;
        if (!ok) this.set({ phase: "touched", cue: null, misses: this.state.misses + 1 }, "touch");
        else if (this.state.done === 2) this.set({ phase: "won", done: 3, cue: null }, "won");
        else this.set({ phase: "parried", done: this.state.done + 1, cue: null }, "parry");
      }
    } else if (phase === "parried" && this.t > 0.85) {
      const last = this.line;
      // the third is always the cut to the head: it is the one the riposte answers
      this.line = this.state.done === 2 ? "head" : LINES.filter((l) => l !== last)[Math.random() < 0.5 ? 0 : 1];
      this.begin();
    } else if (phase === "touched" && this.t > 1.7) this.begin();
  }
  private begin() {
    this.t = 0;
    this.guard = null;
    this.set({ phase: "attack", cue: null }, "ready");
  }

  private panos(): Pose {
    const { phase } = this.state;
    if (phase === "touched") return mixPose(POSES.hit, POSES.eg, ss(0.7, 1.5, this.t));
    if (!this.guard) return POSES.eg;
    const p = mixPose(this.from, GUARD[this.guard], EASE.out(clamp((this.age - this.guardAt) / 0.13)));
    const back = phase === "parried" ? ss(0.35, 0.85, this.t) : ss(HOLD, HOLD + 0.25, this.age - this.guardAt);
    return mixPose(p, POSES.eg, back);
  }

  pose() {
    const { phase } = this.state;
    const t = this.t;
    let b: Pose = POSES.eg, x = FAR;
    if (phase === "attack") {
      const a = this.arrive - LUNGE;
      if (t < a) {
        const w = ss(0.12, a * 0.62, t);
        b = mixPose(POSES.eg, WIND[this.line], w);
        x = lerp(FAR, -1.32, ss(0, a, t));
        // small steps in
        const s = Math.abs(Math.sin(t * 6)) * 0.07;
        b = { ...b, ff: [b.ff[0], s, b.ff[2]] };
      } else {
        const f = EASE.out(clamp((t - a) / LUNGE));
        b = mixPose(WIND[this.line], CUT[this.line], f);
        x = lerp(-1.32, NEAR, f);
      }
    } else if (phase === "won") {
      b = CUT.head;
      x = NEAR;
    } else if (phase !== "ready") {
      const hold = phase === "touched" ? 0.7 : 0.12;
      const f = ss(hold, hold + 0.65, t);
      b = phase === "touched" ? mixPose(mixPose(CUT[this.line], POSES.cheer, ss(0.15, 0.4, t)), POSES.eg, ss(1.1, 1.6, t)) : mixPose(CUT[this.line], POSES.eg, f);
      x = lerp(NEAR, FAR, f);
    }
    return { p: this.panos(), b, bx: x };
  }
}
