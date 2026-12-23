// Everything printed in the arena is drawn here on small canvases: no image files are loaded.
import * as THREE from "three";
import type { IconName } from "@/lib/en-garde/content";
import { getIcons } from "@/lib/en-garde/icons";
import { LOGOS, type LogoName } from "@/lib/en-garde/logos";

const cache = new Map<string, THREE.Texture>();
let fonts = { pixel: "monospace", vt: "monospace" };
export const setFonts = (f: typeof fonts) => {
  fonts = f;
};
export const pixelFont = (px: number) => `${px}px ${fonts.pixel}`;
export const vtFont = (px: number) => `${px}px ${fonts.vt}`;

export function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  g.imageSmoothingEnabled = false;
  return [c, g] as const;
}

export function tex(c: HTMLCanvasElement, nearest = false) {
  const t = new THREE.CanvasTexture(c);
  // colours are authored and shown in sRGB, with no conversion anywhere in the pipeline
  t.colorSpace = THREE.NoColorSpace;
  t.minFilter = nearest ? THREE.NearestFilter : THREE.LinearMipmapLinearFilter;
  t.magFilter = nearest ? THREE.NearestFilter : THREE.LinearFilter;
  t.generateMipmaps = !nearest;
  t.anisotropy = nearest ? 1 : 8;
  return t;
}

const once = (key: string, make: () => THREE.Texture) => {
  let t = cache.get(key);
  if (!t) cache.set(key, (t = make()));
  return t;
};
export const disposeTextures = () => {
  cache.forEach((t) => t.dispose());
  cache.clear();
};

const INK = "#14122a";
/** The waves on the shoulders of the national kit, in four blues. `down`: how far they reach. */
const swell = (g: CanvasRenderingContext2D, w: number, down: number, seed: number) => {
  const blues = ["#1d2a6b", "#2447b8", "#2f62e8", "#7fb0ff"];
  blues.forEach((c, i) => {
    g.fillStyle = c;
    const base = down * (1 - i * 0.2);
    g.beginPath();
    g.moveTo(0, 0);
    for (let x = 0; x <= w; x += 8) {
      const u = (x / w) * Math.PI * 2;
      g.lineTo(x, base + Math.sin(u * 2 + seed + i * 0.9) * down * 0.16 + Math.sin(u * 5 + seed * 2 + i * 1.7) * down * 0.07);
    }
    g.lineTo(w, 0);
    g.fill();
    g.strokeStyle = "rgba(244,241,251,.85)";
    g.lineWidth = 3;
    g.stroke();
  });
};
/** Fine twill, so cloth does not look like plastic up close. */
const twill = (g: CanvasRenderingContext2D, w: number, h: number, a: number) => {
  g.strokeStyle = `rgba(70,74,130,${a})`;
  g.lineWidth = 1.4;
  g.beginPath();
  for (let x = -h; x < w; x += 7) {
    g.moveTo(x, h);
    g.lineTo(x + h, 0);
  }
  g.stroke();
};
const stitch = (g: CanvasRenderingContext2D, pts: [number, number][]) => {
  for (const [dash, c, lw] of [[[], "rgba(60,62,120,.55)", 3], [[9, 7], "rgba(60,62,120,.5)", 2]] as [number[], string, number][]) {
    g.setLineDash(dash);
    g.strokeStyle = c;
    g.lineWidth = lw;
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x + (dash.length ? 9 : 0), y) : g.moveTo(x + (dash.length ? 9 : 0), y)));
    g.stroke();
  }
  g.setLineDash([]);
};

/** The jacket: twill, seams, a zip, waves over the shoulders, a name and a country. v runs up the spine. */
export const jacketMap = () =>
  once("jacket", () => {
    const [c, g] = canvas(2048, 1024);
    g.fillStyle = "#eceaf7";
    g.fillRect(0, 0, 2048, 1024);
    swell(g, 2048, 250, 0.6);
    twill(g, 2048, 1024, 0.13);
    // u: 0 weapon side, .25 front, .5 back-arm side, .75 back
    for (const x of [6, 280, 744, 1026, 2042]) stitch(g, [[x, 1024], [x + (x === 280 ? 20 : x === 744 ? -20 : 0), 500], [x, 90]]);
    // zip
    g.fillStyle = "#1d2a6b";
    g.fillRect(506, 60, 12, 964);
    g.fillStyle = "#c9cbe0";
    for (let y = 64; y < 1024; y += 12) g.fillRect(508 + ((y / 12) % 2) * 4, y, 5, 6);
    g.textAlign = "center";
    g.fillStyle = "#1d2a6b";
    g.font = pixelFont(44);
    g.fillText("KONTOEIDIS", 1536, 440);
    g.font = pixelFont(128);
    g.fillText("GRE", 1544, 620);
    // a small flag on the heart
    g.fillStyle = "#2f62e8";
    g.fillRect(600, 372, 90, 60);
    g.fillStyle = "#f4f1fb";
    for (let i = 1; i < 9; i += 2) g.fillRect(600, 372 + i * 6.67, 90, 6.67);
    g.fillStyle = "#2f62e8";
    g.fillRect(600, 372, 34, 33);
    g.fillStyle = "#f4f1fb";
    g.fillRect(613, 372, 7, 33); g.fillRect(600, 385, 34, 7);
    g.fillStyle = "#2f62e8";
    g.fillRect(0, 950, 2048, 22);
    stitch(g, [[0, 936], [2048, 936]]);
    const t = tex(c);
    t.wrapS = THREE.RepeatWrapping;
    return t;
  });
/** Sleeves and legs are tinted by the rings of the limb; this adds weave, seams and the waves. v runs down. */
export const sleeveMap = () =>
  once("sleeve", () => {
    const [c, g] = canvas(512, 1024);
    g.fillStyle = "#fff";
    g.fillRect(0, 0, 512, 1024);
    swell(g, 512, 250, 2.1);
    twill(g, 512, 1024, 0.13);
    stitch(g, [[130, 0], [130, 730]]);
    const t = tex(c);
    t.wrapS = THREE.RepeatWrapping;
    t.flipY = false;
    return t;
  });
export const legMap = () =>
  once("leg", () => {
    const [c, g] = canvas(512, 1024);
    g.fillStyle = "#fff";
    g.fillRect(0, 0, 512, 1024);
    twill(g, 512, 600, 0.13);
    // a blue stripe down the outside, and ribs in the sock
    g.fillStyle = "#2f62e8";
    g.fillRect(0, 0, 14, 596);
    g.fillRect(498, 0, 14, 596);
    stitch(g, [[256, 0], [256, 590]]);
    g.fillStyle = "rgba(60,62,120,.12)";
    for (let x = 0; x < 512; x += 14) g.fillRect(x, 610, 5, 414);
    const t = tex(c);
    t.wrapS = THREE.RepeatWrapping;
    t.flipY = false;
    return t;
  });

/** The Bug is a sweet: raspberry jelly, a peach tummy, a few soft spots. v runs from the seat to the crown. */
export const gummyMap = () =>
  once("gummy", () => {
    const [c, g] = canvas(1024, 1024);
    g.fillStyle = "#ff4a63";
    g.fillRect(0, 0, 1024, 1024);
    const fade = g.createLinearGradient(0, 0, 0, 1024);
    fade.addColorStop(0, "rgba(255,120,120,.55)");
    fade.addColorStop(0.5, "rgba(255,74,99,0)");
    fade.addColorStop(1, "rgba(226,30,90,.55)");
    g.fillStyle = fade;
    g.fillRect(0, 0, 1024, 1024);
    const blob = (x: number, y: number, rx: number, ry: number, col: string, soft: number) => {
      g.filter = `blur(${soft}px)`;
      g.fillStyle = col;
      g.beginPath();
      g.ellipse(x, y, rx, ry, 0, 0, 7);
      g.fill();
      g.filter = "none";
    };
    blob(256, 706, 132, 168, "#ffd9b0", 5);
    for (const [x, y, r] of [[90, 560, 34], [422, 560, 34], [44, 720, 40], [470, 720, 40], [560, 560, 40], [668, 700, 52], [836, 720, 54], [946, 566, 40], [752, 520, 46], [752, 840, 40], [610, 850, 30], [900, 850, 30], [640, 190, 40], [880, 200, 40], [760, 300, 44]]) blob(x, y, r, r * 0.95, "#c4164a", 3);
    const t = tex(c);
    t.wrapS = THREE.RepeatWrapping;
    return t;
  });

/** Wire mesh over the face, painted cloth at the back. */
export const maskMesh = () =>
  once("mask", () => {
    const [c, g] = canvas(2048, 1024);
    // sphere uv: +x (the face) sits at u = 0.5
    g.fillStyle = "#eceaf7";
    g.fillRect(0, 0, 2048, 1024);
    twill(g, 2048, 1024, 0.12);
    g.fillStyle = "#3b4384";
    g.fillRect(444, 80, 1160, 880);
    // the flag, painted on the wire
    g.fillStyle = "#2f62e8";
    for (let i = 0; i < 9; i += 2) g.fillRect(444, 80 + i * 60, 1160, 60);
    g.fillStyle = "#f4f1fb";
    for (let i = 1; i < 9; i += 2) g.fillRect(444, 80 + i * 60, 1160, 60);
    g.fillStyle = "#2f62e8";
    g.fillRect(864, 80, 320, 300);
    g.fillStyle = "#f4f1fb";
    g.fillRect(994, 80, 60, 300);
    g.fillRect(864, 200, 320, 60);
    const low = g.createLinearGradient(0, 420, 0, 960);
    low.addColorStop(0, "rgba(28,30,72,0)");
    low.addColorStop(0.5, "rgba(28,30,72,.85)");
    low.addColorStop(1, "rgba(20,20,54,1)");
    g.fillStyle = low;
    g.fillRect(444, 420, 1160, 540);
    // holes between the wires
    g.fillStyle = "rgba(12,11,34,.62)";
    for (let y = 86; y < 956; y += 17) for (let x = 450; x < 1600; x += 17) g.fillRect(x, y, 11, 11);
    g.strokeStyle = "#1d2a6b";
    g.lineWidth = 22;
    g.strokeRect(444, 80, 1160, 880);
    return tex(c);
  });

export const drawLogo = (g: CanvasRenderingContext2D, name: LogoName, x: number, y: number, px: number, colors?: Record<string, string>) => {
  const l = LOGOS[name];
  l.rows.forEach((row, j) =>
    [...row].forEach((ch, i) => {
      const c = (colors ?? l.colors)[ch];
      if (!c) return;
      g.fillStyle = c;
      g.fillRect(x + i * px, y + j * px, px, px);
    }),
  );
};

export const TIFO_W = 39;
export const TIFO_H = 30;
export type Tifo = "kotsovolos" | "logicea" | "greece";

/** Card stunts. Row 0 is the top of the upper stand. */
export const tifo = (name: Tifo) =>
  once(`tifo-${name}`, () => {
    const [c, g] = canvas(TIFO_W, TIFO_H);
    if (name === "greece") {
      const s = TIFO_H / 9;
      for (let i = 0; i < 9; i++) {
        g.fillStyle = i % 2 ? "#f4f1fb" : "#2f62e8";
        g.fillRect(0, Math.round(i * s), TIFO_W, Math.ceil(s));
      }
      g.fillStyle = "#2f62e8";
      g.fillRect(0, 0, 17, 17);
      g.fillStyle = "#f4f1fb";
      g.fillRect(7, 0, 3, 17);
      g.fillRect(0, 7, 17, 3);
    } else {
      const l = LOGOS[name];
      const w = l.rows[0].length;
      g.fillStyle = l.bg;
      g.fillRect(0, 0, TIFO_W, TIFO_H);
      const h = l.rows.length;
      const kx = name === "logicea" ? 3 : 2; // people sit wider than the rows rise
      const H = 28;
      for (let y = 0; y < H; y++)
        for (let x = 0; x < w * kx; x++) {
          const c1 = l.colors[l.rows[Math.floor((y / H) * h)][Math.floor(x / kx)]];
          if (!c1) continue;
          g.fillStyle = c1;
          g.fillRect(Math.floor((TIFO_W - w * kx) / 2) + x, 1 + y, 1, 1);
        }
    }
    return tex(c, true);
  });

export const ribbon = (key: string, items: string[], fg: string, bg: string) =>
  once(`ribbon-${key}`, () => {
    const [c, g] = canvas(2048, 64);
    g.fillStyle = bg;
    g.fillRect(0, 0, 2048, 64);
    g.fillStyle = fg;
    g.font = pixelFont(32);
    g.textBaseline = "middle";
    const w = 2048 / items.length;
    g.textAlign = "center";
    items.forEach((s, i) => g.fillText(s, w * (i + 0.5), 35));
    const t = tex(c);
    t.wrapS = THREE.RepeatWrapping;
    return t;
  });

/** A swallow-tailed banner for the rafters. */
export const banner = (when: string, title: string, icon: IconName | undefined, bg: string, fg: string) =>
  once(`banner-${when}-${title}`, () => {
    const [c, g] = canvas(512, 1024);
    g.fillStyle = bg;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(512, 0);
    g.lineTo(512, 1024);
    g.lineTo(256, 912);
    g.lineTo(0, 1024);
    g.fill();
    g.fillStyle = fg;
    g.fillRect(26, 30, 460, 10);
    g.fillRect(26, 48, 460, 4);
    g.textAlign = "center";
    const fit = (s: string, max: number, y: number) => {
      let px = max;
      do g.font = pixelFont(px);
      while (g.measureText(s).width > 456 && --px > 12);
      g.fillText(s, 258, y);
    };
    fit(when.toUpperCase(), 150, 230);
    const lines: string[] = [];
    title.toUpperCase().split(" ").forEach((w) => {
      const last = lines[lines.length - 1];
      if (last && (last + " " + w).length <= 11) lines[lines.length - 1] = `${last} ${w}`;
      else lines.push(w);
    });
    lines.forEach((l, i) => fit(l, 46, 320 + i * 62));
    const t = tex(c);
    if (icon) {
      const img = new Image();
      img.onload = () => {
        g.imageSmoothingEnabled = false;
        g.drawImage(img, 136, 580, 240, 240);
        t.needsUpdate = true;
      };
      img.src = getIcons()[icon];
    }
    return t;
  });

export type Board = { left: number; right: number; lamp: "" | "l" | "r" | "both"; line: string };

/** The cube over the piste. Redrawn only when the score changes. */
export class Scoreboard {
  readonly texture: THREE.CanvasTexture;
  private g: CanvasRenderingContext2D;
  private key = "";
  constructor() {
    const [c, g] = canvas(1024, 576);
    this.g = g;
    this.texture = tex(c) as THREE.CanvasTexture;
  }
  draw(b: Board) {
    const key = JSON.stringify(b);
    if (key === this.key) return;
    this.key = key;
    const { g } = this;
    g.fillStyle = "#0b0a17";
    g.fillRect(0, 0, 1024, 576);
    g.textAlign = "center";
    g.fillStyle = b.lamp === "l" || b.lamp === "both" ? "#3cff7a" : "#14351f";
    g.fillRect(28, 28, 470, 70);
    g.fillStyle = b.lamp === "r" || b.lamp === "both" ? "#ff3b4e" : "#3a1020";
    g.fillRect(526, 28, 470, 70);
    g.font = pixelFont(34);
    g.fillStyle = "#c8ffd9";
    g.fillText("KONTOEIDIS", 263, 170);
    g.fillStyle = "#ffb3bb";
    g.fillText("THE BUG", 761, 170);
    g.font = pixelFont(210);
    g.fillStyle = "#3cff7a";
    g.fillText(String(b.left), 275, 420);
    g.fillStyle = "#ff3b4e";
    g.fillText(String(b.right), 773, 420);
    g.fillStyle = "#3a3458";
    g.fillRect(508, 200, 8, 230);
    g.font = pixelFont(36);
    g.fillStyle = "#ffc94a";
    g.fillText(b.line, 512, 526);
    this.texture.needsUpdate = true;
  }
}

/** Lettering on the hall floor. */
export const floorArt = () =>
  once("floor", () => {
    const [c, g] = canvas(1408, 216);
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = pixelFont(104);
    g.fillStyle = "#8d84ff";
    g.fillText("SABRE FINAL", 704, 116);
    g.fillRect(0, 100, 90, 14); g.fillRect(1318, 100, 90, 14);
    return tex(c);
  });
export const greekFlag = () =>
  once("greek-flag", () => {
    const [c, g] = canvas(270, 180);
    g.fillStyle = "#f4f1fb";
    g.fillRect(0, 0, 270, 180);
    g.fillStyle = "#2f62e8";
    for (let i = 0; i < 9; i += 2) g.fillRect(0, i * 20, 270, 20);
    g.fillRect(0, 0, 100, 100);
    g.fillStyle = "#f4f1fb";
    g.fillRect(40, 0, 20, 100); g.fillRect(0, 40, 100, 20);
    return tex(c);
  });
export const sign = (text: string) =>
  once(`sign-${text}`, () => {
    const [c, g] = canvas(460, 150);
    g.fillStyle = "#fff6ea";
    g.fillRect(0, 0, 460, 150);
    g.strokeStyle = INK;
    g.lineWidth = 10;
    g.strokeRect(5, 5, 450, 140);
    g.fillStyle = INK;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = pixelFont(48);
    g.fillText(text, 230, 80);
    return tex(c);
  });
