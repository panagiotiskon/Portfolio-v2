// The hall, synthesised: no audio files. Silent until the visitor turns it on.
export class BoutAudio {
  private c: AudioContext | null = null;
  private out!: GainNode;
  private crowd!: GainNode;
  private crowdTone!: BiquadFilterNode;
  private noise!: AudioBuffer;
  on = false;

  private boot() {
    const c = new AudioContext();
    this.c = c;
    this.out = c.createGain();
    this.out.gain.value = 0;
    const comp = c.createDynamicsCompressor();
    this.out.connect(comp).connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate);
    const d = this.noise.getChannelData(0);
    let b = 0;
    for (let i = 0; i < d.length; i++) {
      b = 0.96 * b + 0.04 * (Math.random() * 2 - 1);
      d[i] = b * 4 + (Math.random() * 2 - 1) * 0.12;
    }
    // the murmur: looped noise through a slowly moving vowel
    const n = c.createBufferSource();
    n.buffer = this.noise;
    n.loop = true;
    this.crowdTone = c.createBiquadFilter();
    this.crowdTone.type = "bandpass";
    this.crowdTone.frequency.value = 520;
    this.crowdTone.Q.value = 0.6;
    this.crowd = c.createGain();
    this.crowd.gain.value = 0.12;
    n.connect(this.crowdTone).connect(this.crowd).connect(this.out);
    n.start();
  }

  toggle() {
    if (!this.c) this.boot();
    const c = this.c!;
    this.on = !this.on;
    void c.resume();
    this.out.gain.setTargetAtTime(this.on ? 0.7 : 0, c.currentTime, 0.08);
    return this.on;
  }

  /** 0 is a held breath, 1 is the roof coming off. */
  level(v: number) {
    if (!this.c || !this.on) return;
    const t = this.c.currentTime;
    this.crowd.gain.setTargetAtTime(0.03 + v * 0.5, t, 0.25);
    this.crowdTone.frequency.setTargetAtTime(420 + v * 900, t, 0.3);
  }

  private burst(freq: number, q: number, dur: number, gain: number, type: BiquadFilterType = "bandpass", to?: number) {
    const c = this.c!;
    const t = c.currentTime;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.out);
    s.start(t, Math.random() * 2, dur);
  }
  private tone(freq: number, dur: number, gain: number, type: OscillatorType, delay = 0) {
    const c = this.c!;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out);
    o.start(t);
    o.stop(t + dur);
  }

  clash() {
    if (!this.c || !this.on) return;
    for (const [f, d, g] of [[2130, 0.5, 0.1], [3370, 0.36, 0.08], [4890, 0.24, 0.06], [6710, 0.16, 0.04]]) this.tone(f * (0.98 + Math.random() * 0.04), d, g, "triangle");
    this.burst(5200, 1.2, 0.07, 0.5, "highpass");
  }
  touch(win: boolean) {
    if (!this.c || !this.on) return;
    this.burst(900, 0.8, 0.22, 0.9, "bandpass", 180);
    this.clash();
    // the scoring box
    this.tone(win ? 1046 : 880, win ? 0.9 : 0.55, 0.12, "square", 0.05);
    this.burst(700, 0.5, win ? 3.6 : 1.6, win ? 1.1 : 0.55, "bandpass", win ? 1500 : 900);
    if (win) [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.5, 0.1, "square", 0.35 + i * 0.12));
  }
  against() {
    if (!this.c || !this.on) return;
    this.clash();
    this.tone(330, 0.5, 0.12, "square", 0.05);
  }
  /** The hall holds its breath; you hear your own heart. */
  heart() {
    if (!this.c || !this.on) return;
    this.tone(56, 0.16, 0.5, "sine");
    this.tone(48, 0.2, 0.4, "sine", 0.2);
  }
  whoosh() {
    if (!this.c || !this.on) return;
    this.burst(400, 1.4, 0.35, 0.5, "bandpass", 2600);
  }
  dispose() {
    void this.c?.close();
  }
}
