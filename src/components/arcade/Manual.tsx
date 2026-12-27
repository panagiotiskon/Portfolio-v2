import Image from "next/image";
import Link from "next/link";
import { Fragment, type CSSProperties } from "react";
import portrait from "../../../public/portrait.png";
import podium from "./podium.png";
import { BIO, EXP, GAME, keepDot, LINKS, MANUAL as M, PROFILE, PROJECTS, STACK, TIMELINE, TITLE_ROLE, VICTORY_PITCH } from "@/lib/en-garde/content";
import { SITE } from "@/lib/site";
import { LogoTile } from "../en-garde/ui";
import { ExternalLink } from "../ExternalLink";
import { CopyEmail } from "./CopyEmail";

const Out = ({ href, children, go }: { href: string; children: React.ReactNode; go?: boolean }) => (
  <ExternalLink className={`btn ${go ? "go" : ""}`} href={href}>{children}</ExternalLink>
);

/** The booklet from the jewel case. Server-rendered: it works with no script, no WebGL and no patience. */
export function Manual() {
  return (
    <article className="manual" id="manual">
      <header className="cover">
        <h2>{M.cover}</h2>
        <div>
          <p className="big">{SITE.name}</p>
          <p>{TITLE_ROLE[0]}<br />{TITLE_ROLE[1]}</p>
          <div className="row"><a className="btn go" href={`mailto:${LINKS.email}`}>Email me</a><Out href={LINKS.linkedin}>LinkedIn</Out><Out href={LINKS.github}>GitHub</Out></div>
        </div>
      </header>

      <section className="spread" aria-labelledby="m-story">
        <div>
          <h3 id="m-story">{M.story}</h3>
          {BIO.paras.map((runs, i) => <p key={i}>{runs.map((r, k) => (r.g ? <strong key={k}>{r.t}</strong> : r.t))}</p>)}
          <div className="warn"><h4>{M.warning.title}</h4><p>{M.warning.body}</p></div>
        </div>
        <div>
          <div className="id">
            <Image src={portrait} alt="Pixel-art portrait of Panagiotis" width={156} height={156} className="pixelated" />
            <dl>{PROFILE.map(([k, v]) => <div key={k}><dt>{k.toLowerCase()}</dt><dd>{v}</dd></div>)}</dl>
          </div>
          <h3>{M.equipped}</h3>
          <dl className="kit">{STACK.map(([group, items]) => <div key={group}><dt>{group}</dt><dd>{items.map((s) => <span key={s}>{s}</span>)}</dd></div>)}</dl>
        </div>
      </section>

      <section className="spread" aria-labelledby="m-controls">
        <div>
          <h3 id="m-controls">{M.controls.title}</h3>
          <p>{GAME.poke}</p>
        </div>
        <div>
          <dl className="keys">{M.controls.rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        </div>
      </section>

      <section className="career" aria-labelledby="m-career">
        <h3 id="m-career">{M.career}</h3>
        {EXP.map((e) => (
          <div className="job" key={e.company}>
            <div>{e.logo && <LogoTile name={e.logo} />}<p className="yr">{e.dates}</p></div>
            <div><h4>{keepDot(e.company)}</h4><p className="sub">{keepDot(e.role)}</p><ul className="bullets">{e.bullets.map((b) => <li key={b}>{b}</li>)}</ul></div>
          </div>
        ))}
      </section>

      <section className="stages" aria-labelledby="m-stages">
        <h3 id="m-stages">{M.stages}</h3>
        {PROJECTS.map((p) => (
          <div className="proj" key={p.title} style={{ "--brand": p.brand, "--on": p.onBrand } as CSSProperties}>
            <div className="plate">{p.logo && <LogoTile name={p.logo} />}<h4>{p.title}</h4></div>
            <div>
              <p className="sub">{p.tagline}</p>
              <p>{p.desc}</p>
              {p.note && <p>{p.note}</p>}
              <p className="yr">{p.chips.map((c, i) => <Fragment key={c}>{i ? " " : ""}<span className="one">{c}{i < p.chips.length - 1 ? "," : ""}</span></Fragment>)}</p>
              <div className="row">{p.live && <Out href={p.live} go>Play it live<span className="sr-only">: {p.title}</span></Out>}{p.src && <Out href={p.src}>Source<span className="sr-only"> code of {p.title}</span></Out>}</div>
            </div>
          </div>
        ))}
      </section>

      <section className="records" aria-labelledby="m-records">
        <h3 id="m-records">{M.records}</h3>
        <ol>{TIMELINE.map((m) => <li key={m.title}><span className="yr">{m.when}</span><h4>{m.title}</h4><p>{m.note}</p></li>)}</ol>
      </section>

      <footer className="support" id="support">
        <div>
          <h3>{M.support}</h3>
          <p>{VICTORY_PITCH}</p>
          <p className="mail">{LINKS.email}</p>
          <div className="row pair"><a className="btn go" href={`mailto:${LINKS.email}`}>Email me</a><CopyEmail /><Out href={LINKS.linkedin}>LinkedIn</Out><Out href={LINKS.github}>GitHub</Out></div>
        </div>
        <Image src={podium} alt={M.still} sizes="(max-width: 819px) 100vw, 520px" />
        <p className="end"><a className="again" href="#arena">{M.again}</a><Link href="/classic">{M.classic}</Link></p>
      </footer>
    </article>
  );
}
