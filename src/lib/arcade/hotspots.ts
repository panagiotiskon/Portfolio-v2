import * as THREE from "three";
import { GAME, TIMELINE, type StopId } from "../en-garde/content";
import type { Cast } from "./cast";
import { BOARD_Z, JOB_BOARDS, type Hall } from "./hall";
import type { Mat } from "./ps1";
import type { Hit } from "./stages";

type Area = {
  on: THREE.Object3D;
  size: [width: number, height: number, depth: number];
  center: [number, number, number];
  hit: Hit;
  glowing: THREE.Object3D[];
  activeOn?: (stage: StopId) => boolean;
};
type Hotspot = { mesh: THREE.Mesh; hit: Hit; materials: Mat[]; activeOn?: Area["activeOn"] };

function materialsOf(objects: THREE.Object3D[]) {
  const materials = new Set<Mat>();
  for (const object of objects) {
    object.traverse((child) => {
      const material = (child as THREE.Mesh).material as Mat | undefined;
      if (material?.uniforms) materials.add(material);
    });
  }
  return [...materials];
}

export class Hotspots {
  private all: Hotspot[];
  private highlighted: Hotspot | null = null;
  private raycaster = new THREE.Raycaster();

  constructor(scene: THREE.Scene, hall: Hall, cast: Cast) {
    this.all = [...this.peopleAreas(cast), ...this.hallAreas(hall), this.crowdArea(scene)].map((area) => this.makeHotspot(area));
  }

  private peopleAreas(cast: Cast): Area[] {
    const panos = cast.panos.rig.root;
    const bug = cast.bug.rig.root;
    const referee = cast.referee.root;
    return [
      {
        on: panos,
        size: [0.9, 1.9, 0.9],
        center: [0, 0.95, 0],
        hit: { stop: "about", act: "panos", tip: GAME.stops.about.thing },
        glowing: [panos],
      },
      { on: bug, size: [1.1, 1.7, 1.1], center: [0, 0.85, 0], hit: { act: "bug", tip: "The Bug" }, glowing: [bug] },
      {
        on: referee,
        size: [0.8, 1.9, 0.8],
        center: [0, 0.95, 0],
        hit: { act: "referee", tip: "The referee" },
        glowing: [referee],
      },
    ];
  }

  private hallAreas({ boards, big, table, trophies, duck, podium }: Hall): Area[] {
    const { experience, projects, trophies: trophyStop, contact } = GAME.stops;
    const boardAreas = boards.map((board, i): Area => {
      const job = JOB_BOARDS.indexOf(i);
      return {
        on: board,
        size: [3.05, 1, 0.3],
        center: [0, 0.5, 0],
        hit: { stop: "experience", job: job < 0 ? undefined : job, tip: experience.thing },
        glowing: [board],
      };
    });
    const trophyAreas = trophies.map((trophy, row): Area => ({
      on: trophy,
      size: [0.34, 0.6, 0.36],
      center: [0, 0.3, 0],
      hit: { row, tip: TIMELINE[row].title },
      glowing: [trophy],
      activeOn: (stage) => stage === "trophies",
    }));
    return [
      ...boardAreas,
      {
        on: big,
        size: [6.6, 4.6, 0.8],
        center: [0, 0.3, 0],
        hit: { stop: "projects", act: "screen", tip: projects.thing },
        glowing: [big],
      },
      {
        on: table,
        size: [3.5, 1.9, 1.1],
        center: [0, 0.95, 0],
        hit: { stop: "trophies", tip: trophyStop.thing },
        glowing: [table],
        activeOn: (stage) => stage !== "trophies",
      },
      ...trophyAreas,
      {
        on: duck,
        size: [0.8, 0.8, 0.8],
        center: [0, 0.3, 0],
        hit: { act: "duck", tip: "Third place: the rubber duck" },
        glowing: [duck],
      },
      {
        on: podium,
        size: [3.8, 1.5, 1.3],
        center: [0, 0.7, 0],
        hit: { stop: "contact", tip: contact.thing },
        glowing: podium.children.filter((child) => child !== duck),
        activeOn: (stage) => stage !== "contact",
      },
    ];
  }

  private crowdArea(scene: THREE.Scene): Area {
    return { on: scene, size: [26, 5, 6], center: [0, 3.4, BOARD_Z - 4.5], hit: { act: "crowd", tip: "The crowd" }, glowing: [] };
  }

  private makeHotspot({ on, size, center, hit, glowing, activeOn }: Area): Hotspot {
    const materials = materialsOf(glowing);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size));
    mesh.visible = false;
    mesh.position.set(...center);
    on.add(mesh);
    return { mesh, hit, materials, activeOn };
  }

  pick(x: number, y: number, lens: THREE.Camera, stage: StopId): Hotspot | null {
    const active = this.all.filter(({ activeOn }) => !activeOn || activeOn(stage));
    this.raycaster.setFromCamera(new THREE.Vector2(x, y), lens);
    const [nearest] = this.raycaster.intersectObjects(
      active.map(({ mesh }) => mesh),
      false,
    );
    return active.find(({ mesh }) => mesh === nearest?.object) ?? null;
  }

  highlight(hotspot: Hotspot | null) {
    if (hotspot === this.highlighted) return false;
    this.setGlow(this.highlighted, 0);
    this.setGlow(hotspot, 1);
    this.highlighted = hotspot;
    return true;
  }

  private setGlow(hotspot: Hotspot | null, glow: 0 | 1) {
    for (const material of hotspot?.materials ?? []) material.uniforms.uHi.value = glow;
  }
}
