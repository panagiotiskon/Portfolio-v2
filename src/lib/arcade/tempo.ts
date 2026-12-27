const SCROLL_MEMORY = 0.1;
const MAX_SPEED = 2.4;
const HURRY_SPEED = 2.6;

/** The visitor's hand on the scroll wheel: it plays the fight faster, slower, or holds it still. */
export class Tempo {
  value = 1;
  held = false;
  hurrying = false;
  private scrollSpeed = 0;
  private sinceScroll = 9;

  push(seconds: number, held: boolean) {
    this.scrollSpeed = Math.min(4, this.scrollSpeed + Math.abs(seconds) / SCROLL_MEMORY);
    this.sinceScroll = 0;
    this.held = held;
  }

  step(dt: number) {
    this.sinceScroll += dt;
    this.value += (this.target() - this.value) * (1 - Math.exp(-dt * 16));
    this.scrollSpeed *= Math.exp(-dt / SCROLL_MEMORY);
  }

  private target() {
    if (this.hurrying) return HURRY_SPEED;
    if (this.held) return Math.min(MAX_SPEED, this.scrollSpeed);
    if (this.sinceScroll < 0.14) return Math.max(0.35, Math.min(MAX_SPEED, this.scrollSpeed));
    return 1;
  }
}
