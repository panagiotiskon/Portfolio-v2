// The sculpted parts: heads, hands, shoes, the Bug. Made by tools/sculpt.py, packed in one binary.
import * as THREE from "three";

export type PartName =
  | "panos-head" | "panos-hair" | "referee-head" | "referee-hair" | "glove" | "hand" | "ref-hand" | "shoe" | "ref-shoe"
  | "bug-fist" | "bug-hand" | "bug-shoe" | "bug-body";
export type Kit = { parts: Record<PartName, THREE.BufferGeometry>; faces: { panos: THREE.Texture; referee: THREE.Texture } };
export type KitUrls = { bin: string; panos: string; referee: string };

type Entry = { name: PartName; v: number; i: number; lo: number[]; hi: number[]; at: number };

export function unpack(buf: ArrayBuffer) {
  const len = new DataView(buf).getUint32(0, true);
  const list = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))) as Entry[];
  const parts = {} as Kit["parts"];
  for (const e of list) {
    let at = 4 + len + e.at;
    const n3 = e.v * 3;
    const q = new Uint16Array(buf, at, n3);
    const pos = new Float32Array(n3);
    for (let i = 0; i < n3; i++) pos[i] = e.lo[i % 3] + (q[i] / 65535) * (e.hi[i % 3] - e.lo[i % 3]);
    at += n3 * 2;
    const uv = Float32Array.from(new Uint16Array(buf, at, e.v * 2), (x) => (x / 65535) * 2);
    at += e.v * 4;
    const index = new Uint16Array(buf, at, e.i).slice();
    at += e.i * 2;
    const nor = Float32Array.from(new Int8Array(buf, at, n3), (x) => x / 127);
    at += n3;
    const col = Float32Array.from(new Uint8Array(buf, at, n3), (x) => x / 255);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.setIndex(new THREE.BufferAttribute(index, 1));
    parts[e.name] = g;
  }
  return parts;
}

export async function image(url: string) {
  const img = new Image();
  img.src = url;
  await img.decode();
  const t = new THREE.Texture(img);
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

export async function loadKit(urls: KitUrls): Promise<Kit> {
  const [bin, panos, referee] = await Promise.all([
    fetch(urls.bin).then((r) => {
      if (!r.ok) throw new Error(`The sculpted parts did not load (${r.status}).`);
      return r.arrayBuffer();
    }),
    image(urls.panos),
    image(urls.referee),
  ]);
  return { parts: unpack(bin), faces: { panos, referee } };
}
