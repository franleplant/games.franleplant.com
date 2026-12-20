import * as wasm from "./wasm.ts";
import { posedRig } from "./glb-rig.ts";
import { type ShaderMaterial } from "three";
import { type InkFrame, type Mark } from "./combat-fx.ts";
import { type OverlayFrame } from "./overlays.ts";
wasm.ensureWasm();
wasm.bindPosedRig(posedRig);
export const lanterns = [
  [0xc6d3f2, 0xffb674, 0xffa93e],
  [0xb5caff, 0xff985e, 0xbf8b81],
  [0xc2dbff, 0x9becff, 0x54baff],
  [0xdeefea, 0xffc373, 0xeeb568],
  [0xe7c2ee, 0xff779b, 0xd47a86],
  [0xa9c6ff, 0x49ffdd, 0x54dcee],
  [0x95ceef, 0x56fff4, 0x66cfff],
  [0xd2c6ff, 0xff958f, 0xb68bc2],
  [0xf1ada6, 0xff6c19, 0xff7428],
] as const;
export function impactHue(m: Mark, element?: number | undefined): number {
  return wasm.impactHue(m, element);
}
type Point = {
  x: number;
  y: number;
};
type LitFrame = OverlayFrame & {
  ink?: InkFrame;
};
export function inkBackdrop(c: CanvasRenderingContext2D, frame: InkFrame, ratio: number): void {
  return wasm.inkBackdrop(c, frame, ratio);
}
export function inkContact(c: CanvasRenderingContext2D, frame: InkFrame, ratio: number): void {
  return wasm.inkContact(c, frame, ratio);
}
export function sunSide(area: number): 1 | -1 {
  return wasm.sunSide(area) as 1 | -1;
}
export function stageLight(
  c: CanvasRenderingContext2D,
  reduced: boolean,
): {
  gather: (f: LitFrame | undefined, tip: Point | undefined) => void;
  apply: (shader: ShaderMaterial, x: number, y: number) => void;
  reflect: () => void;
  reset(shader: ShaderMaterial): void;
} {
  return wasm.stageLight(c, reduced);
}
