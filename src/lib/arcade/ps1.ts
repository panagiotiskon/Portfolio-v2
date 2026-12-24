// The look of the machine: a late 32-bit console with a texture filter. Light is per vertex, edges
// are smoothed at low resolution, and the picture leaves in 15-bit colour with an ordered dither.
import * as THREE from "three";

THREE.ColorManagement.enabled = false; // hex values are display values

/** Uniforms every material reads. The game writes them once a frame. */
export const U = {
  uRes: { value: new THREE.Vector2(320, 240) },
  uTime: { value: 0 },
  uFog: { value: new THREE.Color("#2a1650") },
  uFogR: { value: new THREE.Vector2(11, 32) },
  uAmb: { value: new THREE.Color("#7d6bb0") },
  uKey: { value: new THREE.Color("#a89a78") },
  uKeyDir: { value: new THREE.Vector3(-0.35, 0.8, 0.55).normalize() },
  uRim: { value: new THREE.Color("#30508c") },
  /** Point light of the last clash: xyz, strength. */
  uFlash: { value: new THREE.Vector4(0, 1, 0, 0) },
  uFlashCol: { value: new THREE.Color("#ffffff") },
  /** House lights: how much light is left outside the spot. Over 1 for a moment when a touch lands. */
  uHouse: { value: 1 },
  /** The spotlight on the floor: x, z, radius. Things that glow (lit: 0) ignore both. */
  uSpot: { value: new THREE.Vector3(0, 0, 3) },
};

/** Shared by every vertex shader: vertex light, fog, projection. */
export const VERT_LIB = /* glsl */ `
uniform vec3 uAmb, uKey, uRim, uKeyDir, uFlashCol, uSpot; uniform vec4 uFlash; uniform vec2 uFogR; uniform float uTime, uHouse;
varying vec3 vL; varying float vFog; varying vec2 vUv;
vec3 light(vec3 w, vec3 n) {
  vec3 l = uAmb + uKey * max(dot(n, uKeyDir), 0.) + uRim * max(dot(n, vec3(.5, -.1, -.86)), 0.);
  l *= mix(.62, 1.12, smoothstep(9.5, 3., length(w.xz * vec2(.62, 1.))));
  l *= mix(1., uHouse, smoothstep(uSpot.z, uSpot.z + 1.5, length(w.xz - uSpot.xy)));
  vec3 d = uFlash.xyz - w;
  return l + uFlashCol * uFlash.w * (max(dot(n, normalize(d)), 0.) + .15) / (1. + dot(d, d) * .55);
}
void emit(vec4 w, vec2 uv0) {
  vec4 c = projectionMatrix * viewMatrix * w;
  vFog = smoothstep(uFogR.x, uFogR.y, c.w);
  vUv = uv0;
  gl_Position = c;
}`;

const VERT = /* glsl */ `
${VERT_LIB}
uniform vec3 uColor; uniform float uLit; uniform vec4 uUv;
void main() {
  vec4 p = vec4(position, 1.);
  vec3 n = normal, c = uColor * color;
  vec4 w = modelMatrix * p;
  vL = c * mix(vec3(1.), light(w.xyz, normalize(mat3(modelMatrix) * n)), uLit);
  emit(w, uv * uUv.zw + uUv.xy);
}`;

export const FRAG = /* glsl */ `
uniform vec3 uFog; uniform float uHi, uFogK;
#ifdef MAP
uniform sampler2D uMap;
#endif
varying vec3 vL; varying float vFog; varying vec2 vUv;
void main() {
  vec4 c = vec4(vL, 1.);
#ifdef MAP
  vec4 t = texture2D(uMap, vUv);
  if (t.a < .5) discard;
  c.rgb *= t.rgb;
#endif
  c.rgb = mix(c.rgb, uFog, vFog * uFogK);
  c.rgb += uHi * vec3(.24, .3, .16);
  gl_FragColor = c;
}`;

type MatOpts = {
  map?: THREE.Texture;
  color?: THREE.ColorRepresentation;
  /** 1 = vertex light, 0 = glows. */
  lit?: number;
  add?: boolean;
  fog?: number;
  side?: THREE.Side;
};
export type Mat = THREE.ShaderMaterial;

export function mat(o: MatOpts = {}): Mat {
  return new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    vertexColors: true,
    defines: o.map ? { MAP: 1 } : {},
    side: o.side ?? THREE.FrontSide,
    blending: o.add ? THREE.AdditiveBlending : THREE.NoBlending,
    transparent: !!o.add,
    depthWrite: !o.add,
    uniforms: {
      ...U,
      uColor: { value: new THREE.Color(o.color ?? "#ffffff") },
      uLit: { value: o.lit ?? 1 },
      uFogK: { value: o.add ? 0 : (o.fog ?? 1) },
      uHi: { value: 0 },
      uUv: { value: new THREE.Vector4(0, 0, 1, 1) },
      ...(o.map ? { uMap: { value: o.map } } : {}),
    },
  });
}

/** The video chip: low-res picture in, big square pixels out. The edges are smoothed (4 samples), the pixels are not. */
export class Screen {
  readonly rt = new THREE.WebGLRenderTarget(320, 240, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, samples: 4 });
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  readonly u = {
    uMap: { value: this.rt.texture },
    uRes: U.uRes,
    /** Console generation: 0 = 8-bit, 1 = 16-bit, 2 = 32-bit. */
    uGen: { value: 2 },
    uWhite: { value: 0 },
    /** 1: the four inks of the 2D original, at full resolution. */
    uInk: { value: 0 },
    uLine: { value: 0.1 },
    /** Tape running backwards, 0 to 1. */
    uRew: { value: 0 },
    uTime: U.uTime,
  };
  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const m = new THREE.ShaderMaterial({
      uniforms: this.u,
      depthTest: false,
      depthWrite: false,
      vertexShader: "varying vec2 v; void main(){ v = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }",
      fragmentShader: /* glsl */ `
uniform sampler2D uMap; uniform vec2 uRes; uniform float uGen, uWhite, uInk, uLine, uRew, uTime; varying vec2 v;
float bayer(vec2 p) {
  p = mod(floor(p), 4.);
  vec2 a = mod(p, 2.), b = floor(p * .5);
  return (4. * (2. * a.x + 3. * a.y - 4. * a.x * a.y) + (2. * b.x + 3. * b.y - 4. * b.x * b.y) + .5) / 16.;
}
void main() {
  float m = uGen < .5 ? 4. : uGen < 1.5 ? 2. : 1.;
  vec2 f = v * uRes;
  // a worn cassette: two torn bands climb the picture
  float ln = floor(f.y), tear = uRew * step(.8, fract(v.y * 1.6 - uTime * 1.3));
  f.x = clamp(f.x + tear * (9. * sin(ln * .7 + uTime * 37.)) + uRew * 1.5 * sin(ln * .11 + uTime * 23.), 0., uRes.x - 1.);
  vec2 p = floor(f / m);
  vec3 c = texture2D(uMap, (p * m + .5) / uRes).rgb;
  c = mix(c, vec3(.92), tear * step(.86, fract(sin(floor(f.x / 7.) * 12.99 + ln * 78.23 + floor(uTime * 30.)) * 4375.85)));
  float d = bayer(p) - .5;
  if (uGen < .5 || uInk > .5) {
    // the four inks of the 2D original
    float y = dot(c, vec3(.35, .5, .15)) + d * .2;
    c = y < .22 ? vec3(.043, .039, .09) : y < .4 ? vec3(.23, .2, .345) : y < .62 ? vec3(.235, 1., .478) : vec3(.95, .94, .9);
  } else {
    float n = uGen < 1.5 ? 5. : 31.;
    c = floor(clamp(c + d / n, 0., 1.) * n + .5) / n;
  }
  c = mix(c, vec3(1.), step(bayer(p) , uWhite));
  c *= 1. - uLine * step(.72, fract(f.y));
  gl_FragColor = vec4(c, 1.);
}`,
    });
    const tri = new THREE.Mesh(g, m);
    tri.frustumCulled = false;
    this.scene.add(tri);
  }
  size(w: number, h: number) {
    this.rt.setSize(w, h);
    U.uRes.value.set(w, h);
  }
  /** `front`: there is lettering up, which goes over the hall. */
  draw(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.Camera, front: boolean) {
    r.setRenderTarget(this.rt);
    r.clear();
    cam.layers.set(0);
    r.render(scene, cam);
    if (front) {
      r.clearDepth();
      cam.layers.set(1);
      scene.matrixWorldAutoUpdate = false; // nothing has moved since the hall
      r.render(scene, cam);
      scene.matrixWorldAutoUpdate = true;
      cam.layers.set(0);
    }
    r.setRenderTarget(null);
    r.render(this.scene, this.cam);
  }
}
