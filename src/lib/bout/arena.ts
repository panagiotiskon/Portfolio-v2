// The hall: bowl, piste, floodlight rig, scoreboard cube, ribbons, banners, podium.
import * as THREE from "three";
import type { IconName } from "@/lib/en-garde/content";
import { BOWL, perimeter, ROWS } from "./crowd";
import { clamp, hash } from "./math";
import { light, LIGHT, toon, U, type ToonOpts } from "./materials";
import { banner, ribbon, Scoreboard } from "./textures";

const FLOOR = -0.34;

/** Sweeps a (distance, height) profile round the bowl. */
function sweep(profile: [number, number][], steps = 132, uvRepeat = 0) {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let k = 0; k < profile.length - 1; k++) {
    const [d0, y0] = profile[k], [d1, y1] = profile[k + 1];
    const l = Math.hypot(d1 - d0, y1 - y0);
    const nd = -(y1 - y0) / l, ny = (d1 - d0) / l; // towards the piste, and up
    const o = pos.length / 3;
    const p0 = perimeter(d0), p1 = perimeter(d1);
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const a = p0.at(Math.min(f, 0.99999) * p0.total), b = p1.at(Math.min(f, 0.99999) * p1.total);
      pos.push(a.x, y0, a.z, b.x, y1, b.z);
      nor.push(-a.nx * nd, ny, -a.nz * nd, -b.nx * nd, ny, -b.nz * nd);
      uv.push(f * uvRepeat, 0, f * uvRepeat, 1);
      if (i < steps) idx.push(o + i * 2, o + i * 2 + 2, o + i * 2 + 1, o + i * 2 + 2, o + i * 2 + 3, o + i * 2 + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

export type Milestones = { when: string; title: string; icon?: IconName }[];

/** Black glass over the reflections, with a grid of lamps under it. Adds its light to what is mirrored below. */
const pisteMaterial = (u: Record<string, THREE.IUniform>) =>
  new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    transparent: true,
    depthWrite: true,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    uniforms: { ...U, ...u },
    vertexShader: "out vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: /* glsl */ `
      precision highp float; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; in vec3 vW;
      uniform vec3 uLed; uniform vec4 uFeet; uniform vec2 uSide;
      ${LIGHT}
      float bar(float x, float w){ float f = fwidth(x) + .0001; return smoothstep(w + f, w - f, abs(x)); }
      void main(){
        float p = clamp(pool(vW), 0., 1.);
        float sh = castLight(vW, vec3(0., 1., 0.));
        vec3 r = reflect(normalize(vW - cameraPosition), vec3(0., 1., 0.));
        float fres = .1 + .9 * pow(1. - max(r.y, 0.), 4.);
        vec3 c = mix(uHouse * .1, vec3(.085, .08, .17), p) * mix(.35, 1., sh);
        vec3 hit = vW + r * ((10.5 - vW.y) / max(r.y, .02));
        vec2 g = vec2((fract(hit.x / 2.8 + .5) - .5) * 2.8, abs(hit.z) - 4.2);
        c += fres * exp(-dot(g, g) * 1.1) * step(abs(hit.x), 9.8) * vec3(.9, .9, 1.);
        // the grid of lamps, fading to an even glow when it gets too fine to see
        vec2 cell = vW.xz * 22.; vec2 q = fract(cell) - .5; vec2 at = (floor(cell) + .5) / 22.;
        float fine = clamp(length(fwidth(cell)) * 1.4, 0., 1.);
        float dotk = mix(smoothstep(.42, .26, length(q)) * 1.9, .5, fine);
        vec3 led = vec3(0.);
        // chevrons run from each end towards the middle
        float dir = at.x < 0. ? 1. : -1.;
        float chev = fract((abs(at.x) + abs(at.y) * .9) * .55 + uTime * .32);
        led += uLed * smoothstep(.2, .0, abs(chev - .5)) * .55 * smoothstep(.6, 6.5, abs(at.x));
        led += uLed * (.07 + .1 * smoothstep(1.02, 1.2, abs(at.y)));
        // light gathers under the feet
        for (int i = 0; i < 2; i++) {
          vec3 k = i == 0 ? vec3(.235, 1., .48) : vec3(1., .23, .31);
          float d = length((at - vec2(i == 0 ? uFeet.x : uFeet.y, 0.)) * vec2(1., 1.25));
          led += k * uFeet.z * (smoothstep(1.3, .1, d) * .3 + smoothstep(.09, 0., abs(d - .78 - .05 * sin(uTime * 3.))) * .55);
        }
        // the whole half of whoever scored
        led += vec3(.235, 1., .48) * uSide.x * smoothstep(3., -7., at.x) * (.35 + .3 * sin(at.x * 3. + uTime * 9.));
        led += vec3(1., .23, .31) * uSide.y * smoothstep(-3., 7., at.x) * (.35 + .3 * sin(at.x * 3. - uTime * 9.));
        led += waves(vec3(at.x, 0., at.y)) * 1.1;
        led *= mix(.6, 1., sh);
        c += led * dotk;
        // painted lines
        float ln = max(max(bar(abs(vW.x) - 2., .03), bar(abs(vW.x) - 5., .03)), bar(abs(vW.x) - 7., .03)) * step(abs(vW.z), 1.02);
        ln = max(ln, bar(vW.x, .026) * step(.5, fract(vW.z * 4.5 + .25)) * step(abs(vW.z), 1.02));
        c = mix(c, vec3(.93, .92, .98) * mix(.35, 1., p * sh), ln * .85);
        o0 = vec4(c, clamp(dot(led, vec3(.4)) * dotk * .6, 0., .8));
        o1 = vec4(4. / 255., .5, .5, .7);
      }`,
  });

export class Arena {
  readonly group = new THREE.Group();
  readonly board = new Scoreboard();
  readonly banners = new THREE.Group();
  readonly podium = new THREE.Group();
  readonly cube = new THREE.Group();
  readonly bannerSpots: THREE.Vector3[] = [];
  private beams: { mesh: THREE.Mesh; base: THREE.Vector3; seed: number }[] = [];
  private beamU = { uCol: { value: new THREE.Color("#8f86ff") }, uPower: { value: 0.5 } };
  private ribbonU: { value: number }[] = [];
  private stripGlow: THREE.ShaderMaterial[] = [];
  private piste: THREE.Mesh;
  /** The floor of the piste is a screen. */
  readonly ledU = {
    uLed: { value: new THREE.Color("#3cff7a") },
    /** x of his front foot, x of the Bug's, how strongly they light the floor, scroll of the pattern */
    uFeet: { value: new THREE.Vector4(-2, 2, 1, 0) },
    uSide: { value: new THREE.Vector2(0, 0) },
  };
  private lampL: THREE.ShaderMaterial;
  private lampR: THREE.ShaderMaterial;

  constructor(milestones: Milestones) {
    const g = this.group;
    const add = (geo: THREE.BufferGeometry, o: ToonOpts, parent: THREE.Object3D = g) => {
      const m = new THREE.Mesh(geo, toon(o));
      parent.add(m);
      return m;
    };
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, o: ToonOpts, parent: THREE.Object3D = g) => {
      const m = add(new THREE.BoxGeometry(w, h, d), o, parent);
      m.position.set(x, y, z);
      return m;
    };

    // ---- floor, with a hole under the piste so its reflection has somewhere to live
    const shape = new THREE.Shape();
    shape.moveTo(-40, -40); shape.lineTo(40, -40); shape.lineTo(40, 40); shape.lineTo(-40, 40);
    const hole = new THREE.Path();
    hole.moveTo(-7.8, -1.25); hole.lineTo(-7.8, 1.25); hole.lineTo(7.8, 1.25); hole.lineTo(7.8, -1.25);
    shape.holes.push(hole);
    const floor = new THREE.ShapeGeometry(shape);
    floor.rotateX(-Math.PI / 2);
    const fl = add(floor, { color: "#2c2670", id: 6, ground: true, line: 0.6, gloss: 0.5 });
    fl.position.y = FLOOR;
    const zone = (w: number, d: number, c: string, y: number) => {
      const s = new THREE.Shape();
      s.moveTo(-w, -d); s.lineTo(w, -d); s.lineTo(w, d); s.lineTo(-w, d);
      s.holes.push(hole);
      const q = new THREE.ShapeGeometry(s);
      q.rotateX(-Math.PI / 2);
      add(q, { color: c, id: 7, ground: true, line: 0.7, gloss: 0.42 }).position.y = FLOOR + y;
    };
    zone(10.2, 4.6, "#6a5fd0", 0.004);
    zone(9.95, 4.35, "#4a41a6", 0.008);

    // ---- piste: glossy top, engraved lines, lit edge
    const top = new THREE.PlaneGeometry(15.6, 2.5);
    top.rotateX(-Math.PI / 2);
    g.add((this.piste = new THREE.Mesh(top, pisteMaterial(this.ledU))));
    this.piste.renderOrder = 8;
    const well = new THREE.Mesh(new THREE.BoxGeometry(15.6, 4, 2.5), new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, side: THREE.BackSide,
      vertexShader: "void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: "precision highp float; layout(location=0) out vec4 a; layout(location=1) out vec4 b; void main(){ a = b = vec4(0.); }",
    }));
    well.position.y = -2.02;
    g.add(well);
    for (const s of [-1, 1]) {
      const side = box(15.6, 0.34, 0.06, 0, FLOOR / 2, s * 1.25, { color: "#14122a", id: 8 });
      side.position.y = FLOOR / 2 - 0.002;
      const strip = box(15.6, 0.055, 0.03, 0, -0.06, s * 1.285, { color: "#3cff7a", id: 9, glow: 1, line: 0.3 });
      this.stripGlow.push(strip.material as THREE.ShaderMaterial);
      box(0.06, 0.34, 2.5, s * 7.8, FLOOR / 2, 0, { color: "#14122a", id: 8 });
    }
    const lamp = (x: number, c: string) => {
      box(0.5, 1.1, 0.5, x, FLOOR + 0.55, -2.1, { color: "#2e2952", id: 10 });
      const m = box(0.42, 0.62, 0.42, x, FLOOR + 1.42, -2.1, { color: c, id: 11, glow: 0 });
      return m.material as THREE.ShaderMaterial;
    };
    this.lampL = lamp(-7.3, "#3cff7a");
    this.lampR = lamp(7.3, "#ff3b4e");
    // scoring reels, tables, chairs
    for (const s of [-1, 1]) {
      const reel = new THREE.CylinderGeometry(0.17, 0.17, 0.24, 14);
      reel.rotateX(Math.PI / 2);
      add(reel, { color: "#6d6889", id: 12, metal: 1 }).position.set(s * 8.2, FLOOR + 0.17, -0.12);
    }
    box(3, 0.08, 0.8, 0, FLOOR + 0.78, -5.4, { color: "#6d62d6", id: 13 });
    box(3, 0.74, 0.05, 0, FLOOR + 0.37, -5.05, { color: "#2e2952", id: 13 });
    for (const x of [-0.8, 0.1, 0.9]) {
      const scr = box(0.42, 0.28, 0.03, x, FLOOR + 0.99, -5.35, { color: "#14122a", id: 15 });
      scr.rotation.x = 0.2;
    }

    // ---- bowl
    const steps: [number, number][] = [[1.0, -0.34], [1.0, 0.35]];
    ROWS.forEach((r, i) => {
      const next = ROWS[i + 1];
      const end = r.d + 0.42;
      steps.push([end, r.y]);
      if (next && next.upper === r.upper) steps.push([end, next.y]);
      else if (next) steps.push([end, r.y + 1.0], [15.6, r.y + 1.0], [15.6, next.y]);
    });
    add(sweep([[27.4, 18.8], [27.4, 23], [24, 25.5]]), { color: "#241d52", id: 5, line: 0.5, side: THREE.DoubleSide });
    for (let i = 0; i < 40; i++) {
      const p = perimeter(27.2);
      const q = p.at((i / 40) * p.total);
      box(0.3, 5, 0.3, q.x, 21, q.z, { color: "#3a3080", id: 5, line: 0.6 });
    }
    add(sweep(steps), { color: "#5a4fc0", id: 16, line: 0.25, side: THREE.DoubleSide });
    const board = (d: number, y0: number, y1: number, map: THREE.Texture, speed: number, repeat: number, glow = 0.55) => {
      const m = add(sweep([[d, y0], [d, y1]], 132, repeat), { id: 17, map, glow, line: 0.5, side: THREE.DoubleSide });
      const mat = m.material as THREE.ShaderMaterial;
      const u = { value: 0 };
      mat.uniforms.uScroll = u;
      mat.uniforms.uSpeed = { value: speed };
      mat.vertexShader = mat.vertexShader.replace("vUv2 = uv;", "vUv2 = uv + vec2(uScroll, 0.);").replace("void main(){", "uniform float uScroll;\nvoid main(){");
      this.ribbonU.push(u);
      return mat;
    };
    board(0.96, -0.3, 0.32, ribbon("low", ["THE DEVELOPER WHO FENCES", "★", "FENCE THE BUG", "★"], "#3cff7a", "#14122a"), 0.006, 3);
    board(15.55, 8.95, 10.1, ribbon("high", ["KONTOEIDIS", "VS", "THE BUG", "FINAL"], "#ffc94a", "#1b1530"), -0.004, 6, 0.4);

    // ---- rig
    const rig = new THREE.Group();
    g.add(rig);
    const metal: ToonOpts = { color: "#6d6889", id: 19, line: 0.5 };
    for (const z of [-4.2, 4.2]) {
      for (const dy of [0, 0.5]) box(19, 0.09, 0.09, 0, 11 + dy, z, metal, rig);
      for (let i = 0; i < 19; i++) {
        const b = box(0.05, 0.68, 0.05, -9 + i, 11.25, z, metal, rig);
        b.rotation.z = i % 2 ? 0.8 : -0.8;
      }
    }
    for (const x of [-9.4, 9.4]) for (const dy of [0, 0.5]) box(0.09, 0.09, 8.5, x, 11 + dy, 0, metal, rig);
    const cone = new THREE.CylinderGeometry(0.16, 1.5, 11.2, 20, 1, true);
    cone.translate(0, -5.6, 0);
    const beamMat = light(
      `uniform vec3 uCol; uniform float uPower;
       void main(){
         float side = pow(abs(dot(normalize(vN), normalize(vV))), 2.4);
         // haze drifting through the light
         float q = vUv2.x * 6.283, y = vUv2.y * 5.;
         float haze = .62 + .22 * sin(q * 2. + y * 1.7 - uTime * .7) + .16 * sin(q * 5. - y * 3.1 + uTime * 1.1);
         float a = side * (pow(vUv2.y, 2.) + .5 * pow(vUv2.y, 14.)) * uPower * haze;
         o0 = vec4(mix(uCol, vec3(1.), .18) * a * 1.25, a * .14); o1 = vec4(0.);
       }`,
      this.beamU,
    );
    for (let i = 0; i < 14; i++) {
      const far = i % 2;
      const x = -8.4 + Math.floor(i / 2) * 2.8;
      const z = far ? -4.2 : 4.2;
      const can = new THREE.CylinderGeometry(0.2, 0.26, 0.44, 12);
      add(can, { color: "#2e2952", id: 21 }, rig).position.set(x, 10.75, z);
      const lens = new THREE.CylinderGeometry(0.21, 0.21, 0.04, 12);
      add(lens, { color: "#ffffff", id: 21, glow: 1, line: 0 }, rig).position.set(x, 10.52, z);
      const m = new THREE.Mesh(cone, beamMat);
      m.renderOrder = 20;
      m.position.set(x, 10.6, z);
      rig.add(m);
      this.beams.push({ mesh: m, base: new THREE.Vector3(x * 0.55, 0, 0), seed: hash(i + 0.5) * 6 });
    }

    // ---- scoreboard cube
    const scr = toon({ map: this.board.texture, id: 23, glow: 0.62, line: 0.6 });
    for (let i = 0; i < 4; i++) {
      const w = i % 2 ? 2.6 : 4.8;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 2.7), scr);
      const a = (i * Math.PI) / 2;
      m.position.set(Math.sin(a) * 2.42, 0, Math.cos(a) * 1.32);
      m.rotation.y = a;
      this.cube.add(m);
    }
    box(5.1, 0.22, 2.9, 0, 1.46, 0, { color: "#3a3458", id: 24 }, this.cube);
    box(5.1, 0.22, 2.9, 0, -1.46, 0, { color: "#3a3458", id: 24 }, this.cube);
    for (const x of [-2, 2]) box(0.05, 6, 0.05, x, 4.5, 0, metal, this.cube);
    this.cube.position.set(0, 8.4, 0);
    g.add(this.cube);

    // ---- banners, hung in a line that climbs away from the piste
    const bg = ["#2f4bd0", "#1d2a6b", "#ffc94a", "#2f62e8", "#f4f1fb", "#14704a"];
    const fg = ["#f4f1fb", "#ffc94a", "#1b1530", "#f4f1fb", "#1d2a6b", "#f4f1fb"];
    milestones.forEach((m, i) => {
      const t = new THREE.PlaneGeometry(2.5, 5, 10, 12);
      const b = add(t, { id: 30 + i, map: banner(m.when, m.title, m.icon, bg[i % 6], fg[i % 6]), side: THREE.DoubleSide, glow: 0.42 }, this.banners);
      const mat = b.material as THREE.ShaderMaterial;
      mat.vertexShader = mat.vertexShader
        .replace("void main(){", "uniform float uTime;\nvoid main(){")
        .replace("vec4 p = vec4(position, 1.);", `vec4 p = vec4(position, 1.); p.z += sin(uTime * .9 + position.y * .9 + position.x * .8 + ${i.toFixed(1)} * 2.) * .09 * (2.5 - position.y) * .4;`);
      b.position.set(-9.4 + i * 3.75, 13.6, -8.6);
      this.bannerSpots.push(b.position);
      const pole = new THREE.CylinderGeometry(0.05, 0.05, 2.8, 8);
      pole.rotateZ(Math.PI / 2);
      add(pole, { color: "#ffc94a", id: 25 }, this.banners).position.set(b.position.x, 16.12, -8.6);
    });
    g.add(this.banners);

    // ---- podium
    const step = (x: number, h: number, c: string, n: string) => {
      box(1.5, h, 1.5, x, FLOOR + h / 2, 0, { color: c, id: 26 }, this.podium);
      box(1.56, 0.07, 1.56, x, FLOOR + h, 0, { color: "#f4f1fb", id: 27 }, this.podium);
      const [cv, k] = [document.createElement("canvas"), 0];
      cv.width = cv.height = 64;
      const q = cv.getContext("2d")!;
      q.fillStyle = "#1b1530";
      const d: Record<string, string[]> = { "1": ["010", "110", "010", "010", "111"], "2": ["111", "001", "111", "100", "111"], "3": ["111", "001", "111", "001", "111"] };
      d[n].forEach((r, j) => [...r].forEach((b, i) => b === "1" && q.fillRect(14 + i * 12 + k, 2 + j * 12, 12, 12)));
      const tx = new THREE.CanvasTexture(cv);
      tx.magFilter = THREE.NearestFilter;
      const num = add(new THREE.PlaneGeometry(0.62, 0.62), { id: 28, map: tx, line: 0, polygonOffset: -2 }, this.podium);
      num.position.set(x, FLOOR + h - 0.5, 0.76);
    };
    step(0, 1.5, "#ffc94a", "1");
    step(-1.55, 1.0, "#c9cbe0", "2");
    step(1.55, 0.78, "#e08a4a", "3");
    this.podium.visible = false;
    g.add(this.podium);
  }

  update(time: number, o: { beam: THREE.Color; power: number; strip: THREE.Color; lamp: "" | "l" | "r" | "both"; sweep: number; focus: number }) {
    this.beamU.uCol.value.copy(o.beam);
    this.beamU.uPower.value = o.power;
    const v = new THREE.Vector3();
    const down = new THREE.Vector3(0, -1, 0);
    for (const b of this.beams) {
      v.copy(b.base);
      v.x = v.x * (1 - o.focus) + Math.sin(time * 0.7 + b.seed) * 3 * o.sweep;
      v.z += Math.cos(time * 0.9 + b.seed * 2) * 3.4 * o.sweep;
      v.sub(b.mesh.position).normalize();
      b.mesh.quaternion.setFromUnitVectors(down, v);
    }
    this.ribbonU.forEach((u, i) => (u.value = time * (i ? -0.004 : 0.006)));
    this.ledU.uLed.value.copy(o.strip);
    this.stripGlow.forEach((m) => m.uniforms.uColor.value.copy(o.strip));
    const set = (m: THREE.ShaderMaterial, on: boolean, a: string, b: string) => {
      m.uniforms.uColor.value.set(on ? a : b);
      m.uniforms.uGlow.value = on ? 1 : 0;
    };
    set(this.lampL, o.lamp === "l" || o.lamp === "both", "#3cff7a", "#1d5a37");
    set(this.lampR, o.lamp === "r" || o.lamp === "both", "#ff3b4e", "#6a1a2c");
  }

  dispose() {
    this.board.texture.dispose();
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
  }
}

/** Paper from the roof for the podium. */
export class Confetti {
  readonly mesh: THREE.InstancedMesh;
  private n: number;
  constructor(n = 700) {
    this.n = n;
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.1, 0.06), toon({ id: 29, glow: 0.35, line: 0, side: THREE.DoubleSide }), n);
    this.mesh.frustumCulled = false;
    const pal = ["#ffc94a", "#3cff7a", "#f4f1fb", "#2f62e8", "#ff3b4e"].map((c) => new THREE.Color(c));
    for (let i = 0; i < n; i++) this.mesh.setColorAt(i, pal[i % 5]);
  }
  update(time: number, amount: number) {
    this.mesh.visible = amount > 0.01;
    if (!this.mesh.visible) return;
    const o = new THREE.Object3D();
    this.mesh.count = Math.floor(this.n * clamp(amount));
    for (let i = 0; i < this.mesh.count; i++) {
      const h = hash(i), f = (time * (0.09 + h * 0.05) + hash(i + 0.5)) % 1;
      o.position.set((hash(i + 1) - 0.5) * 15 + Math.sin(time + i) * 0.3, 9 - f * 9.4, (hash(i + 2) - 0.5) * 9 + Math.cos(time * 1.2 + i) * 0.3);
      o.rotation.set(time * (2 + h * 3) + i, time * 2 + i, i);
      o.updateMatrix();
      this.mesh.setMatrixAt(i, o.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
export const bowlSize = BOWL;
