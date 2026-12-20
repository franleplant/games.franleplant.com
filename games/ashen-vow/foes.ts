import type { Mark, Pose } from "./combat-fx.ts";
import type { Enemy } from "./sim.ts";
import * as wasm from "./wasm.ts";

wasm.ensureWasm();

export function impactAge(e: Enemy, marks: Mark[], t: number) {
  return wasm.impactAge(e, marks, t);
}

export function waveStep(e: Enemy, fraction: number) {
  return wasm.waveStep(e, fraction);
}

type VisibleBoss =
  | { boss: Enemy | undefined; broken: boolean; pending?: undefined }
  | { boss: Enemy; broken: boolean; pending: number };

export function visibleBoss(boss: Enemy | undefined, marks: Mark[], t: number) {
  return wasm.visibleBoss(boss, marks, t) as VisibleBoss;
}

export function recoverPose(p: Pose, before: Pose, age: number): Pose {
  return wasm.recoverPose(p, before, age);
}

type Motion = {
  e: Enemy;
  escort?: boolean;
  stage: number;
  bossId?: number;
  skeletal?: boolean;
  time: number;
  fraction: number;
  ratio: number;
  incoming: number;
  recoil: number;
  reduced: boolean;
  prev?: Enemy;
};

export function enemyPose(motion: Motion): Pose {
  return wasm.enemyPose(motion) as Pose;
}

export function groundLane(e: Enemy) {
  return wasm.groundLane(e);
}
