import * as THREE from "three";
import type { StopId } from "../en-garde/content";
import type { Camera } from "./camera";
import { BOARD_X, BOARD_Z, PISTE_LIFT, PODIUM, SCREEN_AT, TABLE } from "./hall";

type Pin = { element: HTMLElement; width: number; height: number; at: THREE.Vector3 };
type PlacedPin = { x: number; y: number; halfWidth: number };

export class Pins {
  /** Where each label was last put. */
  private lastTransform = new WeakMap<HTMLElement, string>();

  constructor(private findElement: (stage: StopId) => HTMLElement | null) {}

  place({ lens, picture, wide }: Camera, panosX: number) {
    const isShort = wide && picture.height <= 480; // a phone on its side: the prompt is one line on top, and the floor is lower
    const highest = 130;
    const lowest = picture.height - (isShort ? 100 : 170);
    const placed: PlacedPin[] = [];

    // measure them all, then move them all: taking turns makes the browser lay out the page every time
    for (const { element, width, height, at } of this.measurePins(wide, panosX)) {
      const halfWidth = width / 2 + 8;
      const keepInside = (x: number) => Math.max(halfWidth, Math.min(picture.width - halfWidth, x));
      const onScreen = at.project(lens);
      let x = keepInside((onScreen.x * 0.5 + 0.5) * picture.width);
      let y = Math.max(highest, Math.min(lowest, (0.5 - onScreen.y * 0.5) * picture.height));

      // labels never sit on each other: the later one moves up, or aside when there is no room above
      for (const other of placed) {
        const roomNeeded = halfWidth + other.halfWidth;
        const isBeside = Math.abs(other.x - x) >= roomNeeded;
        const isAboveOrBelow = Math.abs(other.y - y) >= height + 12;
        if (isBeside || isAboveOrBelow) continue;

        y = Math.max(isShort ? 130 : height + 64, other.y - height - 14);
        const stillOverlaps = Math.abs(other.y - y) < height + 12;
        if (stillOverlaps) x = keepInside(other.x + (x < other.x ? -1 : 1) * roomNeeded);
      }
      placed.push({ x, y, halfWidth });
      this.move(element, x, y);
    }
  }

  private measurePins(wide: boolean, panosX: number): Pin[] {
    const places: [StopId, THREE.Vector3][] = [
      ["about", new THREE.Vector3(panosX, 2.35 + PISTE_LIFT, 0)],
      ["experience", new THREE.Vector3(BOARD_X[1], 1.15, BOARD_Z)],
      ["projects", new THREE.Vector3(0, SCREEN_AT.y - 1.4, SCREEN_AT.z + 0.4)],
      ["trophies", new THREE.Vector3(TABLE.x, wide ? 2.2 : -0.3, wide ? TABLE.z : 1.6)],
      ["contact", new THREE.Vector3(PODIUM.x, wide ? 1.75 : -0.3, wide ? PODIUM.z : 1.6)],
    ];
    return places.flatMap(([stage, at]) => {
      const element = this.findElement(stage);
      return element ? [{ element, width: element.offsetWidth, height: element.offsetHeight, at }] : [];
    });
  }

  private move(element: HTMLElement, x: number, y: number) {
    const transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -100%)`;
    if (this.lastTransform.get(element) === transform) return;
    this.lastTransform.set(element, transform);
    element.style.transform = transform;
  }
}
