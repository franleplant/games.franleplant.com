import * as wasm from "./wasm.ts";
import type { Enemy, State } from "./sim.ts";
import type { Mark, Sprite } from "./combat-fx.ts";
wasm.ensureWasm();
export {
  cutTime, tideTime, waveFront, dashFootTravel, duelDashOffset, castTime, dashCounterTime,
  reactionTime, impactTremor, bladeSnap, dashClipPhase,
} from "./wasm.ts";

export const guardBeat = 2.62;
const finisherStop = 0.08,
  lightStop = 0.04,
  counterStop = 0.1,
  snap = 2 / 60;
export type Cel = { img: Sprite; anchor: number; size: number };
export function imminentSwing(s: Pick<State, "swing" | "dash" | "enemies">, previous?: Enemy[]) {
  return wasm.imminentSwing(
    s.swing,
    s.dash,
    Float64Array.from(s.enemies.flatMap((e) => [e.open, e.x, previous?.find((p) => p.id === e.id)?.x ?? e.x])),
  );
}
export type Cast = {
  kind: number;
  start: number;
  // Landing and the highest target are measured in hero heights.
  end: number;
  crest: number;
  lift: number;
};
export type Step = {
  x: number;
  y: number;
  frame: number;
  turn: number;
};
export function sandalRoll(angle: number) {
  const [x, y] = wasm.sandalRoll(angle);
  return { x, y };
}
export function sprintFoot(cycle: number, stride: number, yaw = 0) {
  const [x, z, y, pitch] = wasm.sprintFoot(cycle, stride, yaw);
  return { x, z, y, pitch };
}
export function guardCoil(progress: number) {
  const [step, load, catchBlade, roll] = wasm.guardCoil(progress);
  return { step, load, catchBlade, roll };
}
export function readyGuard(time: number, menu: boolean) {
  const [
    right, left, shift, crouch, yaw, pelvis, twist, bank, lean, look, headTurn,
    wind, arm, elbow, blade, sweep, spread, off, bend,
  ] = wasm.readyGuard(time, menu);
  return {
    right, left, shift, crouch, yaw, pelvis, twist, bank, lean, look, headTurn,
    wind, arm, elbow, blade, sweep, spread, off, bend,
  };
}
export function stopPhase(age: number) {
  const [catchStep, rock, settle] = wasm.stopPhase(age);
  return { catchStep, rock, settle };
}
export function parryPhase(age: number) {
  const [phase, shock, load, answer] = wasm.parryPhase(age);
  return { phase, shock, load, answer };
}
export function hitPhase(age: number) {
  const [recoil, lag, flight, fold, catchStep, reset, settle] = wasm.hitPhase(age);
  return { recoil, lag, flight, fold, catchStep, reset, settle };
}
export function dashPhase(t: number) {
  const [vault, coil, drive, flight, brake, skidRoll, plant, whip, hop, recoil, roll, settle, fold] = wasm.dashPhase(t);
  return { vault, coil, drive, flight, brake, skidRoll, plant, whip, hop, recoil, roll, settle, fold };
}
export function dashPose(cast: Cast, age: number, reduced: boolean): Step {
  const [x, y, frame, turn] = wasm.dashPose(cast, age, reduced);
  return { x, y, frame, turn };
}
export function spellDuration(kind: number) { return wasm.spellDuration(kind) as 0 | 0.34 | 0.31 | 0.55 | 0.293; }
export function spellPose(kind: number, age: number) { return wasm.spellPose(kind, age) as -1 | 0 | 1 | 2 | 3 | 4 | 5; }
export function finisherTime(age: number, impact: number, heavy = true, hold = heavy ? finisherStop : lightStop) {
  return wasm.finisherTime(age, impact, heavy, hold);
}
export function recoveryPhase(age: number, phase: number) {
  const [wide, settle, roll, load, land, fold, gather, spring] = wasm.recoveryPhase(age, phase);
  return { wide, settle, roll, load, land, fold, gather, spring };
}
export function signatureImpact(mark: Mark) { return wasm.signatureImpact(mark); }
export function impactDuration(mark?: Mark, dashReturn = false) {
  return wasm.impactDuration(mark, dashReturn) as 0 | 0.04 | 0.08 | 0.135 | 0.1;
}
export function riposteTime(age: number, impact: number, hold = counterStop) { return wasm.riposteTime(age, impact, hold); }
export function clipArc(time: number, start: number, end: number, from: number, to: number, entry = 0, exit = 0) {
  return wasm.clipArc(time, start, end, from, to, entry, exit);
}
export function releaseCurve(fraction: number, slope = 0) { return wasm.releaseCurve(fraction, slope); }
export function followThrough(phase: number, hit: number, end: number) {
  const [compression, overshoot, recovery] = wasm.followThrough(phase, hit, end);
  return { compression, overshoot, recovery };
}
export function checkedTime(age: number, hit: number, resume: number, duration = snap) {
  return wasm.checkedTime(age, hit, resume, duration);
}
export function cutFlightTime(age: number, heavy = false) { return wasm.cutFlightTime(age, heavy); }
export function swordPhase(age: number, fury = false, spin = false, counter = false) {
  return wasm.swordPhase(age, fury, spin, counter);
}
export function cutLink(age: number, windup: number) {
  const [hold, release, load] = wasm.cutLink(age, windup);
  return { hold, release, load };
}
