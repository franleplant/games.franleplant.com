import { createEnemy as buildEnemy, bowDraw as draw, ensureWasm } from "./wasm.ts";
import { bindModel } from "./model-kit.ts";
import type { RigEngine } from "./wasm-rig.ts";

ensureWasm();
export const bowDraw = draw();

export function createEnemy(kind: number, _engine?: RigEngine) {
  return bindModel(buildEnemy(kind), { enemy: kind }).rig;
}
