import Link from "next/link";
import { BACKPACK, BIO, EQUIPPED, EXP, LINKS, PROJECTS, TIMELINE, VICTORY_PITCH } from "@/lib/en-garde/content";

/** Everything the bout says, in full and in plain HTML: for recruiters, search engines and browsers without WebGL. */
export function MatchReport() {
  return (
    <section className="report" id="report" aria-labelledby="report-h">
      <div className="w">
        <h2 id="report-h">Match report</h2>
        <table className="sheet">
          <tbody>
            <tr><th scope="row">KONTOEIDIS</th><td className="v">V5</td></tr>
            <tr><th scope="row">THE BUG</th><td>D4</td></tr>
          </tbody>
        </table>

        <div className="sec">
          <h3>About</h3>
          <div className="body">
            {BIO.paras.map((p, i) => <p key={i}>{p.map((r) => r.t).join("")}</p>)}
            <div className="job">
              <h4>Works with</h4>
              <ul className="kit">{[...EQUIPPED, ...BACKPACK].map(([n]) => <li key={n}>{n}</li>)}</ul>
            </div>
          </div>
        </div>

        <div className="sec">
          <h3>Experience</h3>
          <div className="body">
            {EXP.map((e) => (
              <article className="job" key={e.company}>
                <h4>{e.company}</h4>
                <p className="meta">{e.role}<br />{e.dates}</p>
                <ul>{e.bullets.map((b) => <li key={b}>{b}</li>)}</ul>
              </article>
            ))}
          </div>
        </div>

        <div className="sec">
          <h3>Projects</h3>
          <div className="body">
            {PROJECTS.map((p) => (
              <article className="job" key={p.title}>
                <h4>{p.title}</h4>
                <p className="meta">{p.chips.join(", ")}</p>
                <p>{p.tagline}. {p.desc}{/[.!?]$/.test(p.desc) ? "" : "."} {p.note}</p>
                <p>
                  {p.live && <a href={p.live} target="_blank" rel="noopener">Open {p.title}</a>}
                  {p.live && p.src && " · "}
                  {p.src && <a href={p.src} target="_blank" rel="noopener">Source code</a>}
                </p>
              </article>
            ))}
          </div>
        </div>

        <div className="sec">
          <h3>Two careers</h3>
          <div className="body">
            <ul className="years">
              {TIMELINE.map((m) => <li key={m.title}><b>{m.when}</b><span>{m.title}. {m.note}</span></li>)}
            </ul>
          </div>
        </div>

        <div className="sec">
          <h3>Contact</h3>
          <div className="body">
            <p>{VICTORY_PITCH}</p>
            <div className="row">
              <a className="btn btn-go" href={`mailto:${LINKS.email}`}>Email me</a>
              <a className="btn" href={LINKS.linkedin} target="_blank" rel="noopener">LinkedIn</a>
              <a className="btn" href={LINKS.github} target="_blank" rel="noopener">GitHub</a>
              {LINKS.resume && <a className="btn" href={LINKS.resume} download>Resume</a>}
            </div>
          </div>
        </div>

        <footer>
          <span>Panagiotis Kontoeidis, Athens</span>
          <span>The whole hall is drawn in code: no 3D models, images or sound files.</span>
          <Link href="/classic" prefetch={false}>Play the 8-bit original</Link>
        </footer>
      </div>
    </section>
  );
}
