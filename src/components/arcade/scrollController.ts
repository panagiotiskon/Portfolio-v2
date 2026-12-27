import type { Game } from "@/lib/arcade/game";
import { canScroll, clampStep, LAST_STEP, openWindow, pagePosition, scrollPageToStep } from "./steps";

const PIXELS_TO_START_STEP = 12;
const WHEEL_PIXELS_TO_NEXT_STEP = 420;
const TOUCH_PIXELS_TO_NEXT_STEP = 300;
const WHEEL_PIXELS_PER_SECOND = 700;
const TOUCH_PIXELS_PER_SECOND = 260;
const MS_BETWEEN_STEPS = 900;
const MS_BETWEEN_WHEEL_PUSHES = 200;
const MS_UNTIL_SETTLED = 220;
const PIXELS_PER_WHEEL_LINE = 24;
const EDGE = 0.02;

type Options = {
  track: HTMLElement;
  getGame: () => Game | null;
  isMenuOpen: () => boolean;
  showStep: (step: number) => void;
};
/** Who gets a push: a window with more to read, the game, or the page (at both ends of the hall). */
type Receiver = "page" | "game" | HTMLElement;
type Grip = "none" | "new" | "game" | HTMLElement;

function wheelPixels({ deltaY, deltaMode }: WheelEvent) {
  if (deltaMode === WheelEvent.DOM_DELTA_LINE) return deltaY * PIXELS_PER_WHEEL_LINE;
  if (deltaMode === WheelEvent.DOM_DELTA_PAGE) return deltaY * window.innerHeight;
  return deltaY;
}

const browserScrollsIt = (receiver: Receiver, target: EventTarget | null) =>
  receiver === "page" || (receiver !== "game" && receiver.contains(target as Node));

// ---- the hand. Scrolling is the controller: the first bit of a push starts the next step, the
// rest of it plays the fight. Slow hand, slow motion; the other way, rewind.
export class ScrollController {
  targetStep: number;
  private settledStep: number;
  private lastPosition: number;
  private settleTimer = 0;
  private cameFromManual = false; // came up from the manual: stop at the last step

  private pushedPixels = 0;
  private spentDirection = 0;
  private heading = 1;
  private lastStepAt = 0;

  private wheelReceiver: Receiver = "page";
  private lastWheelAt = -1e4;
  private grip: Grip = "none";
  private fingerY = 0;
  private listeners = new AbortController();
  private finger = new AbortController();

  constructor(private options: Options) {
    this.lastPosition = pagePosition(options.track);
    this.targetStep = clampStep(Math.round(this.lastPosition));
    this.settledStep = this.targetStep;
  }

  listen() {
    const { track } = this.options;
    const { signal } = this.listeners;
    track.addEventListener("wheel", this.onWheel, { passive: false, signal });
    track.addEventListener("touchstart", this.onTouchStart, { passive: true, signal });
    track.addEventListener("touchmove", this.onTouchMove, { passive: false, signal });
    track.addEventListener("touchend", this.onTouchEnd, { signal });
    track.addEventListener("touchcancel", this.onTouchEnd, { signal });
    window.addEventListener("scroll", this.onScroll, { passive: true, signal });
  }

  dispose() {
    this.listeners.abort();
    this.finger.abort();
    window.clearTimeout(this.settleTimer);
  }

  adoptPagePosition() {
    this.targetStep = clampStep(Math.round(this.position()));
    this.settledStep = this.targetStep;
    return this.targetStep;
  }

  realign() {
    if (this.position() < LAST_STEP + 0.5) this.scrollPageToTarget();
  }

  private position() {
    return pagePosition(this.options.track);
  }

  private scrollPageToTarget() {
    scrollPageToStep(this.options.track, this.targetStep);
  }

  private takeStep(direction: number, now: number) {
    const step = this.targetStep + direction;
    if (step < 0 || step > LAST_STEP) return;
    this.targetStep = step;
    this.settledStep = step;
    this.heading = direction;
    this.spentDirection = direction;
    this.pushedPixels = 0;
    this.lastStepAt = now;
    this.scrollPageToTarget(); // the hall is pinned, so nobody sees the page move
    this.lastPosition = this.position();
    this.options.showStep(step);
  }

  private push(pixels: number, now: number, isNewPush: boolean, pixelsToNextStep: number) {
    const direction = Math.sign(pixels);
    if (isNewPush) this.spentDirection = 0;
    if (isNewPush || direction !== Math.sign(this.pushedPixels)) this.pushedPixels = 0;
    this.pushedPixels += pixels;

    if (this.spentDirection === direction) this.keepPushing(direction, now, pixelsToNextStep);
    else if (Math.abs(this.pushedPixels) > PIXELS_TO_START_STEP) this.startPushing(direction, now);
  }

  private keepPushing(direction: number, now: number, pixelsToNextStep: number) {
    // the tail of a flick is not a second push, but somebody who keeps going gets to keep going
    const isTailOfFlick = !this.options.isMenuOpen() || now - this.lastStepAt < MS_BETWEEN_STEPS;
    if (isTailOfFlick) this.pushedPixels = 0;
    else if (Math.abs(this.pushedPixels) > pixelsToNextStep) this.takeStep(direction, now);
  }

  private startPushing(direction: number, now: number) {
    // nothing is skipped: pushing again during a touch only hurries it
    const isTouchPlaying = !this.options.isMenuOpen();
    if (isTouchPlaying && direction === this.heading) {
      this.options.getGame()?.rush();
      this.spentDirection = direction;
    } else {
      this.takeStep(direction, now);
    }
  }

  private receiverOf(target: EventTarget | null, pixels: number): Receiver {
    const { track, getGame, isMenuOpen } = this.options;
    const menuWindow = openWindow(track);
    if (menuWindow && canScroll(menuWindow, pixels)) return menuWindow;

    const isInManual = this.position() > LAST_STEP + EDGE;
    const leavesAtTop = pixels < 0 && this.targetStep === 0;
    const leavesAtBottom = pixels > 0 && this.targetStep === LAST_STEP && isMenuOpen();
    if (!getGame() || isInManual || leavesAtTop || leavesAtBottom) return "page";

    const isOverStageList = target instanceof Element && target.closest("#stages[data-open='1']");
    return isOverStageList ? "page" : "game";
  }

  private onWheel = (event: WheelEvent) => {
    if (event.ctrlKey || !event.deltaY) return;
    const pixels = wheelPixels(event);
    const isNewPush = event.timeStamp - this.lastWheelAt > MS_BETWEEN_WHEEL_PUSHES;
    if (isNewPush) this.wheelReceiver = this.receiverOf(event.target, pixels);
    this.lastWheelAt = event.timeStamp;

    const receiver = this.wheelReceiver;
    if (browserScrollsIt(receiver, event.target)) return; // the browser does this itself
    if (event.cancelable) event.preventDefault();
    if (receiver instanceof HTMLElement) {
      receiver.scrollTop += pixels;
      return;
    }
    this.options.getGame()?.push(pixels / WHEEL_PIXELS_PER_SECOND);
    this.push(pixels, event.timeStamp, isNewPush, WHEEL_PIXELS_TO_NEXT_STEP);
  };

  private onTouchStart = ({ touches, target }: TouchEvent) => {
    this.grip = touches.length === 1 ? "new" : "none";
    this.fingerY = touches[0].clientY;
    this.followFingerOnRemoved(target as Node);
  };

  private followFingerOnRemoved(target: Node) {
    this.finger.abort();
    this.finger = new AbortController();
    const { signal } = this.finger;
    const ifRemoved = (handle: (event: TouchEvent) => void) => (event: Event) => {
      if (!target.isConnected) handle(event as TouchEvent);
    };
    target.addEventListener("touchmove", ifRemoved(this.onTouchMove), { passive: false, signal });
    target.addEventListener("touchend", ifRemoved(this.onTouchEnd), { signal });
    target.addEventListener("touchcancel", ifRemoved(this.onTouchEnd), { signal });
  }

  // a finger holds the fight directly: stop moving and time stops with you
  private onTouchMove = (event: TouchEvent) => {
    const y = event.touches[0].clientY;
    const pixels = this.fingerY - y;
    if (this.grip === "none" || !pixels) return;
    const isNewPush = this.grip === "new";
    if (isNewPush) this.grip = this.gripFor(event, pixels);
    if (this.grip === "none") return;

    if (event.cancelable) event.preventDefault();
    this.fingerY = y;
    if (this.grip instanceof HTMLElement) {
      this.grip.scrollTop += pixels;
      return;
    }
    this.options.getGame()?.push(pixels / TOUCH_PIXELS_PER_SECOND, true);
    this.push(pixels, event.timeStamp, isNewPush, TOUCH_PIXELS_TO_NEXT_STEP);
  };

  private gripFor(event: TouchEvent, pixels: number): Grip {
    const receiver = this.receiverOf(event.target, pixels);
    if (!event.cancelable || receiver === "page" || browserScrollsIt(receiver, event.target)) return "none";
    return receiver;
  }

  private onTouchEnd = () => {
    this.grip = "none";
    this.finger.abort();
    this.options.getGame()?.release();
  };

  // Everything else that moves the page (scrollbar, links, menu, a swipe that started on a window) lands here.
  private onScroll = () => {
    const position = this.position();
    const moved = position - this.lastPosition;
    this.lastPosition = position;
    if (Math.abs(moved) > 0.0005) this.followPage(position, moved);
    window.clearTimeout(this.settleTimer);
    this.settleTimer = window.setTimeout(this.settle, MS_UNTIL_SETTLED);
  };

  private followPage(position: number, moved: number) {
    const previousStep = this.targetStep;
    this.targetStep = this.stepForPage(position, moved);
    if (this.targetStep !== previousStep) this.heading = Math.sign(this.targetStep - previousStep);
    this.options.showStep(this.targetStep);
  }

  private stepForPage(position: number, moved: number) {
    // a nudge under 24px is an accident, on any screen height
    const slack = Math.min(0.06, 24 / window.innerHeight);
    const step = clampStep(moved > 0 ? Math.ceil(position - slack) : Math.floor(position + slack));
    // far jumps (menu, scrollbar, keys, links) go where they point
    const isFarJump = Math.abs(moved) > 0.9 || Math.abs(position - this.settledStep) > 2.5;
    if (isFarJump) return step;
    if (this.cameFromManual) return LAST_STEP;
    return Math.max(this.settledStep - 1, Math.min(this.settledStep + 1, step));
  }

  private settle = () => {
    const position = this.position();
    this.settledStep = this.targetStep;
    this.cameFromManual = position > LAST_STEP + EDGE;
    if (!this.cameFromManual && Math.abs(position - this.targetStep) > 0.004) this.scrollPageToTarget();
    this.lastPosition = this.position();
  };
}
