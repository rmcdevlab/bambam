import * as THREE from "three";
import { bg, merged, type Textures } from "./kit";
import type { BuildingModel, BuildingSize, BuiltBuilding } from "./model";
import { apron } from "./lowrise";
import { finishFloor, floorMats, newParts } from "./parts";

// โกดังประตู 4 (CR-071) from the owner's plan (7 bays × 6 m, 8 m deep, 336 m²) and photo: a long shed with a low
// mono-pitch metal roof falling to the front (the yard, sand pile side); the back faces the highway wall. Bays 1–2
// (Marketing and Branding — Silo equipment, อรพรรณ — oil tanks) and bay 3 are open between white concrete posts with
// a block wall behind, bay 3 fenced; bays 4–7 (WPS) are closed: white lower panels in steel frames under grey metal
// sheet. Plan x 0–42 left to right seen from the yard, z 0 = back. Origin = footprint centre, Y up, metres, front = +z.
// Site budget (D-130, ≤ 60 draw calls a side): only two material looks — white concrete (C) and light metal (L, the
// roof too), so the site version is two draw calls.

const EH = 4.4;
const RISE = 0.9;
const BAY = 6;
const CLOSED = 18; // bays 4–7 from here
const COL = { white: 0xeeede8, frame: 0x6f767c, metal: 0xd2d5d3 };

function build(tex: Textures, size: BuildingSize, surroundings: boolean): BuiltBuilding {
  const { width: W, depth: D } = size;
  const X = (x: number) => x - W / 2;
  const root = new THREE.Group();
  if (surroundings) root.add(apron(tex, W, D, [[-W / 2 - 5, 2, 1], [W / 2 + 4, -3, 0.9]]));

  const M = floorMats(tex, COL.white, COL.frame), g = new THREE.Group(), p = newParts();
  const hAt = (z: number) => EH + RISE * (0.5 - z / D); // underside of the roof at depth z (centred)
  p.C.push(bg(W + 0.3, 0.2, D + 0.3, 0, 0, 0));
  // posts on every bay line, front and back; a rafter over each line
  for (let x = 0; x <= W + 1e-3; x += BAY) {
    for (const z of [-D / 2 + 0.15, D / 2 - 0.15]) p.C.push(bg(0.3, hAt(z), 0.3, X(x), 0, z));
    const len = Math.hypot(D, RISE);
    p.L.push(new THREE.BoxGeometry(0.15, 0.3, len).rotateX(Math.atan(RISE / D)).translate(X(x), EH + RISE / 2 - 0.2, 0));
  }
  p.L.push(bg(W, 0.3, 0.2, 0, EH - 0.3, D / 2 - 0.15), bg(W, 0.3, 0.2, 0, EH + RISE - 0.3, -D / 2 + 0.15));
  // block wall behind the open bays; the closed part: back, right end and the partition to bay 3 up to the roof
  p.C.push(bg(CLOSED, 2.4, 0.2, X(CLOSED / 2), 0.2, -D / 2 + 0.1));
  const shut = W - CLOSED;
  p.L.push(bg(shut, hAt(-D / 2) - 0.2, 0.15, X(CLOSED + shut / 2), 0.2, -D / 2 + 0.08));
  for (const x of [CLOSED, W]) p.L.push(bg(0.15, EH - 0.2, D - 0.3, X(x), 0.2, 0));
  // the closed front: white lower panels in steel frames, grey sheet above
  const zf = D / 2 - 0.08;
  p.C.push(bg(shut, 2.6, 0.12, X(CLOSED + shut / 2), 0.2, zf));
  p.L.push(bg(shut, EH - 2.8, 0.12, X(CLOSED + shut / 2), 2.8, zf));
  for (let x = CLOSED; x <= W + 1e-3; x += 3) p.L.push(bg(0.12, 2.6, 0.18, X(x), 0.2, zf + 0.04));
  p.L.push(bg(shut, 0.14, 0.18, X(CLOSED + shut / 2), 2.75, zf + 0.04), bg(shut, 0.1, 0.18, X(CLOSED + shut / 2), 0.2, zf + 0.04));
  // oil tank in bay 2 (อรพรรณ) on two saddles
  p.L.push(new THREE.CylinderGeometry(0.8, 0.8, 3, 14).rotateZ(Math.PI / 2).translate(X(9), 1.25, -0.5));
  for (const dx of [-1, 1]) p.L.push(bg(0.2, 0.5, 1.2, X(9) + dx, 0.2, -0.5));

  // steel fence in front of bay 3: posts, two rails, thin bars
  const fx = X(CLOSED - BAY), fz = D / 2 - 0.1;
  for (let x = 0; x <= BAY + 1e-3; x += 0.5) p.L.push(bg(x % 1.5 < 1e-3 ? 0.08 : 0.04, 2, 0.03, fx + x, 0.2, fz));
  for (const y of [0.4, 2.1]) p.L.push(bg(BAY, 0.06, 0.06, fx + BAY / 2, y, fz));

  const floor = finishFloor({ width: W, depth: D, floorHeight: EH, overhang: model.overhang }, 1, 0, g, M, p);
  root.add(floor.group);

  const roof = new THREE.Group(), oh = model.overhang, len = Math.hypot(D + 2 * oh, RISE * (1 + (2 * oh) / D));
  const sheet = new THREE.BoxGeometry(W + 2 * oh, 0.1, len).rotateX(Math.atan(RISE / D)).translate(0, EH + RISE / 2 + 0.05, 0);
  roof.add(merged([sheet], new THREE.MeshStandardMaterial({ color: COL.metal, metalness: 0.3, roughness: 0.55, envMapIntensity: 0.7 })));
  root.add(roof);
  return { root, floors: [floor], roof };
}

/** CR-071 registry entry `b20`. */
export const model: BuildingModel = {
  floorHeight: EH,
  overhang: 0.8,
  plan: { bay: BAY, rows: [8], core: () => [], entrance: null, reception: null, plants: [] },
  build: (tex, size, opts) => build(tex, size, opts?.surroundings ?? true),
};
