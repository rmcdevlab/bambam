import * as THREE from "three";
import { bg, merged, type Textures } from "./kit";
import type { BuildingModel, BuildingSize, BuiltBuilding } from "./model";
import { apron, gableRoof } from "./lowrise";
import { finishFloor, floorMats, newParts } from "./parts";

// CPAC Warehouse โรงตาข่าย (CR-070) from the owner's photo and the sheet "ภาพประกอบอาคารพื้นที่ติดกัน": an open steel
// shed against the left end of CPAC Warehouse 1 — rusty steel columns on a 5 m grid (rows A–B–C, 9.5 + 9.5 m), braced
// bays, roof trusses under a dark low-pitched metal gable roof, wire-mesh panels on the back and both ends, open to the
// front apron; the office container (8.4 × 3 m) of RMC Metro stands behind its left end. Footprint (plan) 55 × 22 m:
// container at plan z 0–3, shed z 3–22. Origin = footprint centre, Y up, metres, front = +z.

const EH = 5.5;
const SHED = { z0: 3, d: 19 };
const BOX = { x: 0, z: 0, w: 8.4, d: 3, h: 2.6 };
const COL = { steel: 0x5b4636, roof: 0x463a34, slab: 0xb9b9b4, box: 0xe9ebe8, net: 0x9aa3a8 };

/** A thin bar from (x1, y1) to (x2, y2) in the x–y plane at depth z (braces). */
function brace(x1: number, y1: number, x2: number, y2: number, z: number) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  return new THREE.BoxGeometry(len, 0.12, 0.12).rotateZ(Math.atan2(y2 - y1, x2 - x1)).translate((x1 + x2) / 2, (y1 + y2) / 2, z);
}

function build(tex: Textures, size: BuildingSize, surroundings: boolean): BuiltBuilding {
  const { width: W, depth: D } = size;
  const X = (x: number) => x - W / 2, Z = (z: number) => z - D / 2;
  const zb = Z(SHED.z0), zf = Z(SHED.z0 + SHED.d), zc = (zb + zf) / 2;
  const root = new THREE.Group();
  if (surroundings) root.add(apron(tex, W, D, [[-W / 2 - 6, 4, 1], [W / 2 + 5, -6, 1.1], [-8, -D / 2 - 4, 1]]));

  const M = floorMats(tex, COL.slab, COL.steel), g = new THREE.Group(), p = newParts();
  p.C.push(bg(W + 0.3, 0.2, SHED.d + 0.3, 0, 0, zc));
  // columns on the grid (every 5 m, both ends), rows A / B / C; eave beams; a truss chord and king post per column line
  const xs: number[] = [];
  for (let x = 0; x < W - 1e-3; x += 5) xs.push(x);
  xs.push(W);
  for (const x of xs) {
    for (const z of [zb, zc, zf]) p.T.push(bg(0.3, EH, 0.3, X(x), 0, z));
    p.T.push(bg(0.15, 0.22, SHED.d, X(x), EH - 0.4, zc), bg(0.12, 1.2, 0.12, X(x), EH - 0.2, zc));
  }
  for (const z of [zb, zf]) p.T.push(bg(W, 0.35, 0.25, 0, EH - 0.35, z));
  // X-braced bays on the back (2nd and 2nd-last) and an A-frame brace inside (photo)
  for (const [a, b] of [[xs[1], xs[2]], [xs[xs.length - 3], xs[xs.length - 2]]]) {
    p.T.push(brace(X(a), 0.3, X(b), EH - 0.5, zb), brace(X(b), 0.3, X(a), EH - 0.5, zb));
  }
  const mid = xs[3];
  p.T.push(brace(X(mid) - 2.2, 0.2, X(mid), EH - 0.5, zc), brace(X(mid) + 2.2, 0.2, X(mid), EH - 0.5, zc));

  // the office container behind the left end
  const bx = X(BOX.x + BOX.w / 2), bz = Z(BOX.z + BOX.d / 2);
  p.L.push(bg(BOX.w, BOX.h, BOX.d, bx, 0.15, bz), bg(BOX.w + 0.1, 0.1, BOX.d + 0.1, bx, BOX.h + 0.15, bz));
  p.T.push(bg(0.9, 2.0, 0.06, X(BOX.x + 1.5), 0.2, Z(BOX.z) - 0.03), bg(1.6, 0.9, 0.06, X(BOX.x + 5), 1.1, Z(BOX.z) - 0.03));
  for (let x = BOX.x + 0.6; x < BOX.x + BOX.w; x += 0.6) p.T.push(bg(0.04, BOX.h - 0.2, 0.04, X(x), 0.25, Z(BOX.z + BOX.d) + 0.02));

  // wire-mesh panels: back and both ends, 2.4 m high
  const net: THREE.BufferGeometry[] = [];
  net.push(new THREE.PlaneGeometry(W, 2.4).translate(0, 1.4, zb - 0.16));
  for (const s of [-1, 1]) net.push(new THREE.PlaneGeometry(SHED.d, 2.4).rotateY(Math.PI / 2).translate(s * (W / 2 + 0.16), 1.4, zc));
  g.add(merged(net, new THREE.MeshStandardMaterial({ color: COL.net, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false, roughness: 0.6 }), false, false));

  const floor = finishFloor({ width: W, depth: D, floorHeight: EH, overhang: model.overhang }, 1, 0, g, M, p);
  root.add(floor.group);

  const roof = new THREE.Group(), sheets: THREE.BufferGeometry[] = [];
  gableRoof(W, SHED.d, EH, 1.4, 0.8, sheets);
  roof.add(merged(sheets.map((s) => s.translate(0, 0, zc)), new THREE.MeshStandardMaterial({ color: COL.roof, metalness: 0.5, roughness: 0.55, envMapIntensity: 0.6 })));
  root.add(roof);
  return { root, floors: [floor], roof };
}

/** CR-070 registry entry `b19`. */
export const model: BuildingModel = {
  floorHeight: EH,
  overhang: 0.8,
  plan: {
    bay: 5, rows: [SHED.z0, 9.5, 9.5], core: () => [], entrance: null, reception: null, plants: [],
    outline: () => [
      [[0, SHED.z0], [55, SHED.z0], [55, SHED.z0 + SHED.d], [0, SHED.z0 + SHED.d]],
      [[BOX.x, BOX.z], [BOX.x + BOX.w, BOX.z], [BOX.x + BOX.w, BOX.z + BOX.d], [BOX.x, BOX.z + BOX.d]],
    ],
  },
  build: (tex, size, opts) => build(tex, size, opts?.surroundings ?? true),
};
