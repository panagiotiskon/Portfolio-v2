"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { STOPS, type CardId } from "@/lib/bout/timeline";
import { BOUT, EXP, LINKS, PROJECTS, VICTORY_PITCH } from "@/lib/en-garde/content";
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

const MENU = STOPS.filter((s) => s.id !== "title" && s.id !== "belle");

export default function BoutStage({ children }: { children: ReactNode }) {
  const {
    track, stage, canvas, ring, pin, ready, failed, hud, duel, playing, sound, retro,
    next, goto, stop: pause, startDuel, parry, toggleSound, toggleRetro, wave,
  } = useBout();
  const on = (id: CardId) => hud.card === id;
  const l = hud.lamp === "l" || hud.lamp === "both";
  const r = hud.lamp === "r" || hud.lamp === "both";
  const [menu, setMenu] = useState(false);
  const belle = on("belle") && duel.phase !== "live" && duel.phase !== "hit";
  const extras = (
    <>
      <button type="button" className="btn btn-sm" aria-pressed={sound} onClick={toggleSound}>Sound</button>
      <button type="button" className="btn btn-sm" aria-pressed={retro} onClick={toggleRetro}>8-bit</button>
      <button type="button" className="btn btn-sm" onClick={wave}>Wave</button>
    </>
  );

  return (
    <main className="bout" data-failed={failed ? 1 : 0}>
      <div className="bout-track" ref={track}>
        <div className="bout-stage" ref={stage} data-ready={ready ? 1 : 0}>
          <canvas
            ref={canvas} onClick={wave} role="img"
            aria-label="A sabre final in a packed arena. Panagiotis Kontoeidis, in white, fences a human-sized ladybird called the Bug and wins 5–4."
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
              <h1><small>{SITE.name}</small>Fence the Bug</h1>
              <p>{BOUT.hook}</p>
            </div>

            <Cap on={on("kit")} accent="var(--color-lime)" tag={<><span>1st touch</span><span>About</span></>}>
              <h2>{BOUT.kit.title}</h2>
              <p>{BOUT.kit.body}</p>
              <ul className="sr-only">{Object.values(BOUT.kit.labels).map((x) => <li key={x}>{x}</li>)}</ul>
            </Cap>
            {EXP.slice(0, 2).map((e, i) => (
              <Cap key={e.company} on={on(i ? "logicea" : "kotsovolos")} accent={e.accent} tag={<><span>2nd touch</span><span>{e.dates}</span></>}>
                <h2>{e.company}</h2>
                <p className="sub">{e.role}</p>
                <p>{BOUT.jobs[i]}</p>
              </Cap>
            ))}
            {PROJECTS.slice(0, 3).map((p, i) => (
              <Cap key={p.title} on={on(`p${i}` as CardId)} side={i === 1 ? "right" : undefined} accent={p.accent} tag={<><span>3rd touch</span><span>Project {i + 1} of 3</span></>}>
                <h2>{p.title}</h2>
                <p>{BOUT.projects[i]}</p>
                <ul className="chips">{p.chips.map((c) => <li key={c}>{c}</li>)}</ul>
                <div className="row">
                  {p.live && <a className="btn btn-go" href={p.live} target="_blank" rel="noopener">Open it</a>}
                  {p.src && <a className="btn" href={p.src} target="_blank" rel="noopener">Source</a>}
                </div>
              </Cap>
            ))}
            <Cap on={on("trophies")} side="mid" accent="var(--color-gold)" tag={<><span>4th touch</span><span>Trophies</span></>}>
              <h2>{BOUT.trophies.title}</h2>
              <p>{BOUT.trophies.body}</p>
            </Cap>
            <Cap on={belle} side="mid" accent="var(--color-crimson-hi)" tag={<><span>La belle</span><span>4–4</span></>}>
              <h2>{duel.phase === "miss" ? "Halt! Too early or too late." : BOUT.belle.title}</h2>
              <p>{duel.phase === "miss" ? "The referee brings you both back to the line. Try again." : BOUT.belle.body}</p>
              <div className="row"><button type="button" className="btn btn-go" onClick={startDuel}>{duel.phase === "miss" ? "En garde again" : "Take the last touch"}</button></div>
            </Cap>
            {duel.phase === "live" && (
              <>
                <div className="duel" aria-hidden="true"><div className="goal" /><div className="ring" ref={ring} /></div>
                <button type="button" className="parry" onPointerDown={parry} autoFocus aria-label="Parry"><span>Parry: tap or press space</span></button>
              </>
            )}
            <Cap on={on("contact")} side="right" accent="var(--color-lime)" tag={<><span>Victory</span><span>5–4</span></>}>
              <h2>{duel.phase === "hit" && duel.tries < 9 ? "Your parry. His touch." : "He wins. The Bug is fixed."}</h2>
              <p>{VICTORY_PITCH}</p>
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
