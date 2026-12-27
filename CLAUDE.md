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

Next.js 16 (App Router), React 19, Tailwind CSS v4 via `@tailwindcss/turbopack`. `next.config.ts` holds the static export for GitHub Pages (only when `PAGES_BASE_PATH` is set) and the Tailwind loader. As AGENTS.md says, check `node_modules/next/dist/docs/` before using Next APIs. Path alias: `@/*` → `src/*`.

`NEXT_PUBLIC_SITE_URL` sets canonical URLs, sitemap, robots and OG. It falls back to `VERCEL_PROJECT_PRODUCTION_URL`, then to localhost (`src/lib/site.ts`).

## The 3D game (`/`)

`src/app/page.tsx` renders `<Arcade>` (client: the pinned stage) around `<Manual>` (server HTML with every fact, also the fallback without WebGL or script). The look is a lost 1999 console game: see `DESIGN.md`. Engine in `src/lib/arcade/` (three.js, no React):

- `stages.ts`: the stage order (`STOPS`), the side each menu window opens on (`SIDE`) and what the menus are told (`View`), shared by the page and the engine. Keep three.js out of it: the page loads it first, the engine arrives later.
- `ps1.ts`: the look. Vertex light, filtered textures (`toTexture` in `tex.ts`), a picture of about 240 lines with 4x smoothed edges but square output pixels, no vertex snap or texture bend, 15-bit colour with ordered dither, and the 8-bit/16-bit boot (`uGen`). Colour management is off: hex values are display values. Meshes on layer 1 (lettering) draw over the hall.
- `mesh.ts` builds geometry from loose triangles; `tex.ts` paints every texture in code (faces included). No model or texture files.
- `rig.ts`: the cast. Poses are the 2D original's twelve joints in the same art pixels, given depth by `lift()`.
- `kit.ts`: hands, trainers and sabres. The weapon hand is a gloved fist built into the sabre, so it turns with the blade; hide the sabre and an open hand takes its place. The free hand is bare, as in real fencing (the Bug wears two gloves).
- The Bug (`makeBug` in `rig.ts`): body, belly and two wing cases that open on a hit and when he cheers; `live()` runs those, his blink and his feelers. Cloth wrapped round a body needs `repeat: "x"`, or half of it is one flat colour.
- `moves.ts`: choreography. `TOUCHES[k]` is his k-th touch, `STEAL` the Bug's cheap shot while the visitor reads. The bout is always 5-4. The Bug holds still until `hit`, the clock lands exactly on it, and the star goes where the blade's tip is (`bladeTip()` in `bout.ts`), so place the fighters until the tip touches. Between two poses in `STANCES`, `stepFeet()` turns distance into real steps: one foot planted, one moving. After a touch both walk home (`walkHome()`) while the camera leaves.
- The last touch has its own options in `Move` (from `grind` down), played by `playFinale()` in `bout.ts`: sparks in the bind, hard cuts (`cut` in a shot), a frame in the 2D original's four inks, the Bug's sabre flying off, K.O. only when the Bug lands. The camera stays on him, not on the Bug.
- `hall.ts` (arena, crowd, trophies: one per line of `TIMELINE`, same order; podium), `screen.ts` (scoreboard pictures), `sfx.ts` (sound, off by default).
- Light: `uSpot` (x, z, radius) is the lit pool, `uHouse` what is left outside it (`HOUSE` per stage, `stepHouseLight()` in `venue.ts`). Materials with `lit: 0` ignore both. In a touch the camera starts wide, closes in for the strike and backs off (`Camera.followTouch()`); `rate` in a move is its slow motion, `roll` in a shot tilts the picture.
- His mask is on for the whole bout and comes off only on the stages in `BARE` (`cast.ts`): title, arena, about, contact. The one exception is the end of the last touch (`unmask`), when the bout is over.
- `game.ts`: the console. Boot, renderer, loop at 30 fps, and the commands the page may call. Each frame `tick()` moves the bout, then the camera, then everything dressed for that picture.
- `bout.ts`: state of the fight. `go(stop)` plays one touch when moving one stage forward, otherwise only the camera moves.
- Each of these owns its own state, and `game.ts` hands them the frame as a `Moment` (`moves.ts`): `venue.ts` (light, crowd, confetti, scoreboard), `cast.ts` (poses, masks, sabres, shadows), `effects.ts` (star, sparks, trails, flash), `lettering.ts` (logo, shouts), `hotspots.ts` (what can be pressed), `pins.ts` (arena labels).
- `camera.ts`: a shot says what must fit; `frame()` finds the distance for any screen. The wide/tall rule in `fit()` must match the media query in `arcade.css`.
- **Scrolling is the controller** (`components/arcade/scrollController.ts`). `STEPS` (`steps.ts`) is the stages with one step per job and per project, so scrolling alone shows everything; add one in `content.ts` and the page grows by itself.
  - Wheel and touch over the hall are taken from the page (`push()`): the first 12px start the next step, the rest is passed to `Game.push()`, which sets the fight's tempo (`tempo.ts`). Slow hand, slow motion; a resting finger stops time; let go and it plays on.
  - Scrolling back rewinds: the touch plays in reverse (`Touch.direction`, `Bout.startRewind()`) and the point comes off the board. Moves must therefore stay pure functions of time.
  - Pushing again during a touch hurries it (`rush`), it never skips content. Somebody who never stops scrolling moves on 0.9s and 420px after a step opened.
  - `receiverOf()` decides who gets a push: a window with more to read, the game, or the page (above the title, below contact).
  - The page itself is lined up with the step unseen (the hall is pinned). Scrollbar, links and menu still move the page and land in `onScroll`. No CSS scroll snap on this page.
- `useGame.ts` starts the engine and holds the React state; the keyboard is in `useStageKeys.ts`.
- The stage bar is the scroll bar: `Game.onMove` moves the runner along it (`stageRunner.ts`, `.rail`). On small screens it is a line above the buttons.
- First visit: the title and arena say to scroll (`GAME.how`), the gold button shows the turning wheel or thumb and names the next step, and visited stages get a lime mark (`seen`).
- `components/arcade/podium.png` and `src/app/opengraph-image.png` are captures of the game. Retake them if the cast or the podium shot changes.
- Copy lives in `GAME` and `MANUAL` in `content.ts`. Reduced motion: the camera cuts, no touches, frames are drawn on demand.
- In dev `window.__game` exposes the engine (`tick(dt)`, `skip()`).

## Architecture of the 2D original (`/classic`)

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

- Shared by both sites, in `src/components/`: `ExternalLink`, `useCopyEmail`, `useReducedMotion`. `arcade.css` names its ink and font stack `--night` and `--pixel`.
- Design tokens (`bg-ink`, `text-gold`, `text-lime`, `font-pixel`, `font-vt`), the responsive type scale and pixel-border utilities: `src/app/globals.css`. Fonts (Press Start 2P, VT323) load in `layout.tsx`.
- Pixel sprites and dither helpers: `pixel.ts`. 12×12 icons rasterised to data URLs: `icons.ts`. Company logos as pixel grids: `logos.ts`.
- Portrait: `public/portrait.png` (square, shown at 128×128, pixelated).

## Contact

There is no form. The victory card (`cards/VictoryCard.tsx`) shows direct links. `LINKS.email` and `LINKS.resume` in `content.ts` turn on the email/copy buttons and the resume download (title + victory cards); both are hidden while unset.
