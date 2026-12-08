import * as THREE from "three";
import { bg, merged, worldUV, type Textures } from "./kit";
import type { BuildingModel, BuildingSize, FloorEntry } from "./model";
import { apron, gableEnds, gableRoof, lowMats, pane, rollerDoor } from "./lowrise";
import { finishFloor, floorMats, newParts } from "./parts";

// อาคาร 3 (CR-030) from p.1 of `attachments/building plan/3-อาคาร 3.pdf`: a long single-storey shed under a
// low metal gable roof; the east half (WPS / RMC Metro offices on the plan) has a glazed front with a blue
// fascia band, the west half (RMC Excellence workshop) roller doors at the front, offices behind with a
// window band; the WPS store has roller doors at the back. 72 × 17 m on 4.5 m bays (rows 3 + 4 + 5 + 5).
// CR-069: floor 2 (plan sheet A-07, RMC Metro) — a 36 × 10 m office storey on a deck over the east half, plan
// x 36–72 / z 7–17 (the front); the gable roof then covers the west half only. With 1 floor the shape is unchanged.

const B3 = { floorHeight: 6, overhang: 0.9, rise: 1.6, cladding: 0xf1f0eb, frame: 0x3a4046 } as const;
/** CR-069 floor 2: footprint in plan metres, storey height. */
const UP = { x: 36, z: 7, w: 36, d: 10, h: 3.6 } as const;

type Spec = typeof B3 & BuildingSize;

/** Floor 2, built around its own centre; the group is moved over its plan position (the engine lifts only y). */
function upperFloor(tex: Textures, s: Spec, blueMat: THREE.Material): FloorEntry {
  const { width: W, depth: D, floorHeight: FH } = s;
  const { w, d, h } = UP;
  const cx = UP.x + w / 2 - W / 2, cz = UP.z + d / 2 - D / 2;
  const M = floorMats(tex, B3.cladding, B3.frame), g = new THREE.Group(), parts = newParts();
  // deck over the east half of the shed roof (local coordinates), with a parapet on its open back and east edges
  const deckD = D + 0.4, deckZ = -cz;
  parts.C.push(bg(W / 2 + 0.4, 0.3, deckD, 0, FH, deckZ));
  const backZ = deckZ - deckD / 2 + 0.08, openD = -d / 2 - backZ;
  parts.C.push(bg(W / 2 + 0.4, 0.9, 0.15, 0, FH + 0.3, backZ), bg(0.15, 0.9, openD, w / 2 + 0.12, FH + 0.3, backZ + openD / 2));
  // the office box: window band all round, mullions on the long sides, blue fascia at the front
  parts.C.push(bg(w, h - 0.3, d, 0, FH + 0.3, 0));
  const y = FH + 1.2, bh = 1.6;
  pane(w, d, "front", -w / 2 + 0.6, w / 2 - 0.6, y, bh, parts.G);
  pane(w, d, "back", -w / 2 + 0.6, w / 2 - 0.6, y, bh, parts.G);
  pane(w, d, "left", -d / 2 + 0.6, d / 2 - 0.6, y, bh, parts.G);
  pane(w, d, "right", -d / 2 + 0.6, d / 2 - 0.6, y, bh, parts.G);
  for (let x = -w / 2 + 0.6; x <= w / 2 - 0.6 + 1e-3; x += 2.25) parts.T.push(bg(0.07, bh, 0.1, x, y, d / 2 + 0.05), bg(0.07, bh, 0.1, x, y, -d / 2 - 0.05));
  g.add(merged([worldUV(bg(w, 0.5, 0.2, 0, FH + h - 0.75, d / 2 + 0.1))], blueMat));
  const floor = finishFloor({ width: w, depth: d, floorHeight: h, overhang: s.overhang }, 2, FH, g, M, parts);
  g.position.set(cx, 0, cz);
  return floor;
}

function buildBuildingThree(tex: Textures, s: Spec, surroundings = true) {
  const { width: W, depth: D, floorHeight: FH, overhang: OH, rise } = s;
  const upper = s.floors >= 2;
  const root = new THREE.Group();
  if (surroundings) root.add(apron(tex, W, D, [[-W / 2 - 6, 8, 1.1], [W / 2 + 5, 6, 1], [-W / 2 - 4, -9, 1.2], [W / 2 + 6, -8, 1]]));

  const M = floorMats(tex, B3.cladding, B3.frame), L = lowMats(tex), g = new THREE.Group();
  const parts = newParts(), blue: THREE.BufferGeometry[] = [], doors: THREE.BufferGeometry[] = [];
  parts.C.push(bg(W + 0.4, 0.3, D + 0.4, 0, 0, 0), bg(W, FH - 0.3, D, 0, 0.3, 0));
  // front: workshop doors on the west half, glazed offices with a blue band on the east half
  for (const x of [-30, -21, -12, -3]) rollerDoor(D, "front", x, 4.6, 4.4, doors);
  pane(W, D, "front", 0.6, W / 2 - 0.6, 0.9, 2.6, parts.G);
  for (let x = 0.6; x <= W / 2 - 0.6 + 1e-3; x += 2.25) parts.T.push(bg(0.08, 2.6, 0.1, x, 0.9, D / 2 + 0.05));
  blue.push(bg(W / 2, 1.4, 0.2, W / 4, FH - 1.6, D / 2 + 0.1), bg(W / 2, 0.6, 0.15, W / 4, 0.3, D / 2 + 0.08));
  // back: office window band on the west half, store doors on the east half
  pane(W, D, "back", -W / 2 + 0.8, -0.8, 1.1, 1.4, parts.G);
  for (const x of [8, 18, 28]) rollerDoor(D, "back", x, 4.6, 4.6, doors);
  // side windows (high strip) and the gutter line
  pane(W, D, "left", -D / 2 + 1, D / 2 - 1, FH - 1.8, 0.9, parts.G);
  pane(W, D, "right", -D / 2 + 1, D / 2 - 1, FH - 1.8, 0.9, parts.G);
  parts.T.push(bg(W + 2 * OH, 0.18, 0.2, 0, FH - 0.1, D / 2 + OH), bg(W + 2 * OH, 0.18, 0.2, 0, FH - 0.1, -D / 2 - OH));
  g.add(merged(blue.map((b) => worldUV(b)), L.blue), merged(doors, L.door));
  const floors = [finishFloor(s, 1, 0, g, M, parts)];
  if (upper) floors.push(upperFloor(tex, s, L.blue));
  for (const f of floors) root.add(f.group);

  // roof: over the whole shed, or (CR-069) over the west half plus a flat roof on floor 2
  const roof = new THREE.Group(), sheets: THREE.BufferGeometry[] = [], ends: THREE.BufferGeometry[] = [];
  const rw = upper ? W / 2 : W, rx = upper ? -W / 4 : 0;
  gableRoof(rw, D, FH, rise, OH, sheets);
  gableEnds(rw, D, FH, rise, ends);
  for (const x of [...sheets, ...ends]) x.translate(rx, 0, 0);
  roof.add(merged(sheets, L.roofMetal), merged(ends, M.c.clone()));
  if (upper) {
    const cx = UP.x + UP.w / 2 - W / 2, cz = UP.z + UP.d / 2 - D / 2, top = FH + UP.h;
    roof.add(merged([worldUV(bg(UP.w + 1.2, 0.25, UP.d + 1.2, cx, top, cz))], L.roofMetal),
      merged([worldUV(bg(UP.w + 0.2, 0.5, UP.d + 0.2, cx, top - 0.3, cz))], M.c.clone()));
  }
  root.add(roof);
  return { root, floors, roof };
}

/** CR-030 registry entry `b3`. */
export const model: BuildingModel = {
  floorHeight: B3.floorHeight,
  overhang: B3.overhang,
  plan: {
    bay: 4.5, rows: [3, 4, 5, 5], core: () => [], entrance: null, reception: null, plants: [],
    // CR-069: floor 2 covers only the east-front part of the 72 × 17 plan
    outline: (level) => (level === 2 ? [[[UP.x, UP.z], [UP.x + UP.w, UP.z], [UP.x + UP.w, UP.z + UP.d], [UP.x, UP.z + UP.d]]] : undefined),
  },
  build: (tex, size, opts) => buildBuildingThree(tex, { ...B3, ...size }, opts?.surroundings ?? true),
};
