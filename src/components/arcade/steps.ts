import { STOPS } from "@/lib/arcade/stages";
import { EXP, PROJECTS, type StopId } from "@/lib/en-garde/content";

/** Screens inside a stage: every job and every project gets its own push of the wheel, so scrolling alone shows it all. */
const PARTS: Partial<Record<StopId, number>> = { experience: EXP.length, projects: PROJECTS.length };
export const partsOf = (stage: StopId) => PARTS[stage] ?? 1;

export const STEPS = STOPS.flatMap((id) => Array.from({ length: partsOf(id) }, (_, part) => ({ id, part })));
export const LAST_STEP = STEPS.length - 1;
export const stepOf = (id: StopId, part = 0) => STEPS.findIndex((step) => step.id === id && step.part === part);
export const clampStep = (step: number) => Math.max(0, Math.min(LAST_STEP, step));

/** Page position in steps: 2.1 is a little past the third one. Above LAST_STEP the manual is coming in. */
export function pagePosition(track: HTMLElement) {
  return (-track.getBoundingClientRect().top / track.offsetHeight) * STEPS.length;
}

/** The stage is pinned, so moving the page is invisible: the camera does the travelling. */
export function scrollPageToStep(track: HTMLElement, step: number) {
  const trackTop = window.scrollY + track.getBoundingClientRect().top;
  const stepHeight = track.offsetHeight / STEPS.length;
  window.scrollTo({ top: Math.ceil(trackTop + stepHeight * step), behavior: "instant" });
}

/** The open menu window, and whether it can still move the way of `distance`. */
export const openWindow = (track: HTMLElement) => track.querySelector<HTMLElement>('.win[data-on="1"]');
export function canScroll({ scrollHeight, scrollTop, clientHeight }: HTMLElement, distance: number) {
  return distance > 0 ? scrollHeight - scrollTop - clientHeight > 8 : scrollTop > 8;
}
