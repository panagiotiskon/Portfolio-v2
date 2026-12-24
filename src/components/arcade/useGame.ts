"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Game, Hit, View } from "@/lib/arcade/game";
import { EXP, PROJECTS, type StopId } from "@/lib/en-garde/content";

export const STOP_IDS: StopId[] = ["title", "arena", "about", "experience", "projects", "trophies", "contact"];

/** Screens inside a stage: every job and every project gets its own push of the wheel, so scrolling alone shows it all. */
const PARTS: Partial<Record<StopId, number>> = { experience: EXP.length, projects: PROJECTS.length };
export const STEPS = STOP_IDS.flatMap((id) => Array.from({ length: PARTS[id] ?? 1 }, (_, part) => ({ id, part })));
export const stepOf = (id: StopId, part = 0) => STEPS.findIndex((s) => s.id === id && s.part === part);

const QUERY = "(prefers-reduced-motion: reduce)";
const subscribe = (f: () => void) => {
  const m = window.matchMedia(QUERY);
  m.addEventListener("change", f);
  return () => m.removeEventListener("change", f);
};
const FIRST: View = { stop: "title", open: false, score: [0, 0], lamp: null, steal: "", shout: "", gen: 0 };

/** The open menu window, and whether it can still move the way of `dy`. */
const openWin = (track: HTMLElement) => track.querySelector<HTMLElement>('.win[data-on="1"]');
const room = (w: HTMLElement, dy: number) => (dy > 0 ? w.scrollHeight - w.scrollTop - w.clientHeight > 8 : w.scrollTop > 8);

/** The engine is most of the download, so it is sent for as soon as this file runs, not after the page has woken up. */
const engine = () => import("@/lib/arcade/game");
if (typeof window !== "undefined") engine().catch(() => {}); // a failure is dealt with below

/** Page scroll picks the step; the game does the rest. */
export function useGame(forceReducedMotion: boolean) {
  const osStill = useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);
  const still = osStill || forceReducedMotion;
  const track = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const tipEl = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const pins = useRef<Partial<Record<StopId, HTMLElement | null>>>({});
  const game = useRef<Game | null>(null);
  const [view, setView] = useState<View>(FIRST);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [seen, setSeen] = useState<StopId[]>([]);
  const [tip, setTip] = useState("");
  const [job, setJob] = useState(0);
  const [project, setProject] = useState(0);
  const [row, setRow] = useState(3);
  const [sound, setSound] = useState(false);

  /** Page position in steps: 2.1 is a little past the third one. Above LAST the manual is coming in. */
  const where = useCallback(() => {
    const el = track.current;
    return el ? (-el.getBoundingClientRect().top / el.offsetHeight) * STEPS.length : 0;
  }, []);

  /** The stage is pinned, so moving the page is invisible: the camera does the travelling. */
  const walk = useCallback((to: number) => {
    const el = track.current;
    if (!el) return;
    const step = el.offsetHeight / STEPS.length;
    window.scrollTo({ top: Math.ceil(window.scrollY + el.getBoundingClientRect().top + step * to), behavior: "instant" });
  }, []);
  const goto = useCallback((id: StopId, part = 0) => walk(stepOf(id, part)), [walk]);

  useEffect(() => {
    const LAST = STEPS.length - 1;
    const clamp = (n: number) => Math.max(0, Math.min(LAST, n));
    let dead = false;
    let g: Game | null = null;
    let open = false;
    const cv = canvas.current!;
    engine()
      .then((m) => (dead ? null : m.Game.create(cv, { still, gone: () => dead, stop: STOP_IDS.indexOf(STEPS[(base = target = clamp(Math.round(where())))].id), onMove, onView: (v) => { if (dead) return; open = v.open; setView(v); if (!v.open) setTip(""); if (v.open) setSeen((s) => (s.includes(v.stop) ? s : [...s, v.stop])); }, pin: (id) => pins.current[id] ?? null })))
      .then((made) => {
        if (!made) return;
        if (dead) return made.dispose();
        g = game.current = made;
        wake(); // the page may have been opened further down
        if (process.env.NODE_ENV !== "production") (window as unknown as { __game: Game }).__game = made;
        show(target);
        setStatus("ready");
      })
      .catch((e: unknown) => {
        console.warn("The 3D game could not start; the manual has everything.", e);
        if (!dead) setStatus("failed");
      });

    const show = (n: number) => {
      const { id, part } = STEPS[n];
      if (id === "experience") setJob(part);
      if (id === "projects") setProject(part);
      g?.go(STOP_IDS.indexOf(id));
    };

    // ---- the hand. Scrolling is the controller: the first bit of a push starts the next step, the
    // rest of it plays the fight. Slow hand, slow motion; the other way, rewind.
    let target = clamp(Math.round(where())), base = target, last = where(), idle = 0;
    let acc = 0, spent = 0, heading = 1, stepAt = 0;
    const line = () => { walk(target); last = where(); };
    const step = (d: number, now: number) => {
      const to = target + d;
      if (to < 0 || to > LAST) return;
      base = target = to;
      heading = spent = d;
      acc = 0;
      stepAt = now;
      line(); // the hall is pinned, so nobody sees the page move
      show(to);
    };
    /** `dy` px of scrolling; `fresh` is the start of a new push, `far` how long a push must go on to count as another. */
    const feed = (dy: number, now: number, fresh: boolean, far: number) => {
      const d = Math.sign(dy);
      if (fresh) { acc = 0; spent = 0; }
      if (d !== Math.sign(acc)) acc = 0;
      acc += dy;
      if (spent === d) {
        // the tail of a flick is not a second push, but somebody who keeps going gets to keep going
        if (!open || now - stepAt < 900) acc = 0;
        else if (Math.abs(acc) > far) step(d, now);
      } else if (Math.abs(acc) > 12) {
        // nothing is skipped: pushing again during a touch only hurries it
        if (!open && d === heading) { g?.rush(); spent = d; } else step(d, now);
      }
    };
    /** Who gets this push: a window with more to read, the game, or the page (at both ends of the hall). */
    const owner = (at: EventTarget | null, dy: number): "page" | "game" | HTMLElement => {
      const w = openWin(el);
      if (w && room(w, dy)) return w;
      if (!g || where() > LAST + 0.02 || (dy < 0 && target === 0) || (dy > 0 && target === LAST && open)) return "page";
      return at instanceof Element && at.closest("#stages[data-open='1']") ? "page" : "game";
    };

    const el = track.current!;
    let who: ReturnType<typeof owner> = "page", lastWheel = -1e4;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || !e.deltaY) return;
      const dy = e.deltaY * (e.deltaMode === 1 ? 24 : e.deltaMode === 2 ? window.innerHeight : 1), fresh = e.timeStamp - lastWheel > 200;
      if (fresh) who = owner(e.target, dy);
      lastWheel = e.timeStamp;
      if (who === "page" || (who !== "game" && who.contains(e.target as Node))) return; // the browser does this itself
      if (e.cancelable) e.preventDefault();
      if (who !== "game") { who.scrollTop += dy; return; }
      g?.push(dy / 700);
      feed(dy, e.timeStamp, fresh, 420);
    };
    // a finger holds the fight directly: stop moving and time stops with you
    let y = 0, grip: "none" | "new" | "game" | HTMLElement = "none";
    const onDown = (e: TouchEvent) => { grip = e.touches.length === 1 ? "new" : "none"; y = e.touches[0].clientY; };
    const onDrag = (e: TouchEvent) => {
      const dy = y - e.touches[0].clientY;
      if (grip === "none" || !dy) return;
      const fresh = grip === "new";
      if (fresh) {
        const o = owner(e.target, dy);
        grip = !e.cancelable || o === "page" || (o !== "game" && o.contains(e.target as Node)) ? "none" : o;
        if (grip === "none") return;
      }
      if (e.cancelable) e.preventDefault();
      y -= dy;
      if (grip instanceof HTMLElement) { grip.scrollTop += dy; return; }
      g?.push(dy / 260, true);
      feed(dy, e.timeStamp, fresh, 300);
    };
    const onUp = () => { grip = "none"; g?.release(); };

    // Everything else that moves the page (scrollbar, links, menu, a swipe that started on a window) lands here.
    let below = false; // came up from the manual: stop at the last step
    const settle = () => {
      base = target;
      below = where() > LAST + 0.02;
      if (!below && Math.abs(where() - target) > 0.004) walk(target);
      last = where();
    };
    const onScroll = () => {
      const at = where(), dir = at - last;
      last = at;
      if (Math.abs(dir) > 0.0005) {
        // a nudge under 24px is an accident, on any screen height
        const slack = Math.min(0.06, 24 / window.innerHeight), to = clamp(dir > 0 ? Math.ceil(at - slack) : Math.floor(at + slack));
        // far jumps (menu, scrollbar, keys, links) go where they point
        const was = target;
        target = Math.abs(dir) > 0.9 || Math.abs(at - base) > 2.5 ? to : below ? LAST : Math.max(base - 1, Math.min(base + 1, to));
        if (target !== was) heading = Math.sign(target - was);
        show(target);
      }
      window.clearTimeout(idle);
      idle = window.setTimeout(settle, 220);
    };
    const size = new ResizeObserver(() => { g?.resize(); if (where() < LAST + 0.5) walk(target); });
    size.observe(cv);
    let inSight = true;
    const wake = () => g?.awake(inSight && !document.hidden);
    // #manual puts the hall exactly on the edge, which counts as touching: ask for a sliver of it
    const eye = new IntersectionObserver(([e]) => { inSight = e.intersectionRatio > 0; wake(); }, { threshold: [0, 1e-5] });
    eye.observe(cv);

    // ---- the little fencer on the stage bar runs as far as the fight has got
    const track0 = rail.current!, bar = track0.parentElement!.querySelector<HTMLElement>("#stages")!;
    let spots: [number, number][] = []; // left edge and width per stage, from the arena on
    const measure = () => {
      const items = [...bar.querySelectorAll<HTMLElement>("button")], row = getComputedStyle(bar).position !== "absolute", w = track0.offsetWidth;
      spots = items.map((b, i) => (row ? [b.parentElement!.offsetLeft + b.offsetLeft, b.offsetWidth] : [((w - 30) * i) / items.length, (w - 30) / items.length]));
    };
    const ruler = new ResizeObserver(measure);
    ruler.observe(bar);
    ruler.observe(track0);
    const spot = (stop: number, part: number) => { const [x, w] = spots[Math.max(0, stop - 1)] ?? [0, 0]; return x + (w * (part + 0.5)) / (PARTS[STOP_IDS[stop]] ?? 1); };
    let shown = "";
    const onMove = (at: number, dir: number) => {
      const lo = Math.floor(at), u = at - lo, a = spot(lo, dir ? (PARTS[STOP_IDS[lo]] ?? 1) - 1 : STEPS[target].id === STOP_IDS[lo] ? STEPS[target].part : 0);
      const x = Math.round(u ? a + (spot(lo + 1, 0) - a) * u : a), now = `${x} ${dir}`;
      if (now === shown) return;
      shown = now;
      track0.style.setProperty("--x", `${x}px`);
      track0.dataset.dir = String(dir);
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("touchstart", onDown, { passive: true });
    el.addEventListener("touchmove", onDrag, { passive: false });
    el.addEventListener("touchend", onUp);
    el.addEventListener("touchcancel", onUp);
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", wake);
    return () => {
      dead = true;
      size.disconnect();
      eye.disconnect();
      window.clearTimeout(idle);
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("touchstart", onDown);
      el.removeEventListener("touchmove", onDrag);
      el.removeEventListener("touchend", onUp);
      el.removeEventListener("touchcancel", onUp);
      ruler.disconnect();
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", wake);
      g?.dispose();
      game.current = null;
    };
  }, [still, where, walk]);

  useEffect(() => game.current?.setJob(job), [job, status]);
  useEffect(() => game.current?.setProject(project), [project, status]);
  useEffect(() => game.current?.setRow(row), [row, status]);

  const toggleSound = useCallback(() => setSound((s) => { game.current?.sound(!s); return !s; }), []);

  const act = useCallback((h: Hit | null) => {
    if (!h) return;
    if (h.row !== undefined) setRow(h.row);
    if (h.stop) goto(h.stop, h.job);
  }, [goto]);

  const ndc = (e: React.PointerEvent | React.MouseEvent): [number, number] => {
    const r = canvas.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2];
  };
  const pointer = {
    onPointerMove: (e: React.PointerEvent) => {
      if (e.pointerType !== "mouse" || !game.current) return;
      const [x, y] = ndc(e);
      game.current.pointer(x, y);
      setTip(game.current.hover(x, y)?.tip ?? "");
      if (tipEl.current) tipEl.current.style.transform = `translate(${e.clientX + 16}px, ${e.clientY + 18}px)`;
    },
    onPointerLeave: () => { setTip(""); game.current?.hover(9, 9); },
    onClick: (e: React.MouseEvent) => { const [x, y] = ndc(e); act(game.current?.press(x, y) ?? null); },
  };

  // arrows and page keys walk, 1-5 jump, M sound
  const step = stepOf(view.stop, view.stop === "experience" ? job : view.stop === "projects" ? project : 0);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || !track.current) return;
      const r = track.current.getBoundingClientRect();
      if (r.bottom < window.innerHeight * 0.6) return; // reading the manual
      const press = e.key === " " && !(e.target as Element).closest?.("a, button");
      const down = e.key === "ArrowDown" || e.key === "PageDown" || (press && !e.shiftKey), up = e.key === "ArrowUp" || e.key === "PageUp" || (press && e.shiftKey);
      const w = down || up ? openWin(track.current) : null;
      if (w && room(w, down ? 1 : -1)) w.scrollBy({ top: (down ? 1 : -1) * (e.key.startsWith("Arrow") ? 72 : w.clientHeight * 0.8) });
      else if ((down || e.key === "ArrowRight") && step < STEPS.length - 1) walk(step + 1);
      else if (down) document.getElementById("manual")?.scrollIntoView({ behavior: "instant" });
      else if ((up || e.key === "ArrowLeft") && step > 0) walk(step - 1);
      else if (e.key >= "1" && e.key <= "5") goto(STOP_IDS[Number(e.key) + 1]);
      else if (e.key === "m" || e.key === "M") toggleSound();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [step, goto, walk, toggleSound]);

  const pin = useCallback((id: StopId) => (el: HTMLElement | null) => { pins.current[id] = el; }, []);
  return { track, canvas, tipEl, rail, pin, view, status, still, tip, job, project, row, setRow, sound, toggleSound, goto, pointer, step, seen };
}
