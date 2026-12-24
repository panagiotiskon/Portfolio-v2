---
name: FENCE_THE_BUG.EXE
description: A lost 1999 fencing game that became a developer portfolio
colors:
  ink: "#0e0a2c"
  hall: "#2a1650"
  window-top: "#43239a"
  window-bottom: "#14235f"
  window-edge: "#cfc4ff"
  text: "#ece8f5"
  lime: "#3cff7a"
  crimson: "#ff3b4e"
  crimson-dark: "#c8102e"
  gold: "#ffc94a"
  piste: "#2c55dc"
  seats: "#e2632f"
  floor: "#a8327e"
  teal: "#28b8b0"
  paper: "#d9d6e6"
  paper-alt: "#c3bfd8"
  print-ink: "#1b1530"
  print-spot: "#b30f2c"
typography:
  display:
    fontFamily: "Press Start 2P, monospace"
    fontSize: "clamp(17px, 2.5vw, 32px)"
    fontWeight: 400
    lineHeight: 1.35
  label:
    fontFamily: "Press Start 2P, monospace"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.2
  body:
    fontFamily: "VT323, monospace"
    fontSize: "clamp(22px, 1.65vw, 24px)"
    fontWeight: 400
    lineHeight: 1.22
rounded:
  none: "0px"
spacing:
  sm: "6px"
  md: "14px"
  lg: "24px"
components:
  button:
    backgroundColor: "#2a1c66"
    textColor: "#ffffff"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "10px 16px"
    height: "44px"
  button-go:
    backgroundColor: "{colors.gold}"
    textColor: "{colors.print-ink}"
  tab-selected:
    backgroundColor: "{colors.gold}"
    textColor: "{colors.print-ink}"
  stage-current:
    backgroundColor: "{colors.lime}"
    textColor: "{colors.print-ink}"
---

# Design System: FENCE_THE_BUG.EXE

## Overview

A sports game from 1999 that nobody shipped. The hall is rendered the way late 32-bit hardware with a texture filter did it, and its limits are the style: about 240 lines shown as big square pixels, small soft textures, dithered colour, scan lines. Edges are smoothed and nothing shakes or bends. The test for any change: does it look like the old machine drew it, or like a modern page with a pixel filter? Only the first belongs.

## Colors

Colour has jobs. **Lime** is Panagiotis (trainers, score, current stage). **Crimson** is the Bug and its points. **Gold** is what you can win or press next. The hall owns the rest: violet walls, orange seats, cobalt piste, magenta floor, teal accents. The manual is print: cool grey paper, dark ink, one crimson spot colour.

## Typography

Press Start 2P for titles, labels and numbers, never under 10px. VT323 for everything read as a sentence, 20px or more. In the hall, words are voxels cut from the same 8x8 face, with an ink rim so they read over the crowd. No third face.

## Layout

The arena is the menu; each stage frames one object. On wide screens the window takes about 41% of one side and the camera centres the object in what is left. On tall screens the picture keeps the top half and the window the bottom. Score on top, stages and Next at the bottom, always in the same place.

## Elevation & Depth

Real depth belongs to the hall. Windows and buttons use hard bevels: light top-left, dark bottom-right, swapped when pressed. No blur, no glass, no soft shadows. Shadows in the hall are screen-door discs. Light tells the visitor where to look: one spot on what the stage shows, the rest of the hall in half dark. During a touch the hall goes nearly black, and comes up bright the moment the blade lands.

## Shapes

Square corners. Low-poly bodies of six to eleven sides, exaggerated hands and feet. Textures 64px or smaller, painted in code and filtered (bilinear, no mipmaps).

## Components

- **Window:** dithered violet-to-blue gradient, double lilac frame, opens in steps. A gold arrow shows when there is more to scroll.
- **Life bars:** five cells each; a touch empties one of the opponent's.
- **Labels in the hall:** real buttons pinned to objects. A lime corner means visited, here and in the stage menu.
- **Scroll first:** scrolling plays the game; buttons are shortcuts. Every prompt says scroll (or swipe) and carries the same turning wheel or thumb. Gold, bottom right, always names what comes next.
- **Stage bar:** a piste. He runs along it in step with the fight, lime behind him, gold when the tape runs back.
- **Rewind:** torn cassette bands and one word. Only while scrolling back through a touch.
- **Cheap shot:** the Bug scores while the visitor reads, with one dry line under the score.
- **Motion:** 30 frames a second, short holds on impact. Interface motion moves in steps. With reduced motion the camera cuts and nothing loops.

## Do's and Don'ts

- Do keep the Bug a friendly ladybird: big eyes, sweatband, gloves, socks, trainers, seven spots on a shell that opens. Never a cockroach.
- Do let jokes sit around the facts, never inside them.
- Don't smooth the final picture: textures are filtered, screen pixels stay square.
- Don't add high-resolution textures, bloom, reflections, realistic light or imported models.
- Do keep words in the hall few: a window shows the facts at a glance, the manual tells the rest.
- Don't put content behind play, or more than one window on screen.
- Don't add small labels above headings.
