# FENCE_THE_BUG.EXE — Portfolio v2

A lost 1999 fencing game that turned out to be a portfolio. A low-poly arena is the menu: the scoreboard holds the projects, the ad boards the jobs, the trophy table the trophies. The instruction manual under it has every fact in plain HTML. The 2D original lives at `/classic`.

Built with Next.js (App Router), React, TypeScript, three.js and Tailwind CSS v4.

## Getting started

Requires Node 20.9+ (`.nvmrc` pins 22).

```bash
nvm use
npm install
npm run dev      # http://localhost:3000
npm run build && npm start
```

Set `NEXT_PUBLIC_SITE_URL` (e.g. `https://example.com`) for canonical URLs, sitemap, robots.txt and Open Graph.
On Vercel it falls back to the production domain.

## Project structure

```
src/
├─ app/
│  ├─ layout.tsx            fonts (Press Start 2P, VT323), metadata
│  ├─ page.tsx              the 3D game + manual + Person JSON-LD
│  ├─ classic/page.tsx      the 2D original (<EnGarde />)
│  ├─ robots.ts, sitemap.ts robots.txt and sitemap.xml
│  ├─ opengraph-image.png   share card: a capture of the title screen
│  ├─ icon.png, apple-icon.png
│  └─ globals.css           design tokens, responsive type scale, pixel-border utilities
├─ lib/site.ts             site URL + SEO copy
├─ lib/arcade/              3D game engine (three.js, no React); see CLAUDE.md
├─ components/arcade/       stage, menus, manual, scroll wiring
├─ components/*.ts(x)       shared by both sites: external links, copy email, reduced motion
├─ lib/en-garde/            2D engine (no React), plus content.ts, shared by both
│  ├─ content.ts            ALL portfolio copy: bio, stats, skills, jobs, projects, trophies, links
│  ├─ rounds.ts             card ids + which cards each round reveals
│  ├─ layout.ts             viewport → scroll timeline (segments, snap points, card windows)
│  ├─ model.ts              scroll position → animation state (pose, bug, score, effects)
│  ├─ cards.ts              per-card slide position and hit state
│  ├─ hud.ts                HUD view-model (round, score, lamps, section menu)
│  ├─ scene.ts              draws one arena frame onto canvas
│  ├─ arena.ts              backdrop: floodlight rig, dithered lighting, crowd, LED ribbon, piste
│  ├─ pixel.ts              pixel-art primitives, dither/hash helpers and sprites (fencer, bug, props)
│  └─ icons.ts              12×12 pixel icons, rasterised to data URLs
└─ components/en-garde/
   ├─ EnGarde.tsx           top-level client component; composes everything
   ├─ useEnGarde.ts         scroll/resize/tick listeners, layout + model, canvas drawing
   ├─ ui.tsx                shared primitives: Panel, CardSlot, LogoTile, PixelIcon, buttons
   ├─ ArenaOverlays.tsx     VICTORY label, TOUCHÉ flash, scroll hint, CRT
   ├─ cards/                one component per card type
   └─ hud/                  desktop and mobile HUDs
```

Data flows one way: `content` → `rounds` → `layout` → `model` → (`cards`, `hud`, `scene`) → React components.

## Common edits

- **Change copy / add a job, project, trophy or skill**: edit `src/lib/en-garde/content.ts`. A new job or
  project adds a step to the 3D game by itself; on `/classic` it goes inside its existing card.
- **Portrait**: replace `public/portrait.png` (square; shown at 128×128 with pixelated scaling).
- **Colours / fonts**: tokens live in `src/app/globals.css` (`bg-ink`, `text-gold`, `text-lime`, `font-pixel`, `font-vt`, …).
- **Pacing**: `<EnGarde pace="Snappy" | "Normal" | "Leisurely" />` in `src/app/classic/page.tsx`.
  Other props: `crt` (scanlines on by default), `forceReducedMotion`.

## Accessibility

- `prefers-reduced-motion` turns lunges/slides into fades.
- Tabbing into a card that is off screen jumps the scroll to it.
- Phones (< 600px) get larger type, 44px tap targets and a menu sheet.
