"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { SIDE, STOPS } from "@/lib/arcade/stages";
import { EXP, GAME, keepDot, LINKS, PROFILE, PROJECTS, STACK, STATS, TIMELINE, VICTORY_PITCH, type StopId } from "@/lib/en-garde/content";
import { SITE } from "@/lib/site";
import { LogoTile } from "../en-garde/ui";
import { ExternalLink } from "../ExternalLink";
import { CopyEmail } from "./CopyEmail";
import { STEPS, stepOf } from "./steps";
import { useGame } from "./useGame";
import "./arcade.css";

const STAGES = STOPS.slice(2);
const short = (company: string) => company.split(" · ")[0];

function Arrow() {
  return (
    <svg className="arrow" aria-hidden="true" viewBox="0 0 7 9" width="14" height="18" shapeRendering="crispEdges">
      <path d="M1 0h2v1h1v1h1v1h1v1h1v1h-1v1h-1v1h-1v1h-1v1h-2z" fill="currentColor" />
    </svg>
  );
}

type WinProps = { id: keyof typeof SIDE; part?: number; view: { stop: StopId; open: boolean }; title: ReactNode; children: ReactNode };
/** A menu window. Inert until the camera has arrived. */
function Win({ id, part = 0, view, title, children }: WinProps) {
  const on = view.stop === id && view.open;
  const box = useRef<HTMLElement>(null);
  const [more, setMore] = useState(false);
  const look = () => { const b = box.current; if (b) setMore(b.scrollHeight - b.scrollTop - b.clientHeight > 24); };
  useEffect(() => {
    const b = box.current;
    if (!on || !b) return;
    b.scrollTop = 0;
    const size = new ResizeObserver(() => setMore(b.scrollHeight - b.scrollTop - b.clientHeight > 24));
    size.observe(b);
    return () => size.disconnect();
  }, [on, part]);
  return (
    <section ref={box} className={`win win-${SIDE[id]}`} data-on={on ? 1 : 0} data-more={more ? 1 : 0} onScroll={look} inert={!on} aria-labelledby={`w-${id}`} tabIndex={-1}>
      <div id={`w-${id}`}>{title}</div>
      {children}
      <span className="more" aria-hidden="true"><Arrow /></span>
    </section>
  );
}

function Tabs({ label, items, at, set }: { label: string; items: string[]; at: number; set: (i: number) => void }) {
  return (
    <div className="tabs" role="group" aria-label={label}>
      {items.map((s, i) => (
        <button key={s} type="button" aria-pressed={i === at} onClick={() => set(i)}>{s}</button>
      ))}
    </div>
  );
}

/** "Scroll" or "Swipe up", whichever this device does. */
const How = () => <><span className="by-mouse">{GAME.how.mouse}</span><span className="by-touch">{GAME.how.touch}</span>{" "}</>;
/** The controller: a mouse whose wheel turns, or a thumb going up the glass. */
function Hand() {
  return (
    <span className="hand" aria-hidden="true">
      <svg className="by-mouse" viewBox="0 0 11 15" width="22" height="30" shapeRendering="crispEdges"><path d="M3 0h5v1h2v2h1v9h-1v2h-2v1h-5v-1h-2v-2h-1v-9h1v-2h2zM3 2v1h-1v9h1v1h5v-1h1v-9h-1v-1z" fill="currentColor" fillRule="evenodd" /><path className="turn" d="M5 4h1v3h-1z" fill="currentColor" /></svg>
      <svg className="by-touch" viewBox="0 0 11 15" width="22" height="30" shapeRendering="crispEdges"><path className="turn" d="M5 0h1v1h1v1h1v1h1v1h-3v4h-1v-4h-3v-1h1v-1h1v-1h1z" fill="currentColor" /><path d="M4 9h3v3h2v3h-7v-3h2z" fill="currentColor" /></svg>
    </span>
  );
}
/** He runs along the stage bar as the visitor scrolls. */
const Runner = () => (
  <svg className="runner" viewBox="0 0 13 11" width="26" height="22" shapeRendering="crispEdges">
    <path d="M4 0h3v3h-3zM3 3h4v1h2v1h-2v2h-4v-2h-1v1h-1v-2h2z" fill="#fff" /><path d="M5 1h2v1h-2z" fill="#0e0a2c" /><path d="M9 4h4v1h-4z" fill="#ffc94a" />
    <g className="leg-a"><path d="M2 7h2v2h-2zM6 7h2v2h-2z" fill="#fff" /><path d="M1 9h3v2h-3zM7 9h3v2h-3z" fill="#3cff7a" /></g>
    <g className="leg-b"><path d="M4 7h3v2h-3z" fill="#fff" /><path d="M3 9h5v2h-5z" fill="#3cff7a" /></g>
  </svg>
);

/** The most famous countdown in the arcade. It has no consequences: at zero it says so, then the pitch comes back. */
function Continue({ run }: { run: boolean }) {
  const [n, set] = useState(9);
  useEffect(() => {
    if (!run || n < 0) return;
    const id = setTimeout(() => set(n - 1), n ? 1000 : 5000);
    return () => clearTimeout(id);
  }, [run, n]);
  return (
    <div className="count">
      <h2>{GAME.contact.title}</h2>
      <b aria-hidden="true" data-on={n < 0 ? 0 : 1}>{Math.max(n, 0)}</b>
      <p data-on={n ? 1 : 0}>{VICTORY_PITCH}</p>
      <p data-on={n ? 0 : 1}>{GAME.contact.zero}</p>
    </div>
  );
}

export default function Arcade({ children, forceReducedMotion = false }: { children: ReactNode; forceReducedMotion?: boolean }) {
  const {
    track, canvas, tipEl, rail, pin, view, status, still, tip, job: jobAt, project: projectAt, row: rowAt, setRow,
    sound, toggleSound, goto, pointer, step, seen,
  } = useGame(forceReducedMotion);
  const [menu, setMenu] = useState(false);
  const next = STEPS[step + 1];
  const nextName = !next ? "" : next.part === 0 ? GAME.stops[next.id].name : next.id === "experience" ? short(EXP[next.part].company) : PROJECTS[next.part].title;
  const mark = (id: StopId) => (seen.includes(id) && id !== view.stop ? 1 : 0);
  const title = view.stop === "title", booting = view.gen < 2;
  const job = EXP[jobAt], pr = PROJECTS[projectAt];
  const walk = (id: StopId) => { setMenu(false); goto(id); };

  return (
    <main className="arcade" data-status={status}>
      <a className="skip-link" href="#manual">{GAME.toManual}</a>
      <div className="track" ref={track} data-stop={view.stop} style={{ height: `${STEPS.length * 100}svh` }}>
        {STOPS.map((id) => <span key={id} id={id === "title" ? undefined : id} className="stop" style={{ top: `${(stepOf(id) * 100) / STEPS.length}%` }} />)}
        <div className="stage">
          <canvas
            ref={canvas} {...pointer} data-hot={tip ? 1 : 0} role="img"
            aria-label="A low-poly sabre final from 1999. Panagiotis, in silver and lime trainers, fences the Bug, a ladybird in a sweatband. He wins 5 to 4."
          />
          <div className="ui">
            {status === "loading" && <p className="reading" role="status">Reading disc</p>}

            {/* score */}
            <header className="hud" data-on={title ? 0 : 1} inert={title}>
              <div className="bar bar-l" data-lamp={view.lamp === 0 ? 1 : 0}>
                <span className="who">Panagiotis</span>
                <span className="life" aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <i key={i} data-on={i >= view.score[1] ? 1 : 0} />)}</span>
              </div>
              <div className="score" role="img" aria-label={`Panagiotis ${view.score[0]}, the Bug ${view.score[1]}`}><b>{view.score[0]}</b><b>{view.score[1]}</b></div>
              <div className="bar bar-r" data-lamp={view.lamp === 1 ? 1 : 0}>
                <span className="who">The Bug</span>
                <span className="life" aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <i key={i} data-on={i >= view.score[0] ? 1 : 0} />)}</span>
              </div>
              <p className="steal" role="status" data-on={view.steal ? 1 : 0}>{view.steal}</p>
            </header>

            {/* title screen: the logo itself is in the picture */}
            <div className="title" data-on={title ? 1 : 0} inert={!title}>
              <h1><span className="sr-only">Fence the Bug. </span>{SITE.name}</h1>
              <div className="row">
                <button type="button" className="btn go boss" onClick={() => goto("arena")}><Hand /><span><How />{GAME.how.start}</span></button>
              </div>
              <a className="plain" href="#manual">{GAME.toManual}</a>
              <p className="tiny">{booting && status === "ready" ? (view.gen ? "16-bit" : "8-bit") : "\u00a0"}</p>
            </div>

            {/* the arena is the menu */}
            <div className="hub" data-on={view.stop === "arena" && view.open ? 1 : 0} inert={!(view.stop === "arena" && view.open)}>
              <div className="hub-top"><h2><Hand /><span><How />{GAME.how.fight}</span></h2><p>{GAME.how.or}</p></div>
              {STAGES.map((id) => (
                <button key={id} type="button" ref={pin(id)} className={`pin pin-${id}`} data-seen={mark(id)} onClick={() => goto(id)}>
                  {GAME.stops[id].name}
                </button>
              ))}
            </div>

            <Win id="about" view={view} title={<h2>{GAME.about.select}</h2>}>
              <dl className="card">{PROFILE.map(([k, v]) => <div key={k}><dt>{k.toLowerCase()}</dt><dd>{v}</dd></div>)}</dl>
              <dl className="stats">
                {STATS.map(([k, n]) => (
                  <div key={k}><dt>{k.toLowerCase()}</dt><dd aria-label={`${n} out of 10`} style={{ "--n": n } as CSSProperties}><i /></dd></div>
                ))}
              </dl>
              <h3>Equipped</h3>
              <dl className="stack">{STACK.map(([group, items]) => <div key={group}><dt>{group}</dt><dd><ul className="chips">{items.map((s) => <li key={s}>{s}</li>)}</ul></dd></div>)}</dl>
            </Win>

            <Win id="experience" view={view} part={jobAt} title={<Tabs label="Jobs" items={EXP.map((e) => short(e.company))} at={jobAt} set={(i) => goto("experience", i)} />}>
              <div className="head"><div><h2>{keepDot(job.company)}</h2><p className="sub">{keepDot(job.role)}</p><p className="when">{job.dates}</p></div>{job.logo && <LogoTile name={job.logo} />}</div>
              <ul className="bullets">{job.bullets.map((b) => <li key={b}>{b}</li>)}</ul>
            </Win>

            <Win id="projects" view={view} part={projectAt} title={<Tabs label="Projects" items={PROJECTS.map((p) => p.title)} at={projectAt} set={(i) => goto("projects", i)} />}>
              <div className="head"><div><h2>{pr.title}</h2><p className="sub">{pr.tagline}</p></div>{pr.logo && <LogoTile name={pr.logo} />}</div>
              <p className="desc">{pr.desc}</p>
              <ul className="chips">{pr.chips.map((c) => <li key={c}>{c}</li>)}</ul>
              <div className="row">
                {pr.live && <ExternalLink className="btn go" href={pr.live}><Arrow />Play it live<span className="sr-only">: {pr.title}</span></ExternalLink>}
                {pr.src && <ExternalLink className="btn" href={pr.src}>Source<span className="sr-only"> code of {pr.title}</span></ExternalLink>}
              </div>
            </Win>

            <Win id="trophies" view={view} title={<h2>{GAME.trophies.title}</h2>}>
              <ol className="rows">
                {TIMELINE.map((m, i) => (
                  <li key={m.title}>
                    <button type="button" aria-pressed={rowAt === i} onClick={() => setRow(i)}>
                      <span className="yr">{m.when}</span><span className="tt">{m.title}</span>
                      {rowAt === i && <span className="nt">{m.note}</span>}
                    </button>
                  </li>
                ))}
              </ol>
            </Win>

            <Win id="contact" view={view} title={<Continue key={view.stop} run={view.stop === "contact" && view.open && !still} />}>
              <p className="mail">{LINKS.email}</p>
              <div className="row pair">
                <a className="btn go" href={`mailto:${LINKS.email}`}><Arrow />Email me</a><CopyEmail />
                <ExternalLink className="btn" href={LINKS.linkedin}>LinkedIn</ExternalLink>
                <ExternalLink className="btn" href={LINKS.github}>GitHub</ExternalLink>
                {LINKS.resume && <a className="btn" href={LINKS.resume} download>Resume</a>}
              </div>
            </Win>

            {/* controls */}
            <nav className="ctl" aria-label="Stages" data-on={title ? 0 : 1} inert={title}>
              <button type="button" className="btn small burger" aria-expanded={menu} aria-controls="stages" onClick={() => setMenu((m) => !m)}>{menu ? "Close" : "Stages"}</button>
              <div className="rail" ref={rail} aria-hidden="true"><i /><Runner /></div>
              <ol id="stages" data-open={menu ? 1 : 0}>
                <li><button type="button" aria-current={view.stop === "arena" ? "step" : undefined} onClick={() => walk("arena")}>{GAME.stops.arena.name}</button></li>
                {STAGES.map((id) => (
                  <li key={id}><button type="button" data-seen={mark(id)} aria-current={view.stop === id ? "step" : undefined} onClick={() => walk(id)}>{GAME.stops[id].name}{mark(id) ? <span className="sr-only">, seen</span> : null}</button></li>
                ))}
                <li><a href="#manual" onClick={() => setMenu(false)}>Manual</a></li>
              </ol>
              <span className="grow" />
              <button type="button" className="btn small" aria-pressed={sound} onClick={toggleSound}>Sound<span className="onoff">{sound ? "on" : "off"}</span></button>
              {next ? (
                <button type="button" key={step} className="btn small go nudge" onClick={() => goto(next.id, next.part)}><Hand /><span className="sr-only">Next: </span>{nextName}</button>
              ) : (
                <a className="btn small go" href="#manual"><Hand />Manual</a>
              )}
            </nav>
          </div>
          <div ref={tipEl} className="tip" data-on={tip ? 1 : 0} aria-hidden="true">{tip}</div>
        </div>
      </div>
      {children}
    </main>
  );
}
