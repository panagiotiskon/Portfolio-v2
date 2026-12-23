# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Commands

Node 22 (`.nvmrc`; needs 20.9+).

```bash
npm run dev          # http://localhost:3000
npm run build        # production build
npm start            # serve the build
npm run lint         # eslint (flat config, next core-web-vitals + typescript)
npx tsc --noEmit     # type check (no script for it)
```

There is no test suite.

## Stack notes

Next.js 16 (App Router), React 19, Tailwind CSS v4 via `@tailwindcss/turbopack`. `next.config.ts` turns on `cacheComponents` and `partialPrefetching`. As AGENTS.md says, check `node_modules/next/dist/docs/` before using Next APIs. Path alias: `@/*` → `src/*`.

`NEXT_PUBLIC_SITE_URL` sets canonical URLs, sitemap, robots and OG. It falls back to `VERCEL_PROJECT_PRODUCTION_URL`, then to localhost (`src/lib/site.ts`).

## The 3D bout (`/`)

`src/app/page.tsx` renders `<BoutStage>` (client) around `<MatchReport>` (server HTML with all content in full).

- `src/lib/bout/timeline.ts` is the script: fencer tracks, camera keys, moods, card windows, all functions of one number **T** (seconds, 0 to `END`). To change choreography or pacing, edit keys here.
- `engine.ts` owns the renderer and chases `target` T. `HITS` crossings fire sound, shake and the impact frame. A jump of more than 7 s is a cut.
- `tools/sculpt.py` sculpts heads, hair, hands, shoes and the Bug as signed distance fields and packs them into `src/lib/bout/assets/kit.bin` plus two painted faces; `kit.ts` unpacks them. `python tools/sculpt.py bug` redoes one part. The head is a likeness of Panagiotis: check it with him before changing it.
- `fencer.ts` is the rig (IK, CPU-lofted limbs with cloth folds from `loft.ts`) and the characters; `poses.ts` the pose library (fencer faces +x, weapon side is +z); `crowd.ts` the spectators, phones and card stunts; `courtside.ts` photographers, crews, coaches and flags; `arena.ts` the hall; `setpieces.ts` the project scenes, the big cube lettering (`Letters`, texts in `SIGNS` in `engine.ts`, timing in `WORDS` in `timeline.ts`) and sparks.
- The Bug is a friendly gummy ladybird: two arms, two legs, big eyes, sweatband. Keep it that way; no insect legs, mandibles or brown shell. It must never look like a cockroach.
- `duel.ts` is the last touch as a game (three attacks, three parries). While it runs, T waits at 88.6 and its poses replace the timeline's; winning hands over at T 90.29. `tempo()` in `timeline.ts` is the slow motion of the "next" button. A camera key with `cut` is a hard cut.
- `materials.ts` / `post.ts`: every opaque material writes colour plus an id/normal target; `post.ts` draws contact shade, ink lines, depth of field, bloom, the grade, lens effects and the 8-bit mode from them. Light that should stay sharp in front of a blurred hall must write depth (`solid` in `light()`). The piste is a transparent LED floor over mirrored copies of the fencers; `uRing` carries the light rings of each touch. Meshes on layer `CAST` go into the key light's shadow map. Object ids decide where outlines appear. Colour management is off: hex values are display values.
- `components/bout/useBout.ts` maps page scroll to T, runs the "next" button and starts the duel. `bout.css` holds the styles.
- Keep it presentable: one idea per stop, one piece of lettering at a time, a quiet crowd in the colour of the house light, and no text on boards, floor or signs beyond the one LED strip. The score is the only box in the top bar.
- Captions live in `BOUT` in `content.ts`. Keep them to one short line: names and big claims stand in the hall as lettering, details belong in the match report. Reduced motion shows still frames at `BEATS`. If WebGL fails, the match report stands alone.
- In dev (or with `#debug`) `window.__bout` exposes the engine: set `T` and `target`, then call `render()`.

## Architecture of the 8-bit original (`/classic`)

The original site is one scroll-driven pixel-art fencing bout ("FENCE_THE_BUG.EXE"). `src/app/classic/page.tsx` renders `<EnGarde />`. Each scroll beat the fencer lunges at a target, and each hit reveals the next portfolio card.

Two layers:

- **`src/lib/en-garde/`**: a framework-free engine. No React and no DOM access, except `scene.ts`/`arena.ts`, which draw onto a canvas context they are handed.
- **`src/components/en-garde/`**: React. `useEnGarde.ts` owns the scroll, resize and tick listeners, DOM measurement and canvas drawing. `EnGarde.tsx` composes the HUD, overlays and cards.

Data flows one way: `content` → `rounds` → `layout` → `model` → (`cards`, `hud`, `scene`) → components.

- `content.ts` holds **all** portfolio copy. Edit copy only here.
- `rounds.ts` gives each card a fixed id (0 = title, 1 = profile, then about, experience, projects, trophies, contact) and maps rounds 2–6 to them. The bout is a 5-touch pool bout: one touch per round, the bug ripostes after each of the first four, so it ends 5–4 with la belle at 4–4. A new job or project goes inside its existing card, not into a new touch.
- `layout.ts` turns viewport size + measured card overflow into a timeline of segments (`title` / `trans` / `touche`), snap points and per-card slide windows. Every round change is a short `TRANS` walk past the round sign: no interstitial screen, the HUD carries the round. The final card (contact) slides in only after the winning hit.
- `model.ts` is a pure function from (layout, scroll y, motion input) to the arena state: pose, bug, score, effects. `HIT` = 0.45 (defined in `layout.ts`) is the progress point in a touché where the blade lands.
- `cards.ts` gives each card's slide transform, opacity, glow and content scroll.

### Reading pauses (page y vs bout y)

Tall cards do not scroll on their own, because a nested scroller would fight page swipes. Instead, `layout.ts` puts a `Hold`: the bout stops at the card's resting point for `len` px of page scroll, and that scroll moves the card's content (`readOffset`). This gives two coordinate spaces:

- **page y**: the scroll position, which includes every pause. It is `window.scrollY` on desktop. On touch devices (`(hover: none) and (pointer: coarse)`) the bout scrolls an inner fixed box instead, with the arena sticky inside it, so the address bar never hides and slides the arena up and down. Always read it with `readY()` and move it with `scrollToPage()`/`jumpTo()` in `useEnGarde.ts`, never with `window` directly.
- **bout y**: what segments, windows and snaps are written in, with pauses removed.

Convert with `boutY(L, pageY)` and `pageY(L, boutY)`. Mixing the two is the most likely source of scroll bugs. Overflow is measured from the DOM in `useEnGarde.ts`, so layout depends on rendered card heights. When the layout changes, the hook re-anchors the scroll so the user stays at the same bout position. When the mobile keyboard is open, cards fall back to native scroll (`read: null`).

### Props and accessibility

`<EnGarde pace="Snappy" | "Normal" | "Leisurely" crt forceReducedMotion />`. Reduced motion (OS setting or `forceReducedMotion`, which shows up as `m.red`) turns lunges and slides into fades. New motion must respect both, not just the Tailwind `motion-reduce:` variant. Tabbing into an off-screen card scrolls to it (a focusin handler in `useEnGarde.ts`). Phones (< 600px) get larger type, 44px tap targets and a menu sheet (`hud/MobileHud.tsx`).

## Where things live

- Design tokens (`bg-ink`, `text-gold`, `text-lime`, `font-pixel`, `font-vt`), the responsive type scale and pixel-border utilities: `src/app/globals.css`. Fonts (Press Start 2P, VT323) load in `layout.tsx`.
- Pixel sprites and dither helpers: `pixel.ts`. 12×12 icons rasterised to data URLs: `icons.ts`. Company logos as pixel grids: `logos.ts`.
- Portrait: `public/portrait.png` (square, shown at 128×128, pixelated).

## Contact

There is no form. The victory card (`cards/VictoryCard.tsx`) shows direct links. `LINKS.email` and `LINKS.resume` in `content.ts` turn on the email/copy buttons and the resume download (title + victory cards); both are hidden while unset.
