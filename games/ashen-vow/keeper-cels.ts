import type { Enemy } from "./sim.ts";
import * as wasm from "./wasm.ts";

wasm.ensureWasm();
export const keeperFrames = 14;
export const keeperCells = wasm.keeperCells();
export function keeperCel(
  e: Enemy,
  time: number,
  fraction: number,
  incoming: number,
  wound: number,
  walk: boolean,
  reduced: boolean,
) {
  return wasm.keeperCel(e, time, fraction, incoming, wound, walk, reduced);
}
export const fallenKeeperCel = wasm.fallenKeeperCel;
export function keeperSprites(
  c: CanvasRenderingContext2D,
  atlas: HTMLImageElement,
): (
  id: number,
  frame: number,
  x: number,
  y: number,
  size: number,
  white?: boolean,
  fall?: number,
) => void {
  return wasm.keeperSprites(c, atlas);
}
