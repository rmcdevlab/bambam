import * as THREE from "three";
import { bg, merged, worldUV, type Textures } from "./kit";
import type { BuildingModel, BuildingSize, BuiltBuilding } from "./model";
import { apron, buildLow, type LowSpec } from "./lowrise";

// อาคาร Riverside 1 (CR-031) from `7-อาคาร Riverside 1.pdf`: two storeys, white walls with window bands, a pale pitched roof and the green canopy walkway along the front; 24 × 8.5 m on 3 m bays (rows 2.5 + 3.5 + 2.5). Built by the shared low-rise shape (`lowrise.ts`).
// CR-070: the shared toilets towards Riverside 2 belong to this building. The footprint (floor-1 plan) is 24 × 18.5 m:
// a 10 m gap at the back (plan z 0–10, Riverside 2's wall at z 0) with ห้องน้ำชาย (x 0–4) and ห้องน้ำหญิง (x 18.5–22.5),
// z 1.6–8.4, and the covered walkway between them (x 6–15); the building itself at z 10–18.5 (floor 2 keeps 24 × 8.5).

const SPEC: LowSpec = {
  floorHeight: 3.6, overhang: 0.9, cladding: 0xf3f3ef, frame: 0x2e3a33,
  roof: { kind: "gable", rise: 1.6, color: 0x9fb4bf, metal: true },
  band: { y: 1.0, h: 1.6 },
  accent: 0x2f7d4f,
  trees: [[-16, 6, 1], [16, 7, 1.1], [0, -9, 1]],
  extra: (s, p, accent) => {
    accent.push(new THREE.BoxGeometry(s.width + 2, 0.2, 2.6).translate(0, 2.9, s.depth / 2 + 1.5));
    for (let x = -s.width / 2; x <= s.width / 2 + 1e-3; x += 4) p.T.push(new THREE.BoxGeometry(0.15, 2.8, 0.15).translate(x, 1.4, s.depth / 2 + 2.6));
  },
};

/** The building's own depth and the gap behind it (plan metres). */
const MAIN_D = 8.5, GAP = 10;
/** Toilet blocks (plan x, z, w, d) and the covered walkway between them. */
const TOILETS = [{ label: "ห้องน้ำชาย", x: 0 }, { label: "ห้องน้ำหญิง", x: 18.5 }].map((t) => ({ ...t, z: 1.6, w: 4, d: 6.8 }));
const WALK = { x: 6, z: 0, w: 9, d: GAP };

/** Toilet blocks, the walkway canopy and its paving; plan (x, z) → model (x − W/2, z − D/2). */
function annex(tex: Textures, W: number, D: number) {
  const g = new THREE.Group();
  const X = (x: number) => x - W / 2, Z = (z: number) => z - D / 2, H = 3.2;
  const walls: THREE.BufferGeometry[] = [], dark: THREE.BufferGeometry[] = [], green: THREE.BufferGeometry[] = [], roofs: THREE.BufferGeometry[] = [];
  for (const t of TOILETS) {
    const cx = X(t.x + t.w / 2), cz = Z(t.z + t.d / 2);
    walls.push(bg(t.w, H, t.d, cx, 0, cz));
    roofs.push(bg(t.w + 0.5, 0.22, t.d + 0.5, cx, H, cz)); // flat roof slab, the building's roof colour
    // high louvre band on both long sides, the door towards the walkway
    for (const s of [-1, 1]) dark.push(bg(0.06, 0.45, t.d - 1.2, cx + s * (t.w / 2 + 0.03), H - 0.85, cz));
    const door = t.x < WALK.x ? X(t.x + t.w) + 0.03 : X(t.x) - 0.03;
    dark.push(bg(0.06, 2.1, 1.0, door, 0, cz));
  }
  // walkway: paving, posts along both sides, a green roof like the front canopy
  const wx = X(WALK.x + WALK.w / 2), wz = Z(WALK.z + WALK.d / 2);
  walls.push(bg(WALK.w, 0.06, WALK.d, wx, 0, wz));
  for (const x of [WALK.x + 0.2, WALK.x + WALK.w - 0.2]) for (let z = WALK.z + 0.4; z <= WALK.z + WALK.d - 0.3; z += (WALK.d - 0.7) / 3) dark.push(bg(0.15, 2.8, 0.15, X(x), 0, Z(z)));
  green.push(bg(WALK.w + 0.6, 0.2, WALK.d, wx, 2.8, wz));
  g.add(merged(walls.map((x) => worldUV(x)), new THREE.MeshStandardMaterial({ map: tex.concrete, color: SPEC.cladding, roughness: 0.93, envMapIntensity: 0.55 })));
  g.add(merged(dark, new THREE.MeshStandardMaterial({ color: SPEC.frame, metalness: 0.75, roughness: 0.35, envMapIntensity: 0.9 })));
  g.add(merged(roofs, new THREE.MeshStandardMaterial({ color: SPEC.roof.color, metalness: 0.55, roughness: 0.45, envMapIntensity: 0.6 })));
  g.add(merged(green.map((x) => worldUV(x)), new THREE.MeshStandardMaterial({ map: tex.concrete, color: SPEC.accent, roughness: 0.6 })));
  return g;
}

function build(tex: Textures, size: BuildingSize, surroundings: boolean): BuiltBuilding {
  // a footprint deeper than the building holds the toilet gap (CR-070); without it the building fills the footprint
  const gap = size.depth >= MAIN_D + GAP - 0.01;
  const dz = gap ? (size.depth - MAIN_D) / 2 : 0;
  const built = buildLow(tex, { ...SPEC, ...size, depth: gap ? MAIN_D : size.depth }, false);
  for (const c of built.root.children) c.position.z += dz;
  if (gap) built.root.add(annex(tex, size.width, size.depth));
  if (surroundings) {
    const at = SPEC.trees.map(([x, z, s]): [number, number, number] => [x, z < 0 && gap ? -size.depth / 2 - 3 : z + dz, s]);
    built.root.add(apron(tex, size.width, size.depth, at));
  }
  return built;
}

/** CR-031 registry entry `b7`. */
export const model: BuildingModel = {
  floorHeight: SPEC.floorHeight,
  overhang: SPEC.overhang,
  plan: {
    bay: 3, rows: [2.5, 3.5, 2.5], entrance: null, reception: null, plants: [],
    core: (level) => level === 1
      ? [{ label: "บันได", x: 0.2, z: GAP + 0.2, w: 2.6, d: 4, kind: "stairs" }, ...TOILETS.map((t) => ({ ...t, kind: "tile" as const }))]
      : [{ label: "บันได", x: 0.2, z: 0.2, w: 2.6, d: 4, kind: "stairs" }],
    // CR-070: floor 1 = the building behind the toilet gap
    levelRows: (level) => (level === 1 ? [GAP, 2.5, 3.5, 2.5] : undefined),
    outline: (level) => level === 1
      ? [[[0, GAP], [24, GAP], [24, GAP + MAIN_D], [0, GAP + MAIN_D]], ...TOILETS.map((t) => [[t.x, t.z], [t.x + t.w, t.z], [t.x + t.w, t.z + t.d], [t.x, t.z + t.d]] as [number, number][])]
      : undefined,
    walkways: (level) => (level === 1 ? [[[WALK.x, WALK.z], [WALK.x + WALK.w, WALK.z], [WALK.x + WALK.w, WALK.z + WALK.d], [WALK.x, WALK.z + WALK.d]]] : []),
  },
  build: (tex, size, opts) => build(tex, size, opts?.surroundings ?? true),
};
