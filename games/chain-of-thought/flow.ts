import * as T from "three";
import { Swordplay } from "./swordplay.ts";
import { Footwork } from "./footwork.ts";
import type { Model } from "./models.ts";
import type { Sky } from "./sky.ts";

export type Motion = {
  step: number;
  time: number;
  run: number;
  wind: number;
  threat?: number;
  attack?: number;
  recovery?: number;
  direction?: number;
  dodge?: number;
  victory?: number;
  blocking?: number;
  stunned?: number;
  hit?: number;
  incoming?: number;
  powerful?: boolean;
  broken?: boolean;
  charged?: boolean;
  draw?: number;
  finisher?: boolean;
  thrust?: boolean;
  highGuard?: boolean;
  coveredSide?: number;
  // Signed angular sweep of an arcing flank strike, and its loaded hold.
  traverse?: number;
  feint?: boolean;
  riposte?: boolean;
  backcut?: number;
  flank?: number;
  sidestep?: boolean;
  pushOff?: boolean;
  landingMark?: { x: number; z: number; yaw: number };
  swingDuration?: number;
  drawLoad?: number;
  targetHeight?: number;
  opponentGap?: number;
  clash?: number;
  leap?: number;
  retreat?: number;
  age?: number;
  defeat?: number;
  vault?: boolean;
  sky?: Sky;
  lifted?: number;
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

const delta = new T.Vector3();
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
}

const states = new WeakMap<Model, Flow>();
class Flow {
  arms: Arm[];
  stance?: Footwork;
  sword?: Swordplay;
  response = 0;
  wind = 0;
  windSide = 1;
  hurt = 0;
  weight = 1;
  time = NaN;
  age = 0;
  dt = 0;
  guard = 0;
  stagger = 0;
  landing = 0;
  heavyLanding = 0;
  dash = 0;
  leap = 0;
  retreat = 0;
  load = 0;
  hold = 0;
  side = 1;
  dead = false;
  // Releasing the lock throws the leading hand high. A rapid riposte
  // inherits that trajectory before the hand has settled back into guard.
  deflect = 0;
  counter = 0;
  clasp = 0;
  reaction = 1;
  riposte = false;
  backcut = 0;
  flank = 0;
  feint = 0;
  invitation = 0;
  exposed = false;
  private previousAttack = 0;
  private previousBind = 0;
  constructor(m: Model) {
    if (m.kind === "hero" || m.kind === "duelist") {
      this.stance = new Footwork();
      this.sword = new Swordplay();
    }
    this.arms = m.arms.map(() => new Arm());
  }
  update({
    time,
    riposte = false,
    backcut = 0,
    flank = 0,
    feint = false,
    threat = 0,
    elapsed,
    age = 0,
    blocking = 0,
    stunned = 0,
    dodge = 0,
    leap = 0,
    retreat = 0,
    defeat = 0,
    combo = 0,
    hit = 0,
    incoming = 1,
    powerful = false,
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
    if (reset) {
      this.deflect = this.counter = this.clasp = 0;
      this.previousBind = this.previousAttack = 0;
      this.reaction = 1;
    }
    if (clash < this.previousBind && this.previousBind >= 0.8 && this.deflect < 0.6)
      this.deflect = 1;
    if (attack && (!this.previousAttack || attack < this.previousAttack)) {
      this.counter = Number(clash > 0 || this.deflect > 0.23);
    }
    if (!attack && !recovery) this.counter = 0;
    if (attack || reset || !recovery) {
      this.riposte = !!attack && riposte;
      this.backcut = attack ? backcut : 0;
    }
    this.feint = approach(this.feint, feint && !attack ? 1 : 0, feint ? 0.07 : 0.12);
    this.flank = approach(this.flank, flank, flank ? 0.207 : 0.133);
    // The windup ends as the reply starts moving. Leave the lane
    // open until an actual guard, dodge or impact takes the pose.
    if (!hit || reset || clash) this.exposed = false;
    else if (hit > this.hurt) this.exposed = this.invitation > 0.5;
    this.invitation = feint && !reset && !clash && !dodge
      ? Math.max(this.invitation, ease((threat - 0.64) / 0.36))
      : 0;
    this.previousBind = clash;
    this.previousAttack = attack;
    this.deflect = Math.max(0, this.deflect - dt / 0.267);
    // A parry and a regular wound use the same damage clock.
    // Latch the incoming cut once, then keep its direction during recoil.
    if (hit > this.hurt || reset) {
      this.response = incoming;
      this.weight = powerful ? 1.37 : 1;
      if (hit && (!clash || this.deflect > 0)) this.reaction = 0;
    }
    this.reaction = Math.min(1, this.reaction + dt / (powerful ? 0.38 : 0.277));
    this.hurt = hit;
    if (reset || this.wind <= wind) this.windSide = direction;
    this.wind = wind;
    this.guard = approach(this.guard, blocking, 0.062);
    this.stagger = approach(this.stagger, stunned, 0.14);
    if (reset) this.landing = 0;
    if (
      ((this.dash > 0.001 && !dodge) ||
        (this.leap > 0 && !leap) ||
        (this.retreat > 0 && !retreat)) &&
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
