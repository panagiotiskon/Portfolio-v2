// Square waves and noise. Silent until the visitor turns it on.
export type Cue = "blip" | "clash" | "touch" | "steal" | "ko" | "boot" | "whoosh" | "quack" | "cheer" | "grind" | "glint" | "slash" | "thud" | "stick";

const BASS = [36, 0, 36, 48, 0, 36, 43, 0, 41, 0, 41, 53, 0, 41, 39, 43];
const LEAD = [72, 0, 75, 0, 79, 77, 0, 75, 0, 72, 0, 70, 72, 0, 0, 0, 72, 0, 75, 0, 82, 79, 0, 77, 0, 75, 0, 77, 79, 0, 0, 0];
const hz = (n: number) => 440 * 2 ** ((n - 69) / 12);

export class Sfx {
  on = false;
  /** The music counts on, but nobody hears it. */
  hush = false;
  private a?: AudioContext;
  private out?: GainNode;
  private noise?: AudioBuffer;
  private timer = 0;
  private step = 0;
  private next = 0;

  toggle(on: boolean) {
    this.on = on;
    if (on && !this.a) {
      this.a = new AudioContext();
      this.out = this.a.createGain();
      this.out.gain.value = 0.5;
      this.out.connect(this.a.destination);
      this.noise = this.a.createBuffer(1, this.a.sampleRate, this.a.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0, v = 0; i < d.length; i++) { if (i % 3 === 0) v = Math.random() * 2 - 1; d[i] = v; }
    }
    window.clearInterval(this.timer);
    if (on) {
      void this.a!.resume();
      this.next = this.a!.currentTime + 0.05;
      this.timer = window.setInterval(() => this.music(), 60);
    } else void this.a?.suspend();
  }
  private music() {
    const a = this.a!;
    while (this.next < a.currentTime + 0.2) {
      const i = this.step++, b = BASS[i % 16], l = LEAD[i % 32];
      if (this.hush) { this.next += 60 / 138 / 4; continue; }
      if (b) this.tone(hz(b), 0.11, 0.1, "triangle", hz(b), this.next);
      if (l && i % 128 > 31) this.tone(hz(l), 0.1, 0.022, "square", hz(l), this.next);
      if (i % 4 === 2) this.hiss(0.03, 0.03, 7000, this.next);
      if (i % 8 === 4) this.hiss(0.09, 0.06, 1800, this.next);
      this.next += 60 / 138 / 4;
    }
  }
  private tone(f: number, len: number, vol: number, type: OscillatorType = "square", to = f, at = this.a!.currentTime) {
    const o = this.a!.createOscillator(), g = this.a!.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, at);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + len);
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0008, at + len);
    o.connect(g).connect(this.out!);
    o.start(at);
    o.stop(at + len);
  }
  private hiss(len: number, vol: number, freq: number, at = this.a!.currentTime, q = 0.8) {
    const s = this.a!.createBufferSource(), f = this.a!.createBiquadFilter(), g = this.a!.createGain();
    s.buffer = this.noise!;
    s.loop = true;
    f.type = "bandpass";
    f.frequency.value = freq;
    f.Q.value = q;
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0008, at + len);
    s.connect(f).connect(g).connect(this.out!);
    s.start(at);
    s.stop(at + len);
  }
  play(c: Cue) {
    if (!this.on || !this.a) return;
    const n = this.a.currentTime;
    if (c === "blip") this.tone(660, 0.07, 0.06, "square", 990);
    if (c === "boot") [48, 55, 60, 67].forEach((k, i) => this.tone(hz(k + 12), 0.5, 0.06, "square", hz(k + 12), n + i * 0.09));
    if (c === "whoosh") this.hiss(0.25, 0.12, 900);
    if (c === "clash") { this.hiss(0.16, 0.3, 5200, n, 3); this.tone(2100, 0.2, 0.05, "square", 1700); this.tone(3170, 0.14, 0.04, "square", 2900); }
    if (c === "touch") { this.hiss(0.14, 0.3, 700); this.tone(880, 0.4, 0.09, "square", 880, n + 0.05); this.hiss(1.2, 0.14, 1300, n + 0.1, 0.4); }
    if (c === "steal") { this.tone(300, 0.14, 0.09, "sawtooth", 200); this.tone(210, 0.34, 0.09, "sawtooth", 90, n + 0.16); }
    if (c === "ko") { this.hiss(0.5, 0.4, 400); this.hiss(2.6, 0.22, 1300, n + 0.1, 0.4); [60, 64, 67, 72, 76, 79, 84].forEach((k, i) => this.tone(hz(k), 0.22, 0.07, "square", hz(k), n + 0.15 + i * 0.09)); }
    if (c === "quack") { this.tone(520, 0.09, 0.1, "sawtooth", 340); this.tone(480, 0.12, 0.1, "sawtooth", 280, n + 0.11); }
    if (c === "grind") this.hiss(0.07, 0.09, 6200, n, 6);
    if (c === "glint") { this.tone(2637, 0.5, 0.035, "triangle", 2637); this.tone(3951, 0.6, 0.025, "triangle", 3951, n + 0.06); }
    if (c === "slash") this.hiss(0.4, 0.28, 1500, n, 1.4);
    if (c === "thud") { this.tone(120, 0.3, 0.3, "triangle", 34); this.hiss(0.18, 0.3, 240); }
    if (c === "stick") { this.tone(1400, 0.35, 0.05, "square", 1250); this.hiss(0.05, 0.2, 3000); }
    if (c === "cheer") this.hiss(1.4, 0.16, 1300, n, 0.4);
  }
  dispose() {
    window.clearInterval(this.timer);
    void this.a?.close();
  }
}
