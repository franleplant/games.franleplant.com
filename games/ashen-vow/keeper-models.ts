import { createKeeper as buildKeeper, ensureWasm } from "./wasm.ts";
import { bindModel } from "./model-kit.ts";
import type { RigEngine } from "./wasm-rig.ts";

export function createKeeper(id: number, _engine?: RigEngine) {
  ensureWasm();
  const keeper = Number.isInteger(id) && id >= 0 && id < 9 ? id : 0;
  return bindModel(buildKeeper(keeper), { keeper }).rig;
}
