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

const INK = "#14122a";
/** Breaks an edge into the dither grid, like the light does. */
const speckle = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: string, dens: (u: number, v: number) => number, px = 4) => {
  g.fillStyle = c;
  const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let j = 0; j < h; j += px)
    for (let i = 0; i < w; i += px) if (dens(i / w, j / h) > (B[((j / px) & 3) * 4 + ((i / px) & 3)] + 0.5) / 16) g.fillRect(x + i, y + j, px, px);
};

/** The electric jacket: silver weave, seams, folds, a name and a country. v runs up the spine. */
export const jacketMap = () =>
  once("jacket", () => {
    const [c, g] = canvas(1536, 768);
    g.fillStyle = "#d3d7ea";
    g.fillRect(0, 0, 1536, 768);
    g.fillStyle = "#c2c7df";
    for (let y = 0; y < 768; y += 8) g.fillRect(0, y, 1536, 2);
    for (let x = 0; x < 1536; x += 12) g.fillRect(x, 0, 1, 768);
    // u: 0 weapon side, .25 front, .5 back-arm side, .75 back
    g.strokeStyle = INK;
    g.lineWidth = 4;
    const seam = (x: number, bow: number) => {
      g.beginPath();
      g.moveTo(x, 768);
      g.quadraticCurveTo(x + bow, 380, x + bow * 0.4, 60);
      g.stroke();
    };
    seam(4, 0); seam(770, 0); seam(1532, 0); seam(210, 40); seam(560, -40);
    // zip, slightly off centre
    g.lineWidth = 3;
    seam(384, 0); seam(396, 0);
    // cloth pulled towards the waist
    g.lineWidth = 5;
    g.lineCap = "round";
    for (const [x, y, dx, dy] of [[30, 520, 90, -46], [44, 566, 70, -30], [700, 520, -90, -46], [716, 566, -70, -30], [250, 560, 60, -20], [500, 566, -54, -22], [980, 590, 60, -16], [1330, 590, -60, -16], [1450, 520, 60, 40], [820, 520, -40, 40]]) {
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + dx * 0.6, y + dy * 0.2, x + dx, y + dy);
      g.stroke();
    }
    g.fillStyle = "#1d2a6b";
    g.textAlign = "center";
    g.font = pixelFont(48);
    g.fillText("KONTOEIDIS", 1152, 262);
    g.font = pixelFont(92);
    g.fillText("GRE", 1158, 392);
    // hem band
    g.fillStyle = "#aab0cf";
    g.fillRect(0, 706, 1536, 62);
    g.fillStyle = INK;
    g.fillRect(0, 702, 1536, 5);
    return tex(c);
  });

/** The Bug is a sweet: raspberry jelly, a peach tummy, a few soft spots. v runs up the body. */
export const gummyMap = () =>
  once("gummy", () => {
    const [c, g] = canvas(1024, 512);
    g.fillStyle = "#ff4a63";
    g.fillRect(0, 0, 1024, 512);
    g.fillStyle = "#ffd9b0";
    g.beginPath();
    g.ellipse(256, 300, 150, 170, 0, 0, 7);
    g.fill();
    g.fillStyle = "#c81e4a";
    for (const [x, y, r] of [[600, 210, 38], [700, 330, 48], [840, 340, 50], [930, 210, 38], [768, 180, 44], [768, 440, 36], [30, 330, 26], [482, 330, 26]]) {
      g.beginPath();
      g.ellipse(x, y, r, r * 0.86, 0, 0, 7);
      g.fill();
    }
    return tex(c);
  });

/** Faces are painted. The middle of the face is u = .5; the ears sit near .25 and .75. */
export const face = (who: "calm" | "grin" | "ref") =>
  once(`face-${who}`, () => {
    const [c, g] = canvas(1024, 512);
    const ref = who === "ref";
    const skin = ref ? "#c98d68" : "#dba57e", warm = ref ? "#b4714f" : "#c68660", hair = ref ? "#8d8aa8" : "#1c1622", beard = "#2c2027";
    g.fillStyle = skin;
    g.fillRect(0, 0, 1024, 512);
    // cheeks and the hollow under the cheekbone
    speckle(g, 352, 268, 90, 60, warm, (u, v) => 0.55 - Math.hypot(u - 0.5, v - 0.5) * 1.1);
    speckle(g, 582, 268, 90, 60, warm, (u, v) => 0.55 - Math.hypot(u - 0.5, v - 0.5) * 1.1);
    // faded sides
    g.fillStyle = hair;
    g.fillRect(0, 0, 1024, 116);
    g.fillRect(0, 0, 262, 236); g.fillRect(762, 0, 262, 236);
    speckle(g, 260, 116, 60, 150, hair, (u, v) => 1 - u * 1.1 - v * 0.35);
    speckle(g, 704, 116, 60, 150, hair, (u, v) => u * 1.1 - v * 0.35);
    speckle(g, 0, 236, 300, 60, hair, (_, v) => 0.9 - v);
    speckle(g, 724, 236, 300, 60, hair, (_, v) => 0.9 - v);
    if (!ref) {
      g.fillStyle = beard;
      g.beginPath();
      g.moveTo(286, 250);
      g.quadraticCurveTo(318, 330, 398, 344);
      g.quadraticCurveTo(440, 346, 452, 322);
      g.quadraticCurveTo(480, 302, 512, 308);
      g.quadraticCurveTo(544, 302, 572, 322);
      g.quadraticCurveTo(584, 346, 626, 344);
      g.quadraticCurveTo(706, 330, 738, 250);
      g.lineTo(760, 512); g.lineTo(264, 512);
      g.fill();
      speckle(g, 300, 296, 110, 52, beard, (u, v) => v * 0.9 - 0.15 + (0.5 - u) * 0.6);
      speckle(g, 614, 296, 110, 52, beard, (u, v) => v * 0.9 - 0.15 + (u - 0.5) * 0.6);
    }
    // mouth
    if (who === "grin") {
      g.fillStyle = "#3b1218";
      g.beginPath(); g.moveTo(462, 334); g.quadraticCurveTo(512, 344, 562, 334); g.quadraticCurveTo(552, 376, 512, 378); g.quadraticCurveTo(472, 376, 462, 334); g.fill();
      g.fillStyle = "#fbf8ff";
      g.beginPath(); g.moveTo(467, 337); g.quadraticCurveTo(512, 346, 557, 337); g.quadraticCurveTo(550, 358, 512, 360); g.quadraticCurveTo(474, 358, 467, 337); g.fill();
    } else {
      g.fillStyle = ref ? "#7c4032" : "#a45c4c";
      g.beginPath(); g.ellipse(512, 345, 38, ref ? 5 : 9, 0, 0, 7); g.fill();
      g.fillStyle = "#3b1218"; g.fillRect(474, 342, 76, 4);
    }
    for (const s of [-1, 1]) {
      const x = 512 + s * 62;
      g.fillStyle = "#fbf8ff";
      g.beginPath(); g.ellipse(x, 246, 27, who === "grin" ? 13 : 15, 0, 0, 7); g.fill();
      g.fillStyle = ref ? "#43506e" : "#3a2418";
      g.beginPath(); g.ellipse(x - s * 2, 246, 13, 14, 0, 0, 7); g.fill();
      g.fillStyle = "#0b0a17";
      g.beginPath(); g.ellipse(x - s * 2, 246, 7, 8, 0, 0, 7); g.fill();
      g.fillStyle = "#fff"; g.fillRect(x + 2, 238, 6, 6);
      g.fillStyle = skin; g.fillRect(x - 32, 222, 64, 15);
      g.strokeStyle = "#120d18"; g.lineWidth = 7; g.lineCap = "round";
      g.beginPath(); g.moveTo(x - 30, 243); g.quadraticCurveTo(x, 228, x + 30, 243); g.stroke();
      g.strokeStyle = hair; g.lineWidth = ref ? 11 : 16;
      g.beginPath(); g.moveTo(x - s * 26, who === "calm" ? 212 : 206); g.quadraticCurveTo(x + s * 8, 192, x + s * 40, 208); g.stroke();
    }
    return tex(c);
  });

/** Wire mesh over the face, painted cloth at the back. */
export const maskMesh = () =>
  once("mask", () => {
    const [c, g] = canvas(1024, 512);
    // sphere uv: +x (the face) sits at u = 0.5
    g.fillStyle = "#f4f1fb";
    g.fillRect(0, 0, 1024, 512);
    g.fillStyle = "#2a2f55";
    g.fillRect(222, 40, 580, 440);
      g.fillStyle = "#2f62e8";
      for (let i = 0; i < 4; i++) g.fillRect(222, 40 + i * 44, 580, 22);
      g.fillStyle = "#e8ecff";
      for (let i = 0; i < 4; i++) g.fillRect(222, 62 + i * 44, 580, 22);
      g.fillStyle = "#2f62e8";
      g.fillRect(438, 40, 148, 132);
      g.fillStyle = "#e8ecff";
      g.fillRect(498, 40, 28, 132);
      g.fillRect(438, 92, 148, 28);
    g.fillStyle = "rgba(11,10,23,.55)";
    for (let x = 222; x < 802; x += 14) g.fillRect(x, 40, 5, 440);
    for (let y = 40; y < 480; y += 14) g.fillRect(222, y, 580, 5);
    g.strokeStyle = INK;
    g.lineWidth = 8;
    g.strokeRect(222, 40, 580, 440);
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
