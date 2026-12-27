import { useEffect, type RefObject } from "react";
import { STOPS } from "@/lib/arcade/stages";
import type { StopId } from "@/lib/en-garde/content";
import { canScroll, LAST_STEP, openWindow } from "./steps";

const PIXELS_PER_ARROW = 72;

type Options = {
  track: RefObject<HTMLElement | null>;
  step: number;
  goToStep: (step: number) => void;
  goToStage: (stage: StopId) => void;
  toggleSound: () => void;
};

function readKey({ key, shiftKey, target }: KeyboardEvent) {
  const isOnControl = (target as Element).closest?.("a, button");
  const isSpace = key === " " && !isOnControl;
  return {
    down: key === "ArrowDown" || key === "PageDown" || (isSpace && !shiftKey),
    up: key === "ArrowUp" || key === "PageUp" || (isSpace && shiftKey),
  };
}

function scrollWindow(menuWindow: HTMLElement, direction: number, key: string) {
  const distance = key.startsWith("Arrow") ? PIXELS_PER_ARROW : menuWindow.clientHeight * 0.8;
  menuWindow.scrollBy({ top: direction * distance });
}

// arrows and page keys walk, 1-5 jump, M sound
export function useStageKeys({ track, step, goToStep, goToStage, toggleSound }: Options) {
  useEffect(() => {
    const handleKey = (event: KeyboardEvent, trackElement: HTMLElement) => {
      const { key } = event;
      const { down, up } = readKey(event);
      const direction = down ? 1 : -1;
      const menuWindow = down || up ? openWindow(trackElement) : null;

      if (menuWindow && canScroll(menuWindow, direction)) scrollWindow(menuWindow, direction, key);
      else if ((down || key === "ArrowRight") && step < LAST_STEP) goToStep(step + 1);
      else if (down) document.getElementById("manual")?.scrollIntoView({ behavior: "instant" });
      else if ((up || key === "ArrowLeft") && step > 0) goToStep(step - 1);
      else if (key >= "1" && key <= "5") goToStage(STOPS[Number(key) + 1]);
      else if (key === "m" || key === "M") toggleSound();
      else return false;
      return true;
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || !track.current) return;
      const isReadingManual = track.current.getBoundingClientRect().bottom < window.innerHeight * 0.6;
      if (isReadingManual) return;
      if (handleKey(event, track.current)) event.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [track, step, goToStep, goToStage, toggleSound]);
}
