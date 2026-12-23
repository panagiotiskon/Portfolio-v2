// Everyone who works at a final: photographers, camera crews, coaches, and the flags above them.
import * as THREE from "three";
import { hash } from "./math";
import { merge, paint } from "./loft";
import { light, toon } from "./materials";
import { floorArt, greekFlag, sign } from "./textures";

const FLOOR = -0.34;
type P = [number, number, number];

const bone = (a: P, b: P, r0: number, r1: number, hex: string) => {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const d = B.clone().sub(A);
  const g = new THREE.CapsuleGeometry(1, d.length(), 4, 10);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const r = p.getY(i) > 0 ? r1 : r0;
    const y = Math.max(-d.length() / 2, Math.min(d.length() / 2, p.getY(i)));
    p.setXYZ(i, p.getX(i) * r, y + (p.getY(i) - y) * r, p.getZ(i) * r);
  }
  g.computeVertexNormals();
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  const m = A.add(B).multiplyScalar(0.5);
  g.translate(m.x, m.y, m.z);
  return paint(g, hex);
};
const ball = (c: P, r: P, hex: string) => {
  const g = new THREE.SphereGeometry(1, 14, 10);
  g.scale(...r);
  g.translate(...c);
  return paint(g, hex);
};
const block = (c: P, s: P, hex: string) => {
  const g = new THREE.BoxGeometry(...s);
  g.translate(...c);
  return paint(g, hex);
};

type Look = { top: string; legs: string; skin: string; hair: string };
/** People face +x. */
const head = (y: number, x: number, l: Look) => [ball([x, y, 0], [0.105, 0.13, 0.095], l.skin), ball([x - 0.025, y + 0.045, 0], [0.11, 0.115, 0.102], l.hair), ball([x + 0.105, y - 0.01, 0], [0.018, 0.022, 0.016], l.skin)];

/** On one knee, eye to the finder. */
const photographer = (l: Look) =>
  merge([
    bone([-0.05, 0.42, 0.1], [0.32, 0.46, 0.14], 0.085, 0.07, l.legs), bone([0.32, 0.46, 0.14], [0.3, 0.06, 0.14], 0.065, 0.05, l.legs),
    bone([-0.05, 0.42, -0.1], [0.02, 0.08, -0.12], 0.085, 0.07, l.legs), bone([0.02, 0.08, -0.12], [-0.42, 0.06, -0.12], 0.065, 0.05, l.legs),
    bone([-0.05, 0.5, 0], [0.1, 0.88, 0], 0.15, 0.17, l.top), ...head(1.14, 0.17, l),
    bone([0.09, 0.9, 0.17], [0.3, 0.72, 0.2], 0.055, 0.048, l.top), bone([0.3, 0.72, 0.2], [0.42, 1.0, 0.07], 0.045, 0.035, l.top),
    bone([0.09, 0.9, -0.17], [0.34, 0.74, -0.18], 0.055, 0.048, l.top), bone([0.34, 0.74, -0.18], [0.62, 0.98, -0.05], 0.045, 0.035, l.top),
    block([0.36, 1.1, 0], [0.1, 0.13, 0.17], "#14122a"), bone([0.42, 1.1, 0], [0.76, 1.1, 0], 0.05, 0.075, "#e8e4f4"), bone([0.74, 1.1, 0], [0.8, 1.1, 0], 0.08, 0.08, "#14122a"),
  ]);
/** Standing behind a broadcast camera on its tripod. */
const crew = (l: Look) =>
  merge([
    bone([-0.05, 0.9, 0.09], [0.02, 0.5, 0.12], 0.09, 0.07, l.legs), bone([0.02, 0.5, 0.12], [-0.02, 0.06, 0.13], 0.066, 0.05, l.legs),
    bone([-0.05, 0.9, -0.09], [-0.12, 0.5, -0.12], 0.09, 0.07, l.legs), bone([-0.12, 0.5, -0.12], [-0.2, 0.06, -0.13], 0.066, 0.05, l.legs),
    bone([-0.05, 0.96, 0], [0.04, 1.36, 0], 0.15, 0.18, l.top), ...head(1.62, 0.12, l),
    bone([0.03, 1.38, 0.19], [0.2, 1.14, 0.24], 0.056, 0.048, l.top), bone([0.2, 1.14, 0.24], [0.48, 1.3, 0.14], 0.045, 0.035, l.skin),
    bone([0.03, 1.38, -0.19], [0.18, 1.12, -0.24], 0.056, 0.048, l.top), bone([0.18, 1.12, -0.24], [0.42, 1.2, -0.12], 0.045, 0.035, l.skin),
    ball([0.1, 1.63, 0.105], [0.05, 0.06, 0.03], "#14122a"), ball([0.1, 1.63, -0.105], [0.05, 0.06, 0.03], "#14122a"),
    block([0.72, 1.5, 0], [0.58, 0.26, 0.2], "#2e2952"), block([0.52, 1.7, 0], [0.2, 0.12, 0.12], "#14122a"), bone([1.0, 1.5, 0], [1.2, 1.5, 0], 0.09, 0.115, "#14122a"), ball([0.98, 1.66, 0], [0.028, 0.028, 0.028], "#ff3b4e"),
    bone([0.72, 1.34, 0], [1.1, 0.02, 0], 0.022, 0.022, "#8d8aa8"), bone([0.72, 1.34, 0], [0.5, 0.02, 0.4], 0.022, 0.022, "#8d8aa8"), bone([0.72, 1.34, 0], [0.5, 0.02, -0.4], 0.022, 0.022, "#8d8aa8"),
  ]);
/** The coach at the end of the piste, hands on knees. */
const coach = (l: Look) =>
  merge([
    bone([-0.14, 0.78, 0.1], [0.2, 0.5, 0.18], 0.09, 0.07, l.legs), bone([0.2, 0.5, 0.18], [0.04, 0.06, 0.18], 0.066, 0.05, l.legs),
    bone([-0.14, 0.78, -0.1], [0.2, 0.5, -0.18], 0.09, 0.07, l.legs), bone([0.2, 0.5, -0.18], [0.04, 0.06, -0.18], 0.066, 0.05, l.legs),
    bone([-0.12, 0.84, 0], [0.14, 1.16, 0], 0.15, 0.18, l.top), ...head(1.4, 0.27, l),
    bone([0.14, 1.16, 0.2], [0.12, 0.84, 0.3], 0.056, 0.048, l.top), bone([0.12, 0.84, 0.3], [0.22, 0.58, 0.2], 0.045, 0.035, l.top),
    bone([0.14, 1.16, -0.2], [0.12, 0.84, -0.3], 0.056, 0.048, l.top), bone([0.12, 0.84, -0.3], [0.22, 0.58, -0.2], 0.045, 0.035, l.top),
  ]);

const LOOKS: Look[] = [
  { top: "#2e2952", legs: "#1b1838", skin: "#e2b08c", hair: "#241a24" }, { top: "#6d62d6", legs: "#22204a", skin: "#8a5a40", hair: "#14101a" },
  { top: "#3a5f7a", legs: "#2b2a4c", skin: "#f0c6a4", hair: "#7a4a2a" }, { top: "#5a4a40", legs: "#22204a", skin: "#c98d68", hair: "#14101a" }, { top: "#14704a", legs: "#1b1838", skin: "#e2b08c", hair: "#8d8aa8" },
];

export class Courtside {
  readonly group = new THREE.Group();
  private flashes: { m: THREE.Mesh; seed: number }[] = [];
  private flags: THREE.Object3D[] = [];

  constructor() {
    const put = (geo: THREE.BufferGeometry, x: number, z: number, yaw: number, id: number) => {
      const m = new THREE.Mesh(geo, toon({ id, vertexColors: true, line: 0.8 }));
      m.position.set(x, FLOOR, z);
      m.rotation.y = yaw;
      this.group.add(m);
      return m;
    };
    const flashMat = light(
      `void main(){ vec2 q = vUv2 * 2. - 1.; float r = length(q); float s = max(0., 1. - r) ; float ray = max(0., 1. - abs(q.x) * 14.) * (1. - abs(q.y)) + max(0., 1. - abs(q.y) * 14.) * (1. - abs(q.x));
        float a = s * s * 1.6 + ray * .8; o0 = vec4(vec3(.92, .96, 1.) * a, a); o1 = vec4(0.); }`,
      {},
    );
    const spots: [number, number][] = [[-6.6, -6.6], [-5.5, -7.1], [-4.4, -6.8], [3.6, -6.9], [4.7, -7.2], [5.8, -6.7], [6.9, -7.0], [-9.7, -4.4], [-10.1, -3.2], [9.8, -4.0], [10.2, -2.9], [-9.9, 3.4], [9.9, 3.6], [10.3, 2.2]];
    spots.forEach(([x, z], i) => {
      const yaw = Math.atan2(z, -x) + (hash(i) - 0.5) * 0.3;
      put(photographer(LOOKS[i % 5]), x, z, yaw, 100 + i);
      const f = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), flashMat);
      f.position.set(x + Math.cos(yaw) * 0.5, FLOOR + 1.28, z - Math.sin(yaw) * 0.5);
      f.visible = false;
      f.renderOrder = 30;
      this.group.add(f);
      this.flashes.push({ m: f, seed: i * 7.31 });
    });
    put(crew(LOOKS[0]), -8.6, -6.3, -0.62, 116);
    put(crew(LOOKS[2]), 8.7, -6.2, Math.PI + 0.62, 117);
    put(coach({ top: "#2f62e8", legs: "#1d2a6b", skin: "#c98d68", hair: "#8d8aa8" }), -9.2, -0.9, 0, 118);
    put(coach({ top: "#c81e4a", legs: "#5a1030", skin: "#e2b08c", hair: "#241a24" }), 9.2, -0.9, Math.PI, 119);

    // lettering painted on the floor
    const g = new THREE.PlaneGeometry(11, 1.7);
    g.rotateX(-Math.PI / 2);
    const art = new THREE.Mesh(g, toon({ id: 7, map: floorArt(), ground: true, line: 0, polygonOffset: -2 }));
    art.position.set(0, FLOOR + 0.012, 2.9);
    this.group.add(art);

    // flags on long poles and hand-painted signs, up in the stands
    const cloth = (w: number, h: number, map: THREE.Texture, x: number, y: number, z: number, yaw: number, i: number, wave: number) => {
      const g = new THREE.PlaneGeometry(w, h, 14, 8);
      g.translate(w / 2, 0, 0);
      const mat = toon({ id: 121 + i, map, side: THREE.DoubleSide, line: 0.6, glow: 0.12 });
      mat.vertexShader = mat.vertexShader
        .replace("void main(){", "uniform float uTime;\nvoid main(){")
        .replace("vec4 p = vec4(position, 1.);", `vec4 p = vec4(position, 1.); float q = position.x * ${wave.toFixed(2)}; p.z += sin(uTime * 4.2 - position.x * 2.6 + ${i}.) * .16 * q; p.y += sin(uTime * 2.1 - position.x * 1.7 + ${i}.) * .07 * q;`);
      const o = new THREE.Group();
      o.position.set(x, y, z);
      o.rotation.y = yaw;
      const c = new THREE.Mesh(g, mat);
      c.position.y = 0.2;
      o.add(c);
      const pole = new THREE.CylinderGeometry(0.03, 0.03, h + 1.5, 6);
      pole.translate(-0.02, -0.75 + 0.25, 0);
      o.add(new THREE.Mesh(pole, toon({ id: 120, color: "#c9cbe0" })));
      this.group.add(o);
      if (wave) this.flags.push(o);
    };
    [[-9.5, 5.2, -13.2], [7.6, 6.4, -14.6], [-16.2, 5.6, -8.5], [15.2, 4.9, -9.6], [-14, 6.4, 9.5], [13.6, 6.2, 10.2]].forEach(([x, y, z], i) => cloth(2.5, 1.65, greekFlag(), x, y, z, z > 0 ? Math.PI : 0, i, 1));
    [["ALLEZ!", -12.6, 3.7, -10.9, 0.55], ["GO PANOS", 11.4, 3.9, -11.5, -0.4], ["DEBUG IT", -17.4, 4.2, -3.6, 1.35]].forEach(([w, x, y, z, a], i) => cloth(1.9, 0.62, sign(w as string), x as number, y as number, z as number, a as number, 7 + i, 0));
  }

  /** `busy` 0 to 1: how hard the photographers are working. */
  update(time: number, busy: number, cam: THREE.Camera) {
    for (const f of this.flashes) {
      const rate = 2.6;
      const slot = Math.floor(time * rate + f.seed);
      const on = hash(slot * 1.7 + f.seed) < 0.05 + busy * 0.4;
      const age = (time * rate + f.seed) % 1;
      f.m.visible = on && age < 0.4;
      if (!f.m.visible) continue;
      f.m.quaternion.copy(cam.quaternion);
      f.m.scale.setScalar(1.1 - age * 1.8);
    }
    this.flags.forEach((f, i) => (f.rotation.z = Math.sin(time * 1.5 + i * 1.9) * (0.1 + busy * 0.22)));
  }
}
