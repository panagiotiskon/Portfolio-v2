// About eight thousand people, two draw calls. They breathe, bounce, throw their arms up, run a wave
// round the bowl and hold up coloured cards that turn the stands into a pixel display.
import * as THREE from "three";
import { hash } from "./math";
import { LIGHT, U } from "./materials";
import { TIFO_H, TIFO_W } from "./textures";

/** A rounded rectangle, `d` metres out from the barrier. */
export const BOWL = { a: 14, b: 9, r: 3 };
export function perimeter(d: number) {
  const { a, b, r } = BOWL;
  const R = r + d;
  const sx = a - r, sz = b - r;
  const arc = (Math.PI / 2) * R;
  const total = 4 * sx + 4 * sz + 4 * arc;
  /** s from 0 to total, starting at the left end of the far straight, going right (+x). */
  const at = (s: number) => {
    s = ((s % total) + total) % total;
    if (s < 2 * sx) return { x: -sx + s, z: -(sz + R), nx: 0, nz: 1, far: 1 };
    s -= 2 * sx;
    if (s < arc) { const t = s / R; return { x: sx + Math.sin(t) * R, z: -sz - Math.cos(t) * R, nx: -Math.sin(t), nz: Math.cos(t), far: 0 }; }
    s -= arc;
    if (s < 2 * sz) return { x: sx + R, z: -sz + s, nx: -1, nz: 0, far: 0 };
    s -= 2 * sz;
    if (s < arc) { const t = s / R; return { x: sx + Math.cos(t) * R, z: sz + Math.sin(t) * R, nx: -Math.cos(t), nz: -Math.sin(t), far: 0 }; }
    s -= arc;
    if (s < 2 * sx) return { x: sx - s, z: sz + R, nx: 0, nz: -1, far: 2 };
    s -= 2 * sx;
    if (s < arc) { const t = s / R; return { x: -sx - Math.sin(t) * R, z: sz + Math.cos(t) * R, nx: Math.sin(t), nz: -Math.cos(t), far: 0 }; }
    s -= arc;
    if (s < 2 * sz) return { x: -sx - R, z: sz - s, nx: 1, nz: 0, far: 0 };
    s -= 2 * sz;
    const t = s / R;
    return { x: -sx - Math.cos(t) * R, z: -sz - Math.sin(t) * R, nx: Math.cos(t), nz: Math.sin(t), far: 0 };
  };
  return { total, at, straight: 2 * sx };
}

export type Row = { d: number; y: number; upper: boolean };
export const ROWS: Row[] = [
  ...Array.from({ length: 16 }, (_, i) => ({ d: 1.5 + i * 0.82, y: 0.35 + i * 0.5, upper: false })),
  ...Array.from({ length: 14 }, (_, i) => ({ d: 16.2 + i * 0.8, y: 10.3 + i * 0.66, upper: true })),
];

const CLOTHES = ["#4b3f9e", "#6b5bd6", "#2f4bd0", "#2a7f9e", "#b8430f", "#c8102e", "#e8963a", "#3a8f5c", "#8a4fb8", "#d8d3ee", "#5a5480", "#e0567a", "#f0c25a", "#33306b"];

/** One spectator. aPart: 0 body, 1 head, 2 hair, 3 and 4 arms, 5 card. */
function person(lod: boolean) {
  const pos: number[] = [], nor: number[] = [], part: number[] = [], idx: number[] = [];
  const add = (g: THREE.BufferGeometry, p: number) => {
    const o = pos.length / 3;
    pos.push(...(g.attributes.position.array as Float32Array));
    nor.push(...(g.attributes.normal.array as Float32Array));
    for (let i = 0; i < g.attributes.position.count; i++) part.push(p);
    const ix = g.index ? [...g.index.array] : [...Array(g.attributes.position.count).keys()];
    idx.push(...ix.map((i) => i + o));
  };
  const body = new THREE.CylinderGeometry(0.17, 0.23, 0.62, lod ? 5 : 6, 1, lod);
  body.scale(1, 1, 0.72);
  body.translate(0, 0.42, 0);
  add(body, 0);
  const head = lod ? new THREE.CylinderGeometry(0.1, 0.09, 0.24, 5, 1, true) : new THREE.SphereGeometry(0.125, 7, 5);
  head.translate(0, 0.88, 0.01);
  add(head, 1);
  const hair = new THREE.SphereGeometry(lod ? 0.13 : 0.14, lod ? 5 : 7, 2, 0, Math.PI * 2, 0, Math.PI * 0.5);
  hair.translate(0, 0.9, -0.02);
  add(hair, 2);
  for (const s of [-1, 1]) {
    const arm = new THREE.CylinderGeometry(0.045, 0.055, 0.46, lod ? 3 : 4, 1, true);
    arm.translate(0, -0.23, 0);
    add(arm, s < 0 ? 3 : 4);
  }
  const card = new THREE.PlaneGeometry(0.62, 0.66);
  add(card, 5);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("aPart", new THREE.Float32BufferAttribute(part, 1));
  g.setIndex(idx);
  return g;
}

export class Crowd {
  readonly group = new THREE.Group();
  readonly count: number;
  /** A sample of heads, for the network in the ConnectIn touch. */
  readonly heads: THREE.Vector3[] = [];
  readonly uniforms = {
    ...U,
    uExcite: { value: 0.1 },
    uWave: { value: new THREE.Vector2(0, 0) },
    uTifoA: { value: null as THREE.Texture | null },
    uTifoB: { value: null as THREE.Texture | null },
    /** x: which of A or B (sweeps), y: cards raised, z: network glow */
    uTifo: { value: new THREE.Vector3(0, 0, 0) },
    uBase: { value: new THREE.Color("#ffffff") },
    /** strength of the lamps that wander over the stands */
    uSweep: { value: 0.6 },
    /** x: share of raised phones, y: rate of camera flashes */
    uPhones: { value: new THREE.Vector2(0.5, 0.5) },
  };

  constructor(density: number) {
    const pal = CLOTHES.map((c) => new THREE.Color(c));
    const mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      side: THREE.DoubleSide,
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        in float aPart; in vec4 aPos; in vec4 aRnd; in vec3 aCloth; in vec3 aTifo;
        uniform float uTime; uniform float uExcite; uniform vec2 uWave; uniform vec3 uTifo; uniform sampler2D uTifoA; uniform sampler2D uTifoB; uniform vec2 uPhones;
        out vec3 vLoc; out vec3 vCol; out vec3 vN; out vec3 vNv; out vec3 vW; out vec3 vView; flat out float vId; out float vGlow; out float vUp;
        mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
        void main(){
          vec3 p = position, n = normal; float r = aRnd.x;
          float ang = atan(aPos.z, aPos.x);
          float wv = 0.;
          if (uWave.y > .001) { float dA = abs(mod(ang - uWave.x + 3.14159, 6.28318) - 3.14159); wv = uWave.y * smoothstep(.55, .0, dA); }
          float keen = clamp(uExcite * 1.5 - r * .55, 0., 1.);
          float up = max(keen * (.62 + .38 * sin(uTime * (7. + 3. * r) + r * 40.)), wv);
          float hold = uTifo.y * step(.5, aTifo.z);
          float sweep = smoothstep(0., .12, uTifo.y * 1.25 - aTifo.x * .9 - r * .2) * step(.5, aTifo.z);
          float hop = abs(sin(uTime * (3.2 + 1.6 * r) + r * 40.)) * keen * .16 + wv * .2 + sin(uTime * 1.6 + r * 60.) * .008;
          vCol = aCloth; vGlow = 0.; vLoc = aPart > .5 && aPart < 1.5 ? position - vec3(0., .88, .01) : vec3(9.);
          if (aPart > .5 && aPart < 1.5) vCol = mix(vec3(.96, .76, .6), vec3(.5, .32, .24), aRnd.y);
          if (aPart > 1.5 && aPart < 2.5) vCol = mix(vec3(.12, .09, .13), aRnd.z > .82 ? vec3(.85, .62, .3) : vec3(.33, .2, .17), step(.45, aRnd.z));
          if (aPart > 2.5 && aPart < 4.5) {
            float s = aPart < 3.5 ? -1. : 1.;
            float a = mix(.25, 2.75 - .3 * r, max(up, sweep * .8));
            p.xy = rot(s * a) * p.xy; n.xy = rot(s * a) * n.xy;
            p += vec3(s * .19, .68, 0.);
            if (up > .5 && position.y < -.4) vCol = mix(vec3(.96, .76, .6), vec3(.5, .32, .24), aRnd.y);
          }
          if (aPart > 4.5) {
            // the back of the card stays dark; the front takes its pixel from the stunt
            vec2 tuv = vec2(aTifo.x, aTifo.y);
            float flip = smoothstep(0., .1, uTifo.x * 1.25 - aTifo.x - r * .12);
            vCol = mix(texture(uTifoA, tuv).rgb, texture(uTifoB, tuv).rgb, step(.5, flip));
            float turn = abs(cos(flip * 3.14159));
            p.x *= turn; p *= sweep; p += vec3(0., .8 + .28 * sweep, .24); n = vec3(0., .25, 1.);
            vGlow = .16;
            if (hold < .01) {
              // no stunt running: the same quad is a phone light, or for a blink a flash
              float slot = floor(uTime * 3. + aRnd.w * 17.);
              float fl = step(1. - .006 * uPhones.y, fract(sin(slot * 12.9 + r * 4371.3) * 43758.5)) * (1. - fract(uTime * 3. + aRnd.w * 17.));
              float ph = step(1. - .16 * uPhones.x, aRnd.w);
              p = position * (ph * .13 + fl * .55) + vec3(.2, 1.22 + .03 * sin(uTime * 1.3 + r * 50.), .22);
              vCol = mix(vec3(.86, .92, 1.), vec3(1., .86, .62), step(.6, r)); vGlow = .5;
            }
          }
          vUp = aPart > 4.5 ? 1. : p.y;
          p.xz *= 1. + .12 * r; p.y *= .94 + .16 * aRnd.w; p.y += hop * (1. - hold * .8);
          float c = cos(aPos.w), s = sin(aPos.w);
          p.xz = vec2(c * p.x + s * p.z, -s * p.x + c * p.z); n.xz = vec2(c * n.x + s * n.z, -s * n.x + c * n.z);
          vec4 w = vec4(p + aPos.xyz, 1.);
          vW = w.xyz; vN = n; vNv = mat3(viewMatrix) * n; vec4 v = viewMatrix * w; vView = -v.xyz;
          vId = floor(90. + mod(aRnd.x * 9973., 140.)) / 255. + (aPart > 4.5 ? .02 : 0.);
          if (aPart > 4.5) vId = .97;
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */ `
        precision highp float; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
        in vec3 vCol; in vec3 vLoc; in vec3 vN; in vec3 vNv; in vec3 vW; in vec3 vView; flat in float vId; in float vGlow; in float vUp; uniform vec3 uBase; uniform float uExcite; uniform float uSweep;
        ${LIGHT}
        void main(){
                    vec3 n = normalize(vN), nv = normalize(vNv), v = normalize(vView);
          vec3 toward = normalize(vec3(-vW.x * .06, .9, -vW.z * .09));
          float k = smoothstep(-.1, .75, dot(n, toward));
          // stands fall off into the dark towards the roof
          float h = clamp(1.15 - vW.y * .035, .3, 1.);
          // a face: two eyes, brows and an open mouth when the place is loud
          vec3 col = vCol;
          vec2 f = vec2(abs(vLoc.x), vLoc.y);
          if (vLoc.z > .05) {
            col = mix(col, vec3(.06, .04, .1), step(length((f - vec2(.043, .016)) * vec2(1., .8)), .017));
            col = mix(col, vec3(.35, .06, .1), step(length((f - vec2(0., -.05)) * vec2(.8, 1.)), .012 + .02 * uExcite));
          }
          // clothes go quiet under house light so the piste keeps the colour
          float g = dot(col, vec3(.3, .55, .15));
          col = mix(mix(vec3(g), uHouse * 1.4, .4), col, .34 + .16 * uExcite);
          vec3 c = col * uBase * mix(uShade * .5, vec3(1.08), k) * mix(.42, 1., smoothstep(.1, .85, vUp)) * mix(uHouse, vec3(1.), .2) * h * 1.45;
          float rim = smoothstep(.4, .85, 1. - abs(dot(nv, v))) * smoothstep(.0, .5, n.y + .15);
          c += uRimCol * rim * .5 * h;
          // lamps sweep the stands, and a touch runs through them as a ring of light
          float sw = 0.;
          for (int i = 0; i < 3; i++) { float a = uTime * (.35 + .12 * float(i)) + float(i) * 2.1; vec2 q = vec2(cos(a) * 17., sin(a * 1.3) * 14.); sw += exp(-dot(vW.xz - q, vW.xz - q) * .035); }
          c += col * uRimCol * sw * uSweep;
          c += waves(vec3(vW.x, 0., vW.z)) * (.12 + col * .8) * .8;
          c = mix(c, uFog, smoothstep(14., 52., length(vView)) * .45);
          c = mix(c, vCol, min(1., vGlow * 4.));
          o0 = vec4(c, vGlow * vGlow * 2.4);
          o1 = vec4(vId, nv.xy * .5 + .5, vId > .96 ? .25 : .8);
        }`,
    });

    let total = 0;
    for (const upper of [false, true]) {
      const pos: number[] = [], rnd: number[] = [], cloth: number[] = [], tf: number[] = [];
      ROWS.forEach((row, ri) => {
        if (row.upper !== upper) return;
        const per = perimeter(row.d);
        const pitch = per.straight / TIFO_W;
        const n = Math.floor(per.total / pitch);
        for (let i = 0; i < n; i++) {
          const s = (i + 0.5) * pitch;
          const q = per.at(s);
          const h = hash(ri * 977 + i);
          const onTifo = q.far > 0;
          // stairways, and a few empty seats
          if (!onTifo && (Math.floor(s / 1.24) % 9 === 0 || h > 0.965)) continue;
          if (!onTifo && hash(i * 3.7 + ri) > density) continue;
          const c = pal[Math.floor(hash(i * 1.7 + ri * 31) * pal.length)];
          pos.push(q.x, row.y, q.z, Math.atan2(q.nx, q.nz));
          rnd.push(h, Math.pow(hash(i + ri * 7.7), 2.2), hash(i * 2.3 + ri * 5.1), hash(i * 5.9 + ri));
          cloth.push(c.r, c.g, c.b);
          const col = q.far === 1 ? (q.x + per.straight / 2) / per.straight : 1 - (q.x + per.straight / 2) / per.straight;
          tf.push(onTifo ? col : 0, (ri + 0.5) / TIFO_H, onTifo ? 1 : 0);
          if (q.far === 1 && !upper && ri > 1 && h < 0.13) this.heads.push(new THREE.Vector3(q.x, row.y + 1.05, q.z));
        }
      });
      const g = person(upper);
      g.setAttribute("aPos", new THREE.InstancedBufferAttribute(new Float32Array(pos), 4));
      g.setAttribute("aRnd", new THREE.InstancedBufferAttribute(new Float32Array(rnd), 4));
      g.setAttribute("aCloth", new THREE.InstancedBufferAttribute(new Float32Array(cloth), 3));
      g.setAttribute("aTifo", new THREE.InstancedBufferAttribute(new Float32Array(tf), 3));
      g.instanceCount = pos.length / 4;
      total += g.instanceCount;
      const mesh = new THREE.Mesh(g, mat);
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
    this.count = total;
  }

  dispose() {
    this.group.children.forEach((m) => {
      (m as THREE.Mesh).geometry.dispose();
      ((m as THREE.Mesh).material as THREE.Material).dispose();
    });
  }
}
