import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { rng } from "./kit";

// S29 site view ground (CR-033, re-traced from CR-032): per side the paved site, roads with kerbs (the main
// road with a dashed centre line), parking stall rows with parked cars, landscape and trees. Decorative only: no
// business data. CR-058: the small unnamed structures (guard house, food courts, store, shops) were removed.
// CR-080 (owner photo `attachments/cpac-building.png`, the entrance in front of อาคาร 1): two named landmarks come
// back, modelled on the photo — the Punthai Coffee shop (the plan's 1-SC-F box west of the IN lane) and the guard
// booth on the island between IN and OUT, with its barriers. Decorative: no site block, no data.
// 2026-11-17 map detail (owner: "look more like a real map"), generic street furniture, not surveyed: lane edge
// lines on the main road, zebra crossings where a site road meets it, street lights, the property boundary line.
//
// - ฝั่งสำนักงานใหญ่ from the site plan `attachments/building plan/5-อาคารTrialmix และ ห้องทดสอบหินทราย.pdf` p.4
//   (MAR 2025, A3 1:750), in pixels of that page rendered at 200 dpi and turned north up (2339 × 1653);
//   site metres = 0.1625 · R(−8.13°) · (px − อาคาร 1 at (1144, 499.9)) — the fit of migration 20261101000001.
// - ฝั่ง Riverside from OpenStreetMap (© OpenStreetMap contributors, ODbL — openstreetmap.org/copyright): the
//   CPAC landuse outline, roads, the parking lot and its aisles, already in site metres (fitted on the office
//   blocks 1–3, then shifted so OSM's Warehouse 1 lies on its block — same size and angle). Simplified to 1 m.
//   CR-071: the site roads and the boundary re-traced from the owner's satellite photos (main road, car park, its road,
//   the CCTC street, the north / east entrances and the landscape still OSM).
//
// Budget (D-130): everything flat is ONE unlit vertex-coloured mesh; cars, trees and street lights are one mesh
// each (instanced where repeated), the landmarks one merged mesh — five draw calls and a few thousand triangles per side,
// no textures, no shadows, nothing animated.

type Pt = readonly [number, number];
type Line = readonly Pt[];
/** A row of stalls along a → b; `side` 1 = right of a → b (seen from above, north up), −1 = left. */
type Row = { a: Pt; b: Pt; side: 1 | -1; deg: number };
/** A named landmark (CR-080): its centre, its turn (site degrees, block convention) and footprint (m). */
type Landmark = { kind: "punthai" | "guard"; at: Pt; deg: number; w: number; d: number };
type Ground = {
  property: Line;
  green: Line[];
  roads: { line: Line; w: number; main?: boolean }[];
  /** Parking aisles: a stall row on both sides. */
  aisles: Line[];
  lots: Line[];
  rows: Row[];
  trees: Pt[];
  landmarks: Landmark[];
};

export type SideCrossing = { at: Pt; to: 1 | 2; road: string };

const PLAN = { s: 0.1625, ox: 1144, oy: 499.9, c: Math.cos((-8.13 * Math.PI) / 180), n: Math.sin((-8.13 * Math.PI) / 180) };
/** Plan page px → site metres (office side). */
const plan = ([px, py]: Pt): Pt => {
  const dx = px - PLAN.ox, dy = py - PLAN.oy;
  return [PLAN.s * (PLAN.c * dx - PLAN.n * dy), PLAN.s * (PLAN.n * dx + PLAN.c * dy)];
};
const planLine = (l: Line): Line => l.map(plan);
/** A plan angle (degrees, px space) as a site rotation. */
const planDeg = (deg: number) => deg - 8.13;

const OFFICE: Ground = {
  property: planLine([[540, 595], [577, 500], [1000, 318], [1280, 432], [1382, 215], [1897, 420], [1752, 1055], [1340, 960], [1050, 842]]),
  green: [
    // landscape strips along Phiboonsongkram Road and between อาคาร 1 and the food courts
    planLine([[560, 600], [1050, 842], [1060, 822], [575, 585]]),
    planLine([[1000, 650], [1200, 705], [1205, 690], [1005, 636]]),
  ],
  roads: [
    // Phiboonsongkram Road (to Nonthaburi) curving south at the junction, and the branch along the shops
    { line: planLine([[60, 578], [400, 660], [650, 728], [830, 790], [925, 860], [975, 960], [992, 1100], [985, 1300]]), w: 20, main: true },
    { line: planLine([[930, 865], [1080, 962], [1230, 1088], [1420, 1190], [1560, 1260]]), w: 10 },
  ],
  aisles: [],
  lots: [],
  rows: [
    // the five islands of the main car park (stalls on their south side)
    { a: plan([1405, 382]), b: plan([1655, 435]), side: 1, deg: 60 },
    { a: plan([1365, 452]), b: plan([1580, 512]), side: 1, deg: 60 },
    { a: plan([1330, 540]), b: plan([1560, 603]), side: 1, deg: 60 },
    { a: plan([1282, 622]), b: plan([1540, 685]), side: 1, deg: 60 },
    { a: plan([1262, 715]), b: plan([1530, 770]), side: 1, deg: 60 },
    // double row west of อาคาร 4, the column east of อาคาร 1, the row above the tree strip
    { a: plan([1676, 605]), b: plan([1612, 830]), side: 1, deg: 60 },
    { a: plan([1676, 605]), b: plan([1612, 830]), side: -1, deg: 60 },
    { a: plan([1258, 488]), b: plan([1278, 612]), side: -1, deg: 90 },
    { a: plan([1005, 640]), b: plan([1195, 690]), side: -1, deg: 90 },
    // around อาคาร 2 and along the west fence
    { a: plan([790, 478]), b: plan([905, 530]), side: -1, deg: 60 },
    { a: plan([700, 465]), b: plan([655, 600]), side: 1, deg: 60 },
    { a: plan([925, 540]), b: plan([905, 625]), side: 1, deg: 60 },
    { a: plan([885, 612]), b: plan([860, 725]), side: 1, deg: 60 },
    { a: plan([580, 505]), b: plan([548, 590]), side: -1, deg: 90 },
  ],
  trees: [
    [800, 700], [822, 706], [845, 712], [868, 720], [972, 775], [995, 785], [1018, 795], [1040, 805], [1062, 812],
    [1030, 668], [1060, 676], [1090, 684], [1120, 692], [1150, 700], [1180, 707], [1065, 770], [1095, 778],
  ].map((p) => plan(p as unknown as Pt)),
  // CR-080: the entrance lanes run at 115° on the plan. Punthai = the 1-SC-F box (10.5 × 4.5 m), front to the IN
  // lane; the guard island (8.9 × 1.5 m) with the booth just past its north tip.
  landmarks: [
    { kind: "punthai", at: plan([910, 711.3]), deg: planDeg(115), w: 10.5, d: 4.5 },
    { kind: "guard", at: plan([956.7, 731.7]), deg: planDeg(115), w: 17, d: 4 },
  ],
};

const RIVERSIDE: Ground = {
  // 2026-11-17 (owner: "too many road lines"): only ถนนพิบูลสงคราม and the site's own roads. The two carriageways are
  // OSM's ways joined end to end (west → the bend → south). CR-071 (owner's satellite photos, 2026-12-08): the site
  // roads and the boundary re-traced from the photos (fitted on the main road, the car park and Warehouse 1 /
  // โรงตาข่าย); the OSM entrance from the north, the CCTC street, the car park road and the east entrance are kept.
  // Owner follow-up: the buildings keep their earlier blocks, so the roads keep clear of them (no street between
  // Warehouse 3 and the CCTC; the loop passes north of Warehouse 2).
  roads: [
    { line: [[-423.6, -34.2], [-308.4, 4.7], [-274.3, 16], [-83.8, 77.5], [-65.9, 85], [-54, 94.2], [-49, 104.4], [-47.8, 115.3], [-49.4, 129.5], [-53.3, 144.7], [-70.2, 178.3], [-93.3, 229.9], [-98.6, 253], [-99.5, 271], [-94.3, 307.7], [-88.3, 322.7], [-77.5, 341]], w: 9, main: true },
    { line: [[-420.6, -44.6], [-297.7, -4.9], [-263.2, 6.3], [-177.2, 33.6], [-133.4, 48.7], [-56.4, 75], [-42.1, 88.1], [-38, 95.9], [-35.2, 115.6], [-38, 139.6], [-53.4, 178.1], [-73.9, 216.7], [-80.9, 234.5], [-86.3, 259.8], [-86.5, 274.2], [-83.3, 297.5], [-79.3, 309.9], [-68.5, 331.5]], w: 9, main: true },
    // site entrances from the main road (north along the front of Warehouse 1, east)
    { line: [[-276, 154], [-266.7, 148.6], [-235.4, 133.8], [-119.1, 66.3]], w: 5 },
    { line: [[-98.6, 253], [-119.1, 249.6]], w: 5 },
    // the loop: past the front of Warehouse 2, round the centre, out to the east entrance
    { line: [[-320.6, 140.7], [-295, 146], [-276, 154], [-239.7, 171.5], [-210.2, 179.6], [-205.4, 187.4], [-209.4, 200], [-216.1, 210.3], [-218.5, 220.2], [-216.4, 230.6], [-207.3, 238.4], [-194.7, 242.5], [-183.1, 238.8], [-175.3, 230.1], [-156.1, 228.9], [-133, 238], [-119.1, 249.6]], w: 5 },
    // the CCTC street (OSM), the road west of Warehouses 2 / 3
    { line: [[-218.6, 177.4], [-240.8, 227.6]], w: 5 },
    { line: [[-320.6, 140.7], [-341.4, 173], [-361, 205.5], [-372, 231], [-376, 259], [-370, 285]], w: 5 },
    // the south road, from the west end past the sand yard to the main road
    { line: [[-370, 285], [-316.4, 290.4], [-272.4, 302.7], [-234.2, 314.8], [-203.7, 326], [-180.4, 311.8], [-157.1, 289.1], [-133.8, 274.1], [-114.4, 262.9], [-96, 246]], w: 5 },
    // the car park road along the main road
    { line: [[-142.8, 149.6], [-118.7, 136.6], [-103.6, 133.3], [-91.9, 134.7], [-81.2, 138.5], [-77.2, 142.6], [-77.1, 147.1], [-113.3, 225.3], [-119.1, 249.6]], w: 5 },
  ],
  // parking lot by the main road and its aisles
  aisles: [[[-123.9, 190.9], [-136.5, 223.2], [-132.7, 226.8], [-126.5, 228.9], [-123.4, 226.7], [-111.6, 195.7]], [[-103.6, 133.3], [-123.9, 190.9], [-102.4, 199.4]]],
  lots: [[[-142.2, 230.3], [-98.1, 128.8], [-70.6, 140.6], [-114.7, 242.1]]],
  // CR-071: the CPAC area of the owner's photo (Com.310 + the leased Com.110 areas)
  property: [[-391.8, 245.1], [-363.3, 191.5], [-344.6, 159.7], [-320.4, 133.6], [-290, 120.5], [-172, 61.5], [-112.1, 76.6], [-93.5, 85.6], [-81.4, 101.9], [-60.9, 111.2], [-57.1, 124.3], [-72, 161.6], [-94.4, 206.4], [-109.3, 234.4], [-99.9, 288.5], [-105.5, 294.1], [-131.6, 314.6], [-148.4, 312.8], [-208.1, 303.5], [-236.1, 296.1], [-309.5, 285.6]],
  // the landscape around Riverside 1–3 / อเนกประสงค์
  green: [[[-112.1, 76.6], [-127.6, 80.1], [-222.2, 132.3], [-205.6, 169.7], [-149.1, 151.2], [-103.8, 124.8], [-80.3, 114.2], [-93.5, 85.6]]],
  // cars along the street east of the CCTC (decorative)
  rows: [{ a: [-216.8, 181.4], b: [-234.8, 223.7], side: -1, deg: 90 }],
  trees: [],
  landmarks: [],
};


const GROUNDS: Record<1 | 2, Ground> = { 1: OFFICE, 2: RIVERSIDE };

/** The in-map button of each side (CR-033): a point on Phiboonsongkram Road at the side's edge. */
export const SIDE_CROSSING: Record<1 | 2, SideCrossing> = {
  1: { at: plan([760, 770]), to: 2, road: "ถนนพิบูลสงคราม" },
  2: { at: [-160, 46], to: 1, road: "ถนนพิบูลสงคราม" },
};

const C = { pave: 0xb4b8ba, green: 0xc4d4ad, kerb: 0xd2d3cd, road: 0x7e848a, line: 0xf4f3ee, lot: 0x9da2a6, fence: 0x7d8388 };
// heights keep the flat layers apart without z-fighting from far away
const Y = { pave: 0.03, green: 0.06, fence: 0.07, kerb: 0.08, road: 0.12, lot: 0.1, line: 0.18 };
const STALL = { w: 2.5, d: 5 };
/** Street lights: spacing along main / site roads and the gap from the road edge (m). */
const LIGHT = { main: 36, site: 42, gap: 1.6 };

const v3 = ([x, z]: Pt) => new THREE.Vector3(x, 0, z);

/** A road's smoothed centre line, sampled about every 4 m, with the unit tangent at each sample. */
type Track = { curve: THREE.CatmullRomCurve3; len: number; p: THREE.Vector3[]; t: THREE.Vector3[]; w: number };

function track(pts: THREE.Vector3[], w: number): Track {
  const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal");
  const len = curve.getLength(), n = Math.max(2, Math.ceil(len / 4)), p = curve.getSpacedPoints(n);
  const t = p.map((_, i) => p[Math.min(i + 1, n)].clone().sub(p[Math.max(i - 1, 0)]).normalize());
  return { curve, len, p, t, w };
}

/** A flat strip of width w along a track, `off` metres to one side of its centre line, at height y. */
function strip(k: Track, w: number, y: number, off = 0) {
  const pos: number[] = [], idx: number[] = [], n = k.p.length - 1;
  for (let i = 0; i <= n; i++) {
    const { x, z } = k.p[i], nx = -k.t[i].z, nz = k.t[i].x;
    pos.push(x + nx * (off + w / 2), y, z + nz * (off + w / 2), x + nx * (off - w / 2), y, z + nz * (off - w / 2));
    if (i < n) idx.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

const quad = (w: number, d: number, x: number, z: number, y: number, rot = 0) =>
  new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).rotateY(rot).translate(x, y, z);

/** A flat polygon (site metres) at height y. */
const area = (pts: Line, y: number) =>
  new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2).translate(0, y, 0);

function paint(g: THREE.BufferGeometry, hex: number) {
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  g.deleteAttribute("uv");
  g.deleteAttribute("normal");
  return g.index ? g.toNonIndexed() : g;
}

type Spot = { p: THREE.Vector3; rot: number };

/** One stall row: a line per stall edge at `deg` to the row, the row's base line; returns the stall centres. */
function stallRow(a: THREE.Vector3, b: THREE.Vector3, side: 1 | -1, deg: number, lines: THREE.BufferGeometry[]) {
  const len = a.distanceTo(b), t = b.clone().sub(a).normalize();
  const nrm = new THREE.Vector3(-t.z, 0, t.x).multiplyScalar(side); // right of a → b with z pointing south
  const al = (deg * Math.PI) / 180, s = t.clone().multiplyScalar(Math.cos(al)).addScaledVector(nrm, Math.sin(al));
  const pitch = STALL.w / Math.sin(al), n = Math.floor((len - 1) / pitch), off = (len - n * pitch) / 2;
  const sRot = Math.atan2(s.x, s.z), spots: Spot[] = [];
  for (let i = 0; i <= n; i++) {
    const p = a.clone().addScaledVector(t, off + i * pitch).addScaledVector(s, STALL.d / 2);
    lines.push(quad(0.15, STALL.d, p.x, p.z, Y.line, sRot));
    if (i < n) spots.push({ p: p.clone().addScaledVector(t, pitch / 2), rot: Math.atan2(-s.z, s.x) });
  }
  const m = a.clone().add(b).multiplyScalar(0.5);
  lines.push(quad(0.15, len, m.x, m.z, Y.line, Math.atan2(t.x, t.z)));
  return spots;
}

/** Distance from p to a track's sampled centre line (x / z only). */
function distTo(k: Track, p: THREE.Vector3) {
  let d = Infinity;
  for (let i = 1; i < k.p.length; i++) {
    const a = k.p[i - 1], b = k.p[i], abx = b.x - a.x, abz = b.z - a.z, l2 = abx * abx + abz * abz;
    const u = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.z - a.z) * abz) / l2)) : 0;
    d = Math.min(d, Math.hypot(p.x - a.x - u * abx, p.z - a.z - u * abz));
  }
  return d;
}

/** Zebra crossings across a site road, just in from each end that meets a main road. */
function zebras(k: Track, mains: Track[], out: THREE.BufferGeometry[]) {
  for (const end of [0, 1] as const) {
    const tip = k.p[end ? k.p.length - 1 : 0], main = mains.find((m) => distTo(m, tip) < m.w / 2 + 3);
    if (!main) continue;
    const at = main.w / 2 + 4;
    if (k.len < at + 4) continue;
    const u = (end ? k.len - at : at) / k.len, p = k.curve.getPointAt(u), t = k.curve.getTangentAt(u);
    const rot = Math.atan2(t.x, t.z), nx = -t.z, nz = t.x;
    for (let o = -k.w / 2 + 0.6; o <= k.w / 2 - 0.5; o += 1) out.push(quad(0.5, 2.6, p.x + nx * o, p.z + nz * o, Y.line, rot));
  }
}

/** Builds the ground of one side; `blocks` (oriented footprints) keep cars, trees and structures off the buildings. */
export function buildGround(side: 1 | 2, blocks: { x: number; z: number; rotDeg: number; width: number; depth: number }[]) {
  const G = GROUNDS[side];
  const marks0 = G.landmarks.map((l) => ({ x: l.at[0], z: l.at[1], rotDeg: l.deg, width: l.w, depth: l.d }));
  const free = (p: THREE.Vector3, pad: number) => [...blocks, ...marks0].every((b) => {
    const r = (b.rotDeg * Math.PI) / 180, dx = p.x - b.x, dz = p.z - b.z;
    const u = dx * Math.cos(r) + dz * Math.sin(r), v = -dx * Math.sin(r) + dz * Math.cos(r);
    return Math.abs(u) > b.width / 2 + pad || Math.abs(v) > b.depth / 2 + pad;
  });
  const flat: THREE.BufferGeometry[] = [paint(area(G.property, Y.pave), C.pave)];
  for (const g of G.green) flat.push(paint(area(g, Y.green), C.green));
  for (const l of G.lots) flat.push(paint(area(l, Y.lot), C.lot));
  // the property boundary: a planted verge along it and a thin line on top (roads crossing it draw over both)
  const ring = [...G.property, G.property[0]].map(v3);
  for (let i = 1; i < ring.length; i++) {
    const a = ring[i - 1], b = ring[i], m = a.clone().add(b).multiplyScalar(0.5), len = a.distanceTo(b), rot = Math.atan2(b.x - a.x, b.z - a.z);
    flat.push(paint(quad(7, len, m.x, m.z, Y.green, rot), C.green), paint(quad(0.35, len, m.x, m.z, Y.fence, rot), C.fence));
  }

  const tracks = G.roads.map((r) => ({ main: !!r.main, k: track(r.line.map(v3), r.w) }));
  const mains = tracks.filter((x) => x.main).map((x) => x.k);
  const marks: THREE.BufferGeometry[] = [];
  for (const { main, k } of tracks) {
    flat.push(paint(strip(k, k.w + 2.5, Y.kerb), C.kerb), paint(strip(k, k.w, Y.road), C.road));
    if (!main) {
      zebras(k, mains, marks);
      continue;
    }
    for (let s = 3; s < k.len - 3; s += 8) { // dashed centre line
      const p = k.curve.getPointAt(s / k.len), t = k.curve.getTangentAt(s / k.len);
      marks.push(quad(0.18, 3, p.x, p.z, Y.line, Math.atan2(t.x, t.z)));
    }
    for (const o of [-1, 1]) marks.push(strip(k, 0.15, Y.line, o * (k.w / 2 - 0.5))); // solid edge lines
  }

  const lines: THREE.BufferGeometry[] = [];
  const spots: Spot[] = [];
  for (const r of G.rows) spots.push(...stallRow(v3(r.a), v3(r.b), r.side, r.deg, lines));
  for (const aisle of G.aisles) for (let i = 1; i < aisle.length; i++) {
    const a = v3(aisle[i - 1]), b = v3(aisle[i]);
    if (a.distanceTo(b) < 8) continue;
    // stalls start beside the 6 m aisle
    const t = b.clone().sub(a).normalize(), off = new THREE.Vector3(-t.z, 0, t.x).multiplyScalar(3);
    spots.push(...stallRow(a.clone().sub(off), b.clone().sub(off), -1, 90, lines), ...stallRow(a.clone().add(off), b.clone().add(off), 1, 90, lines));
  }
  for (const g of [...lines, ...marks]) flat.push(paint(g, C.line));

  const group = new THREE.Group();
  const g = mergeGeometries(flat);
  for (const f of flat) f.dispose();
  // all flat: unlit (cheapest, and no dark faces whatever the winding), still fogged like the rest
  group.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));

  const rnd = rng(side * 7);
  const parked = spots.filter((s) => free(s.p, 1) && rnd() < 0.55);
  if (parked.length) group.add(cars(parked, rnd));
  const offRoad = (p: THREE.Vector3, pad: number) => tracks.every(({ k }) => distTo(k, p) > k.w / 2 + pad);
  const trees = [...G.trees.map(v3), ...edgeTrees(G, rnd)].filter((p) => free(p, 3) && offRoad(p, 2));
  if (trees.length) group.add(treeMesh(trees, rnd));
  // a divided main road keeps its lights on the outer edges (none in the median)
  const median = (l: Pole) => tracks.some(({ main, k }) => main && k !== l.k && distTo(k, l.p) < 12);
  const poles = lights(tracks).filter((l) => free(l.p, 1.5) && offRoad(l.p, 0.8) && !(l.main && median(l)));
  if (poles.length) group.add(lightMesh(poles));
  if (G.landmarks.length) group.add(landmarkMesh(G.landmarks));
  return group;
}

/** A street light: where, its turn (arm towards the road), and the road it lights. */
type Pole = { p: THREE.Vector3; rot: number; k: Track; main: boolean };

/** Street lights beside the road: both sides of a main road, one side of a site road; the arm reaches over the road. */
function lights(list: { k: Track; main: boolean }[]) {
  const out: Pole[] = [];
  for (const { k, main } of list) {
    const step = main ? LIGHT.main : LIGHT.site, off = k.w / 2 + LIGHT.gap;
    for (let s = step / 2; s < k.len - 4; s += step) {
      const p = k.curve.getPointAt(s / k.len), t = k.curve.getTangentAt(s / k.len);
      for (const o of main ? [-1, 1] : [1]) {
        const nx = -t.z * o, nz = t.x * o; // away from the road; the arm points back along −n
        out.push({ p: new THREE.Vector3(p.x + nx * off, 0, p.z + nz * off), rot: Math.atan2(nz, -nx), k, main });
      }
    }
  }
  return out;
}

/** A pole with one arm and lamp head (local +x = arm), instanced; 22 triangles each. */
function lightMesh(poles: Pole[]) {
  const pole = paint(new THREE.CylinderGeometry(0.09, 0.13, 7, 5, 1, true).translate(0, 3.5, 0), 0x6f757b);
  const arm = paint(new THREE.BoxGeometry(1.5, 0.14, 0.24).translate(0.65, 6.95, 0), 0x8a9096);
  const geo = mergeGeometries([pole, arm]);
  geo.computeVertexNormals();
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }), poles.length);
  const o = new THREE.Object3D();
  poles.forEach(({ p, rot }, i) => {
    o.position.copy(p);
    o.rotation.set(0, rot, 0);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
  });
  return mesh;
}

/** Trees along the site boundary and on the landscape areas (Riverside, which the OSM data does not list). */
function edgeTrees(G: Ground, rnd: () => number) {
  if (G.trees.length) return [];
  const out: THREE.Vector3[] = [];
  const ring = [...G.property, G.property[0]].map(v3);
  for (let i = 1; i < ring.length; i++) {
    const a = ring[i - 1], b = ring[i], len = a.distanceTo(b), n = Math.floor(len / 14);
    for (let k = 0; k < n; k++) out.push(a.clone().lerp(b, (k + 0.5) / n));
  }
  for (const g of G.green) {
    const box = new THREE.Box2().setFromPoints(g.map(([x, z]) => new THREE.Vector2(x, z)));
    for (let x = box.min.x + 6; x < box.max.x; x += 16) for (let z = box.min.y + 6; z < box.max.y; z += 16) {
      const p = new THREE.Vector2(x + (rnd() - 0.5) * 8, z + (rnd() - 0.5) * 8);
      if (inside(p, g)) out.push(new THREE.Vector3(p.x, 0, p.y));
    }
  }
  return out;
}

function inside(p: THREE.Vector2, poly: Line) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > p.y) !== (zj > p.y) && p.x < ((xj - xi) * (p.y - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

/** Parked cars: a body and a darker cabin, one instanced mesh with a colour per car. */
function cars(spots: Spot[], rnd: () => number) {
  const body = paint(new THREE.BoxGeometry(4.3, 0.75, 1.8).translate(0, 0.55, 0), 0xffffff);
  const cabin = paint(new THREE.BoxGeometry(2.3, 0.6, 1.6).translate(-0.2, 1.2, 0), 0x55595e);
  const geo = mergeGeometries([body, cabin]);
  geo.computeVertexNormals();
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }), spots.length);
  const palette = [0xf2f2f0, 0xf2f2f0, 0xb8bcc0, 0x2d3136, 0x7a1f24, 0x2f4f7a, 0x9a9da0];
  const o = new THREE.Object3D(), col = new THREE.Color();
  spots.forEach(({ p, rot }, i) => {
    o.position.copy(p).setY(Y.lot);
    o.rotation.set(0, rot, 0);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    mesh.setColorAt(i, col.setHex(palette[Math.floor(rnd() * palette.length)]));
  });
  return mesh;
}

/** Low-poly trees: a trunk and a 20-face crown, one instanced mesh. */
function treeMesh(points: THREE.Vector3[], rnd: () => number) {
  const trunk = paint(new THREE.CylinderGeometry(0.22, 0.3, 2.6, 5, 1, true).translate(0, 1.3, 0), 0x6b5843);
  const crown = paint(new THREE.IcosahedronGeometry(2.3, 0).translate(0, 4, 0), 0x6f9150);
  const geo = mergeGeometries([trunk, crown]);
  geo.computeVertexNormals();
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), points.length);
  const o = new THREE.Object3D();
  points.forEach((p, i) => {
    o.position.copy(p);
    o.rotation.set(0, rnd() * Math.PI, 0);
    o.scale.setScalar(0.8 + rnd() * 0.5);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
  });
  return mesh;
}

type Part = THREE.BufferGeometry;
/** A box in landmark-local space (x along the long side, y up, front = −z), base at y0. */
const lbox = (w: number, h: number, d: number, x: number, y0: number, z: number, hex: number): Part =>
  paint(new THREE.BoxGeometry(w, h, d).translate(x, y0 + h / 2, z), hex);

/** A hip roof: eaves w × d at y0, ridge h above along x. */
function hipRoof(w: number, d: number, h: number, y0: number, hex: number): Part {
  const r = (w - d) / 2, A = [-w / 2, y0, -d / 2], B = [w / 2, y0, -d / 2], C = [w / 2, y0, d / 2], D = [-w / 2, y0, d / 2];
  const R1 = [-r, y0 + h, 0], R2 = [r, y0 + h, 0];
  const tris = [[A, R2, B], [A, R1, R2], [C, R1, D], [C, R2, R1], [B, R2, C], [D, R1, A]]; // outward (CCW seen from outside)
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(tris.flat(2), 3));
  return paint(g, hex);
}

const LM = { blue: 0x2c68b8, white: 0xf2f0ea, glass: 0x3c4a56, wood: 0x9a6b45, green: 0x2e9a6a, plinth: 0xbdbab3, red: 0xd43a2f };

/** Punthai Coffee as in the owner's photo: glass shop front, green trim, wooden sign band, blue hip roof. */
function punthai(w: number, d: number): Part[] {
  return [
    lbox(w + 0.3, 0.25, d + 0.3, 0, 0, 0, LM.plinth),
    lbox(w, 2.6, d, 0, 0.25, 0, 0xefe9df),
    lbox(w - 0.9, 2.1, 0.08, 0, 0.4, -d / 2 - 0.04, LM.glass), // shop front to the lane
    lbox(0.08, 2.1, d - 1.2, w / 2 + 0.04, 0.4, 0, LM.glass), // end window towards the road
    lbox(w + 0.1, 0.18, d + 0.1, 0, 2.85, 0, LM.green),
    lbox(w + 0.3, 0.8, d + 0.3, 0, 3.03, 0, LM.wood),
    lbox(3.6, 0.5, 0.06, 0.6, 3.18, -d / 2 - 0.18, 0x2b2420), // sign panel
    lbox(2.8, 0.14, 0.04, 0.85, 3.36, -d / 2 - 0.22, LM.white), // its lettering
    lbox(w + 0.7, 0.2, d + 0.7, 0, 3.83, 0, LM.white),
    hipRoof(w + 0.9, d + 0.9, 1.6, 4.03, LM.blue),
  ];
}

/** A barrier: a post and a red / white arm lowered along z (dir ±1). */
function barrier(x: number, z: number, dir: 1 | -1, len: number): Part[] {
  const out = [lbox(0.35, 1.05, 0.35, x, 0.18, z, 0x5d6368)];
  for (let i = 0, n = Math.round(len / 0.5); i < n; i++) out.push(lbox(0.08, 0.1, 0.5, x, 1.0, z + dir * (0.45 + i * 0.5), i % 2 ? LM.white : LM.red));
  return out;
}

/** The guard island between IN (+z) and OUT (−z): planted kerb strip, the booth past its north tip (−x), barriers. */
function guard(): Part[] {
  const bx = -6.75, bz = -1; // booth centre from the island centre (plan)
  return [
    lbox(8.9, 0.16, 1.5, 0, 0, 0, 0xd2d3cd),
    lbox(8.5, 0.05, 1.1, 0, 0.16, 0, 0x7fae5c),
    lbox(2.6, 0.15, 2.3, bx, 0, bz, LM.plinth),
    lbox(2.2, 1.15, 1.9, bx, 0.15, bz, 0xe3e9ef),
    lbox(2.24, 0.9, 1.94, bx, 1.3, bz, LM.glass), // window band all round
    lbox(0.7, 1.9, 0.04, bx + 0.4, 0.15, bz - 0.97, 0xcfd8e0), // door to the OUT side
    lbox(2.2, 0.4, 1.9, bx, 2.2, bz, 0xe3e9ef),
    lbox(2.8, 0.22, 2.5, bx, 2.6, bz, LM.blue),
    ...barrier(bx + 0.4, 0.9, 1, 3.5), // IN lane
    ...barrier(bx + 0.4, bz - 1.4, -1, 3.5), // OUT lane
  ];
}

/** The landmarks of a side, merged into one vertex-coloured mesh (one draw call). */
function landmarkMesh(list: Landmark[]) {
  const geos = list.flatMap((l) => {
    const m = new THREE.Matrix4().makeRotationY((-l.deg * Math.PI) / 180).setPosition(l.at[0], 0, l.at[1]);
    return (l.kind === "punthai" ? punthai(l.w, l.d) : guard()).map((g) => g.applyMatrix4(m));
  });
  const geo = mergeGeometries(geos);
  for (const g of geos) g.dispose();
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
}
