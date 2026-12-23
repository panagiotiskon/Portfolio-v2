// Everything printed in the arena is drawn here on small canvases: no image files are loaded.
import * as THREE from "three";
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

/** The torso wrap: a name on the back, a zip line down the side. */
export const backNumber = () =>
  once("back", () => {
    const [c, g] = canvas(1024, 512);
    g.fillStyle = "#fff";
    g.fillRect(0, 0, 1024, 512);
    // u 0.75 is the middle of the back; v runs up the spine
    g.save();
    g.translate(768, 0);
    g.fillStyle = "#1d2a6b";
    g.textAlign = "center";
    g.font = pixelFont(27);
    g.fillText("KONTOEIDIS", 0, 186);
    g.font = pixelFont(80);
    g.fillText("GRE", 6, 306);
    g.restore();
    g.fillStyle = "#1d2a6b";
    g.fillRect(0, 352, 1024, 7);
    return tex(c);
  });

/** Ladybird wing cases, split down the back. */
export const shellMap = () =>
  once("shell", () => {
    const [c, g] = canvas(512, 256);
    g.fillStyle = "#e0283d";
    g.fillRect(0, 0, 512, 256);
    // front (u .25): a pale quilted plastron
    g.fillStyle = "#f4f1fb";
    g.fillRect(56, 30, 144, 226);
    g.fillStyle = "#cfc9e4";
    for (let y = 46; y < 250; y += 24) g.fillRect(56, y, 144, 3);
    g.fillStyle = "#1a0710";
    g.fillRect(381, 0, 6, 256);
    for (const [x, y, r] of [[330, 74, 20], [438, 74, 20], [296, 140, 22], [472, 140, 22], [346, 176, 16], [422, 176, 16], [18, 100, 16], [238, 100, 16]]) {
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
    }
    return tex(c);
  });

/** Wire mesh over the face, painted cloth at the back. */
export const maskMesh = (who: "greece" | "bug") =>
  once(`mask-${who}`, () => {
    const [c, g] = canvas(1024, 512);
    // sphere uv: +x (the face) sits at u = 0.5
    g.fillStyle = who === "greece" ? "#f4f1fb" : "#7d1730";
    g.fillRect(0, 0, 1024, 512);
    g.fillStyle = who === "greece" ? "#2a2f55" : "#3a1426";
    g.fillRect(222, 40, 580, 440);
    if (who === "greece") {
      g.fillStyle = "#2f62e8";
      for (let i = 0; i < 4; i++) g.fillRect(222, 40 + i * 44, 580, 22);
      g.fillStyle = "#e8ecff";
      for (let i = 0; i < 4; i++) g.fillRect(222, 62 + i * 44, 580, 22);
      g.fillStyle = "#2f62e8";
      g.fillRect(438, 40, 148, 132);
      g.fillStyle = "#e8ecff";
      g.fillRect(498, 40, 28, 132);
      g.fillRect(438, 92, 148, 28);
    }
    g.fillStyle = "rgba(11,10,23,.5)";
    for (let x = 222; x < 802; x += 12) g.fillRect(x, 40, 4, 440);
    for (let y = 40; y < 480; y += 12) g.fillRect(222, y, 580, 4);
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
export const banner = (when: string, title: string, bg: string, fg: string) =>
  once(`banner-${when}-${title}`, () => {
    const [c, g] = canvas(384, 768);
    g.fillStyle = bg;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(384, 0);
    g.lineTo(384, 768);
    g.lineTo(192, 672);
    g.lineTo(0, 768);
    g.fill();
    g.fillStyle = fg;
    g.fillRect(24, 28, 336, 8);
    g.textAlign = "center";
    const fit = (s: string, max: number, y: number) => {
      let px = max;
      do g.font = pixelFont(px);
      while (g.measureText(s).width > 320 && --px > 12);
      g.fillText(s, 194, y);
    };
    fit(when.toUpperCase(), 76, 170);
    g.fillRect(150, 214, 84, 8);
    const lines: string[] = [];
    title.toUpperCase().split(" ").forEach((w) => {
      const last = lines[lines.length - 1];
      if (last && (last + " " + w).length <= 11) lines[lines.length - 1] = `${last} ${w}`;
      else lines.push(w);
    });
    lines.forEach((l, i) => fit(l, 29, 310 + i * 58));
    return tex(c);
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
