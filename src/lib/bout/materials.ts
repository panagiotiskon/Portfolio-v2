// One look for the whole arena: soft painted light, saturated shadows, a coloured rim, and an ink line
// drawn later in post.ts. Every opaque material writes two targets:
//   0: colour, with glow in alpha      1: object id, view normal, line weight
import * as THREE from "three";

// Colours are authored and blended in display space, like ink on paper. No conversion anywhere.
THREE.ColorManagement.enabled = false;

const v3 = (hex: string) => new THREE.Color(hex);

/** Uniforms every material shares. The engine writes them once per frame. */
export const U = {
  uTime: { value: 0 },
  uCell: { value: 2 },
  uKey: { value: new THREE.Vector3(0.45, 0.8, 0.5).normalize() },
  uShade: { value: v3("#6f68b8") },
  uRimCol: { value: v3("#3cff7a") },
  uRimDir: { value: new THREE.Vector3(-0.4, 0.35, -0.85).normalize() },
  /** x, z, radius of the lit pool over the piste, and its strength. */
  uSpot: { value: new THREE.Vector4(0, 0, 11, 1) },
  uHouse: { value: v3("#4a4590") },
  uFog: { value: v3("#120f2b") },
  /** Depth of the people on the piste as the key light sees them. */
  uShMap: { value: null as THREE.Texture | null },
  uShMat: { value: new THREE.Matrix4() },
  uCam: { value: new THREE.Vector3() },
  uRing: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] },
  uRingCol: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color()] },
};

export const DITHER = /* glsl */ `
float bayer2(vec2 a){ a = floor(a); return fract(a.x * .5 + a.y * a.y * .75); }
float bayer4(vec2 a){ return bayer2(.5 * a) * .25 + bayer2(a); }
`;

export const LIGHT = /* glsl */ `
uniform float uTime; uniform float uCell; uniform vec3 uKey; uniform vec3 uShade;
uniform vec3 uRimCol; uniform vec3 uRimDir; uniform vec4 uSpot; uniform vec3 uHouse; uniform vec3 uFog;
uniform sampler2D uShMap; uniform mat4 uShMat; uniform vec4 uRing[3]; uniform vec3 uRingCol[3];
${DITHER}
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
/** 1 in the light, 0 in the shadow of someone. The edge widens with a turned disc of taps. */
float castLight(vec3 w, vec3 n){
  vec4 h = uShMat * vec4(w + n * .02, 1.);
  vec3 q = h.xyz * .5 + .5;
  if (q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1. || q.z > 1.) return 1.;
  q.z -= .0011;
  float s = 0., a0 = ign(gl_FragCoord.xy) * 6.283;
  for (int i = 0; i < 9; i++) {
    float r = sqrt((float(i) + .5) / 9.), a = float(i) * 2.39996 + a0;
    s += step(q.z, texture(uShMap, q.xy + vec2(cos(a), sin(a) * 2.) * r * .0017).r);
  }
  return s / 9.;
}
float pool(vec3 w){ return uSpot.w * (1. - smoothstep(uSpot.z * .42, uSpot.z, length((w.xz - uSpot.xy) * vec2(.72, 1.)))); }
/** Rings of light that run out across the floor from a touch. uRing: x, z, age in seconds, strength. */
vec3 waves(vec3 w){
  vec3 s = vec3(0.);
  for (int i = 0; i < 3; i++) {
    float t = uRing[i].z;
    if (uRing[i].w <= 0.) continue;
    float r = length(w.xz - uRing[i].xy), R = t * 11.;
    float ring = smoothstep(1.5 + t * 1.6, 0., R - r) * step(r, R) + smoothstep(.16, 0., abs(r - R + .1));
    s += uRingCol[i] * ring * uRing[i].w * exp(-t * 1.7);
  }
  return s;
}
/** What polished things see: a dark hall, a bright row of lamps, the colour of the moment at the horizon. */
vec3 hall(vec3 r){
  float up = r.y;
  vec3 c = mix(uFog * .8, uHouse * .9, smoothstep(-.4, .7, up));
  c += uRimCol * .5 * smoothstep(.3, 0., abs(up - .06));
  float row = smoothstep(.09, .0, abs(up - .72)) * smoothstep(-.25, .25, sin(r.x * 9. + r.z * 4.));
  return c + vec3(1.5, 1.45, 1.35) * row;
}
vec3 shade(vec3 base, vec3 n, vec3 nv, vec3 view, vec3 w, float metal, float jelly, float skin){
  float k = dot(n, uKey);
  float sun = castLight(w, n);
  float lit = smoothstep(-.12, .4, k) * sun;
  float p = clamp(pool(w), 0., 1.);
  vec3 eye = normalize(cameraPosition - w);
  // sky light from the rig above, colour thrown back up by the lit floor
  vec3 fill = base * mix(uShade * .5 + uRimCol * .05, uShade * .92, n.y * .5 + .5);
  vec3 c = mix(fill, base * vec3(1.09, 1.03, .96), lit);
  // the band where light turns into shadow is the most saturated part of the form
  float turn = lit * (1. - lit) * 4.;
  vec3 warm = base * base * vec3(1.25, .62, .6);
  c = mix(c, warm + base * .3, turn * .2 * (1. - skin));
  // skin: blood shows where the light runs out, and nowhere goes to black
  c += skin * base * (vec3(.3, .05, .02) * turn + vec3(.26, .19, .18) * (1. - lit) + .08);
  c = mix(c * (uHouse * .85 + .1), c, p);
  float edge = 1. - clamp(abs(dot(nv, view)), 0., 1.);
  // cloth: a little fuzz of light at the edge
  c += base * uShade * .34 * edge * edge * edge * (1. - metal);
  vec3 r = reflect(-eye, n);
  float gl = max(dot(reflect(-uKey, n), eye), 0.);
  if (metal > .01) c = mix(c, base * hall(r) * 1.1 + base * pow(gl, 40.) * 1.6 * sun, min(.85, metal * .55) * mix(.4, 1., edge)) + metal * pow(gl, 26.) * .55 * sun * p;
  c += skin * pow(gl, 18.) * .13 * sun * p;
  // sweets: light goes in, scatters, comes out saturated at the thin places
  if (jelly > .01) {
    float thru = smoothstep(.75, -.7, k) * .5 + edge * .55;
    vec3 inner = mix(base * vec3(1.06, .9, .92), base * 1.28 + vec3(.12, .1, .05), clamp(thru, 0., 1.));
    c = mix(c, inner * mix(.62, 1., p), .72 * jelly);
    float win = max(dot(reflect(-uKey, n), eye), 0.);
    c += jelly * (vec3(1., .96, .93) * smoothstep(.95, .985, win) * .95 + vec3(1., .8, .8) * pow(win, 7.) * .24) * sun;
    c += jelly * hall(r) * edge * edge * .38;
  }
  // two rims: the colour of the moment from behind, a cool one from the other side
  float fr = smoothstep(.42, .8, edge);
  c += uRimCol * fr * smoothstep(-.05, .55, dot(n, uRimDir)) * 1.15 * (.4 + .6 * p);
  c += vec3(.42, .5, 1.) * fr * smoothstep(.1, .8, dot(n, vec3(-uRimDir.x, .25, uRimDir.z))) * .4 * (.4 + .6 * p);
  return c;
}
`;

export type ToonOpts = {
  color?: string;
  id: number;
  map?: THREE.Texture | null;
  vertexColors?: boolean;
  /** 0 to 1: how strongly the ink line draws on this surface. */
  line?: number;
  metal?: number;
  /** 0 to 1: gummy sweet. */
  jelly?: number;
  /** Light of its own, ignoring the rig. */
  glow?: number;
  /** Ground: lit by the pool, not by its normal. */
  ground?: boolean;
  /** Ground: 0 to 1, how much of the rig it mirrors. */
  gloss?: number;
  /** 0 to 1: light scatters under the surface. */
  skin?: number;
  side?: THREE.Side;
  polygonOffset?: number;
};

const toonVert = /* glsl */ `
out vec3 vNw; out vec3 vNv; out vec3 vW; out vec3 vView; out vec3 vCol; out vec2 vUv2;
#ifdef VCOL
in vec3 color;
#endif
#ifdef MIRROR
uniform float uFloor;
#endif
void main(){
  vec4 p = vec4(position, 1.);
  vec3 n = normal;
  #ifdef USE_INSTANCING
  p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
  #endif
  vec4 w = modelMatrix * p;
  vNw = normalize(mat3(modelMatrix) * n);
  #ifdef MIRROR
  w.y = 2. * uFloor - w.y; vNw.y = -vNw.y;
  #endif
  vNv = normalize(mat3(viewMatrix) * vNw);
  vW = w.xyz; vUv2 = uv;
  vCol = vec3(1.);
  #ifdef VCOL
  vCol *= color;
  #endif
  #ifdef USE_INSTANCING_COLOR
  vCol *= instanceColor;
  #endif
  vec4 v = viewMatrix * w; vView = -normalize(v.xyz);
  gl_Position = projectionMatrix * v;
}`;

const toonFrag = /* glsl */ `
precision highp float;
layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;
in vec3 vNw; in vec3 vNv; in vec3 vW; in vec3 vView; in vec3 vCol; in vec2 vUv2;
uniform vec3 uColor; uniform float uId; uniform float uLine; uniform float uMetal; uniform float uJelly; uniform float uGlow; uniform float uSkin; uniform float uGloss;
#ifdef MAP
uniform sampler2D uMap;
#endif
${LIGHT}
void main(){
  float s = gl_FrontFacing ? 1. : -1.;
  #ifdef MIRROR
  s = -s;
  #endif
  vec3 n = normalize(vNw) * s, nv = normalize(vNv) * s;
  vec3 base = uColor * vCol;
  #ifdef MAP
  vec4 t = texture(uMap, vUv2);
  if (t.a < .4) discard;
  base *= t.rgb;
  #endif
  vec3 c;
  #ifdef GROUND
  float p = clamp(pool(vW), 0., 1.) * mix(.3, 1., castLight(vW, vec3(0., 1., 0.)));
  c = base * mix(uHouse * .8, vec3(1.05), p);
  // the rig in the polish: a long soft streak under every lamp
  vec3 r = reflect(normalize(vW - cameraPosition), vec3(0., 1., 0.));
  vec3 hit = vW + r * ((10.5 - vW.y) / max(r.y, .02));
  vec2 g = vec2((fract(hit.x / 2.8 + .5) - .5) * 2.8, abs(hit.z) - 4.2);
  float lamps = exp(-dot(g * vec2(1.5, .5), g * vec2(1.5, .5)) * .8) * step(abs(hit.x), 9.8);
  float fres = .12 + .88 * pow(1. - max(r.y, 0.), 3.);
  c += uGloss * fres * (lamps * vec3(.9, .88, .95) + uRimCol * .12);
  c += waves(vW) * (.35 + base);
  #else
  c = shade(base, n, nv, normalize(vView), vW, uMetal, uJelly, uSkin);
  #endif
  c = mix(c, base * (1. + .35 * uGlow), uGlow);
  #ifdef MIRROR
  // the reflection drowns in the black of the floor
  float under = -vW.y;
  o0 = vec4(c * .42 * exp(-max(under, 0.) * .95), uGlow * .15);
  o1 = vec4(0.);
  #else
  o0 = vec4(c, uGlow);
  o1 = vec4(uId, nv.xy * .5 + .5, uLine);
  #endif
}`;

export function toon(o: ToonOpts, extra: { mirror?: boolean } = {}) {
  const defines: Record<string, string> = {};
  if (o.map) defines.MAP = "";
  if (o.vertexColors) defines.VCOL = "";
  if (o.ground) defines.GROUND = "";
  if (extra.mirror) defines.MIRROR = "";
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: toonVert,
    fragmentShader: toonFrag,
    defines,
    side: extra.mirror ? THREE.DoubleSide : (o.side ?? THREE.FrontSide),
    polygonOffset: !!o.polygonOffset,
    polygonOffsetFactor: o.polygonOffset ?? 0,
    polygonOffsetUnits: o.polygonOffset ?? 0,
    uniforms: {
      ...U,
      uColor: { value: v3(o.color ?? "#ffffff") },
      uId: { value: o.id / 255 },
      uLine: { value: extra.mirror ? 0.25 : (o.line ?? 1) },
      uMetal: { value: o.metal ?? 0 },
      uJelly: { value: o.jelly ?? 0 },
      uGlow: { value: o.glow ?? 0 },
      uSkin: { value: o.skin ?? 0 },
      uGloss: { value: o.gloss ?? 0 },
      uMap: { value: o.map ?? null },
      uFloor: { value: 0 },
    },
  });
}

/** Depth only, from the key light. */
export const depthMaterial = () =>
  new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader: `void main(){ vec4 p = vec4(position, 1.);
      #ifdef USE_INSTANCING
      p = instanceMatrix * p;
      #endif
      gl_Position = projectionMatrix * modelViewMatrix * p; }`,
    fragmentShader: "void main(){ gl_FragColor = vec4(1.); }",
  });

/** Additive light: beams, trails, arcs. Leaves the id target untouched. `solid` light stays in focus. */
export function light(frag: string, uniforms: Record<string, THREE.IUniform>, vert?: string, solid = false) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    transparent: true,
    depthWrite: solid,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendAlpha: 0.3,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneFactor,
    uniforms: { ...U, ...uniforms },
    vertexShader:
      vert ??
      /* glsl */ `
      out vec2 vUv2; out vec3 vN; out vec3 vV; out vec3 vCol;
      #ifdef USE_INSTANCING_COLOR
      #endif
      void main(){
        vec4 p = vec4(position, 1.); vec3 n = normal; vCol = vec3(1.);
        #ifdef USE_INSTANCING
        p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
        #endif
        #ifdef USE_INSTANCING_COLOR
        vCol = instanceColor;
        #endif
        vec4 v = modelViewMatrix * p; vUv2 = uv;
        vN = normalize(normalMatrix * n); vV = -normalize(v.xyz);
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: /* glsl */ `
      precision highp float; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
      in vec2 vUv2; in vec3 vN; in vec3 vV; in vec3 vCol;
      uniform float uTime; uniform float uCell; ${DITHER}
      ${frag}`,
  });
}
