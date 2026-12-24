// The venue: floor, piste, stands, crowd, boards, the big screen, the trophy table and the podium.
import * as THREE from "three";
import { GAME } from "../en-garde/content";
import { LOGOS, type LogoName } from "../en-garde/logos";
import { FRAG, mat, U, VERT_LIB, type Mat } from "./ps1";
import { headWrap, Mesher, voxels } from "./mesh";
import * as T from "./tex";
import { SCREEN_H, SCREEN_W } from "./screen";

const mesh = (m: Mesher, k: Mat = mat()) => new THREE.Mesh(m.build(), k);
/** A raised piste, as in a final. Everything that happens on it is measured from here. */
export const PISTE_Y = 0.3;
export const TABLE = { x: -7.5, z: -1.1, yaw: 0.7 };
export const PODIUM = { x: 7.5, z: -1.1, yaw: -0.7 };
export const BOARD_X = [-6.24, -3.12, 0, 3.12, 6.24];
/** The far side of the hall: boards, then the stand, with the scoreboard hung over its first rows. */
export const BOARD_Z = -4.3;
export const SCREEN_AT = { y: 6, z: BOARD_Z - 1.5 };
/** Boards that carry a job, in the order of EXP. */
export const JOB_BOARDS = [1, 2];

// ---------------------------------------------------------------- crowd
// no orange: that is the colour of the seats
const FANS = ["#4a3a8c", "#ffc94a", "#28b8b0", "#f2efe6", "#5a8cff", "#ff6b9a", "#8f5ae0"];
const SKINS = ["#f0c09a", "#d99a6c", "#a8683f", "#7a4a30", "#e6ab80"];
const HAIRS = ["#1d1722", "#4a2c1c", "#c08a3c", "#7a3320", "#8d84a0", "#ff6b9a"];

function crowd() {
  const parts: number[] = [];
  const m = new Mesher();
  let n = 0;
  const part = (id: number) => { while (n < m.count) { parts.push(id); n++; } };
  m.box(0, 0.32, 0, 0.36, 0.64, 0.24, "#c8c8c8", "#ffffff", 0.86); part(0);
  m.box(0, 0.8, 0, 0.25, 0.28, 0.25, "#d8d8d8", "#ffffff", 0.92); part(1);
  m.box(0, 0.94, -0.01, 0.3, 0.12, 0.3, "#e8e8e8", "#ffffff", 0.9); part(2);
  m.quad([-0.08, 0.79, 0.127], [-0.03, 0.79, 0.127], [-0.03, 0.85, 0.127], [-0.08, 0.85, 0.127], "#1b1530");
  m.quad([0.03, 0.79, 0.127], [0.08, 0.79, 0.127], [0.08, 0.85, 0.127], [0.03, 0.85, 0.127], "#1b1530");
  m.quad([-0.05, 0.71, 0.128], [0.05, 0.71, 0.128], [0.05, 0.745, 0.128], [-0.05, 0.745, 0.128], "#7a2e3c"); part(4);
  m.box(-0.24, 0.44, 0.02, 0.09, 0.36, 0.1, "#d0d0d0", "#ffffff").box(0.24, 0.44, 0.02, 0.09, 0.36, 0.1, "#d0d0d0", "#ffffff"); part(3);
  m.box(-0.24, 0.21, 0.02, 0.1, 0.1, 0.11, "#d8d8d8", "#ffffff").box(0.24, 0.21, 0.02, 0.1, 0.1, 0.11, "#d8d8d8", "#ffffff"); part(5);

  const g = new THREE.InstancedBufferGeometry().copy(m.build() as unknown as THREE.InstancedBufferGeometry);
  g.setAttribute("aPart", new THREE.BufferAttribute(new Float32Array(parts), 1));
  // all quads, and there are a thousand fans: share the two corners each pair of triangles has in common
  const index: number[] = [];
  for (let i = 0; i < n; i += 6) index.push(i, i + 1, i + 2, i, i + 2, i + 5);
  g.setIndex(index);
  const pos: number[] = [], shirt: number[] = [], skin: number[] = [], hair: number[] = [];
  const c = new THREE.Color();
  let id = 0, far = 0;
  const seat = (x: number, y: number, z: number, yaw: number, sign: boolean) => {
    id++;
    if (!sign && T.rnd(id * 13) < 0.07) return;
    pos.push(x + (sign ? 0 : (T.rnd(id) - 0.5) * 0.14), y, z, yaw);
    // his fans sit on the left in lime, the Bug's on the right in crimson
    const own = T.rnd(id * 3) < 0.36;
    c.set(own ? (x < 0 ? "#3cff7a" : "#ff3b4e") : FANS[Math.floor(T.rnd(id * 5) * FANS.length)]);
    shirt.push(c.r, c.g, c.b, T.rnd(id * 17));
    c.set(SKINS[Math.floor(T.rnd(id * 7) * SKINS.length)]);
    skin.push(c.r, c.g, c.b, sign ? 1 : 0);
    c.set(HAIRS[Math.floor(T.rnd(id * 11) * HAIRS.length)]);
    hair.push(c.r, c.g, c.b);
  };
  for (const s of STANDS) for (let r = 0; r < s.rows; r++) for (let i = 0; i < s.n; i++) {
    if (s === NEAR && !far) far = pos.length / 4;
    const a = (i - (s.n - 1) / 2) * SEAT, d = r * RUN + 0.35;
    seat(s.x + Math.cos(s.yaw) * a - Math.sin(s.yaw) * d, s.y + r * RISE, s.z - Math.sin(s.yaw) * a - Math.cos(s.yaw) * d, s.yaw, s === STANDS[0] && SIGNS.some((p) => p.row === r && Math.abs(p.x - SEAT / 2 - a) < 0.01));
  }
  g.setAttribute("iPos", new THREE.InstancedBufferAttribute(new Float32Array(pos), 4));
  g.setAttribute("iShirt", new THREE.InstancedBufferAttribute(new Float32Array(shirt), 4));
  g.setAttribute("iSkin", new THREE.InstancedBufferAttribute(new Float32Array(skin), 4));
  g.setAttribute("iHair", new THREE.InstancedBufferAttribute(new Float32Array(hair), 3));
  const all = pos.length / 4;
  /** The near stand comes last in the list, so its fans are only sent when it is there. */
  const near = (on: boolean) => { g.instanceCount = on ? all : far; u.uNear.value = on ? 1 : 0; };

  const u = { ...U, uHype: { value: 0.1 }, uSide: { value: 0 }, uWave: { value: -99 }, uNear: { value: 0 }, uHi: { value: 0 }, uFogK: { value: 1 } };
  const k = new THREE.ShaderMaterial({
    uniforms: u, vertexColors: true, fragmentShader: FRAG,
    vertexShader: /* glsl */ `
${VERT_LIB}
attribute float aPart; attribute vec4 iPos, iShirt, iSkin; attribute vec3 iHair; // iSkin.a: holds a sign
uniform float uHype, uSide, uWave, uNear;
void main() {
  float r = iShirt.a, t = floor(uTime * 12.) / 12.;
  // uSide picks who is cheering: -1 his end, 1 the Bug's, 0 everybody
  float mine = uSide == 0. ? 1. : smoothstep(-3., 3., iPos.x * uSide) ;
  float wave = exp(-pow((iPos.x - uWave) * .8, 2.));
  float hype = max(uHype * mix(.15, 1., mine), wave);
  float jump = abs(sin(t * (5. + r * 3.) + r * 40.)) * hype;
  float raise = clamp(hype * 1.5 - r * .7 + wave, 0., 1.);
  vec3 p = position, n = normal;
  bool arm = aPart > 2.5 && aPart < 3.5, hand = aPart > 4.5;
  if (arm || hand) {
    float hold = iSkin.a * step(0., p.x), up = max(raise, hold), a = up * 2.95, ca = cos(a), sa = sin(a);
    p.yz = vec2(.6, .02) + mat2(ca, -sa, sa, ca) * (p.yz - vec2(.6, .02));
    n.yz = mat2(ca, -sa, sa, ca) * n.yz;
    p.x += sign(p.x) * up * (1. - hold) * (.04 + .05 * sin(t * 9. + r * 30.));
  }
  if (aPart > 3.5 && !hand && p.y < .73) p.y -= raise * .04;
  p.y += jump * .22 + sin(t * 2. + r * 60.) * .012;
  p.x += sin(t * 2.4 + r * 30.) * .03;
  float s = sin(iPos.w), c = cos(iPos.w);
  mat3 R = mat3(c, 0., -s, 0., 1., 0., s, 0., c);
  // the camera usually stands where the near stand is
  if (iPos.z > 10.) p *= uNear;
  vec4 w = vec4(R * p + iPos.xyz, 1.);
  vec3 col = aPart < .5 || arm ? iShirt.rgb : aPart < 1.5 || hand ? iSkin.rgb : aPart < 2.5 ? iHair : vec3(1.);
  vL = color * col * light(w.xyz, R * n) * .92;
  // photographers: single heads go white for a tick while the hall is loud
  float snap = fract(sin(floor(uTime * 12.) * 7.13 + r * 917.) * 4375.85);
  if (aPart > .5 && aPart < 1.5) vL += step(1. - .03 * clamp(hype - .35, 0., 1.), snap) * 1.4;
  emit(w, uv);
}`,
  });
  const o = new THREE.Mesh(g, k);
  o.frustumCulled = false;
  near(false);
  return { o, u, near };
}
const RISE = 0.52, RUN = 0.82, SEAT = 0.62;
/** Placards, each moved to the nearest gap between two seats. The fan on its left holds it. */
const SIGNS = GAME.placards.map((s, i) => ({ ...s, x: Math.round(s.x / SEAT) * SEAT, row: i % 3 }));
const STANDS = [
  { x: 0, y: 0.95, z: BOARD_Z - 1, yaw: 0, n: 42, rows: 9 },
  { x: -13, y: 0.95, z: 1, yaw: Math.PI / 2, n: 26, rows: 8 },
  { x: 13, y: 0.95, z: 1, yaw: -Math.PI / 2, n: 26, rows: 8 },
  { x: 0, y: 0.95, z: 10.5, yaw: Math.PI, n: 42, rows: 5 },
];
const NEAR = STANDS[3];

// ---------------------------------------------------------------- confetti
function confetti(at: THREE.Vector3, yaw: number) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  const n = 220, s = new Float32Array(n * 4), c = new Float32Array(n * 3), k = new THREE.Color();
  for (let i = 0; i < n; i++) {
    s.set([T.rnd(i + 1), T.rnd(i + 900), T.rnd(i + 1800), T.rnd(i + 2700)], i * 4);
    k.set(["#3cff7a", "#ffc94a", "#ff3b4e", "#5a8cff", "#ffffff"][i % 5]).toArray(c, i * 3);
  }
  g.setAttribute("iSeed", new THREE.InstancedBufferAttribute(s, 4));
  g.setAttribute("iCol", new THREE.InstancedBufferAttribute(c, 3));
  g.instanceCount = n;
  const u = { ...U, uAge: { value: 99 }, uAt: { value: at }, uYaw: { value: yaw } };
  const o = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: u, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
attribute vec4 iSeed; attribute vec3 iCol; uniform float uAge, uTime, uYaw; uniform vec3 uAt; varying vec3 vC;
void main() {
  float a = uAge - iSeed.w * 1.2;
  // in the podium's own frame: behind the medallists, and in front only out at the sides
  vec3 l = vec3((iSeed.x - .5) * 8.5, iSeed.y - .5, mix(-2.4, abs(iSeed.x - .5) > .27 ? .9 : -.6, iSeed.z));
  float cy = cos(uYaw), sy = sin(uYaw);
  vec3 p = uAt + vec3(l.x * cy + l.z * sy, l.y, l.z * cy - l.x * sy);
  p.y += 4.6 - max(a, 0.) * (1.1 + iSeed.x);
  p.x += sin(a * 3. + iSeed.y * 20.) * .3;
  float f = a * 7. + iSeed.z * 9.;
  vec3 q = vec3(position.x * cos(f), position.y, position.x * sin(f)) * .05;
  vec4 c = projectionMatrix * viewMatrix * vec4(p + q, 1.);
  if (a < 0. || p.y < .02) c = vec4(0., 0., -9., 1.);
  vC = iCol; gl_Position = c;
}`,
    fragmentShader: "varying vec3 vC; void main(){ gl_FragColor = vec4(vC, 1.); }",
  }));
  o.frustumCulled = false;
  return { o, u };
}

// ---------------------------------------------------------------- props
const GOLD = "#ffc94a", GOLD_D = "#a8661a", GOLD_H = "#fff0b0";
const plinth = (m: Mesher, y = 0) => m.box(0, y + 0.05, 0, 0.3, 0.1, 0.3, "#2a1650", "#4d2f86", 0.86);
function starMesh(m: Mesher, y: number, R: number, r: number, d: number) {
  const pt = (i: number): [number, number, number] => {
    const a = Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r : R;
    return [Math.cos(a) * q, y + Math.sin(a) * q, 0];
  };
  for (let i = 0; i < 10; i++) {
    m.tri([0, y, d], pt(i), pt(i + 1), i % 2 ? GOLD : GOLD_H);
    m.tri([0, y, -d], pt(i + 1), pt(i), i % 2 ? GOLD_D : GOLD);
  }
  return m;
}
const turn = (x: number, y: number, z: number, at: [number, number, number]) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x, y, z)).setPosition(...at);
/** A thin ring lying flat. */
const hoop = (r: number, w: number, lo: string, hi: string) => new Mesher().lathe([[r - w, 0, lo], [r, -w, lo], [r + w, 0, hi], [r, w, hi], [r - w, 1e-4, lo]], 12);
/** An employer's logo, cut out and mounted on a plaque. */
function plaque(name: LogoName, bg: string, hi: string, ink: string) {
  const rows = LOGOS[name].rows.map((r) => [...r].map((ch) => !!LOGOS[name].colors[ch]));
  const m = plinth(new Mesher()).box(0, 0.32, 0, 0.42, 0.42, 0.05, GOLD_D, GOLD).box(0, 0.32, 0, 0.37, 0.37, 0.066, bg, hi);
  // on both sides, because the chosen trophy turns
  for (const a of [0, Math.PI]) m.add(voxels(rows, 0.3 / Math.max(rows.length, rows[0].length), 0.03, [ink], ink, ink).place(turn(0, a, 0, [0, 0.32, a ? -0.04 : 0.04])));
  return m;
}
/** Objects on the trophy table: one for each line of TIMELINE, in the same order. */
export const TROPHIES: (() => Mesher)[] = [
  // a sabre, point up
  () => plinth(new Mesher()).box(0, 0.44, 0, 0.035, 0.66, 0.035, "#a9c8ff", "#ffffff", 0.5).lathe([[0.09, 0.12, GOLD_D], [0.1, 0.17, GOLD], [0.02, 0.22, GOLD_H]], 7),
  // physics: an atom
  () => { const m = plinth(new Mesher()).box(0, 0.14, 0, 0.05, 0.1, 0.05, "#8a93b4", "#dfe7f7").lathe([[0, 0.28, "#c8102e"], [0.055, 0.31, "#ff3b4e"], [0.055, 0.37, "#ff6b7a"], [0, 0.4, "#ffb0b8"]], 7); for (const a of [0, 1.05, 2.1]) m.add(hoop(0.18, 0.012, "#28b8b0", "#8ff5ee").place(turn(Math.PI / 2 - 0.35, 0, a, [0, 0.34, 0]))); return m; },
  // turning professional: his mask. This is the bib it stands on, the mask itself is MASK
  () => plinth(new Mesher()).lathe([[0.19, 0.1, "#1fbf57"], [0.186, 0.125, "#3cff7a"], [0.186, 0.125, "#c9cdea"], [0.15, 0.19, "#ffffff"], [0.125, 0.25, "#ffffff"]], 8, { at: [0, 0, 0.012] }),
  // the big one
  () => new Mesher().box(0, 0.08, 0, 0.42, 0.16, 0.42, "#2a1650", "#5a2f96", 0.85).lathe([[0.15, 0.16, GOLD_D], [0.05, 0.24, GOLD], [0.045, 0.36, GOLD_D], [0.16, 0.44, GOLD_D], [0.25, 0.62, GOLD], [0.27, 0.88, GOLD_H], [0.22, 0.87, GOLD_D], [0.1, 0.6, GOLD_D]], 9).box(0.33, 0.72, 0, 0.05, 0.24, 0.05, GOLD).box(-0.33, 0.72, 0, 0.05, 0.24, 0.05, GOLD).box(0.29, 0.83, 0, 0.11, 0.05, 0.05, GOLD_H).box(-0.29, 0.83, 0, 0.11, 0.05, 0.05, GOLD_H).box(0.28, 0.61, 0, 0.11, 0.05, 0.05, GOLD_D).box(-0.28, 0.61, 0, 0.11, 0.05, 0.05, GOLD_D),
  // the degree
  () => plinth(new Mesher()).add(new Mesher().lathe([[0.07, -0.22, "#d8c79a"], [0.07, 0.22, "#fff6da"], [0, 0.221, "#c8b080"]], 7).lathe([[0.085, -0.04, "#ff3b4e"], [0.085, 0.04, "#ff6b7a"]], 7).place(new THREE.Matrix4().makeRotationZ(1.45).setPosition(0, 0.2, 0))),
  // Europe and the world: a globe in its ring
  () => plinth(new Mesher()).lathe([[0.07, 0.1, GOLD_D], [0.025, 0.15, GOLD]], 7).lathe([[0, 0.18, "#2c55dc"], [0.12, 0.23, "#2c55dc"], [0.17, 0.35, "#3cff7a"], [0.12, 0.47, "#5a8cff"], [0, 0.52, "#ffffff"]], 9).add(hoop(0.2, 0.014, GOLD_D, GOLD_H).place(turn(Math.PI / 2, 0.5, 0, [0, 0.35, 0]))),
  () => plaque("logicea", "#d9d6e6", "#ffffff", "#553894"),
  () => plaque("kotsovolos", "#b0122c", "#e0243c", "#ffffff"),
  // the referee's cards, mildest first; the pale edge keeps the black one readable against the hall
  () => {
    const m = plinth(new Mesher());
    [["#e0a400", "#ffd84a"], ["#c8102e", "#ff3b4e"], ["#0b0a17", "#2a2438"]].forEach(([lo, hi], i) => {
      const a = (1 - i) * 0.44;
      m.add(new Mesher().box(0, 0.17, 0, 0.19, 0.3, 0.014, "#cfc4ff", "#ffffff").box(0, 0.17, 0, 0.158, 0.268, 0.024, lo, hi).place(turn(0, 0, a, [-a * 0.08, 0.1, (i - 1) * 0.034])));
    });
    return m;
  },
  // FencingRef: a phone with the two lamps of a scoring box
  () => plinth(new Mesher()).add(new Mesher().box(0, 0.23, 0, 0.27, 0.46, 0.045, "#1b1530", "#4d4570").box(0, 0.235, 0.012, 0.23, 0.38, 0.03, "#14235f", "#2c55dc").box(-0.055, 0.34, 0.03, 0.08, 0.08, 0.02, "#c8102e", "#ff3b4e").box(0.055, 0.34, 0.03, 0.08, 0.08, 0.02, "#1fbf57", "#3cff7a").box(0, 0.24, 0.03, 0.19, 0.025, 0.012, "#ffffff").box(0, 0.19, 0.03, 0.19, 0.025, 0.012, "#cfc4ff").box(0, 0.1, 0.03, 0.12, 0.05, 0.016, GOLD_D, GOLD).place(turn(-0.12, 0, 0, [0, 0.1, 0.02]))),
  // the Games: a star
  () => starMesh(plinth(new Mesher()).box(0, 0.16, 0, 0.05, 0.14, 0.05, GOLD_D, GOLD), 0.42, 0.24, 0.1, 0.09),
];
/** The painted part of the mask trophy, and which one that is. Eight sides put an edge down the middle, as on a real one. */
const MASK = 2;
const maskShell = () =>
  new Mesher().lathe([[0.1, 0.17, "#aeb8d2"], [0.15, 0.22, "#fff"], [0.178, 0.32, "#fff"], [0.172, 0.42, "#fff"], [0.115, 0.505, "#fff"], [0, 0.53, "#fff"]], 8, { sx: 1.14, wrap: headWrap }).place(turn(0, -Math.PI / 2, 0, [0, 0, 0]));
export const duckMesh = () =>
  new Mesher()
    .lathe([[0.1, 0, "#e09a20"], [0.24, 0.08, "#ffc94a"], [0.25, 0.2, "#ffd84a"], [0.12, 0.32, "#ffe98a"], [0, 0.33, "#ffe98a"]], 8, { sx: 1.25 })
    .lathe([[0.08, 0.28, "#ffc94a"], [0.17, 0.38, "#ffd84a"], [0.16, 0.5, "#ffe98a"], [0, 0.58, "#fff3b0"]], 8, { at: [0.12, 0, 0] })
    .box(0.32, 0.4, 0, 0.14, 0.05, 0.14, "#e0561f", "#ff8a3c").box(0.26, 0.48, 0.08, 0.04, 0.06, 0.04, "#1b1530").box(0.26, 0.48, -0.08, 0.04, 0.06, 0.04, "#1b1530")
    .box(-0.3, 0.24, 0, 0.14, 0.1, 0.12, "#ffc94a", "#ffe98a", 0.5);

const foam = (c: string, hi: string, lo: string) =>
  new Mesher().box(0, 0.45, 0, 0.8, 0.9, 0.24, lo, c, 1.1).box(-0.22, 1.35, 0, 0.27, 1.0, 0.24, c, hi, 0.85).box(0.22, 0.98, 0, 0.44, 0.26, 0.26, c, hi, 0.9).box(-0.5, 0.62, 0, 0.3, 0.26, 0.22, lo, c).box(0, -0.12, 0, 0.6, 0.26, 0.28, "#f2efe6", "#ffffff");

const AD_ART: Record<string, (c: T.Ctx) => void> = {
  cola: (c) => { T.text(c, "NULL", 5, 5, "#fff", { k: 2, drop: "#7a0c1e" }); T.text(c, "COLA", 5, 22, "#ffc94a", { k: 2, drop: "#7a0c1e" }); c.fillStyle = "#f2efe6"; c.fillRect(88, 6, 26, 28); c.fillStyle = "#c8102e"; c.fillRect(88, 13, 26, 14); T.text(c, "0", 97, 16, "#fff"); },
  kotsovolos: (c) => { T.logo(c, "kotsovolos", 8, 4, 2); T.text(c, "KOTSOVOLOS", 41, 13, "#fff", { tall: true }); },
  logicea: (c) => { T.logo(c, "logicea", 22, 4, 2); T.text(c, "LOGICEA", 50, 13, "#553894", { tall: true }); },
  towels: (c) => { T.text(c, "404", 6, 5, "#1b1530", { k: 2 }); T.text(c, "TOWELS", 6, 24, "#1b1530"); T.text(c, "NOT", 78, 9, "#c8102e"); T.text(c, "FOUND", 78, 21, "#c8102e"); },
  // no words: this one is right behind the medallists
  stripes: (c) => { ["#3cff7a", "#ffc94a", "#ff3b4e"].forEach((k, i) => { c.fillStyle = k; c.fillRect(0, 9 + i * 8, 128, 5); }); },
  // stands behind the podium, where the real duck is
  talk: (c) => { T.text(c, "TALK TO", 6, 6, "#ffc94a"); T.text(c, "DUCK", 6, 18, "#fff", { k: 2, drop: "#1b1530" }); },
  duck: (c) => { AD_ART.talk(c); c.fillStyle = "#ffd84a"; c.fillRect(86, 18, 28, 14); c.fillRect(100, 6, 16, 14); c.fillStyle = "#ff8a3c"; c.fillRect(116, 12, 7, 4); c.fillStyle = "#1b1530"; c.fillRect(109, 10, 3, 3); },
};
export const ADS: { art: string; bg: string }[] = [
  { art: "cola", bg: "#e0243c" }, { art: "kotsovolos", bg: "#b0122c" }, { art: "logicea", bg: "#f2efe6" }, { art: "towels", bg: "#28b8b0" }, { art: "talk", bg: "#2c55dc" },
];

// ---------------------------------------------------------------- build
export function buildHall(scene: THREE.Scene, screenTex: THREE.Texture) {
  const floor = new Mesher().quad([-21, 0, 15.5], [21, 0, 15.5], [21, 0, -15.5], [-21, 0, -15.5], "#d8d0ff", "#d8d0ff", [0, 0, 21, 15.5], [42, 31]);
  scene.add(mesh(floor, mat({ map: T.floorTex() })));
  const P = 5.6, top = PISTE_Y;
  const piste = new Mesher().quad([-P, top, 0.95], [P, top, 0.95], [P, top, -0.95], [-P, top, -0.95], "#fff", "#fff", [0, 0, 11.4, 2], [23, 4]);
  scene.add(mesh(piste, mat({ map: T.pisteTex() })));
  const trim = new Mesher();
  const skirt = (y0: number, y1: number, o0: number, o1: number, lo: string, hi: string) => {
    for (const k of [1, -1]) {
      const x0 = (P + o0) * k, x1 = (P + o1) * k, z0 = (0.95 + o0) * k, z1 = (0.95 + o1) * k;
      trim.quad([-x0, y0, z0], [x0, y0, z0], [x1, y1, z1], [-x1, y1, z1], lo, hi, undefined, [12, 1]);
      trim.quad([x0, y0, z0], [x0, y0, -z0], [x1, y1, -z1], [x1, y1, z1], lo, hi, undefined, [3, 1]);
    }
  };
  skirt(0, 0.05, 0.02, 0.02, "#0e0a2c", "#0e0a2c");
  skirt(0.05, top - 0.05, 0.05, 0.05, "#1a358f", "#2c55dc");
  skirt(top - 0.05, top, 0.05, 0, "#8fb4ff", "#cfe0ff");
  for (let x = -P + 0.7; x < P; x += 1.4) for (const k of [1, -1]) trim.box(x, top / 2, 0.985 * k, 0.03, top - 0.1, 0.05, "#14235f");
  const l = top + 0.012;
  const line = (x: number, w: number, c: string) => trim.quad([x - w / 2, l, 0.95], [x + w / 2, l, 0.95], [x + w / 2, l, -0.95], [x - w / 2, l, -0.95], c, c, undefined, [1, 4]);
  line(0, 0.07, "#ffffff"); line(-1.6, 0.09, "#3cff7a"); line(1.6, 0.09, "#ff6b7a"); line(-P + 0.1, 0.16, "#ffc94a"); line(P - 0.1, 0.16, "#ffc94a");
  scene.add(mesh(trim));

  const seatMat = mat({ map: T.seatTex() }), near = new THREE.Group();
  scene.add(near);
  for (const s of STANDS) {
    const w = (s.n * SEAT) / 2 + 0.3, R = new THREE.Matrix4().makeRotationY(s.yaw).setPosition(s.x, 0, s.z);
    const a = new Mesher(), b = new Mesher();
    a.quad([-w, 0, 0], [w, 0, 0], [w, s.y, 0], [-w, s.y, 0], "#3a1e74", "#5a2f96", [0, 0, 1, 1], [10, 1]);
    for (let r = 0; r < s.rows; r++) {
      const y = s.y + r * RISE, z = -r * RUN;
      b.quad([-w, y, z - RUN + 0.1], [w, y, z - RUN + 0.1], [w, y + RISE, z - RUN + 0.1], [-w, y + RISE, z - RUN + 0.1], "#fff", "#fff", [0, 0, s.n / 2, 1], [Math.ceil(s.n / 3), 1]);
      a.quad([-w, y, z], [w, y, z], [w, y, z - RUN + 0.1], [-w, y, z - RUN + 0.1], "#4d2a86", "#2b165a", [0, 0, 1, 1], [10, 1]);
    }
    (s === NEAR ? near : scene).add(mesh(a.place(R)), mesh(b.place(R), seatMat));
  }

  const walls = new Mesher().quad([-21, 0, -13.2], [21, 0, -13.2], [21, 14, -13.2], [-21, 14, -13.2], "#fff", "#8a78c8", [0, 0, 10, 3], [10, 3]).quad([-20.2, 0, 15.5], [-20.2, 0, -14], [-20.2, 14, -14], [-20.2, 14, 15.5], "#fff", "#8a78c8", [0, 0, 7, 3], [7, 3]).quad([20.2, 0, -14], [20.2, 0, 15.5], [20.2, 14, 15.5], [20.2, 14, -14], "#fff", "#8a78c8", [0, 0, 7, 3], [7, 3]).quad([21, 0, 15.4], [-21, 0, 15.4], [-21, 14, 15.4], [21, 14, 15.4], "#fff", "#8a78c8", [0, 0, 10, 3], [10, 3]);
  scene.add(mesh(walls, mat({ map: T.wallTex() })));
  const cloth = new Mesher(), cols = ["#3cff7a", "#ffc94a", "#ff3b4e", "#28b8b0", "#ff8a3c"];
  for (let i = 0; i < 14; i++) {
    const x = -17.55 + i * 2.7, y = 7.4, z = -12.9;
    if (Math.abs(x) < 3.6) continue;
    const c = cols[i % 5];
    cloth.quad([x - 0.55, y, z], [x + 0.55, y, z], [x + 0.55, y + 2.8, z], [x - 0.55, y + 2.8, z], c).tri([x - 0.55, y, z], [x, y - 0.5, z], [x + 0.55, y, z], c).box(x, y + 1.4, z + 0.05, 0.5, 0.5, 0.06, "#ffffff");
  }
  const truss = new Mesher();
  for (const z of [-3.4, 3.4]) {
    truss.box(0, 8.4, z, 32, 0.12, 0.12, "#6d6889").box(0, 8.9, z, 32, 0.12, 0.12, "#a49fbd");
    for (let x = -15; x <= 15; x += 1.5) truss.box(x, 8.65, z, 0.07, 0.5, 0.07, "#6d6889");
    for (const x of [-11.5, -9, -6.5, -4, 4, 6.5, 9, 11.5]) truss.box(x, 8.1, z, 0.5, 0.45, 0.5, "#fff3b0", "#3a3458", 0.7);
  }
  scene.add(mesh(cloth), mesh(truss));
  const beams = [-4.6, 4.6].map((x) => {
    const o = mesh(new Mesher().lathe([[1.3, 0.2, "#000000"], [0.2, 7.9, "#2c2450"]], 8), mat({ add: true, lit: 0, side: THREE.DoubleSide }));
    o.position.set(x, 0, -0.2);
    scene.add(o);
    return o;
  });

  // boards along the far side; each has its own material so it can light up
  const boards = ADS.map((ad, i) => {
    const m = mat({ map: T.board({ bg: ad.bg, draw: AD_ART[ad.art] }), lit: 0.7 });
    const o = mesh(new Mesher().quad([-1.52, 0.04, 0], [1.52, 0.04, 0], [1.52, 0.99, 0], [-1.52, 0.99, 0], "#fff", "#fff", [0, 0, 1, 1], [4, 2]), m);
    o.position.set(BOARD_X[i], 0, BOARD_Z);
    const back = mesh(new Mesher().box(0, 0.5, -0.1, 3.08, 1.02, 0.16, "#1b1530", "#4d4570"));
    back.position.copy(o.position);
    scene.add(o, back);
    return o;
  });
  // two more at the ends of the row: they only fill the wall, so they cannot be pressed
  for (const [x, art, bg] of [[-9.36, "towels", "#28b8b0"], [9.36, "stripes", "#5a2f96"]] as const) {
    const o = mesh(new Mesher().quad([-1.52, 0.04, 0], [1.52, 0.04, 0], [1.52, 0.99, 0], [-1.52, 0.99, 0], "#fff", "#fff", [0, 0, 1, 1], [4, 2]), mat({ map: T.board({ bg, draw: AD_ART[art] }), lit: 0.7 }));
    o.position.set(x, 0, BOARD_Z);
    scene.add(o);
  }
  for (const sx of [-1, 1]) {
    const o = mesh(new Mesher().quad([-1.52, 0.04, 0], [1.52, 0.04, 0], [1.52, 0.99, 0], [-1.52, 0.99, 0], "#fff", "#fff", [0, 0, 1, 1], [4, 2]), mat({ map: T.board({ bg: sx < 0 ? "#2c55dc" : "#e0243c", draw: AD_ART[sx < 0 ? "duck" : "cola"] }), lit: 0.7 }));
    o.position.set(sx * 11.9, 0, 3.4);
    o.rotation.y = -sx * Math.PI / 2;
    scene.add(o);
  }

  const big = new THREE.Group();
  big.position.set(0, SCREEN_AT.y, SCREEN_AT.z);
  big.rotation.x = 0.1;
  const W = 5, H = (W * SCREEN_H) / SCREEN_W;
  const screen = mesh(new Mesher().quad([-W / 2, -H / 2, 0.36], [W / 2, -H / 2, 0.36], [W / 2, H / 2, 0.36], [-W / 2, H / 2, 0.36], "#fff", "#fff", [0, 0, 1, 1], [4, 3]), mat({ map: screenTex, lit: 0, fog: 0.2 }));
  const caseMat = mat();
  const frame = new Mesher().box(0, 0, 0, W + 0.7, H + 0.7, 0.6, "#b8441f", "#ff8a3c").box(0, 0, 0.1, W + 0.24, H + 0.24, 0.5, "#1b1530")
    .box(0, H / 2 + 0.68, 0, 4.5, 0.7, 0.5, "#5a2f96", "#8f5ae0", 0.9).box(-2, 2.7, 0, 0.08, 2.4, 0.08, "#6d6889").box(2, 2.7, 0, 0.08, 2.4, 0.08, "#6d6889");
  for (const x of [-1, 1]) frame.add(new Mesher().lathe([[0.46, 0, "#ffc94a"], [0.2, 0.3, "#a8661a"], [0.16, 0.55, "#ffc94a"]], 8).place(new THREE.Matrix4().makeRotationX(-1.9).setPosition(x * 2.75, H / 2 + 0.55, 0.4)));
  big.add(mesh(frame, caseMat), screen);
  const sign = mat({ map: T.placard(GAME.sign, "#2b165a", "#ffc94a"), lit: 0 });
  big.add(mesh(new Mesher().quad([-2.05, H / 2 + 0.4, 0.27], [2.05, H / 2 + 0.4, 0.27], [2.05, H / 2 + 0.9, 0.27], [-2.05, H / 2 + 0.9, 0.27], "#fff"), sign));
  const bulbs: Mat[] = [0, 1].map(() => mat({ lit: 0 }));
  for (const k of [0, 1]) {
    const b = new Mesher();
    const per = 2 * (W + H + 0.9), N = 44;
    for (let i = k; i < N; i += 2) {
      let d = (i / N) * per;
      const w = W + 0.46, h = H + 0.46;
      let x = -w / 2, y = -h / 2;
      if (d < w) x += d; else if ((d -= w) < h) { x += w; y += d; } else if ((d -= h) < w) { x += w - d; y += h; } else { d -= w; y += h - Math.min(d, h); }
      b.box(x, y, 0.38, 0.12, 0.12, 0.1, "#ffffff");
    }
    big.add(mesh(b, bulbs[k]));
  }
  const star = mesh(starMesh(new Mesher(), 0, 0.62, 0.26, 0.2));
  star.position.set(0, H / 2 + 1.42, 0);
  big.add(star);
  const hands = ([["#3cff7a", "#c8ffd9", "#1a8a48"], ["#ff3b4e", "#ff9aa6", "#9c1230"]] as const).map(([c, hi, lo], i) => {
    const o = mesh(foam(c, hi, lo));
    o.position.set((i ? 1 : -1) * (W / 2 + 0.95), -H / 2 - 0.1, 0.1);
    o.scale.set(i ? -1 : 1, 1, 1);
    big.add(o);
    return o;
  });
  scene.add(big);

  const table = new THREE.Group();
  table.position.set(TABLE.x, 0, TABLE.z);
  table.rotation.y = TABLE.yaw;
  const cloth2 = new Mesher().box(0, 0.42, 0, 3.3, 0.84, 0.8, "#7c1236", "#c8102e", 0.97).box(0, 0.87, 0, 3.4, 0.07, 0.9, "#ffc94a", "#ffe98a");
  for (let i = -5; i <= 5; i++) cloth2.tri([i * 0.3 - 0.15, 0.83, 0.43], [i * 0.3, 0.62, 0.43], [i * 0.3 + 0.15, 0.83, 0.43], "#ffc94a");
  // a second step at the back, so eleven things have room
  cloth2.box(0, 1.03, -0.24, 3.3, 0.26, 0.4, "#7c1236", "#c8102e").box(0, 1.17, -0.24, 3.36, 0.03, 0.42, "#ffc94a", "#ffe98a");
  table.add(mesh(cloth2));
  const trophies = TROPHIES.map((build, i) => {
    const o = mesh(build());
    if (i === MASK) o.add(mesh(maskShell(), mat({ map: T.maskTrophy() })));
    o.position.set(-1.5 + i * 0.3, i % 2 ? 1.185 : 0.905, i % 2 ? -0.24 : 0.2);
    table.add(o);
    return o;
  });
  scene.add(table);

  const podium = new THREE.Group();
  podium.position.set(PODIUM.x, 0, PODIUM.z);
  podium.rotation.y = PODIUM.yaw;
  const steps: [number, number, string][] = [[0, 0.8, "1"], [-1.2, 0.52, "2"], [1.2, 0.34, "3"]];
  for (const [x, h, n] of steps) {
    podium.add(mesh(new Mesher().box(x, h / 2, 0, 1.18, h, 1.1, "#5a2f96", "#8f5ae0").box(x, h + 0.01, 0, 1.2, 0.04, 1.12, "#ffc94a", "#ffe98a")));
    const s = Math.min(h * 0.8, 0.5);
    podium.add(mesh(new Mesher().quad([x - s / 2, h / 2 - s / 2, 0.57], [x + s / 2, h / 2 - s / 2, 0.57], [x + s / 2, h / 2 + s / 2, 0.57], [x - s / 2, h / 2 + s / 2, 0.57], "#fff"), mat({ lit: 0.3, map: T.paint(12, 12, (c) => { c.fillStyle = "#ffc94a"; c.fillRect(0, 0, 12, 12); T.text(c, n, 3, 2, "#1b1530"); }) })));
  }
  const duck = mesh(duckMesh());
  duck.position.set(1.2, 0.36, 0);
  duck.rotation.y = -Math.PI / 2;
  podium.add(duck);
  scene.add(podium);

  const signs = SIGNS.map((s) => {
    const w = Math.max(32, s.t.length * 8 + 8) / 16 * 0.36;
    const o = mesh(new Mesher().quad([-w / 2, 0, 0.03], [w / 2, 0, 0.03], [w / 2, 0.36, 0.03], [-w / 2, 0.36, 0.03], "#fff"), mat({ map: T.placard(s.t, s.side < 0 ? "#f2efe6" : "#ffc94a", s.side < 0 ? "#14522e" : "#7a0c1e"), lit: 0.8 }));
    o.add(mesh(new Mesher().box(0, -0.2, 0, 0.045, 0.6, 0.03, "#8a5a24", "#c08a3c")));
    o.position.set(s.x, 0.95 + s.row * RISE + 1.12, STANDS[0].z - s.row * RUN - 0.23);
    scene.add(o);
    return { o, y: o.position.y, x: s.x };
  });

  const c = crowd();
  scene.add(c.o);
  const conf = confetti(new THREE.Vector3(PODIUM.x, 0, PODIUM.z), PODIUM.yaw), rain = confetti(new THREE.Vector3(1.6, 0.6, 0), 0);
  scene.add(conf.o, rain.o);
  return { crowd: c, confetti: conf, rain, boards, big, screen, sign, caseMat, bulbs, star, hands, table, trophies, podium, duck, signs, near, beams };
}
export type Hall = ReturnType<typeof buildHall>;

// ---------------------------------------------------------------- lettering in the round
const RAMPS = {
  lime: [["#f4ffe0", "#c8ffd9", "#8dffb0", "#5cff90", "#3cff7a", "#3cff7a", "#2ee06a", "#2ee06a"], "#ff3b4e", "#7a0c2e"],
  gold: [["#fffbe0", "#ffeaa0", "#ffd86a", "#ffc94a", "#ffb02a", "#ff8a2a", "#e0621f", "#e0621f"], "#8f1f5a", "#4a1040"],
  crimson: [["#ffe0e4", "#ffb0b8", "#ff8a95", "#ff5a6a", "#ff3b4e", "#d8203c", "#b0122c", "#b0122c"], "#2c55dc", "#1a2a70"],
} as const;
export type Tone = keyof typeof RAMPS;
/** One word, one mesh per letter, centred on the group. */
export function wordmark(s: string, tone: Tone) {
  const g = new THREE.Group(), [r, side, back] = RAMPS[tone], k = mat({ lit: 0, fog: 0 });
  [...s].forEach((ch, i) => {
    if (ch === " ") return;
    const g8 = T.textGrid(ch), fat = Array.from({ length: 10 }, (_, y) => Array.from({ length: 10 }, (_, x) => [-1, 0, 1].some((a) => [-1, 0, 1].some((b) => g8[y - 1 + a]?.[x - 1 + b]))));
    // an ink-coloured, fatter copy sits behind each letter
    const rim = voxels(fat, 1, 2, ["#140a30"], "#140a30", "#140a30").place(new THREE.Matrix4().makeTranslation(0, 0, -0.7));
    const o = new THREE.Mesh(voxels(g8, 1, 2.6, [...r], side, back).add(rim).build(), k);
    o.layers.set(1);
    o.position.x = (i - (s.length - 1) / 2) * 8 + 0.5;
    o.userData.i = i;
    o.frustumCulled = false;
    g.add(o);
  });
  return g;
}
