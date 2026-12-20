import stone from "./causeway.webp";
import reeds from "./reeds.webp";
import relics from "./shrine.webp";

import * as wasm from "./wasm.ts";
import { decodeImages } from "./images.ts";

type Context = CanvasRenderingContext2D;
type LandscapeFrame = {
  w: number;
  h: number;
  floor: number;
  body: number;
  scroll: number;
  t: number;
  stageIndex: number;
  menu: boolean;
  reduced: boolean;
};

export function battleMist(c: Context): (area: number, x: number, y: number, size: number) => void {
  wasm.ensureWasm();
  return wasm.battleMist(c);
}
export async function terrain(): Promise<(c: Context, frame: LandscapeFrame) => void> {
  wasm.ensureWasm();
  const [road, bank, props] = await decodeImages(stone, reeds, relics);
  return wasm.terrain(road, bank, props);
}
