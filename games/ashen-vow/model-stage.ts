import type { Vector3 } from "three";
import type { Rig } from "./model-kit.ts";
import type { HeroFrame, MonsterFrame } from "./rig-motion.ts";
import type { Mark } from "./combat-fx.ts";
import type { OverlayFrame } from "./overlays.ts";
import * as wasm from "./wasm.ts";
import { installModels, posedRig } from "./glb-rig.ts";
import "./art-vector.ts";

export type BladeSample = { base: Vector3; tip: Vector3; t: number };
type Point = { x: number; y: number };
type Socket = Point & { depth: number };
export function sampleBlade(r: Rig, t: number): BladeSample {
  return {
    base: r.weapon.getWorldPosition(r.weapon.position.clone()),
    tip: r.tip.getWorldPosition(r.tip.position.clone()),
    t,
  };
}
export function roadShadow(
  c: CanvasRenderingContext2D,
): (a: Point, b: Point, r: number, opacity: number) => void {
  return wasm.roadShadow(c);
}
export function modelStage(
  c: CanvasRenderingContext2D,
  reduced: boolean,
  _rigBytes?: Uint8Array<ArrayBuffer>,
) {
  const layer = document.createElement("canvas"),
    supersample = devicePixelRatio < 1.75;
  const gl = layer.getContext("webgl2", { alpha: true, depth: true, antialias: true, premultipliedAlpha: true });
  if (!gl) return;
  wasm.bindPosedRig(posedRig);
  let stage = new wasm.ModelStage(c, reduced, gl, layer, supersample);
  const install = (target: wasm.ModelStage) => installModels(target, () => stage === target);
  void install(stage);
  layer.addEventListener("webglcontextlost", (e) => e.preventDefault());
  layer.addEventListener("webglcontextrestored", () => {
    stage.free();
    stage = new wasm.ModelStage(c, reduced, gl, layer, supersample);
    void install(stage);
  });
  return {
    available: () => stage.available(),
    warm: () => stage.warm(),
    clear: () => stage.clear(),
    begin: (
      width: number,
      height: number,
      origin: number,
      floor: number,
      body: number,
      t: number,
      area = 0,
      scroll = 0,
    ) => stage.begin(width, height, origin, floor, body, t, area, scroll),
    hero: (
      f: HeroFrame,
      size?: number,
      menu = false,
    ): { tip: Socket; hand: Socket; palm: Socket; bladeSamples: readonly BladeSample[] } =>
      stage.hero(f, size, menu),
    foe: (motion: MonsterFrame): Socket => stage.foe(motion),
    bladeSamples: (id = -1): readonly BladeSample[] => stage.bladeSamples(id),
    defeated: (mark: Mark, clock: number, locked: boolean) => stage.defeated(mark, clock, locked),
    extent: () => stage.extent(),
    limbs: () => stage.limbs(),
    flush: (overlay?: OverlayFrame, flame?: Point) => stage.flush(overlay, flame),
    title: (
      w: number,
      h: number,
      floor: number,
      size: number,
      foe: number,
      t: number,
      _batHeight: number,
      _batSize: number,
    ) => stage.title(w, h, floor, size, foe, t),
  };
}
