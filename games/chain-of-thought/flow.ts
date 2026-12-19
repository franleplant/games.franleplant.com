import * as T from "three";
import type { Model } from "./models.ts";

export type Motion = {
  step: number;
  time: number;
  run: number;
  wind: number;
  attack?: number;
  recovery?: number;
  direction?: number;
  dodge?: number;
  victory?: number;
  blocking?: number;
  stunned?: number;
  hit?: number;
  broken?: boolean;
  charged?: boolean;
  draw?: number;
  finisher?: boolean;
  clash?: number;
  leap?: number;
  retreat?: number;
  age?: number;
  defeat?: number;
  vault?: boolean;
  flyingCut?: number;
  combo?: number;
  queued?: boolean;
  elapsed?: number;
  judgement?: number;
  reduced?: boolean;
};

export const saturate = (n: number) => Math.max(0, Math.min(1, n));
export function ease(t: number) {
  const n = saturate(t);
  return n * n * (3 - 2 * n);
}

const delta = new T.Vector3(),
  previous = new T.Vector3(),
  cross = new T.Vector3();
export class Arm {
  position = new T.Vector3();
  orientation = new T.Quaternion();
  hinge = new T.Vector3();

  // A slash starts at the wrist position left by the previous strike.
  // Restrict travel before impact, without moving the frame of contact.
  guide(target: T.Vector3, facing: T.Quaternion, dt: number, speed: number, commit: number) {
    if (!dt || commit === 1) {
      this.position.copy(target);
      this.orientation.copy(facing);
      return;
    }
    delta.subVectors(target, this.position).clampLength(0, dt * speed * 0.58);
    this.position.add(delta).lerp(target, commit);
    this.orientation.rotateTowards(facing, dt * speed).slerp(facing, commit);
    target.copy(this.position);
    facing.copy(this.orientation);
  }

  // Transport the previous hinge around the line to the wrist. A fixed
  // pole flips the elbow by half a turn as the hand passes the hip.
  bend(side: T.Vector3, aim: T.Vector3, dt: number) {
    previous.copy(this.hinge).addScaledVector(aim, -this.hinge.dot(aim));
    if (dt && previous.lengthSq() > 0.001) {
      previous.normalize();
      const rotation = Math.atan2(
        cross.crossVectors(previous, side).dot(aim),
        previous.dot(side),
      );
      const limit = dt * 12;
      if (Math.abs(rotation) > limit)
        side.copy(previous).applyAxisAngle(aim, Math.sign(rotation) * limit);
    }
    this.hinge.copy(side);
  }
}

const states = new WeakMap<Model, Flow>();
class Flow {
  arms: Arm[];
  time = NaN;
  age = 0;
  dt = 0;
  guard = 0;
  stagger = 0;
  landing = 0;
  dash = 0;
  leap = 0;
  retreat = 0;
  load = 0;
  hold = 0;
  side = 1;
  dead = false;
  constructor(m: Model) {
    this.arms = m.arms.map(() => new Arm());
  }
  update({
    time,
    elapsed,
    age = 0,
    blocking = 0,
    stunned = 0,
    dodge = 0,
    leap = 0,
    retreat = 0,
    defeat = 0,
    combo = 0,
    direction = 1,
    attack = 0,
    recovery = 0,
    clash = 0,
    wind,
  }: Motion) {
    const interval = time - this.time;
    const reset =
      !Number.isFinite(interval) ||
      interval < 0 ||
      interval > 0.38 ||
      age < this.age ||
      this.dead;
    this.dt =
      reset && !defeat
        ? 0
        : Math.min(0.081, Math.max(0, elapsed ?? (defeat ? 1 / 60 : interval)));
    this.age = age;
    this.time = time;
    this.dead = defeat > 0;
    const dt = this.dt;
    const approach = (v: number, goal: number, seconds: number) =>
      dt ? v + Math.max(-dt / seconds, Math.min(dt / seconds, goal - v)) : goal;
    this.guard = approach(this.guard, blocking, 0.062);
    this.stagger = approach(this.stagger, stunned, 0.14);
    if (reset) this.landing = 0;
    if (
      ((this.dash > 0 && !dodge) || (this.leap > 0 && !leap) || (this.retreat > 0 && !retreat)) &&
      !reset
    )
      this.landing = 1;
    this.landing = Math.max(0, this.landing - dt * 5.4);
    this.dash = dodge;
    this.leap = leap;
    this.retreat = retreat;
    // A focus release and a chain to another target are already wound up.
    // Never send the sword back to idle before the next cut.
    if (!attack || reset) this.load = Math.max(wind, recovery);
    if (combo > 0 && combo < 3 && recovery > 0 && !attack) this.side = direction;
    this.hold = approach(
      this.hold,
      combo > 0 && combo < 3 && !attack && !dodge && !defeat ? 1 : 0,
      0.119,
    );
    if (clash || defeat) this.hold = 0;
  }
}
export function twinSlash(model: Model) {
  return model.kind === "duelist" && (states.get(model)?.leap ?? 0) > 0.42;
}
const falls = new WeakMap<
  Model,
  { origin: T.Vector3; bones: { joint: T.Group; start: T.Quaternion }[] }
>();
function capture(m: Model) {
  if (m.kind === "eye") return;
  const joints = [
    m.hips,
    m.body,
    m.head,
    ...m.tails,
    ...m.legs.flatMap((l) => [l.thigh, l.knee, l.foot]),
    ...m.arms.flatMap((a) => [a.arm, a.elbow, a.hand]),
  ];
  falls.set(m, {
    origin: m.hips.position.clone(),
    bones: joints.map((joint) => ({ joint, start: joint.quaternion.clone() })),
  });
}
export function collapse(m: Model, t: number) {
  const f = falls.get(m);
  if (!f) return;
  const blend = 1 - ease(t / 0.41);
  m.hips.position.lerp(f.origin, blend);
  for (const b of f.bones) b.joint.quaternion.slerp(b.start, blend);
}
export function motionFlow(model: Model, frame: Motion) {
  let state = states.get(model);
  if (!state) {
    state = new Flow(model);
    states.set(model, state);
  }
  if (frame.defeat && !state.dead) capture(model);
  if (!frame.defeat && state.dead) falls.delete(model);
  state.update(frame);
  return state;
}
