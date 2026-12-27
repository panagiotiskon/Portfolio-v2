"use client";

import { useCallback, useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import type { Game } from "@/lib/arcade/game";
import { STOPS, type Hit, type View } from "@/lib/arcade/stages";
import type { StopId } from "@/lib/en-garde/content";
import { useReducedMotion } from "../useReducedMotion";
import { ScrollController } from "./scrollController";
import { StageRunner } from "./stageRunner";
import { scrollPageToStep, stepOf, STEPS } from "./steps";
import { useStageKeys } from "./useStageKeys";

const FIRST_VIEW: View = { stop: "title", open: false, score: [0, 0], lamp: null, steal: "", shout: "", gen: 0 };
const OUTSIDE_PICTURE = 9;

/** The engine is most of the download, so it is sent for as soon as this file runs, not after the page has woken up. */
const loadEngine = () => import("@/lib/arcade/game");
if (typeof window !== "undefined") loadEngine().catch(() => {}); // a failure is dealt with below

/** Page scroll picks the step; the game does the rest. */
export function useGame(forceReducedMotion: boolean) {
  const still = useReducedMotion() || forceReducedMotion;
  const track = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const tipEl = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const pins = useRef<Partial<Record<StopId, HTMLElement | null>>>({});
  const game = useRef<Game | null>(null);
  const [view, setView] = useState<View>(FIRST_VIEW);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [seen, setSeen] = useState<StopId[]>([]);
  const [tip, setTip] = useState("");
  const [job, setJob] = useState(0);
  const [project, setProject] = useState(0);
  const [row, setRow] = useState(3);
  const [sound, setSound] = useState(false);

  useEffect(() => {
    const canvasElement = canvas.current!;
    let currentGame: Game | null = null;
    let isUnmounted = false;
    let isMenuOpen = false;
    let isInSight = true;

    const showStep = (step: number) => {
      const { id, part } = STEPS[step];
      if (id === "experience") setJob(part);
      if (id === "projects") setProject(part);
      currentGame?.go(STOPS.indexOf(id));
    };
    const receiveView = (newView: View) => {
      if (isUnmounted) return;
      isMenuOpen = newView.open;
      setView(newView);
      if (!newView.open) return setTip("");
      setSeen((stages) => (stages.includes(newView.stop) ? stages : [...stages, newView.stop]));
    };
    const updateAwake = () => currentGame?.awake(isInSight && !document.hidden);

    const runner = new StageRunner(rail.current!);
    const controller = new ScrollController({
      track: track.current!,
      getGame: () => currentGame,
      isMenuOpen: () => isMenuOpen,
      showStep,
    });

    const startGame = async () => {
      const { Game } = await loadEngine();
      if (isUnmounted) return;
      const newGame = await Game.create(canvasElement, {
        reducedMotion: still,
        stop: STOPS.indexOf(STEPS[controller.adoptPagePosition()].id),
        gone: () => isUnmounted,
        onView: receiveView,
        onMove: (at, direction) => runner.move(at, direction, controller.targetStep),
        pin: (id) => pins.current[id] ?? null,
      });
      if (!newGame) return;
      if (isUnmounted) return newGame.dispose();
      currentGame = newGame;
      game.current = newGame;
      updateAwake(); // the page may have been opened further down
      if (process.env.NODE_ENV !== "production") (window as unknown as { __game: Game }).__game = newGame;
      showStep(controller.targetStep);
      setStatus("ready");
    };
    startGame().catch((error: unknown) => {
      console.warn("The 3D game could not start; the manual has everything.", error);
      if (!isUnmounted) setStatus("failed");
    });

    const resizeObserver = new ResizeObserver(() => {
      currentGame?.resize();
      controller.realign();
    });
    // #manual puts the hall exactly on the edge, which counts as touching: ask for a sliver of it
    const sightObserver = new IntersectionObserver(
      ([entry]) => {
        isInSight = entry.intersectionRatio > 0;
        updateAwake();
      },
      { threshold: [0, 1e-5] },
    );
    resizeObserver.observe(canvasElement);
    sightObserver.observe(canvasElement);
    controller.listen();
    document.addEventListener("visibilitychange", updateAwake);

    return () => {
      isUnmounted = true;
      resizeObserver.disconnect();
      sightObserver.disconnect();
      controller.dispose();
      runner.dispose();
      document.removeEventListener("visibilitychange", updateAwake);
      currentGame?.dispose();
      game.current = null;
    };
  }, [still]);

  useEffect(() => game.current?.setJob(job), [job, status]);
  useEffect(() => game.current?.setProject(project), [project, status]);
  useEffect(() => game.current?.setRow(row), [row, status]);

  const goToStep = useCallback((step: number) => {
    if (track.current) scrollPageToStep(track.current, step);
  }, []);
  const goto = useCallback((id: StopId, part = 0) => goToStep(stepOf(id, part)), [goToStep]);

  const toggleSound = useCallback(() => {
    setSound((wasOn) => {
      game.current?.sound(!wasOn);
      return !wasOn;
    });
  }, []);

  const followHit = ({ row, stop, job }: Hit) => {
    if (row !== undefined) setRow(row);
    if (stop) goto(stop, job);
  };

  const pictureCoordinates = ({ clientX, clientY }: MouseEvent): [number, number] => {
    const { left, top, width, height } = canvas.current!.getBoundingClientRect();
    return [((clientX - left) / width) * 2 - 1, 1 - ((clientY - top) / height) * 2];
  };
  const pointer = {
    onPointerMove: (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || !game.current) return;
      const [x, y] = pictureCoordinates(event);
      game.current.pointer(x, y);
      setTip(game.current.hover(x, y)?.tip ?? "");
      if (tipEl.current) tipEl.current.style.transform = `translate(${event.clientX + 16}px, ${event.clientY + 18}px)`;
    },
    onPointerLeave: () => {
      setTip("");
      game.current?.hover(OUTSIDE_PICTURE, OUTSIDE_PICTURE);
    },
    onClick: (event: MouseEvent) => {
      const hit = game.current?.press(...pictureCoordinates(event));
      if (hit) followHit(hit);
    },
  };

  const partShown = { experience: job, projects: project } as Partial<Record<StopId, number>>;
  const step = stepOf(view.stop, partShown[view.stop] ?? 0);
  useStageKeys({ track, step, goToStep, goToStage: goto, toggleSound });

  const pin = useCallback(
    (id: StopId) => (element: HTMLElement | null) => {
      pins.current[id] = element;
    },
    [],
  );
  return {
    track,
    canvas,
    tipEl,
    rail,
    pin,
    view,
    status,
    still,
    tip,
    job,
    project,
    row,
    setRow,
    sound,
    toggleSound,
    goto,
    pointer,
    step,
    seen,
  };
}
