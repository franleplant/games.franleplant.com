import type { Mark } from "./combat-fx.ts";
import type { Cast } from "./hero-motion.ts";
import * as wasm from "./wasm.ts";

wasm.ensureWasm();

type Shot = {
  zoom: number;
  headroom: number;
  vault: number;
  pan: number;
  drop: number;
  portrait: boolean;
  center: number;
  clash: number;
  shade: number;
  shake: number;
  finishing: number;
};

export function cameraMove(
  t: number,
  travel: number,
  marks: Mark[],
  casts: Cast[],
  portrait: boolean,
  reduced: boolean,
) {
  return wasm.cameraMove(t, travel, marks, casts, portrait, reduced) as Shot;
}

export function framing(
  shot: ReturnType<typeof cameraMove>,
  hero: number,
  right: number,
  floor: number,
  body: number,
) {
  return wasm.framing(shot, hero, right, floor, body) as {
    zoom: number;
    shift: number;
    lift: number;
  };
}
