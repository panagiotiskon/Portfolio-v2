// One look for the whole arena: flat colour, two dithered light bands, a coloured rim, and an ink line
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
};

export const DITHER = /* glsl */ `
float bayer2(vec2 a){ a = floor(a); return fract(a.x * .5 + a.y * a.y * .75); }
float bayer4(vec2 a){ return bayer2(.5 * a) * .25 + bayer2(a); }
`;

export const LIGHT = /* glsl */ `
uniform float uTime; uniform float uCell; uniform vec3 uKey; uniform vec3 uShade;
uniform vec3 uRimCol; uniform vec3 uRimDir; uniform vec4 uSpot; uniform vec3 uHouse; uniform vec3 uFog;
uniform sampler2D uShMap; uniform mat4 uShMat;
${DITHER}
float shTap(vec3 q){ return step(q.z, texture(uShMap, q.xy).r); }
/** 1 in the light, 0 in the shadow of someone. */
float castLight(vec3 w, vec3 n){
  vec4 h = uShMat * vec4(w + n * .022, 1.);
  vec3 q = h.xyz * .5 + .5;
  if (q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1. || q.z > 1.) return 1.;
  q.z -= .0012;
  vec2 e = vec2(.0005, .0011);
  return (shTap(q) * 2. + shTap(q + vec3(e.x, 0., 0.)) + shTap(q - vec3(e.x, 0., 0.)) + shTap(q + vec3(0., e.y, 0.)) + shTap(q - vec3(0., e.y, 0.))) / 6.;
}
float pool(vec3 w){ return uSpot.w * (1. - smoothstep(uSpot.z * .55, uSpot.z, length((w.xz - uSpot.xy) * vec2(.72, 1.)))); }
vec3 shadeToon(vec3 base, vec3 n, vec3 nv, vec3 view, vec3 w, float metal, float jelly, float d){
  float k = dot(n, uKey);
  float sun = castLight(w, n);
  float lit = smoothstep(-.03, .03, min(k, mix(-.5, 1., sun)) - .1 + d * .26);
  // a third, darker step where the form turns fully away
  float deep = smoothstep(-.03, .03, -k - .52 + d * .2);
  float p = clamp(pool(w) + d * .16, 0., 1.);
  vec3 c = mix(base * uShade, base, lit);
  c = mix(c, base * uShade * uShade * 1.15, deep * .8);
  c += base * .16 * smoothstep(-.02, .02, k - .78 + d * .2) * sun;
  float spec = sun * smoothstep(.0, .05, dot(reflect(-uKey, n), normalize(cameraPosition - w)) - .72 + d * .3);
  c += metal * spec * vec3(.28, .3, .36);
  c = mix(c * uHouse, c, p);
  float edge = 1. - abs(dot(nv, view));
  // sweets: light travels through and comes out on the far side, with one hard window highlight
  if (jelly > .01) {
    float thru = smoothstep(-.25, .95, -k) * .75 + smoothstep(.45, 1., edge) * .4;
    c = mix(c, base * 1.12 + vec3(.13, .07, .06), clamp(thru + .22 + d * .1, 0., .9) * jelly);
    float win = dot(reflect(-uKey, n), normalize(cameraPosition - w));
    c = mix(c, vec3(1., .97, .95), jelly * (smoothstep(.93, .94, win) * .95 + smoothstep(.79, .8, win) * .16));
  }
  float rim = smoothstep(0., .06, edge - .5 + d * .16) * smoothstep(-.05, .4, dot(n, uRimDir));
  c = mix(c, uRimCol * 1.08, rim * .95 * (.35 + .65 * p));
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
  /** Share of pixels punched out on the dither grid. */
  holes?: number;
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
uniform vec3 uColor; uniform float uId; uniform float uLine; uniform float uMetal; uniform float uJelly; uniform float uGlow; uniform float uHoles;
#ifdef MAP
uniform sampler2D uMap;
#endif
${LIGHT}
void main(){
  float b = bayer4(gl_FragCoord.xy / uCell);
  if (b < uHoles) discard;
  float d = b - .47;
  float s = gl_FrontFacing ? 1. : -1.;
  #ifdef MIRROR
  s = -s;
  #endif
  vec3 n = normalize(vNw) * s, nv = normalize(vNv) * s;
  vec3 base = uColor * vCol;
  float glow = uGlow;
  #ifdef MAP
  vec4 t = texture(uMap, vUv2);
  if (t.a < .4) discard;
  base *= t.rgb;
  #endif
  vec3 c;
  #ifdef GROUND
  float p = clamp(pool(vW) + d * .5, 0., 1.);
  p *= mix(.34, 1., castLight(vW, vec3(0., 1., 0.)));
  c = mix(base * uHouse, base, p);
  #else
  c = shadeToon(base, n, nv, normalize(vView), vW, uMetal, uJelly, d);
  #endif
  c = mix(c, base, uGlow);
  #ifdef MIRROR
  c = mix(c, uFog, .5);
  glow *= .4;
  #endif
  o0 = vec4(c, glow);
  o1 = vec4(uId, nv.xy * .5 + .5, uLine);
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
      uHoles: { value: o.holes ?? 0 },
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

/** Additive light: beams, trails, arcs. Leaves the id target untouched. */
export function light(frag: string, uniforms: Record<string, THREE.IUniform>, vert?: string) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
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
