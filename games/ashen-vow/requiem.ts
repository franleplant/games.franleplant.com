import * as wasm from "./wasm.ts";
import { type canvasArt, type Mark } from "./combat-fx.ts";
wasm.ensureWasm();
export function breakSeal(
  c: CanvasRenderingContext2D,
  v: ReturnType<typeof canvasArt>,
  m: Mark,
  age: number,
  reduced: boolean,
): void {
  return wasm.breakSeal(c, v, m, age, reduced);
}
