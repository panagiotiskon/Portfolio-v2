import * as THREE from "three";
import { PISTE_LIFT } from "./hall";
import { mat, U, type Mat, type Screen } from "./ps1";
import type { Rig } from "./rig";
import { flare, rnd } from "./tex";

const SPARK_COUNT = 14;
const TRAIL_SEGMENTS = 8;
const VERTICES_PER_SEGMENT = 6;
const NUMBERS_PER_BLADE = 6;
const TIP = 3;
const HILT = 0;

type Spark = { mesh: THREE.Mesh; velocity: THREE.Vector3; life: number };
type Trail = { mesh: THREE.Mesh; blades: number[]; tint: [number, number, number] };

function paintWhite(geometry: THREE.BufferGeometry) {
  const colours = new Float32Array(geometry.attributes.position.count * 3).fill(1);
  return geometry.setAttribute("color", new THREE.BufferAttribute(colours, 3));
}

export function makeShadow() {
  const geometry = paintWhite(new THREE.CircleGeometry(0.46, 8).rotateX(-Math.PI / 2));
  const material = mat({ color: "#1a1046", lit: 0, fog: 0.6 });
  // a screen-door shadow: every other pixel
  material.fragmentShader = material.fragmentShader.replace(
    "vec4 c = vec4(vL, 1.);",
    "if (mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.) < .5) discard; vec4 c = vec4(vL, 1.);",
  );
  return new THREE.Mesh(geometry, material);
}

export class Effects {
  private star: THREE.Mesh;
  private starGlow = 0;
  private sparks: Spark[] = [];
  private panosTrail: Trail;
  /** The Bug's own, for one cut. */
  private bugTrail: Trail;
  private whiteFlash = 0;
  private inkSeconds = 0;

  constructor(
    private scene: THREE.Scene,
    private film: Screen["u"],
  ) {
    this.star = new THREE.Mesh(paintWhite(new THREE.PlaneGeometry(1, 1)), mat({ map: flare(), add: true, lit: 0 }));
    (this.star.material as Mat).depthTest = false;
    this.star.renderOrder = 5;
    scene.add(this.star);
    for (let i = 0; i < SPARK_COUNT; i++) this.sparks.push(this.makeSpark(i % 3 ? "#ffe36b" : "#ffffff"));
    this.panosTrail = this.makeTrail([0.35, 1, 0.55]);
    this.bugTrail = this.makeTrail([1, 0.3, 0.4]);
  }

  private makeSpark(color: string): Spark {
    const mesh = new THREE.Mesh(paintWhite(new THREE.BoxGeometry(0.05, 0.05, 0.05)), mat({ color, lit: 0, fog: 0 }));
    mesh.visible = false;
    this.scene.add(mesh);
    return { mesh, velocity: new THREE.Vector3(), life: 0 };
  }

  private makeTrail(tint: Trail["tint"]): Trail {
    const vertexCount = TRAIL_SEGMENTS * VERTICES_PER_SEGMENT;
    const emptyAttribute = (size: number) => new THREE.BufferAttribute(new Float32Array(vertexCount * size), size);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", emptyAttribute(3));
    geometry.setAttribute("color", emptyAttribute(3));
    geometry.setAttribute("normal", emptyAttribute(3));
    geometry.setAttribute("uv", emptyAttribute(2));
    const mesh = new THREE.Mesh(geometry, mat({ add: true, lit: 0, side: THREE.DoubleSide }));
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    return { mesh, blades: [], tint };
  }

  photo() {
    this.whiteFlash = 1;
    this.film.uWhite.value = 1;
  }
  blink() {
    this.whiteFlash = 0.7;
  }
  printInInk() {
    this.inkSeconds = 0.14;
  }

  stepFilm(dt: number, realDt: number) {
    this.whiteFlash = Math.max(0, this.whiteFlash - dt * 3.4);
    this.inkSeconds = Math.max(0, this.inkSeconds - realDt);
    this.film.uInk.value = this.inkSeconds > 0 ? 1 : 0;
    this.film.uWhite.value = this.whiteFlash;
  }

  burst(at: THREE.Vector3, time: number, power = 1.5, color = "#ffffff") {
    U.uFlashCol.value.set(color);
    U.uFlash.value.set(at.x, at.y, at.z + 0.4, power);
    this.star.position.copy(at);
    this.starGlow = 1;
    this.sparks.forEach((spark, i) => {
      const angle = rnd(i + Math.floor(time * 100)) * 6.28;
      const speed = 1.4 + rnd(i * 3 + 1) * 2.6;
      spark.mesh.position.copy(at);
      spark.mesh.scale.setScalar(1);
      spark.velocity.set(Math.cos(angle) * speed, Math.sin(angle) * speed + 1, rnd(i * 9) * 2 - 0.6);
      spark.life = 0.55 + rnd(i) * 0.3;
    });
  }

  dim() {
    this.starGlow = 0;
    U.uFlash.value.w = 0;
  }

  crossedBlades(time: number, reducedMotion: boolean, panosPushes: boolean) {
    const height = 1.6 + PISTE_LIFT;
    const flicker = Math.abs(Math.sin(time * 7));
    this.star.position.set(0.04, height, 0.16);
    this.starGlow = reducedMotion ? 0.42 : 0.36 + 0.12 * flicker + (panosPushes ? 0.08 : 0);
    U.uFlash.value.set(0, height, 0.9, reducedMotion ? 0.4 : 0.35 + 0.2 * flicker);
  }

  grind(at: THREE.Vector3, time: number) {
    const sparkNumber = Math.floor(time * 24);
    const flash = U.uFlash.value;
    this.star.position.copy(at);
    this.starGlow = Math.max(this.starGlow, 0.16 + rnd(sparkNumber) * 0.14);
    U.uFlashCol.value.set("#ffe0a0");
    flash.set(at.x, at.y, at.z + 0.35, Math.max(flash.w, 0.55 + rnd(sparkNumber + 7) * 0.35));

    const spark = this.sparks[sparkNumber % this.sparks.length];
    if (spark.life > 0.1) return false;
    spark.mesh.position.copy(at);
    spark.mesh.scale.setScalar(0.45);
    spark.velocity.set((rnd(sparkNumber * 3) - 0.5) * 2.4, 0.6 + rnd(sparkNumber * 5) * 1.6, -rnd(sparkNumber * 7) * 1.2);
    spark.life = 0.45;
    return sparkNumber % 3 === 0;
  }

  glint(rig: Rig, progress: number) {
    this.star.position.copy(rig.hilt).lerp(rig.tip, progress);
    this.starGlow = 0.12 + Math.sin(progress * Math.PI) * 0.12;
  }

  step(dt: number, time: number, options: { reducedMotion: boolean; onTitle: boolean; lens: THREE.Camera }) {
    this.stepStar(dt, time, options);
    for (const spark of this.sparks) this.stepSpark(spark, dt);
  }

  private stepStar(
    dt: number,
    time: number,
    { reducedMotion, onTitle, lens }: { reducedMotion: boolean; onTitle: boolean; lens: THREE.Camera },
  ) {
    this.star.visible = this.starGlow > 0.03;
    this.star.scale.setScalar(Math.max(0.001, this.starGlow) * (onTitle ? 1.5 : 2.1));
    this.star.quaternion.copy(lens.quaternion);
    this.star.rotateZ(reducedMotion ? 0 : Math.floor(time * 12) * 0.13);
    if (onTitle) return;
    this.starGlow = Math.max(0, this.starGlow - dt * 4.2);
    U.uFlash.value.w = Math.max(0, U.uFlash.value.w - dt * 9);
  }

  private stepSpark(spark: Spark, dt: number) {
    spark.life -= dt;
    spark.mesh.visible = spark.life > 0;
    if (spark.life <= 0) return;
    spark.velocity.y -= dt * 7;
    spark.mesh.position.addScaledVector(spark.velocity, dt);
    spark.mesh.rotation.x += dt * 9;
  }

  drawTrails(panos: Rig, panosFights: boolean, bug: Rig, bugSlashes: boolean) {
    this.drawTrail(this.panosTrail, panos, panosFights);
    this.drawTrail(this.bugTrail, bug, bugSlashes);
  }

  private drawTrail({ mesh, blades, tint }: Trail, { hilt, tip }: Rig, visible: boolean) {
    mesh.visible = visible;
    if (!visible) {
      blades.length = 0;
      return;
    }
    blades.unshift(hilt.x, hilt.y, hilt.z, tip.x, tip.y, tip.z);
    blades.length = Math.min(blades.length, (TRAIL_SEGMENTS + 1) * NUMBERS_PER_BLADE);

    const { position, color } = mesh.geometry.attributes as Record<string, THREE.BufferAttribute>;
    const oldest = blades.length / NUMBERS_PER_BLADE - 1;
    const [red, green, blue] = tint;
    for (let segment = 0; segment < TRAIL_SEGMENTS; segment++) {
      const newer = Math.min(segment, oldest) * NUMBERS_PER_BLADE;
      const older = Math.min(segment + 1, oldest) * NUMBERS_PER_BLADE;
      const brightness = (1 - segment / TRAIL_SEGMENTS) * 0.55;
      const corners = [
        [newer, HILT],
        [newer, TIP],
        [older, TIP],
        [newer, HILT],
        [older, TIP],
        [older, HILT],
      ];
      corners.forEach(([blade, end], corner) => {
        const vertex = segment * VERTICES_PER_SEGMENT + corner;
        const start = blade + end;
        const glow = end === TIP ? brightness : brightness * 0.2;
        position.setXYZ(vertex, blades[start], blades[start + 1], blades[start + 2]);
        color.setXYZ(vertex, glow * red, glow * green, glow * blue);
      });
    }
    position.needsUpdate = true;
    color.needsUpdate = true;
  }
}
