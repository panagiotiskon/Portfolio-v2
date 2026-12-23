"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BoutAudio } from "@/lib/bout/audio";
import type { Bout, Frame, Label } from "@/lib/bout/engine";
import { BEATS, END, STOPS, WINDOWS, type CardId, type StopId } from "@/lib/bout/timeline";
import { BOUT } from "@/lib/en-garde/content";

/** When the Bug's blade reaches yours, and how early or late a parry still counts. */
const PARRY_AT = 90.25;
const WINDOW = 0.42;
const DUEL_FROM = 86.4;

export type Duel = { phase: "off" | "live" | "hit" | "miss"; tries: number };
export type Hud = { card: CardId | null; stop: StopId; left: number; right: number; lamp: Frame["lamp"]; title: boolean; done: boolean; next: string };
const HUD0: Hud = { card: null, stop: "title", left: 0, right: 0, lamp: "", title: true, done: false, next: BEATS[1][1] };

export function useBout() {
  const track = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const labels = useRef<Partial<Record<Label, HTMLElement | null>>>({});
  const engine = useRef<Bout | null>(null);
  const audio = useRef<BoutAudio | null>(null);
  const play = useRef<{ to: number; rate: number; T: number; done?: () => void } | null>(null);
  const duelRef = useRef<Duel>({ phase: "off", tries: 0 });

  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [hud, setHud] = useState<Hud>(HUD0);
  const [duel, setDuelState] = useState<Duel>({ phase: "off", tries: 0 });
  const [playing, setPlaying] = useState(false);
  const [sound, setSound] = useState(false);
  const [retro, setRetro] = useState(false);
  const setDuel = useCallback((d: Duel) => {
    duelRef.current = d;
    setDuelState(d);
  }, []);

  /** Pixels of scroll for one second of bout. */
  const scale = useCallback(() => {
    const t = track.current;
    return t ? Math.max(1, (t.offsetHeight - window.innerHeight) / END) : 1;
  }, []);
  const toT = useCallback(() => Math.min(END, Math.max(0, window.scrollY / scale())), [scale]);

  const stop = useCallback(() => {
    if (!play.current) return;
    play.current = null;
    setPlaying(false);
    if (duelRef.current.phase === "live") setDuel({ phase: "off", tries: 0 });
  }, [setDuel]);

  const reduced = useRef(false);
  const jump = useCallback(
    (T: number) => {
      stop();
      window.scrollTo({ top: T * scale(), behavior: "instant" });
    },
    [scale, stop],
  );
  const playTo = useCallback(
    (to: number, rate = 1.3, done?: () => void) => {
      if (reduced.current) {
        jump(to);
        done?.();
        return;
      }
      play.current = { to, rate, T: toT(), done };
      setPlaying(true);
    },
    [jump, toT],
  );
  const next = useCallback(() => {
    const T = toT();
    const b = BEATS.find((x) => x[0] > T + 0.6);
    if (b) playTo(b[0]);
  }, [playTo, toT]);
  const goto = useCallback((id: StopId) => jump(STOPS.find((s) => s.id === id)!.at), [jump]);

  // ------------------------------------------------------------ the duel
  const finish = useCallback(() => playTo(END, 1.15), [playTo]);
  /** Halt: both fencers go back to the line. */
  const miss = useCallback(
    (tries: number) => {
      setDuel({ phase: "miss", tries });
      window.scrollTo({ top: DUEL_FROM * scale(), behavior: "instant" });
      if (engine.current) engine.current.target = DUEL_FROM;
    },
    [scale, setDuel],
  );
  const live = useCallback(
    (tries: number) => {
      setDuel({ phase: "live", tries });
      const e = engine.current;
      if (e) e.T = e.target = DUEL_FROM;
      window.scrollTo({ top: DUEL_FROM * scale(), behavior: "instant" });
      play.current = {
        to: PARRY_AT + WINDOW, rate: 1, T: DUEL_FROM,
        done: () => {
          // no parry came in time
          if (tries >= 1) {
            setDuel({ phase: "hit", tries: 9 });
            finish();
          } else miss(tries + 1);
        },
      };
      setPlaying(true);
    },
    [finish, miss, scale, setDuel],
  );
  const startDuel = useCallback(() => {
    if (reduced.current) {
      setDuel({ phase: "off", tries: 0 });
      jump(END);
    } else live(duelRef.current.phase === "miss" ? duelRef.current.tries : 0);
  }, [jump, live, setDuel]);
  const parry = useCallback(() => {
    if (duelRef.current.phase !== "live" || !play.current) return;
    const { tries } = duelRef.current;
    if (Math.abs(play.current.T - PARRY_AT) <= WINDOW) {
      setDuel({ phase: "hit", tries });
      finish();
    } else if (tries >= 1) {
      setDuel({ phase: "hit", tries: 9 });
      finish();
    } else {
      play.current = null;
      setPlaying(false);
      miss(tries + 1);
    }
  }, [finish, miss, setDuel]);

  // ------------------------------------------------------------ engine
  useEffect(() => {
    const cv = canvas.current, st = stage.current;
    if (!cv || !st) return;
    let dead = false;
    let ro: ResizeObserver | null = null;
    let io: IntersectionObserver | null = null;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    reduced.current = mq.matches;
    const snap = (T: number) => (reduced.current ? BEATS.map((b) => b[0]).reduce((a, b) => (Math.abs(b - T) < Math.abs(a - T) ? b : a)) : T);

    let shown = HUD0;
    let lastT = -1;
    const onFrame = (f: Frame) => {
      const { T } = f;
      const card = (Object.keys(WINDOWS) as CardId[]).find((c) => T >= WINDOWS[c][0] && T <= WINDOWS[c][1]) ?? null;
      let id: StopId = "title";
      for (const s of STOPS) if (T >= s.at - (s.id === "about" ? 9 : 3.4)) id = s.id;
      const h: Hud = { card, stop: id, left: f.score.left, right: f.score.right, lamp: f.lamp, title: T < 2.4, done: T > END - 0.6, next: BEATS.find((b) => b[0] > T + 0.6)?.[1] ?? "" };
      if ((Object.keys(h) as (keyof Hud)[]).some((k) => h[k] !== shown[k])) {
        shown = h;
        setHud(h);
      }
      if (card === "kit" || card === "p0")
        for (const [l, el] of Object.entries(labels.current)) {
          if (!el) continue;
          const p = f.at(l as Label);
          el.style.opacity = p ? "1" : "0";
          // keep the tag readable when its object is near the edge of a phone
          const w = (el.firstElementChild as HTMLElement | null)?.offsetWidth ?? 0;
          if (p) el.style.transform = `translate(${Math.max(-6, Math.min(st.clientWidth - w - 24, p.x)).toFixed(1)}px, ${p.y.toFixed(1)}px)`;
        }
      if (ring.current) {
        const k = Math.max(0, PARRY_AT - T);
        ring.current.style.transform = `scale(${1 + k * 0.85})`;
        ring.current.style.opacity = String(Math.max(0, Math.min(1, 1.4 - k * 0.34)));
        ring.current.dataset.now = Math.abs(PARRY_AT - T) <= WINDOW ? "1" : "0";
      }
      const v = Math.abs(f.speed);
      if (Math.floor(T) !== Math.floor(lastT) && v > 0.8 && T > 10) audio.current?.whoosh();
      lastT = T;
      audio.current?.level(T > 84 && T < 91.6 ? 0.02 : T > 92 ? 0.9 : 0.3 + (f.lamp ? 0.2 : 0));
    };

    const read = () => {
      if (!play.current && engine.current) engine.current.target = snap(toT());
    };
    let raf = 0, last = 0;
    // the "next" button: scrolls the page at the bout's own speed
    const drive = (now: number) => {
      raf = requestAnimationFrame(drive);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const p = play.current;
      if (!p) return;
      p.T += Math.sign(p.to - p.T) * p.rate * dt;
      const over = p.T >= p.to;
      if (over) p.T = p.to;
      window.scrollTo({ top: p.T * scale(), behavior: "instant" });
      if (engine.current) engine.current.target = p.T;
      if (over) {
        play.current = null;
        setPlaying(false);
        p.done?.();
      }
    };
    const point = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || !engine.current) return;
      engine.current.pointer = { x: (e.clientX / window.innerWidth) * 2 - 1, y: (e.clientY / window.innerHeight) * 2 - 1 };
    };
    const takeover = () => stop();
    const key = (e: KeyboardEvent) => {
      if (duelRef.current.phase === "live" && (e.code === "Space" || e.code === "Enter")) {
        e.preventDefault();
        parry();
      } else if (["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End"].includes(e.code)) stop();
    };
    const motion = () => {
      window.location.reload();
    };

    import("@/lib/bout/engine")
      .then(async ({ Bout }) => {
        const css = getComputedStyle(document.documentElement);
        const pixel = css.getPropertyValue("--font-press-start").trim() || "monospace";
        const vt = css.getPropertyValue("--font-vt323").trim() || "monospace";
        // Only the first family: next/font's local fallback rejects, and would end the wait before the real font is in.
        // A font that fails to load must not take the arena down with it.
        await Promise.race([document.fonts.load(`20px ${pixel.split(",")[0]}`).catch(() => {}), new Promise((r) => setTimeout(r, 2500))]);
        if (dead) return;
        const low = window.matchMedia("(pointer: coarse)").matches || (navigator.hardwareConcurrency ?? 8) <= 4;
        const e = new Bout(cv, {
          milestones: BOUT.banners,
          fonts: { pixel, vt },
          reduced: mq.matches,
          low,
          onFrame,
          onHit: (h) => {
            const a = audio.current;
            if (h === "parry") a?.clash();
            else if (h === "bug") a?.against();
            else a?.touch(h === "win");
          },
        });
        engine.current = e;
        const size = () => e.resize(st.clientWidth, st.clientHeight);
        size();
        ro = new ResizeObserver(size);
        ro.observe(st);
        io = new IntersectionObserver(([x]) => e.pause(!x.isIntersecting));
        io.observe(st);
        e.T = e.target = snap(toT());
        e.start();
        setReady(true);
        if (process.env.NODE_ENV !== "production" || window.location.hash === "#debug") (window as unknown as { __bout: Bout }).__bout = e;
      })
      .catch((err) => {
        console.error("The 3D arena could not start; showing the match report instead.", err);
        if (!dead) setFailed(true);
      });

    last = performance.now();
    raf = requestAnimationFrame(drive);
    window.addEventListener("scroll", read, { passive: true });
    window.addEventListener("pointermove", point, { passive: true });
    window.addEventListener("wheel", takeover, { passive: true });
    window.addEventListener("touchmove", takeover, { passive: true });
    window.addEventListener("keydown", key);
    mq.addEventListener("change", motion);
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      ro?.disconnect();
      io?.disconnect();
      window.removeEventListener("scroll", read);
      window.removeEventListener("pointermove", point);
      window.removeEventListener("wheel", takeover);
      window.removeEventListener("touchmove", takeover);
      window.removeEventListener("keydown", key);
      mq.removeEventListener("change", motion);
      engine.current?.dispose();
      engine.current = null;
      audio.current?.dispose();
      audio.current = null;
    };
  }, [parry, scale, stop, toT]);

  /** Ref for a tag that follows something in the hall. */
  const pin = useCallback((l: Label) => (el: HTMLElement | null) => {
    labels.current[l] = el;
  }, []);
  const toggleSound = useCallback(() => {
    audio.current ??= new BoutAudio();
    setSound(audio.current.toggle());
  }, []);
  const toggleRetro = useCallback(() => {
    const e = engine.current;
    if (!e) return;
    e.retro = !e.retro;
    setRetro(e.retro);
  }, []);
  const wave = useCallback(() => {
    engine.current?.wave();
  }, []);

  return { track, stage, canvas, ring, pin, ready, failed, hud, duel, playing, sound, retro, next, goto, stop, startDuel, parry, toggleSound, toggleRetro, wave };
}
