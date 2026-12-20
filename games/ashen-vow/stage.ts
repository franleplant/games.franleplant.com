import * as wasm from "./wasm.ts";
import type { Rig } from "./model-kit.ts";
import type { OverlayFrame } from "./overlays.ts";
wasm.ensureWasm();
export function snowStage(area: number): area is 2 | 5 | 6 {
  return wasm.snowStage(area);
}
export const pitch = wasm.stagePitch();
export const rise = wasm.stageRise();
export function signatureShade(c: CanvasRenderingContext2D, tint: string, strength: number): void {
  return wasm.signatureShade(c, tint, strength);
}
export function dustBank(): Path2D {
  return wasm.dustBank();
}
export function roadDebris(c: CanvasRenderingContext2D): (u: number, side: number, seed: number) => void {
  return wasm.roadDebris(c);
}
export function terracePrint(
  kind: number,
  x?: number,
  y?: number,
  radius?: number,
  seed?: number,
  sky?: string,
  lantern?: string,
): {
  tile: HTMLCanvasElement;
  heat: HTMLCanvasElement | undefined;
  fissure: Path2D | undefined;
  reflection: HTMLCanvasElement | undefined;
} {
  return wasm.terracePrint(kind, x, y, radius, seed, sky, lantern);
}
export function tideReflection(c: CanvasRenderingContext2D): (x: number, power: number) => void {
  return wasm.tideReflection(c);
}
export function castShadow(
  c: CanvasRenderingContext2D,
  rig: Rig,
  floor: number,
  lift: number,
  cast: number,
  opacity: number,
  snow: boolean,
): void {
  return wasm.castShadow(c, rig, floor, lift, cast, opacity, snow);
}
export function impactVignette(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  flash?: string,
  power?: number,
): void {
  return wasm.impactVignette(c, x, y, flash, power);
}
export function combatAtmosphere(c: CanvasRenderingContext2D): (frame: OverlayFrame, area: number) => void {
  return wasm.combatAtmosphere(c);
}
