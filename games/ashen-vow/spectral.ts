import type { Scene } from "three";
import type { canvasArt } from "./combat-fx.ts";
import * as kitsune from "./kitsune.ts";
import type { OverlayFrame } from "./overlays.ts";
import * as wasm from "./wasm.ts";

export function spiritRig(
  scene: Scene,
  pitch: number,
  rise: number,
  reduced: boolean,
): (frame?: OverlayFrame) => void {
  wasm.ensureWasm();
  return wasm.spiritRig(scene, pitch, rise, reduced, kitsune.createKitsune(), kitsune);
}
export function spectral(
  c: CanvasRenderingContext2D,
  v: ReturnType<typeof canvasArt>,
  reduced: boolean,
): {
  back(frame: OverlayFrame): void;
  front(frame: OverlayFrame, skeletal?: boolean): void;
} {
  wasm.ensureWasm();
  return wasm.spectral(c, v, reduced, kitsune);
}
