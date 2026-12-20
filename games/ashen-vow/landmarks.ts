import * as wasm from "./wasm.ts";
import { type canvasArt } from "./combat-fx.ts";
wasm.ensureWasm();
export function landmark(
  c: CanvasRenderingContext2D,
  bg: HTMLImageElement,
  area: number,
  w: number,
  h: number,
  scroll: number,
  t: number,
  art: ReturnType<typeof canvasArt>,
): void {
  return wasm.landmark(c, bg, area, w, h, scroll, t, art);
}
