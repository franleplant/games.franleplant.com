import * as wasm from "./wasm.ts";
import { type canvasArt, type Mark, type Pose } from "./combat-fx.ts";
import { type Cast } from "./hero-motion.ts";
import { type Enemy, type State } from "./sim.ts";
wasm.ensureWasm();
export type OverlayFrame = {
  s: State;
  t: number;
  fraction: number;
  actors: {
    e: Enemy;
    p: Pose;
  }[];
  marks: Mark[];
  ratio: number;
  scroll: number;
  edge: number;
  hero: {
    x: number;
    y: number;
  };
  casts: Cast[];
  sockets?: Record<
    "tip" | "hand" | "palm",
    {
      x: number;
      y: number;
    }
  >;
};
export function moonRadius(age: number, clock: number): number {
  return wasm.moonRadius(age, clock);
}
export function spellFlight(kind: number, left: number): number {
  return wasm.spellFlight(kind, left);
}
export function overlays(
  c: CanvasRenderingContext2D,
  v: ReturnType<typeof canvasArt>,
  reduced: boolean,
): {
  back: (f: OverlayFrame) => void;
  front: (f: OverlayFrame) => void;
  warnings: (f: OverlayFrame) => void;
} {
  return wasm.overlays(c, v, reduced);
}
