import type { BuildingModel } from "./model";
import { buildLow, type LowSpec } from "./lowrise";

// อาคารสถานพยาบาล (CR-071) from the owner's sheet (site plan "1-SC-F STORE" at the west end of อาคาร 3): a small
// single-storey building, 6.7 × 12 m, one room (น.HR). No photo: a plain white building with a window band, a front
// door and a low hipped roof. Built by the shared low-rise shape (`lowrise.ts`).

const SPEC: LowSpec = {
  floorHeight: 3.5, overhang: 0.6, cladding: 0xf3f2ee, frame: 0x4b6f8f,
  roof: { kind: "hip", rise: 1.2, color: 0x7d8790, metal: true },
  band: { y: 0.9, h: 1.3 },
  doors: [{ face: "front", x: 0, w: 1.8, h: 2.3 }],
  trees: [[-6, 3, 0.9]],
};

/** CR-071 registry entry `b21`. */
export const model: BuildingModel = {
  floorHeight: SPEC.floorHeight,
  overhang: SPEC.overhang,
  plan: { bay: 6.7, rows: [6, 6], core: () => [], entrance: null, reception: null, plants: [] },
  build: (tex, size, opts) => buildLow(tex, { ...SPEC, ...size }, opts?.surroundings ?? true),
};
