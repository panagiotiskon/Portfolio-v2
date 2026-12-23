// Turns the two scene targets into the final frame: contact shade, ink lines, depth of field, bloom and
// lens streaks, the grade, the 8-bit mode, impact frames, grain.
import * as THREE from "three";
import { DITHER } from "./materials";

const quadVert = /* glsl */ `out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

const pass = (frag: string, uniforms: Record<string, THREE.IUniform>) =>
  new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    depthTest: false,
    depthWrite: false,
    vertexShader: quadVert,
    fragmentShader: `precision highp float; in vec2 vUv; out vec4 o;\n${frag}`,
    uniforms,
  });

export class Post {
  readonly gbuf: THREE.WebGLRenderTarget;
  private a: THREE.WebGLRenderTarget;
  private b: THREE.WebGLRenderTarget;
  private ldr: THREE.WebGLRenderTarget;
  /** The picture out of focus, at a quarter size. */
  private soft: THREE.WebGLRenderTarget;
  private softB: THREE.WebGLRenderTarget;
  /** Contact shade, half size. */
  private ao: THREE.WebGLRenderTarget;
  private streak: THREE.WebGLRenderTarget;
  private streakB: THREE.WebGLRenderTarget;
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private scene = new THREE.Scene();
  private cam = new THREE.Camera();
  private bright: THREE.ShaderMaterial;
  private blur: THREE.ShaderMaterial;
  private far: THREE.ShaderMaterial;
  private disc: THREE.ShaderMaterial;
  private comp: THREE.ShaderMaterial;
  private lens: THREE.ShaderMaterial;
  private occl: THREE.ShaderMaterial;

  constructor(hdr: boolean) {
    const depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
    this.gbuf = new THREE.WebGLRenderTarget(1, 1, {
      count: 2,
      depthTexture,
      type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
    });
    this.gbuf.textures[1].type = THREE.UnsignedByteType;
    const small = { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    const wide = { ...small, type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType };
    this.a = new THREE.WebGLRenderTarget(1, 1, wide);
    this.b = new THREE.WebGLRenderTarget(1, 1, wide);
    this.streak = new THREE.WebGLRenderTarget(1, 1, wide);
    this.streakB = new THREE.WebGLRenderTarget(1, 1, wide);
    this.soft = new THREE.WebGLRenderTarget(1, 1, wide);
    this.softB = new THREE.WebGLRenderTarget(1, 1, wide);
    this.ldr = new THREE.WebGLRenderTarget(1, 1, small);
    this.ao = new THREE.WebGLRenderTarget(1, 1, small);

    this.bright = pass(
      `uniform sampler2D uC; uniform vec2 uPx;
       void main(){ vec3 s = vec3(0.);
         for (int x = -1; x <= 1; x += 2) for (int y = -1; y <= 1; y += 2) {
           vec4 t = texture(uC, vUv + vec2(x, y) * uPx); s += min(t.rgb * t.a + max(t.rgb - 1.05, 0.) * .5, 3.); }
         o = vec4(s * .25, 1.); }`,
      { uC: { value: this.gbuf.textures[0] }, uPx: { value: new THREE.Vector2() } },
    );
    // colour for the blur, leaving out whatever is in focus so it does not bleed into the background
    this.far = pass(
      `uniform sampler2D uC; uniform sampler2D uZ; uniform vec2 uPx; uniform vec2 uNF; uniform vec2 uFocusZ;
       float lin(float d){ float z = d * 2. - 1.; return 2. * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x)); }
       void main(){ vec4 s = vec4(0.);
         for (int x = -1; x <= 1; x += 2) for (int y = -1; y <= 1; y += 2) {
           vec2 q = vUv + vec2(x, y) * uPx; vec4 t = texture(uC, q);
           float w = .0005 + smoothstep(uFocusZ.x, uFocusZ.y, lin(texture(uZ, q).r)); s += vec4(min(t.rgb, 1.) * (1. + t.a * .8), 1.) * w; }
         o = vec4(s.rgb / s.a, s.a * .25); }`,
      { uC: { value: this.gbuf.textures[0] }, uZ: { value: depthTexture }, uPx: { value: new THREE.Vector2() }, uNF: { value: new THREE.Vector2() }, uFocusZ: { value: new THREE.Vector2(20, 40) } },
    );
    this.occl = pass(
      `uniform sampler2D uZ; uniform sampler2D uI; uniform vec2 uNF; uniform vec2 uProj;
       float lin(float d){ float z = d * 2. - 1.; return 2. * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x)); }
       vec3 at(vec2 u){ float z = lin(texture(uZ, u).r); return vec3((u * 2. - 1.) * uProj * z, -z); }
       void main(){
         vec3 p = at(vUv); float z = -p.z;
         if (z > 45.) { o = vec4(1.); return; }
         vec3 n; n.xy = texture(uI, vUv).gb * 2. - 1.; n.z = sqrt(max(0., 1. - dot(n.xy, n.xy)));
         float a0 = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.283;
         float s = 0.;
         for (int i = 0; i < 12; i++) {
           float k = (float(i) + .5) / 12., a = a0 + float(i) * 2.39996, R = .34 * k;
           vec3 q = at(vUv + vec2(cos(a), sin(a)) * R / (uProj * z * 2.));
           vec3 d = q - p; float l = length(d);
           s += max(0., dot(n, d) / (l + .001) - .12) * smoothstep(.55, .1, l);
         }
         o = vec4(clamp(1. - s / 12. * 1.9, 0., 1.)); }`,
      { uZ: { value: depthTexture }, uI: { value: this.gbuf.textures[1] }, uNF: { value: new THREE.Vector2() }, uProj: { value: new THREE.Vector2() } },
    );
    this.disc = pass(
      `uniform sampler2D uC; uniform vec2 uD; void main(){
         vec4 s = vec4(0.); float r = .5;
         for (int i = 0; i < 52; i++) { float a = float(i) * 2.39996; r += 1. / r * .5 * .577; vec4 t = texture(uC, vUv + vec2(cos(a) * .82, sin(a) * 1.18) * (r - .5) * uD);
           float w = t.a * (.35 + 2.2 * pow(max(t.r, max(t.g, t.b)), 4.)); s += vec4(t.rgb, 1.) * (w + .001); }
         o = vec4(s.rgb / s.a, 1.); }`,
      { uC: { value: null }, uD: { value: new THREE.Vector2() } },
    );
    this.blur = pass(
      `uniform sampler2D uC; uniform vec2 uD;
       void main(){ vec3 s = texture(uC, vUv).rgb * .2;
         for (int i = 1; i <= 5; i++) { float f = float(i), w = .16 * exp(-f * f * .09);
           s += (texture(uC, vUv + uD * f).rgb + texture(uC, vUv - uD * f).rgb) * w; }
         o = vec4(s, 1.); }`,
      { uC: { value: null }, uD: { value: new THREE.Vector2() } },
    );
    this.comp = pass(
      /* glsl */ `
      uniform sampler2D uC; uniform sampler2D uI; uniform sampler2D uZ; uniform sampler2D uB; uniform sampler2D uS; uniform sampler2D uAo; uniform sampler2D uSt; uniform vec2 uFocusZ; uniform float uDof;
      uniform vec2 uRes; uniform vec2 uNF; uniform float uLineW; uniform float uPix; uniform float uRetro;
      uniform float uBloom; uniform float uImpact; uniform float uSpeed; uniform float uTime; uniform float uCell;
      uniform float uVig; uniform vec3 uFlash; uniform vec2 uFocus; uniform float uFade;
      ${DITHER}
      float lin(float d){ float z = d * 2. - 1.; return 2. * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x)); }
      /** Film-like: untouched mid-tones, a soft shoulder, shadows towards teal, lights towards warm. */
      vec3 grade(vec3 c){
        c = mix(c, 1. - exp(-(c - .62) * 1.9 / .72) * .38, step(.62, c));
        float l = dot(c, vec3(.3, .55, .15));
        c = mix(vec3(l), c, 1.16);
        c = mix(c, c * c * (3. - 2. * c), .34);
        c = mix(c * vec3(.9, 1.0, 1.08), c * vec3(1.035, 1.005, .965), smoothstep(.1, .75, l));
        return max(c - .008, 0.);
      }
      float h1(float n){ return fract(sin(n * 127.1) * 43758.5453); }
      // The palette of the original pixel game.
      vec3 PAL[16] = vec3[16](
        vec3(.043,.039,.09), vec3(.078,.071,.165), vec3(.118,.102,.243), vec3(.18,.161,.322),
        vec3(.29,.26,.48), vec3(.427,.408,.537), vec3(.643,.624,.741), vec3(.925,.91,.96),
        vec3(.079,.353,.196), vec3(.235,1.,.478), vec3(1.,.788,.29), vec3(.541,.353,.07),
        vec3(1.,.231,.306), vec3(.48,.05,.12), vec3(.2,.36,.78), vec3(.83,.6,.47));
      vec3 retro(vec3 c, float b){
        c = clamp(c * 1.3 + (b - .47) * .13, 0., 1.);
        float best = 9.; vec3 r = c;
        for (int i = 0; i < 16; i++) { vec3 q = c - PAL[i]; float e = dot(q * q, vec3(.35, .5, .3)) + .02 * dot(q, q); if (e < best) { best = e; r = PAL[i]; } }
        return r;
      }
      void main(){
        vec2 uv = vUv; vec2 px = 1. / uRes;
        vec2 cell = uv * uRes / uPix;
        if (uPix > 1.01) uv = (floor(cell) + .5) * uPix * px;
        vec4 c = texture(uC, uv);
        vec4 id = texture(uI, uv);
        float z = lin(texture(uZ, uv).r);
        float w = uPix > 1.01 ? uPix : uLineW * clamp(6. / z, .5, 1.5);
        float dofOn = uDof * (1. - uRetro);
        float e = 0.;
        vec2 dirs[4] = vec2[4](vec2(1., 0.), vec2(-1., 0.), vec2(0., 1.), vec2(0., -1.));
        for (int i = 0; i < 4; i++) {
          vec2 q = uv + dirs[i] * w * px;
          vec4 n = texture(uI, q); float zn = lin(texture(uZ, q).r);
          float k = step(.004, abs(n.r - id.r));
          // a gap one pixel wide is a crack between triangles, not an edge
          float zb = lin(texture(uZ, q + dirs[i] * max(1.5, w) * px).r);
          k = max(k, smoothstep(.02, .05, abs(zn - z) / min(z, zn)));
          k = max(k, smoothstep(.6, .95, length(n.gb - id.gb) * 1.6) * .5);
          if (abs(texture(uI, q + dirs[i] * max(1.5, w) * px).r - id.r) < .002 && abs(zb - z) < .02 * min(z, zb)) k = 0.;
          // the line belongs to whichever surface is in front, and goes soft with it
          k *= 1. - smoothstep(.0, .5, smoothstep(uFocusZ.x, uFocusZ.y, min(z, zn)) * dofOn);
          e = max(e, k * (zn < z ? n.a : id.a));
        }
        e *= 1. - smoothstep(22., 50., z) * .8;
        float coc = smoothstep(uFocusZ.x, uFocusZ.y, z) * dofOn;
        vec2 sp = 3.2 * px;
        vec3 far = .25 * (texture(uS, vUv + vec2(sp.x, sp.y)).rgb + texture(uS, vUv + vec2(-sp.x, sp.y)).rgb + texture(uS, vUv + vec2(sp.x, -sp.y)).rgb + texture(uS, vUv - sp).rgb);
        vec3 col = c.rgb;
        vec2 h = 1.6 * px;
        float ao = .25 * (texture(uAo, uv + h).r + texture(uAo, uv - h).r + texture(uAo, uv + vec2(h.x, -h.y)).r + texture(uAo, uv + vec2(-h.x, h.y)).r);
        ao = mix(1., ao, (1. - min(1., c.a * 2.)) * (1. - uRetro));
        col *= mix(vec3(.2, .12, .34), vec3(1.), ao);
        // the line is a deeper shade of what it encloses, not black
        vec3 ink = mix(vec3(.05, .035, .11) + col * col * .22, vec3(.043, .035, .1), uRetro);
        col = mix(col, ink, e * mix(.86, .45, uRetro));
        col = mix(col, far, smoothstep(.05, .6, coc));
        vec3 bl = texture(uB, vUv).rgb;
        col += bl * uBloom * (1. - uRetro * .7);
        col += texture(uSt, vUv).rgb * vec3(.55, .7, 1.1) * .55 * (1. - uRetro);

        vec2 asp = vec2(uRes.x / uRes.y, 1.);
        vec2 f = (vUv - uFocus) * asp;
        // speed lines: ink-white wedges closing in from the frame edge
        if (uSpeed > .001) {
          float a = atan(f.y, f.x) * 26.; float cellA = floor(a);
          float r = length(f) - (.62 - .22 * uSpeed) - h1(cellA + floor(uTime * 14.)) * .4;
          float wd = abs(fract(a) - .5) * 2.;
          col = mix(col, vec3(.95, .95, 1.), smoothstep(.06, -.06, wd - clamp(r * 1.5, 0., .8)) * .75 * step(.35, h1(cellA * 3.1 + floor(uTime * 14.))) * min(1., uSpeed * 1.4));
        }
        // impact frame: the whole picture in two inks
        if (uImpact > .001) {
          float l = dot(c.rgb, vec3(.3, .55, .15)) - e;
          vec3 two = mix(vec3(.043, .035, .1), vec3(.96, .95, 1.), step(.3 + (bayer4(gl_FragCoord.xy / uCell) - .5) * .2, l));
          col = mix(col, two, uImpact);
        }
        col += uFlash;
        col = mix(grade(col), col, uRetro);
        float v = smoothstep(.55, 1.25, length((vUv - .5) * vec2(1.25, 1.1)) * 1.35);
        col *= 1. - v * uVig;
        if (uRetro > .001) {
          col = mix(col, retro(col, bayer4(cell)), uRetro);
          float scan = .86 + .14 * step(.5, fract(gl_FragCoord.y / max(3., uCell * 2.)));
          col *= mix(1., scan, uRetro);
        }
        o = vec4(col * uFade, 1.);
      }`,
      {
        uC: { value: this.gbuf.textures[0] },
        uI: { value: this.gbuf.textures[1] },
        uZ: { value: depthTexture },
        uB: { value: this.a.texture },
        uS: { value: this.softB.texture },
        uAo: { value: this.ao.texture },
        uSt: { value: this.streak.texture },
        uFocusZ: { value: new THREE.Vector2(20, 40) },
        uDof: { value: 0 },
        uRes: { value: new THREE.Vector2() },
        uNF: { value: new THREE.Vector2() },
        uLineW: { value: 1.5 },
        uPix: { value: 1 },
        uRetro: { value: 0 },
        uBloom: { value: 0.8 },
        uImpact: { value: 0 },
        uSpeed: { value: 0 },
        uTime: { value: 0 },
        uCell: { value: 2 },
        uVig: { value: 0.5 },
        uFlash: { value: new THREE.Color(0, 0, 0) },
        uFocus: { value: new THREE.Vector2(0.5, 0.5) },
        uFade: { value: 1 },
      },
    );
    this.lens = pass(
      /* glsl */ `
      uniform sampler2D uC; uniform vec2 uPx; uniform float uOn; uniform float uZoom; uniform vec2 uFocus; uniform float uTime;
      float L(vec3 c){ return dot(c, vec3(.3, .59, .11)); }
      void main(){
        vec3 m = texture(uC, vUv).rgb;
        if (uOn > .5) {
          float nw = L(texture(uC, vUv + vec2(-1., -1.) * uPx).rgb), ne = L(texture(uC, vUv + vec2(1., -1.) * uPx).rgb);
          float sw = L(texture(uC, vUv + vec2(-1., 1.) * uPx).rgb), se = L(texture(uC, vUv + vec2(1., 1.) * uPx).rgb);
          float lm = L(m), mn = min(lm, min(min(nw, ne), min(sw, se))), mx = max(lm, max(max(nw, ne), max(sw, se)));
          vec2 d = vec2(-((nw + ne) - (sw + se)), (nw + sw) - (ne + se));
          float r = max((nw + ne + sw + se) * .03, .0078);
          d = clamp(d / (min(abs(d.x), abs(d.y)) + r), -6., 6.) * uPx;
          vec3 A = .5 * (texture(uC, vUv + d * -.1667).rgb + texture(uC, vUv + d * .1667).rgb);
          vec3 B = A * .5 + .25 * (texture(uC, vUv - d * .5).rgb + texture(uC, vUv + d * .5).rgb);
          float lb = L(B); m = (lb < mn || lb > mx) ? A : B;
          vec2 q = vUv - uFocus, e = vUv - .5;
          float r2 = dot(e, e);
          if (uZoom > .004) {
            vec3 z = m;
            for (int i = 1; i < 9; i++) z += texture(uC, vUv - q * float(i) * .013 * uZoom * smoothstep(.02, .5, length(q))).rgb;
            m = z / 9.;
          }
          // a real lens: colours part a little towards the corners, and there is grain
          vec2 ca = e * r2 * .009;
          m.r = mix(m.r, texture(uC, vUv + ca).r, .8); m.b = mix(m.b, texture(uC, vUv - ca).b, .8);
          float g = fract(sin(dot(floor(gl_FragCoord.xy) + fract(uTime) * 61., vec2(12.9898, 78.233))) * 43758.5453) - .5;
          m += g * .034 * (1. - .6 * L(m));
        }
        o = vec4(m, 1.);
      }`,
      { uC: { value: this.ldr.texture }, uPx: { value: new THREE.Vector2() }, uOn: { value: 1 }, uZoom: { value: 0 }, uFocus: { value: new THREE.Vector2(0.5, 0.5) }, uTime: { value: 0 } },
    );
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  get u() {
    return this.comp.uniforms;
  }

  /** Radial blur towards the point of the blade, 0 to 1. */
  set zoom(v: number) {
    this.lens.uniforms.uZoom.value = v;
  }

  setSize(w: number, h: number, samples: number) {
    if (this.gbuf.samples !== samples) {
      this.gbuf.samples = samples;
      this.gbuf.dispose();
    }
    this.gbuf.setSize(w, h);
    this.ao.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1));
    this.streak.setSize(Math.max(1, w >> 3), Math.max(1, h >> 3));
    this.streakB.setSize(Math.max(1, w >> 3), Math.max(1, h >> 3));
    this.ldr.setSize(w, h);
    const sw = Math.max(1, w >> 2);
    const sh = Math.max(1, h >> 2);
    this.a.setSize(sw, sh);
    this.b.setSize(sw, sh);
    this.soft.setSize(sw, sh);
    this.softB.setSize(sw, sh);
    this.far.uniforms.uPx.value.set(1 / w, 1 / h);
    this.u.uRes.value.set(w, h);
    this.lens.uniforms.uPx.value.set(1 / w, 1 / h);
    this.bright.uniforms.uPx.value.set(1 / w, 1 / h);
  }

  private draw(r: THREE.WebGLRenderer, m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) {
    this.quad.material = m;
    r.setRenderTarget(to);
    r.render(this.scene, this.cam);
  }

  render(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
    r.setRenderTarget(this.gbuf);
    r.render(scene, cam);
    this.u.uNF.value.set(cam.near, cam.far);
    if (this.u.uDof.value > 0.01) {
      this.far.uniforms.uNF.value.set(cam.near, cam.far);
      this.far.uniforms.uFocusZ.value.copy(this.u.uFocusZ.value);
      this.draw(r, this.far, this.soft);
      this.disc.uniforms.uC.value = this.soft.texture;
      const k = (0.72 * this.soft.height) / 225;
      this.disc.uniforms.uD.value.set(k / this.soft.width, k / this.soft.height);
      this.draw(r, this.disc, this.softB);
    }
    if (this.u.uRetro.value < 0.99) {
      this.occl.uniforms.uNF.value.set(cam.near, cam.far);
      const p = cam.projectionMatrix.elements;
      this.occl.uniforms.uProj.value.set(1 / p[0], 1 / p[5]);
      this.draw(r, this.occl, this.ao);
    }
    this.draw(r, this.bright, this.a);
    const d = this.blur.uniforms;
    d.uC.value = this.a.texture;
    d.uD.value.set(3 / this.streak.width, 0);
    this.draw(r, this.blur, this.streakB);
    d.uC.value = this.streakB.texture;
    d.uD.value.set(10 / this.streak.width, 0);
    this.draw(r, this.blur, this.streak);
    for (const s of [1, 2.6]) {
      d.uC.value = this.a.texture;
      d.uD.value.set(s / this.a.width, 0);
      this.draw(r, this.blur, this.b);
      d.uC.value = this.b.texture;
      d.uD.value.set(0, s / this.a.height);
      this.draw(r, this.blur, this.a);
    }
    this.lens.uniforms.uOn.value = this.u.uPix.value > 1.01 ? 0 : 1;
    this.lens.uniforms.uFocus.value.copy(this.u.uFocus.value);
    this.lens.uniforms.uTime.value = this.u.uTime.value;
    this.draw(r, this.comp, this.ldr);
    this.draw(r, this.lens, null);
  }

  dispose() {
    [this.gbuf, this.a, this.b, this.ldr, this.soft, this.softB, this.ao, this.streak, this.streakB].forEach((t) => t.dispose());
    [this.bright, this.far, this.disc, this.blur, this.occl, this.comp, this.lens].forEach((m) => m.dispose());
    this.quad.geometry.dispose();
  }
}
