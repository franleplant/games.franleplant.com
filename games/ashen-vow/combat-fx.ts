import * as wasm from "./wasm.ts";
import type { Vector3 } from "three";
import "./art-vector.ts";
import type { BladeSample } from "./model-stage.ts";
import type { Rig } from "./model-kit.ts";
import type { OverlayFrame } from "./overlays.ts";
import type { keeperSprites } from "./keeper-cels.ts";
import { type Enemy, type Effect } from "./sim.ts";
wasm.ensureWasm();
export const debrisDelay = wasm.debrisDelay();
export const steamDuration = wasm.steamDuration() as 0.265;
export { clamp, ease, mix, fireWaveEdge } from "./wasm.ts";
export function warningPhase(
  e: Pick<Enemy, "move" | "windup" | "tell">,
  fraction: number,
): {
  progress: number;
  urgent: boolean;
  feint: boolean;
  closing: number;
} {
  return wasm.warningPhase(e, fraction);
}
export function warningGain(e: Enemy, fraction: number, primary: boolean): number {
  return wasm.warningGain(e, fraction, primary);
}
export const jade = "#46ffac",
  orange = "#ff7b21",
  aqua = "#25dbff",
  violet = "#ae61ff",
  gold = "#ffbd37",
  red = "#ff3720";
export const colors: string[] = wasm.combatColors();

// One stage unit is the standing hero’s height. Y increases downwards.
export type Pose = {
  keeperCel?: number;
  depth?: number;
  sprite: number;
  frame: number;
  anchor: number;
  x: number;
  y: number;
  size: number;
  angle: number;
};
type AshTail = {
  start: number;
  end: number;
  draw: (t: number) => void;
};
export type Mark = Effect & {
  keeper?: number;
  start: number;
  y: number;
  scroll: number;
  pose?: Pose;
  ashTail?: AshTail;
  attack?: number;
  slam?: {
    x: number;
    y: number;
  };
  contact?: {
    x: number;
    y: number;
    dx: number;
    dy: number;
    angle?: number;
    crossing?: number;
  };
  before?: Pose;
  held?: Enemy;
  flight?: number;
  cause?: number;
  breaksSeal?: boolean;
  parried?: boolean;
  steam?: Point & {
    along: number;
    origin: Point;
  };
  tick: number;
  order: number;
};
export type Sprite = HTMLCanvasElement;
type Gfx = CanvasRenderingContext2D;
type Source = HTMLCanvasElement | HTMLImageElement;
export function decisiveContact(m: Mark): boolean {
  return wasm.decisiveContact(m);
}
export function impactFrame(m: Mark, age: number): boolean {
  return wasm.impactFrame(m, age);
}
export function impactWeight(m: Mark): {
  weight: number;
  slam: boolean;
  sweep: boolean;
  overload: boolean;
  moon: boolean;
} {
  return wasm.impactWeight(m);
}
export function bladeStrike(k: number): k is 3 | 1 | 2 | 11 {
  return wasm.bladeStrike(k);
}
type Point = {
  x: number;
  y: number;
};
export type ImpactBlade = {
  hand: Point;
  tip: Point;
  bladeSamples?: readonly BladeSample[];
};
export function anchorImpact(
  m: Mark,
  x: number,
  y: number,
  radius: number,
  blade?: ImpactBlade,
  opposing?: ImpactBlade,
): NonNullable<Mark["contact"]> {
  return wasm.anchorImpact(m, x, y, radius, blade, opposing);
}
export function project(p: Vector3): Point {
  return wasm.project(p);
}
export const ashHeight: (kind: number, keeper: number | undefined, burn: number) => number = wasm.ashHeight;
export function contactType(m: Mark): "steel" | "guard" | "armor" | "magic" | "ink" | "other" {
  return wasm.contactType(m);
}
type InkStyle = "steel" | "seal" | "surge" | "moon" | "winter" | "sun" | "boss";
type Impact = {
  mark: Mark;
  start: number;
  tier: 1 | 2 | 3;
  style: InkStyle;
};
export type InkFrame = Impact & {
  paper?: boolean;
  progress?: number;
  contactAlpha?: number;
  tintAlpha?: number;
  accent: string;
};
export function impactTrack(reduced: boolean): {
  reset(): void;
  queue(batch: Mark[], outcomes: number): void;
  sample(t: number): InkFrame | undefined;
} {
  return wasm.impactTrack(reduced);
}
export function bloodShock(c: Gfx, x: number, y: number, radius: number, strength: number): void {
  return wasm.bloodShock(c, x, y, radius, strength);
}
type Stroke = "kesa" | "rising" | "spin" | "dash" | "counter" | "odachi" | "slam";
export function releaseSmear(c: Gfx): {
  draw: (
    rig: Rig | undefined,
    kind: Stroke,
    time: number,
    age: number,
    scroll: number,
    samples?: readonly BladeSample[],
  ) => void;
  reset: () => void;
} {
  return wasm.releaseSmear(c);
}
export function castPrints(
  c: Gfx,
  reduced: boolean,
): (kind: number, age: number, hero: Point, source?: Point) => void {
  return wasm.castPrints(c, reduced);
}
export function blinkPrint(c: Gfx): (p: Point, tail: Point, opacity: number, leading: boolean) => void {
  return wasm.blinkPrint(c);
}
export function skillPlates(c: Gfx, reduced: boolean): (f: OverlayFrame, detail?: number) => void {
  return wasm.skillPlates(c, reduced);
}
export function tideCrest(
  c: Gfx,
  reduced: boolean,
): (
  age: number,
  x: number,
  lift: number,
  speed?: number,
  target?: Pick<Pose, "x" | "y" | "size">,
) =>
  | {
      x: number;
      y: number;
      power: number;
    }
  | undefined {
  return wasm.tideCrest(c, reduced);
}
export function battlefield(
  c: Gfx,
  reduced: boolean,
  dashPass: (f: OverlayFrame, cast: OverlayFrame["casts"][number]) => number,
  bounce: (kind: number, x: number, power: number, radius: number) => void,
): (f: OverlayFrame | undefined, road: number, detail?: number, sky?: string, lantern?: string) => void {
  return wasm.battlefield(c, reduced, dashPass, bounce);
}
export function rearImpact(c: Gfx): {
  hit: (m: Mark, age: number, x: number, y: number) => void;
  landing: (age: number, x: number, side: number) => void;
  pushOff: (age: number, x: number, y: number, speed: number) => void;
} {
  return wasm.rearImpact(c);
}
export function warningRim(c: Gfx, e: Enemy, fraction: number): void {
  return wasm.warningRim(c, e, fraction);
}
type CanvasArt = {
  draw: (img: Source, x: number, y: number, size: number, anchor?: number) => void;
  brush: (x: number, y: number, angle: number, length: number, width: number, color: string) => void;
  filament: (x: number, y: number, tx: number, ty: number, bend: number, width: number, color: string) => void;
  returnLight: (
    x: number,
    y: number,
    tx: number,
    ty: number,
    f: number,
    height: number,
    color: string,
    size: number,
  ) => {
    x: number;
    y: number;
  };
  footDust: (x: number, y: number, f: number, heavy: boolean) => void;
  crescent: (x: number, y: number, angle: number, r: number, width: number, color: string) => void;
  line: (p: Path2D, color: string, width: number) => void;
  ring: (x: number, y: number, r: number, color: string, width: number, start?: number, arc?: number) => void;
  ellipse: (x: number, y: number, w: number, h: number, color: string, angle?: number) => void;
  glow: (x: number, y: number, r: number, color: string, warning?: boolean) => void;
  star: (x: number, y: number, r: number, color: string, rotation?: number) => void;
  defeat: (
    m: Mark,
    t: number,
    foes: Sprite[][] | undefined,
    flashes: Sprite[][] | undefined,
    unit: number,
    soul: Sprite,
    cinders: Sprite[],
    skeletal?: boolean,
    keeper?: ReturnType<typeof keeperSprites>,
  ) => void;
  burst: (m: Mark, t: number, x: number, y: number) => void;
  calloutAnchor: (
    x: number,
    y: number,
    role: "hero" | "foe" | "warning",
  ) => {
    x: number;
    y: number;
  };
  telegraph: (e: Enemy, p: Pose, t: number, fraction: number, primary: boolean) => void;
  ground: (e: Enemy, fraction: number) => void;
  projectile: (e: Enemy, p: Pose, t: number, fraction: number, cinders: Sprite[]) => void;
};

export function canvasArt(c: Gfx, reduced: boolean): CanvasArt {
  // The Wasm closure ABI supports eight arguments. Group the two optional
  // inputs in the last slot while preserving the public draw signature.
  const art = wasm.canvasArt(c, reduced);
  const defeat = art.defeat;
  art.defeat = (...args: Parameters<CanvasArt["defeat"]>) => defeat(...args.slice(0, 7), args.slice(7));
  return art;
}
