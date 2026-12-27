// Every texture is painted here, pixel by pixel, at the size the old machine could afford.
import * as THREE from "three";
import { LOGOS, type LogoName } from "../en-garde/logos";
import { bayer, hash, type Ctx } from "../en-garde/pixel";

export const rnd = (n: number) => hash(n) / 4294967296;

export function canvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const c = cv.getContext("2d", { willReadFrequently: true })!;
  c.imageSmoothingEnabled = false;
  return [cv, c];
}
/** `repeat` "x" is for cloth wrapped round a body: u runs past 1 on the way. */
export function toTexture(cv: HTMLCanvasElement, repeat: boolean | "x" = false) {
  const t = new THREE.CanvasTexture(cv);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  if (repeat) t.wrapS = THREE.RepeatWrapping;
  if (repeat === true) t.wrapT = THREE.RepeatWrapping;
  return t;
}
export const paint = (w: number, h: number, f: (c: Ctx) => void, repeat: boolean | "x" = false) => {
  const [cv, c] = canvas(w, h);
  f(c);
  return toTexture(cv, repeat);
};

// ---------------------------------------------------------------- lettering
let family = "monospace";
/** Wait for the pixel face, then read its real name (next/font renames it). */
export async function loadLettering() {
  family = getComputedStyle(document.documentElement).getPropertyValue("--font-press-start").trim() || family;
  await document.fonts.load(`8px ${family}`, "ABC").catch(() => null);
}
const grids = new Map<string, boolean[][]>();
let pad: Ctx | undefined;
/** A line of the 8×8 face as on/off cells. */
export function textGrid(s: string): boolean[][] {
  const hit = grids.get(s);
  if (hit) return hit;
  // drawn large and sampled at cell centres, so anti-aliasing never leaks in
  const Z = 4, w = Math.max(1, s.length * 8);
  // one scratch canvas for all of them: a new size wipes it
  const c = (pad ??= canvas(1, 1)[1]);
  c.canvas.width = w * Z;
  c.canvas.height = 8 * Z;
  c.font = `${8 * Z}px ${family}`;
  c.textBaseline = "alphabetic";
  c.fillStyle = "#fff";
  c.fillText(s, 0, 8 * Z);
  const d = c.getImageData(0, 0, w * Z, 8 * Z).data;
  const g = Array.from({ length: 8 }, (_, y) => Array.from({ length: w }, (_, x) => d[((y * Z + 2) * w * Z + x * Z + 2) * 4 + 3] > 127));
  grids.set(s, g);
  return g;
}
const lines = new Map<string, number[]>();
/** The same line as strips of lit cells: x, y, length. */
function strips(s: string) {
  let a = lines.get(s);
  if (!a) {
    a = [];
    for (const [y, r] of textGrid(s).entries()) for (let x = 0; x < r.length; x++) if (r[x]) { const x0 = x; while (r[x + 1]) x++; a.push(x0, y, x - x0 + 1); }
    lines.set(s, a);
  }
  return a;
}
/** Text in the 8×8 face. `x` is the left edge, or the middle with `mid`. `tall` doubles the height only, for long names. */
export function text(c: Ctx, s: string, x: number, y: number, col: string, o: { k?: number; mid?: boolean; drop?: string; tall?: boolean } = {}) {
  const k = o.k ?? 1, h = o.tall ? k * 2 : k, a = strips(s), W = c.canvas.width;
  const x0 = Math.round(o.mid ? x - (s.length * 8 * k - k) / 2 : x);
  const run = (dx: number, dy: number, f: string) => {
    c.fillStyle = f;
    for (let i = 0; i < a.length; i += 3) {
      const l = x0 + a[i] * k + dx, w = a[i + 2] * k;
      if (l < W && l + w > 0) c.fillRect(l, y + a[i + 1] * h + dy, w, h);
    }
  };
  if (o.drop) run(k, k, o.drop);
  run(0, 0, col);
}
export function logo(c: Ctx, name: LogoName, x: number, y: number, k: number) {
  const { rows, colors } = LOGOS[name];
  rows.forEach((r, j) => [...r].forEach((ch, i) => { if (colors[ch]) { c.fillStyle = colors[ch]; c.fillRect(x + i * k, y + j * k, k, k); } }));
}
export function ramp(c: Ctx, x: number, y: number, w: number, h: number, a: string, b: string) {
  c.fillStyle = a;
  c.fillRect(x, y, w, h);
  c.fillStyle = b;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (j / h > bayer(i, j)) c.fillRect(x + i, y + j, 1, 1);
}
const speckle = (c: Ctx, w: number, h: number, col: string, amount: number, seed = 1) => {
  c.fillStyle = col;
  for (let i = 0; i < w * h; i++) if (rnd(i * 7 + seed) < amount) c.fillRect(i % w, (i / w) | 0, 1, 1);
};
const px = (c: Ctx, col: string, ...boxes: [number, number, number?, number?][]) => {
  c.fillStyle = col;
  for (const [x, y, w = 1, h = 1] of boxes) c.fillRect(x, y, w, h);
};

// ---------------------------------------------------------------- faces (64×64, front in the middle)
/** Panagiotis: cropped dark hair, straight heavy brows, moustache into a goatee, stubble. */
export const facePanos = () =>
  paint(64, 64, (c) => {
    const skin = "#e0a375", shade = "#b87850", hair = "#1d1722", stub = "#8d6452";
    px(c, skin, [0, 0, 64, 64]);
    // cheeks and sides fall into shade
    for (let y = 16; y < 64; y++) for (let x = 0; x < 64; x++) if (Math.abs(x - 32) > 15 && (Math.abs(x - 32) - 14) / 9 > bayer(x, y)) px(c, shade, [x, y]);
    // stubble along the jaw
    for (let y = 40; y < 64; y++) for (let x = 12; x < 52; x++) if (Math.abs(x - 32) > 6 && (y - 38) / 30 > bayer(x, y)) px(c, stub, [x, y]);
    // hair: crown, square hairline, sides fading above the ear
    px(c, hair, [0, 0, 64, 13], [20, 13, 24, 1], [0, 13, 20, 7], [44, 13, 20, 7], [0, 20, 17, 12], [47, 20, 17, 12], [0, 32, 12, 14], [52, 32, 12, 14]);
    for (let y = 30; y < 40; y++) for (let x = 12; x < 17; x++) if ((40 - y) / 10 > bayer(x, y)) px(c, hair, [x, y], [63 - x, y]);
    px(c, "#3a3040", [22, 4, 8, 1], [34, 6, 9, 1], [26, 9, 6, 1]);
    // brows, eyes
    px(c, hair, [20, 25, 9, 3], [35, 25, 9, 3], [19, 27, 2, 1], [43, 27, 2, 1]);
    px(c, shade, [20, 29, 9, 1], [35, 29, 9, 1], [21, 34, 7, 1], [36, 34, 7, 1]);
    px(c, "#f6efe4", [21, 30, 8, 3], [35, 30, 8, 3]);
    px(c, "#3b2318", [24, 30, 3, 3], [38, 30, 3, 3]);
    px(c, "#fff", [25, 30], [39, 30]);
    // nose
    px(c, "#efb98c", [31, 28, 2, 10]);
    px(c, shade, [29, 38, 1, 2], [34, 38, 1, 2], [30, 40, 4, 1]);
    // moustache joining the goatee
    px(c, hair, [25, 43, 14, 3], [23, 44, 3, 9], [38, 44, 3, 9], [24, 53, 16, 8], [27, 61, 10, 3], [31, 50, 2, 4]);
    px(c, "#a8505a", [27, 47, 10, 2]);
    px(c, "#7a2e3c", [27, 46, 10, 1]);
  });
export type BugFace = "smug" | "blink" | "ouch";
export const faceBug = (mood: BugFace) =>
  paint(64, 64, (c) => {
    const ink = "#1b1530", lid = "#7a3f92";
    px(c, "#5c2a72", [0, 0, 64, 64]);
    // eyes at x 15 and 34, fifteen wide; `i` counts from the nose outwards
    const eye = (f: (at: (i: number) => number) => void) => { f((i) => 29 - i); f((i) => 34 + i); };
    if (mood === "ouch") {
      for (const x of [15, 34]) {
        px(c, "#fff", [x + 1, 23, 13, 17], [x, 25, 15, 13]);
        for (let i = 0; i < 9; i++) px(c, ink, [x + 2 + i, 27 + i, 3, 1], [x + 10 - i, 27 + i, 3, 1]);
      }
      px(c, ink, [25, 45, 14, 10], [24, 47, 16, 6]);
      px(c, "#ff6b7a", [28, 51, 8, 4]);
      px(c, "#fff", [27, 45, 4, 3]);
      return;
    }
    eye((at) => {
      for (let i = 0; i < 15; i++) {
        // heavy lids, lower at the nose: that is what makes him smug
        const top = i === 0 || i === 14 ? 25 : 23, low = top + 15 - (i === 0 || i === 14 ? 2 : 0), shut = mood === "blink" ? 35 : 29 - Math.floor(i / 5);
        px(c, "#fff", [at(i), top, 1, low - top]);
        px(c, lid, [at(i), top, 1, Math.max(0, shut - top)]);
        px(c, ink, [at(i), shut, 1, 1]);
      }
    });
    if (mood === "smug") for (const x of [15, 34]) { px(c, ink, [x + 5, 29, 6, 8]); px(c, "#fff", [x + 6, 31, 2, 2]); }
    px(c, "#a8447e", [14, 41, 6, 3], [44, 41, 6, 3]);
    px(c, ink, [22, 46, 21, 2], [20, 44, 2, 2], [43, 42, 2, 4]);
    px(c, "#fff", [26, 48, 5, 5], [32, 48, 5, 4]);
  });
export const faceRef = () =>
  paint(64, 64, (c) => {
    px(c, "#d6946c", [0, 0, 64, 64]);
    px(c, "#dcd6e6", [0, 16, 18, 24], [46, 16, 18, 24], [0, 12, 64, 3]);
    px(c, "#c17f58", [0, 40, 14, 24], [50, 40, 14, 24]);
    px(c, "#eceaf4", [19, 25, 10, 2], [35, 25, 10, 2], [22, 43, 20, 5], [20, 46, 5, 5], [39, 46, 5, 5]);
    px(c, "#1b1530", [18, 28, 12, 8], [34, 28, 12, 8], [30, 30, 4, 2], [8, 30, 10, 2], [46, 30, 10, 2]);
    px(c, "#9fd6ff", [20, 30, 4, 2], [36, 30, 4, 2]);
    px(c, "#efb98c", [31, 32, 2, 8]);
    px(c, "#7a2e3c", [28, 50, 8, 1]);
  });

// ---------------------------------------------------------------- cloth and kit
/** Lamé: metal thread. `badge` goes on the weapon-side flank. */
export const lame = (badge?: string) =>
  paint(64, 64, (c) => {
    px(c, "#aeb8d2", [0, 0, 64, 64]);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      if ((x + y) % 4 === 0) px(c, "#8a93b4", [x, y]);
      if ((x - y + 64) % 8 === 0) px(c, "#dfe7f7", [x, y]);
    }
    px(c, "#5a6288", [0, 0, 1, 64], [63, 0, 1, 64], [0, 58, 64, 1]);
    px(c, "#f2f4ff", [0, 0, 64, 6]);
    if (badge) {
      px(c, "#1f4fd0", [35, 24, 27, 14]);
      text(c, badge, 36.5, 27, "#fff");
    }
  }, "x");
export const maskMesh = () =>
  paint(64, 32, (c) => {
    px(c, "#c9d0e4", [0, 0, 64, 32]);
    px(c, "#262038", [16, 2, 32, 24]);
    c.fillStyle = "#59527a";
    for (let y = 2; y < 26; y++) for (let x = 16; x < 48; x++) if ((x + y) % 3 === 0 || (x - y + 60) % 3 === 0) c.fillRect(x, y, 1, 1);
    px(c, "#8a93b4", [15, 0, 1, 28], [48, 0, 1, 28], [0, 26, 64, 1]);
  });
/** The mask on the trophy table. Seen close and from every side, so the wire is coarser and the back has its strap. */
export const maskTrophy = () =>
  paint(64, 32, (c) => {
    px(c, "#e8ebff", [0, 0, 64, 32]);
    // the back is open: lining, and the strap that holds it on
    px(c, "#3a3458", [0, 9, 9, 23], [55, 9, 9, 23]);
    px(c, "#ffffff", [0, 16, 10, 5], [54, 16, 10, 5]);
    px(c, "#8a93b4", [17, 4, 30, 26], [15, 7, 34, 20]);
    px(c, "#1b1530", [19, 6, 26, 22], [17, 9, 30, 16]);
    for (let y = 8; y < 28; y += 4) px(c, "#6d6889", [y < 9 || y > 24 ? 19 : 17, y, y < 9 || y > 24 ? 26 : 30, 1]);
    for (let x = 20; x < 46; x += 4) px(c, "#6d6889", [x, 6, 1, 22]);
  });
/** One wing case: the split down his back on the left, the front edge on the right. */
export const wingCase = () =>
  paint(64, 64, (c) => {
    px(c, "#ff3b4e", [0, 0, 64, 64]);
    const spot = (x: number, y: number, r: number) => { c.fillStyle = "#2a1038"; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r + 1) c.fillRect(x + i, y + j, 1, 1); };
    // seven spots, as on the real one: three a side and one across the split
    spot(0, 13, 8); spot(41, 21, 7); spot(18, 36, 8); spot(45, 45, 6);
    px(c, "#7c1236", [0, 0, 1, 64]);
    px(c, "#c4203f", [61, 0, 3, 64], [0, 61, 64, 3]);
  });
export const suit = () =>
  paint(64, 32, (c) => {
    px(c, "#2f8f86", [0, 0, 64, 32]);
    speckle(c, 64, 32, "#267870", 0.3);
    px(c, "#f2efe6", [0, 0, 5, 20], [59, 0, 5, 20]);
    px(c, "#ff3b4e", [0, 0, 2, 22], [62, 0, 2, 22]);
    px(c, "#1b1530", [5, 0, 1, 32], [58, 0, 1, 32], [0, 24, 2, 2], [62, 24, 2, 2]);
    px(c, "#ffc94a", [48, 6, 5, 5]);
  }, "x");

// ---------------------------------------------------------------- the hall
export const floorTex = () =>
  paint(64, 64, (c) => {
    px(c, "#a8327e", [0, 0, 64, 64]);
    px(c, "#93286e", [0, 0, 32, 32], [32, 32, 32, 32]);
    speckle(c, 64, 64, "#b8408c", 0.08);
    px(c, "#28b8b0", [6, 8, 8, 2], [12, 10, 2, 6], [40, 42, 2, 9], [42, 49, 7, 2]);
    px(c, "#ffc94a", [44, 10, 3, 3], [47, 13, 3, 3], [50, 10, 3, 3], [10, 46, 3, 3], [13, 49, 3, 3], [16, 46, 3, 3]);
  }, true);
export const pisteTex = () =>
  paint(64, 64, (c) => {
    px(c, "#2c55dc", [0, 0, 64, 64]);
    for (let y = 0; y < 64; y += 4) px(c, "#2549c4", [0, y, 64, 1]);
    speckle(c, 64, 64, "#3a68f2", 0.1);
    px(c, "#1a358f", [0, 0, 1, 64]);
  }, true);
export const seatTex = () =>
  paint(32, 32, (c) => {
    px(c, "#e2632f", [0, 0, 32, 32]);
    px(c, "#b8441f", [0, 20, 32, 12], [15, 0, 1, 32], [31, 0, 1, 32]);
    px(c, "#ff8a4a", [1, 2, 13, 2], [17, 2, 13, 2]);
  }, true);
export const wallTex = () =>
  paint(64, 64, (c) => {
    ramp(c, 0, 0, 64, 64, "#3d2178", "#5a2f96");
    px(c, "#2b165a", [0, 0, 64, 2], [0, 0, 2, 64]);
    px(c, "#7a49c0", [2, 2, 62, 1]);
    for (let i = 0; i < 4; i++) px(c, "#6f3fb4", [10 + i * 13, 24, 7, 7], [12 + i * 13, 22, 3, 11]);
  }, true);

export type Ad = { bg: string; draw: (c: Ctx) => void };
export const board = (ad: Ad) =>
  paint(128, 40, (c) => {
    px(c, ad.bg, [0, 0, 128, 40]);
    ad.draw(c);
    px(c, "#ffffff", [0, 0, 128, 1]);
    px(c, "#1b1530", [0, 39, 128, 1]);
  });
/** Width of a placard's picture; it is 16 high. The board it goes on has the same shape. */
export const placardW = (s: string) => Math.max(32, s.length * 8 + 8);
export const placard = (s: string, bg: string, ink: string) => {
  const w = placardW(s);
  return paint(w, 16, (c) => { px(c, bg, [0, 0, w, 16]); text(c, s, w / 2 + 0.5, 4, ink, { mid: true }); });
};
export const flare = () =>
  paint(64, 64, (c) => {
    px(c, "#000", [0, 0, 64, 64]);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      const dx = Math.abs(x - 31.5), dy = Math.abs(y - 31.5), r = Math.hypot(dx, dy);
      const ray = Math.max(1 - r / 31 - Math.min(dx, dy) * 0.28, 1 - r / 20 - Math.abs(dx - dy) * 0.3);
      const v = Math.max(ray, 1.25 - r / 9), halo = 1 - r / 26;
      if (v > bayer(x, y)) px(c, r < 9 ? "#ffffff" : "#bfe8ff", [x, y]);
      else if (halo * 0.7 > bayer(x + 1, y)) px(c, x < 32 ? "#6a4a20" : "#204a6a", [x, y]);
    }
  });
