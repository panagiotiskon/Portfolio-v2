"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { DuelState, Line } from "@/lib/bout/duel";
import { STOPS, type CardId } from "@/lib/bout/timeline";
import { BOUT, EXP, LINKS, PROJECTS } from "@/lib/en-garde/content";
import { SITE } from "@/lib/site";
import { useBout } from "./useBout";
import "./bout.css";

type CapProps = { on: boolean; side?: "right" | "mid"; accent?: string; ink?: string; tag?: ReactNode; children: ReactNode };
function Cap({ on, side = undefined, accent, ink, tag, children }: CapProps) {
  return (
    <div className={`cap ${side ?? ""} ${on ? "" : "off"}`} inert={!on} style={{ "--accent": accent, "--on": ink } as CSSProperties}>
      {tag && <p className="tag">{tag}</p>}
      <div className="in">{children}</div>
    </div>
  );
}

function CopyEmail() {
  const [s, set] = useState<"idle" | "ok" | "no">("idle");
  useEffect(() => {
    if (s === "idle") return;
    const id = setTimeout(() => set("idle"), 2200);
    return () => clearTimeout(id);
  }, [s]);
  return (
    <>
      <button
        type="button" className="btn"
        onClick={() => (navigator.clipboard ? navigator.clipboard.writeText(LINKS.email).then(() => set("ok"), () => set("no")) : set("no"))}
      >
        {s === "ok" ? "Copied" : s === "no" ? "Failed" : "Copy"}
      </button>
      <span role="status" className="sr-only">{s === "ok" ? "Email address copied" : s === "no" ? "Could not copy. Select the address instead." : ""}</span>
    </>
  );
}

const GUARDS: { line: Line; turn: number; name: string }[] = [
  { line: "chest", turn: 180, name: "Left" },
  { line: "head", turn: -90, name: "Head" },
  { line: "flank", turn: 0, name: "Right" },
];
/** Three attacks, three parries: arrow keys, or the buttons themselves. */
function Duel({ s, parry, watch }: { s: DuelState | null; parry: (l: Line) => void; watch: () => void }) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus({ preventScroll: true }), []);
  const cue = s?.cue ?? null;
  const say = !s || s.phase === "ready" ? "En garde"
    : s.phase === "touched" ? "Halt! Again. Parry where the light comes on"
    : s.phase === "parried" ? (s.done === 1 ? "Parried! Two more" : "Parried! One more")
    : cue ? "Parry!" : "Watch its blade";
  return (
    <div className="duel" data-cue={cue ?? ""}>
      <div className="duel-top">
        <p role="status" data-hot={cue ? 1 : 0}>{say}</p>
        <ol aria-label={`${s?.done ?? 0} of 3 attacks parried`}>{[0, 1, 2].map((i) => <li key={i} data-on={(s?.done ?? 0) > i ? 1 : 0} />)}</ol>
      </div>
      <div className="guards">
        {GUARDS.map((g) => (
          <button key={g.line} ref={g.line === "head" ? first : undefined} type="button" data-hot={cue === g.line ? 1 : 0} aria-label={`Parry ${g.name.toLowerCase()}`}
            onPointerDown={() => parry(g.line)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && !e.repeat && parry(g.line)}>
            <i style={{ rotate: `${g.turn}deg` }} /><span>{g.name}</span>
          </button>
        ))}
      </div>
      <button type="button" className="btn btn-sm" onClick={watch}>Let him finish it</button>
    </div>
  );
}

const MENU = STOPS.filter((s) => s.id !== "title" && s.id !== "belle");

export default function BoutStage({ children }: { children: ReactNode }) {
  const {
    track, stage, canvas, pin, ready, failed, hud, duel, playing, sound, retro,
    next, goto, stop: pause, startDuel, parry, watch, toggleSound, toggleRetro, wave,
  } = useBout();
  const on = (id: CardId) => hud.card === id;
  const l = hud.lamp === "l" || hud.lamp === "both";
  const r = hud.lamp === "r" || hud.lamp === "both";
  const [menu, setMenu] = useState(false);
  const belle = on("belle") && duel.phase !== "live";
  const extras = (
    <>
      <button type="button" className="btn btn-sm" aria-pressed={sound} onClick={toggleSound}>Sound</button>
      <button type="button" className="btn btn-sm" aria-pressed={retro} onClick={toggleRetro}>8-bit</button>
    </>
  );

  return (
    <main className="bout" data-failed={failed ? 1 : 0}>
      <div className="bout-track" ref={track}>
        <div className="bout-stage" ref={stage} data-ready={ready ? 1 : 0}>
          <canvas
            ref={canvas} onClick={wave} role="img"
            aria-label="A sabre final in a packed arena. Panagiotis Kontoeidis, in white, fences the Bug, a round gummy ladybird in a sweatband, and wins 5–4."
          />
          <div className="bout-ui">
            <div className={`pins ${on("kit") ? "" : "off"}`} aria-hidden="true">
              {(Object.keys(BOUT.kit.labels) as (keyof typeof BOUT.kit.labels)[]).map((k) => (
                <div key={k} className={`pin ${k === "glove" || k === "cord" ? "dn" : ""}`} ref={pin(k)}><b>{BOUT.kit.labels[k]}</b></div>
              ))}
            </div>
            <div className={`pins ${on("p0") ? "" : "off"}`} aria-hidden="true">
              <div className="pin hot" ref={pin("pin")}><b>Not cleared</b></div>
            </div>

            <header className="top">
              <button type="button" className="btn btn-sm burger" aria-expanded={menu} aria-controls="bout-menu" onClick={() => setMenu((m) => !m)}>{menu ? "Close" : "Menu"}</button>
              <nav aria-label="Sections" id="bout-menu" data-open={menu ? 1 : 0}>
                {MENU.map((s) => (
                  <button key={s.id} type="button" aria-current={hud.stop === s.id} onClick={() => { setMenu(false); goto(s.id); }}>{s.label}</button>
                ))}
                <div className="only-phone">{extras}</div>
              </nav>
              <div className="scorebug" role="img" aria-label={`Score: Kontoeidis ${hud.left}, the Bug ${hud.right}`}>
                <span className={`l ${l ? "on" : ""}`}>KON</span><span className="n">{hud.left}</span><i /><span className="n">{hud.right}</span><span className={`r ${r ? "on" : ""}`}>BUG</span>
              </div>
              <a className="skip" href="#report">Skip the bout</a>
            </header>

            <div className={`title ${hud.title ? "" : "off"}`} inert={!hud.title}>
              {/* the big lettering stands in the hall itself: see SIGNS in engine.ts */}
              <h1><span className="sr-only">Fence the Bug. </span>{SITE.name}</h1>
              <p>{BOUT.hook}</p>
            </div>

            <Cap on={on("kit")} accent="var(--color-lime)" tag="About">
              <h2>{BOUT.kit.title}</h2>
              <p>{BOUT.kit.body}</p>
              <ul className="sr-only">{Object.values(BOUT.kit.labels).map((x) => <li key={x}>{x}</li>)}</ul>
            </Cap>
            {EXP.slice(0, 2).map((e, i) => (
              <Cap key={e.company} on={on(i ? "logicea" : "kotsovolos")} accent={e.accent} tag={e.dates}>
                <h2>{e.company.split(" · ")[0]}</h2>
                <p className="sub">{e.role}</p>
                <p>{BOUT.jobs[i]}</p>
              </Cap>
            ))}
            {PROJECTS.slice(0, 3).map((p, i) => (
              <Cap key={p.title} on={on(`p${i}` as CardId)} side={i === 1 ? "right" : undefined} accent={p.accent} tag={`Project ${i + 1} of 3`}>
                <h2 className="sr-only">{p.title}</h2>
                <p className="big">{BOUT.projects[i]}</p>
                <div className="row">
                  {p.live && <a className="btn btn-go" href={p.live} target="_blank" rel="noopener">Open it</a>}
                  {p.src && <a className="btn" href={p.src} target="_blank" rel="noopener">Source</a>}
                </div>
              </Cap>
            ))}
            <Cap on={on("trophies")} side="mid" accent="var(--color-gold)" tag="Trophies">
              <h2>{BOUT.trophies.title}</h2>
            </Cap>
            <Cap on={belle} side="mid" accent="var(--color-crimson-hi)" tag="La belle">
              <h2>{BOUT.belle.title}</h2>
              <p>{BOUT.belle.body}</p>
              <div className="row">
                <button type="button" className="btn btn-go" onClick={startDuel}>Take the last touch</button>
                <button type="button" className="btn" onClick={watch}>Watch him do it</button>
              </div>
            </Cap>
            {duel.phase === "live" && <Duel s={duel.s} parry={parry} watch={watch} />}
            <Cap on={on("contact")} side="right" accent="var(--color-lime)" tag="Contact">
              <h2>{duel.phase === "won" ? "Your parries. His touch." : "He wins. The Bug is fixed."}</h2>
              <div className="row">
                <a className="btn btn-go" href={`mailto:${LINKS.email}`}>Email me</a>
                <CopyEmail />
              </div>
              <p className="sub" style={{ userSelect: "all", overflowWrap: "anywhere" }}>{LINKS.email}</p>
              <div className="row">
                <a className="btn" href={LINKS.linkedin} target="_blank" rel="noopener">LinkedIn</a>
                <a className="btn" href={LINKS.github} target="_blank" rel="noopener">GitHub</a>
              </div>
            </Cap>

            {duel.phase !== "live" && (
              <div className="ctl">
                <div className="grow">{extras}</div>
                {hud.done ? (
                  <a className="btn" href="#report">Match report</a>
                ) : playing ? (
                  <button type="button" className="btn" onClick={pause}>Pause</button>
                ) : belle ? null : (
                  <button type="button" className={`btn ${hud.title ? "btn-go" : ""}`} onClick={next}>{hud.next}</button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
      {children}
    </main>
  );
}
