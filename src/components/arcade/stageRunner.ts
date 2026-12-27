import { STOPS } from "@/lib/arcade/stages";
import { partsOf, STEPS } from "./steps";

const RUNNER_WIDTH = 30;

type Slot = { left: number; width: number };

// ---- the little fencer on the stage bar runs as far as the fight has got
export class StageRunner {
  private stageList: HTMLElement;
  private slots: Slot[] = []; // left edge and width per stage, from the arena on
  private resizeObserver: ResizeObserver;
  private lastPlace = "";

  constructor(private rail: HTMLElement) {
    this.stageList = rail.parentElement!.querySelector<HTMLElement>("#stages")!;
    this.resizeObserver = new ResizeObserver(() => this.measure());
    this.resizeObserver.observe(this.stageList);
    this.resizeObserver.observe(rail);
  }

  dispose() {
    this.resizeObserver.disconnect();
  }

  private measure() {
    const buttons = [...this.stageList.querySelectorAll<HTMLElement>("button")];
    const isRow = getComputedStyle(this.stageList).position !== "absolute";
    const slotWidth = (this.rail.offsetWidth - RUNNER_WIDTH) / buttons.length;
    this.slots = buttons.map((button, i) =>
      isRow
        ? { left: button.parentElement!.offsetLeft + button.offsetLeft, width: button.offsetWidth }
        : { left: slotWidth * i, width: slotWidth },
    );
  }

  private placeOf(stageIndex: number, part: number) {
    const { left, width } = this.slots[Math.max(0, stageIndex - 1)] ?? { left: 0, width: 0 };
    return left + (width * (part + 0.5)) / partsOf(STOPS[stageIndex]);
  }

  move(at: number, direction: number, targetStep: number) {
    const stageIndex = Math.floor(at);
    const progress = at - stageIndex;
    const start = this.placeOf(stageIndex, this.partShown(stageIndex, direction, targetStep));
    const end = progress ? this.placeOf(stageIndex + 1, 0) : start;
    const x = Math.round(start + (end - start) * progress);

    const place = `${x} ${direction}`;
    if (place === this.lastPlace) return;
    this.lastPlace = place;
    this.rail.style.setProperty("--x", `${x}px`);
    this.rail.dataset.dir = String(direction);
  }

  private partShown(stageIndex: number, direction: number, targetStep: number) {
    const stage = STOPS[stageIndex];
    if (direction) return partsOf(stage) - 1;
    const target = STEPS[targetStep];
    return target.id === stage ? target.part : 0;
  }
}
