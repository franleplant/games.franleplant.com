import { buildHero, ensureWasm } from "./wasm.ts";
import { bindModel } from "./model-kit.ts";
import type { RigEngine } from "./wasm-rig.ts";

export function createHero(_engine?: RigEngine) {
  ensureWasm();
  return bindModel(buildHero()).rig;
}
