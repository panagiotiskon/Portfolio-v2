// What the big screen shows: 160×96 pixels, redrawn about ten times a second.
import { PROJECTS, type ProjectArt } from "../en-garde/content";
import { bayer } from "../en-garde/pixel";
import { canvas, logo, rnd, text, type Ctx } from "./tex";

export const SCREEN_W = 160, SCREEN_H = 96;
export type Show = { kind: "versus" } | { kind: "touch"; side: 0 | 1; at: number } | { kind: "ko"; at: number } | { kind: "project"; i: number; at: number };

const box = (c: Ctx, col: string, x: number, y: number, w: number, h: number) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };

/** Which ray each 2×2 block is on. The same every time, so it is worked out once. */
let rays: Float64Array | undefined;
function burst(c: Ctx, t: number, a: string, b: string) {
  if (!rays) {
    rays = new Float64Array((SCREEN_W * SCREEN_H) / 4);
    for (let y = 0, i = 0; y < SCREEN_H; y += 2) for (let x = 0; x < SCREEN_W; x += 2) rays[i++] = Math.atan2(y - 48, x - 80) / Math.PI * 8;
  }
  box(c, b, 0, 0, SCREEN_W, SCREEN_H);
  c.fillStyle = a;
  for (let y = 0, i = 0; y < SCREEN_H; y += 2) {
    let from = -1;
    for (let x = 0; x <= SCREEN_W; x += 2) {
      const on = x < SCREEN_W && (((rays[i++] + t * 1.6) % 2) + 2) % 2 < 1;
      if (on && from < 0) from = x;
      if (!on && from >= 0) { c.fillRect(from, y, x - from, 2); from = -1; }
    }
  }
}
function fencer(c: Ctx, x: number, y: number, dir: 1 | -1, col: string, hi: string) {
  const b = (dx: number, dy: number, w: number, h: number, k = col) => box(c, k, dir > 0 ? x + dx : x - dx - w, y + dy, w, h);
  b(0, -26, 8, 8, hi); b(5, -24, 3, 5, "#1b1530"); b(-1, -17, 9, 10); b(-4, -7, 6, 4); b(-7, -4, 4, 6); b(6, -7, 7, 4); b(11, -4, 4, 6); b(8, -15, 9, 3); b(16, -17, 3, 6, "#ffc94a"); b(19, -15, 18, 1, "#fff"); b(-6, -16, 5, 3); b(-7, -21, 3, 6);
}
const ART: Record<ProjectArt, (c: Ctx, t: number) => void> = {
  // a satellite sweeps parcels; the one that is still green gets flagged
  parcels(c, t) {
    box(c, "#241806", 0, 0, 160, 96);
    const rows = ["dmdbdmdbdm", "mdbdmbdmdb", "bddmdbGdmd", "dmbddmdbdm", "mdbmddbmdd"], F: Record<string, string> = { d: "#a8874a", m: "#7a6634", b: "#5c4a2a", G: "#3fbf5f" };
    const sweep = (t * 38) % 200;
    rows.forEach((r, j) => [...r].forEach((k, i) => {
      box(c, F[k], i * 16 + 1, j * 13 + 1, 14, 11);
      for (let q = 0; q < 6; q++) box(c, "#1b153055", i * 16 + 2 + rnd(i * 31 + j * 7 + q) * 12, j * 13 + 2 + rnd(i * 5 + j * 77 + q) * 9, 1, 1);
    }));
    box(c, "#8ff5ee", sweep, 0, 2, 66);
    c.fillStyle = "#28b8b0";
    for (let y = 0; y < 66; y++) for (let x = 0; x < 22; x++) if (1 - x / 22 > bayer(x, y) + 0.3) c.fillRect(Math.round(sweep) - x, y, 1, 1);
    if (Math.floor(t * 3) % 2) { box(c, "#ff9a4d", 95, 25, 18, 2); box(c, "#ff9a4d", 95, 38, 18, 2); box(c, "#ff9a4d", 95, 25, 2, 15); box(c, "#ff9a4d", 111, 25, 2, 15); }
    const x = 20 + ((t * 9) % 120);
    box(c, "#f2efe6", x, 6, 6, 5); box(c, "#5a8cff", x - 9, 7, 8, 3); box(c, "#5a8cff", x + 7, 7, 8, 3);
  },
  // the referee's cards take turns, the terminal answers with a rule number
  cards(c, t) {
    box(c, "#17132a", 0, 0, 160, 96);
    const up = Math.floor(t * 1.5) % 3;
    ["#ffc94a", "#ff3b4e", "#0b0a17"].forEach((col, i) => {
      const x = 7 + i * 21, y = i === up ? 14 : 20;
      box(c, "#f2efe6", x, y, 18, 28); box(c, col, x + 2, y + 2, 14, 24);
    });
    box(c, "#6d6889", 74, 8, 80, 52); box(c, "#0b0a17", 76, 15, 76, 43); box(c, "#ff3b4e", 77, 10, 3, 3); box(c, "#ffc94a", 82, 10, 3, 3); box(c, "#3cff7a", 87, 10, 3, 3);
    const lines = ["> TOUCH?", "RULE", "SAYS: NO"], n = Math.floor((t * 9) % 40);
    let k = n;
    lines.forEach((l, i) => { text(c, l.slice(0, Math.max(0, k)), 80, 19 + i * 12, i ? "#3cff7a" : "#f2efe6"); k -= l.length; });
  },
  // you in the middle, your people around, and one suggestion
  network(c, t) {
    box(c, "#0e2a33", 0, 0, 160, 96);
    for (let y = 0; y < 66; y += 6) for (let x = 0; x < 160; x += 6) box(c, "#17404c", x, y, 1, 1);
    const N: [number, number][] = [[24, 14], [24, 50], [136, 14], [136, 50], [52, 32], [108, 32]];
    N.forEach(([x, y], i) => { for (let s = 0; s < 1; s += 0.04) { if (i === 3 && Math.floor(s * 25 + t * 8) % 3 === 0) continue; box(c, i === 3 ? "#ffc94a" : "#6fd3e0", 80 + (x - 80) * s, 32 + (y - 32) * s, 2, 2); } });
    N.forEach(([x, y], i) => { const col = i === 3 ? (Math.floor(t * 4) % 2 ? "#ffc94a" : "#8a5a12") : "#6fd3e0"; box(c, col, x - 4, y - 8, 8, 7); box(c, col, x - 7, y, 14, 6); });
    box(c, "#f2efe6", 75, 20, 10, 9); box(c, "#f2efe6", 71, 31, 18, 8);
    const s = (t * 0.7) % 1;
    box(c, "#fff", 80 + 56 * s - 1, 32 + 18 * s - 1, 4, 4);
  },
};

export class BigScreen {
  readonly cv: HTMLCanvasElement;
  private c: Ctx;
  constructor() { [this.cv, this.c] = canvas(SCREEN_W, SCREEN_H); }
  draw(show: Show, score: readonly [number, number], t: number) {
    const c = this.c;
    if (show.kind === "project") {
      const age = t - show.at, p = PROJECTS[show.i];
      if (age < 0.35) { // between channels
        for (let y = 0; y < SCREEN_H; y += 2) for (let x = 0; x < SCREEN_W; x += 2) box(c, ["#1b1530", "#6d6889", "#f2efe6"][Math.floor(rnd(x + y * 160 + Math.floor(t * 20) * 9973) * 3)], x, y, 2, 2);
        return;
      }
      ART[p.art](c, age);
      box(c, p.brand, 0, 66, 160, 30);
      box(c, "#ffffff", 0, 66, 160, 1);
      if (p.logo) logo(c, p.logo, 5, 73, 1);
      text(c, p.title.toUpperCase(), 92, 78, p.onBrand, { mid: true });
    } else if (show.kind === "touch") {
      const k = show.side ? ["#7a0c1e", "#c8102e", "#ff9aa6"] : ["#14522e", "#1fa04e", "#c8ffd9"];
      burst(c, t, k[0], k[1]);
      text(c, "TOUCH", 80, 18, "#fff", { k: 3, mid: true, drop: "#1b1530" });
      text(c, show.side ? "THE BUG" : "PANAGIOTIS", 80, 58, k[2], { mid: true, drop: "#1b1530" });
      text(c, `${score[0]}-${score[1]}`, 80, 74, "#ffc94a", { k: 2, mid: true, drop: "#1b1530" });
    } else if (show.kind === "ko") {
      burst(c, t, "#8a5a12", "#ffc94a");
      text(c, "WINNER", 80, 12, "#fff", { k: 3, mid: true, drop: "#7a0c2e" });
      text(c, "PANAGIOTIS", 80, 48, "#1b1530", { mid: true });
      text(c, "5-4", 80, 64, "#ff3b4e", { k: 3, mid: true, drop: "#1b1530" });
    } else {
      box(c, "#17132a", 0, 0, 160, 96);
      box(c, "#14522e", 0, 0, 80, 34); box(c, "#7a0c1e", 80, 0, 80, 34);
      fencer(c, 26, 32 + (Math.floor(t * 3) % 2), 1, "#dfe7f7", "#fff");
      fencer(c, 134, 32 + (Math.floor(t * 3 + 1) % 2), -1, "#ff3b4e", "#8f5ae0");
      text(c, "KON", 26, 38, "#3cff7a", { mid: true }); text(c, "BUG", 134, 38, "#ff6b7a", { mid: true });
      text(c, String(score[0]), 27, 50, "#fff", { k: 4, mid: true }); text(c, String(score[1]), 135, 50, "#fff", { k: 4, mid: true });
      text(c, "VS", 81, 52, Math.floor(t * 2) % 2 ? "#ffc94a" : "#ff8a3c", { k: 2, mid: true });
      box(c, "#0b0a17", 0, 85, 160, 11);
      const s = "SABRE * SOFTWARE * SNACKS IN SECTOR B * NO KNOWN ISSUES EXCEPT THE KNOWN ISSUE * ";
      const x = Math.floor(t * 28) % (s.length * 8);
      text(c, s, -x, 87, "#ffc94a"); text(c, s, s.length * 8 - x, 87, "#ffc94a");
    }
  }
}
