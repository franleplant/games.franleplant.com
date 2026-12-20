import { firebirdEyes } from "./ronin.ts";
import { claspHilt } from "./mudra.ts";
import { rollHeel } from "./footwork.ts";
import type { Throne } from "./throne.ts";
import { bellSide } from "./sovereigns.ts";
import { emote } from "./kitsune.ts";
import { core, palette } from "./engine.ts";
import * as T from "three";
import type { Model } from "./models.ts";

import { collapse, ease, saturate, motionFlow, type Motion, type Arm } from "./flow.ts";

const { PI, sin, cos, min, max } = Math;
const turn = 2 * PI;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// Resolve both segments against a target measured in the fighter's own frame.
// The knee and elbow bend in opposite directions around their local X axes.
// Project the pole onto the bend plane to keep the armor facing outwards.
const joint = new T.Vector3();
const side = new T.Vector3(),
  up = new T.Vector3(),
  front = new T.Vector3();
const basis = new T.Matrix4(),
  absolute = new T.Quaternion();
const desired = new T.Quaternion();
const pivot = new T.Quaternion(),
  facing = new T.Quaternion(),
  angles = new T.Euler();
const toWrist = new T.Vector3();
const target = new T.Vector3(),
  pole = new T.Vector3();
// Stage wrist and ankle targets for one batched pole-constrained IK solve.
// The scratch array is reused between actors, including replay ghosts.
let count = 0;
const queued = Array.from({ length: 8 }, () => ({
  parent: new T.Quaternion(),
  orientation: new T.Quaternion(),
  upper: null as T.Group | null,
  hinge: null as T.Group | null,
  end: null as T.Group | null,
  arm: undefined as Arm | undefined,
  interval: 0,
  lock: 0,
}));
function limb(
  parent: T.Quaternion,
  upper: T.Group,
  hinge: T.Group,
  end: T.Group,
  bend: number,
  arm?: Arm,
  dt = 0,
  lock = 0,
) {
  const k = count * 18;
  const q = queued[count++];
  q.parent.copy(parent);
  q.orientation.copy(facing);
  q.upper = upper;
  q.hinge = hinge;
  q.end = end;
  q.arm = arm;
  q.interval = dt;
  q.lock = lock;
  joint.copy(upper.position).applyQuaternion(parent);
  palette[k] = target.x - joint.x;
  palette[k + 1] = target.y - joint.y;
  palette[k + 2] = target.z - joint.z;
  pole.toArray(palette, k + 3);
  if (arm) arm.hinge.toArray(palette, k + 6);
  else palette.fill(0, k + 6, k + 9);
  palette[k + 9] = -hinge.position.y;
  palette[k + 10] = -end.position.y;
  palette[k + 11] = bend;
  palette[k + 12] = dt;
  return q;
}
function solveLimbs() {
  core.limbs(count);
  for (let i = 0; i < count; i++) {
    const q = queued[i],
      k = i * 18;
    side.fromArray(palette, k);
    up.fromArray(palette, k + 3);
    front.fromArray(palette, k + 6);
    q.arm?.hinge.copy(side);
    absolute.setFromRotationMatrix(basis.makeBasis(side, up, front));
    desired.copy(q.parent).invert().multiply(absolute);
    const upper = q.upper!.quaternion;
    let angle = palette[k + 9];
    if (q.arm && q.interval && q.lock < 1) {
      // During a handoff the wrist can pass close to a shoulder. Bound the
      // resulting joint speeds in the moving chest frame. At a hit the
      // authored contact target takes precedence over the speed limit.
      upper.rotateTowards(desired, q.interval * 37).slerp(desired, q.lock);
      const span = q.interval * 35;
      const previous = q.hinge!.rotation.x;
      angle = mix(T.MathUtils.clamp(angle, previous - span, previous + span), angle, q.lock);
      absolute.multiplyQuaternions(q.parent, upper);
    } else upper.copy(desired);
    q.hinge!.rotation.x = angle;
    q.end!.quaternion.copy(absolute)
      .multiply(q.hinge!.quaternion)
      .invert()
      .multiply(q.orientation);
  }
  count = 0;
}

const feet = [-1, 1].map(() => ({ x: 0, y: 0, z: 0, pitch: 0, yaw: 0 }));
const palm = new T.Vector3(),
  sword = new T.Quaternion(),
  point = new T.Vector3();
const inverse = new T.Quaternion();
function solvedPalm(destination: T.Vector3, { arm, elbow, hand }: Model["arms"][number]) {
  destination
    .copy(hand.position)
    .applyQuaternion(elbow.quaternion)
    .add(elbow.position)
    .applyQuaternion(arm.quaternion)
    .add(arm.position)
    .applyQuaternion(pivot);
}
// A flurry commits the next wind-up before the old hand has fully recovered.
// Keep its trail on the striking hand through that overlap.
const leftHanded = new WeakSet<Model>();

// Each stage poses the Ronin before his opponent. Read the last visible
// shoulder for the line of attack, then pass the cut direction to the
// receiving rig on the same tick. Replays on other stages stay independent.
const opponents = new WeakMap<T.Object3D, Model>();
const strokes = new WeakMap<Model, { time: number; side: number; pending: boolean }>();
const pauldron = new T.Vector3();
export function bladeHand(m: Model) {
  return m.arms[leftHanded.has(m) ? 1 : 0].hand;
}

export function pose(m: Model, frame: Motion, phrase?: Throne) {
  m.boss?.release();
  solvePose(m, frame, phrase);
  m.weave?.update(frame);
  m.plumage?.(frame);
  m.boss?.animate(frame, phrase);
}
function solvePose(m: Model, frame: Motion, phrase?: Throne) {
  const pulse = frame.hit && !frame.clash && !frame.defeat ? strokes.get(m) : undefined;
  // The blow arrives at the end of this interval. Apply just the first
  // impulse now so slow displays don't move the socket past the blade.
  const received = pulse?.pending && pulse.time === frame.time
    ? { ...frame, elapsed: Math.min(frame.elapsed ?? 1 / 120, 1 / 120) } : frame;
  if (pulse) pulse.pending = false;
  const flow = motionFlow(m, received);
  if (m.kind === "god") return judgement(m, frame, flow);
  let {
    step,
    time,
    run,
    wind,
    attack = 0,
    recovery = 0,
    direction = 1,
    dodge = 0,
    victory = 0,
    vault = false,
    flyingCut = 0,
    clash = 0,
    leap = 0,
    retreat = 0,
    defeat = 0,
    queued = false,
    combo = 0,
    hit = 0,
    broken = false,
    charged = false,
    draw = 1,
    finisher = false,
  } = frame;
  const hero = m.kind === "hero",
    fox = m.kind === "duelist",
    moth = m.boss?.id === "moth";
  const sky = frame.sky;
  const floating = sky?.height ?? 0;
  const liftedFoe = frame.lifted ?? 0;
  // A cancelled focus can leave a small amount of wind-up as it fades.
  // Keep the same shoulder leading until the player winds up again.
  if (hero && !attack && !recovery && wind) direction = flow.windSide;
  const twin = fox || m.kind === "mirror";
  const overlap = fox && wind > 0 && recovery > 0 && !attack;
  const casting = bellSide(phrase);
  if (overlap) direction = -direction;
  if (fox) {
    if (!clash && !leap && (casting ? casting > 0 : direction < 0)) leftHanded.add(m);
    else leftHanded.delete(m);
  }
  const breath = sin(time * 2.9 + step * 0.06);
  if (m.kind === "eye") {
    m.lens.position.y = 1.38 + 0.18 * sin(time * 3 + step * 0.14) - 0.09 * wind;
    m.halo.rotation.z = time * 1.35 + wind * 3;
    m.halo.rotation.y = sin(time) * 0.37;
    m.halo.scale.setScalar(1 + wind * 0.2);
    m.lens.rotation.x = 0.24 - wind * 0.38;
    return;
  }
  if (m.halo) {
    m.halo.rotation.z = time * (charged ? 1.86 : 0.6) + wind * 0.7;
    m.orbit.rotation.z = -time * 0.41 - wind * 1.31;
    m.orbit.rotation.y = sin(time * 2) * 0.24;
    m.orbit.scale.setScalar(1 + wind * 0.17 + Number(charged) * 0.11);
  }
  if (m.shield) m.shield.visible = !broken;

  const victoryPose = ease((victory - 0.12) / 0.84);
  const salute = ease(draw / 0.45) * (1 - ease((draw - 0.48) / 0.52));
  const rest = 1 - ease(draw / 0.4);
  const guardWeight = hero && attack ? 1 - ease(attack / 0.39) : 1;
  // Keep the Warden's heavy cleaver travelling at a steady rate into
  // the lock. The two lighter guards turn the shoulder a beat earlier.
  const bind = fox ? (m.boss?.id === "warden" ? clash : ease(clash ** 0.8)) : ease(clash);
  const intensity = frame.reduced ? 0.29 : 1;
  // The Moth touches down earlier in her flight than the Fox. The swing
  // clock at impact is a damage cue, never a second horizontal sword cut.
  if (moth && leap) attack = recovery = 0;
  const touchdown = moth ? 0.83 : 0.89;
  const airborne = ease(leap / 0.23) * (1 - ease((leap - touchdown + 0.19) / 0.19));
  const arc = ease(leap / 0.28) * (1 - ease((leap - 0.65) / 0.29)) * intensity;
  const dive = ease((leap - (moth ? 0.34 : 0.42)) / (moth ? 0.44 : 0.38));
  const stamp = ease((leap - touchdown + 0.22) / 0.22) * intensity;
  const crouch = stamp * (1 - 0.4 * ease((leap - touchdown) / (1 - touchdown)));
  // Recoil starts on the confirmed strike. Use the hit clock for the
  // first three beats, which keep running during the impact hold, and
  // the actual retreat arc for the planted recovery.
  const driven = fox && !m.boss && frame.retreat !== undefined && frame.powerful && flow.weight > 1;
  const staggerOut = driven ? 1 - ease((retreat - 0.7) / 0.3) : 0;
  const shoulderHit = staggerOut * ease(flow.reaction / 0.053);
  const ribs = staggerOut * ease((flow.reaction - 0.048) / 0.145);
  const buckle = staggerOut * ease((flow.reaction - 0.13) / 0.18);
  const jolt = shoulderHit * (1 - ribs) * intensity;
  const catchStep = sin(PI * ease((retreat - 0.36) / 0.6));
  const spring = sin(PI * ease(retreat)) * (1 - 0.78 * staggerOut);
  const evadeStep = fox && !driven ? sin(PI * retreat) * intensity : 0;
  // A clean retreat is a fencing pass backwards. Hold the forward
  // toe through takeoff, scissor the legs, then load the rear instep.
  const bounding = fox && !driven && frame.retreat !== undefined;
  const scissor = bounding ? ease(retreat / 0.32) : 0;
  const brakeStep = bounding ? ease((retreat - 0.51) / 0.31) : 0;
  const catchToe = driven && retreat < 0.056;
  const coilBack = frame.pushOff ? ease((attack - 0.52) / 0.38)
    : frame.retreat !== undefined && !driven ? 1 - ease(retreat / 0.213) : 0;
  const landOnHeel = retreat && !driven ? ease((retreat - 0.675) / 0.285) : 0;
  const chop = ease((leap - 0.53) / 0.4);
  const toll = phrase?.move === "quake" ? phrase.progress : 0;
  const heave = ease(toll / 0.32);
  const drop = ease((toll - 0.68) / 0.244);
  const transfer = ease((toll - 0.62) / 0.264);
  const strain = sin(PI * ease((toll - 0.18) / 0.54));
  const brakeBell = ease((toll - 0.91) / 0.09);
  if (!flow.dt) flow.heavyLanding = 0;
  if (toll > 0.87) flow.heavyLanding = 1;
  else flow.heavyLanding = max(0, flow.heavyLanding - 6.4 * flow.dt);
  const unwind = ease(flow.heavyLanding) * (1 - transfer) * (1 - bind);
  const loadBell = ease((toll - 0.29) / 0.38) * (1 - drop);
  const flutter = phrase?.move === "feint" ? sin(PI * phrase.progress) : 0;
  const switchback = phrase?.move === "feint" ? sin(2 * PI * phrase.progress) : 0;
  const fall = ease(defeat / 0.78);
  // At close range load onto the rear foot without moving either root
  // or the floor warning. Release into the attack and the parry bind.
  const room =
    frame.opponentGap === undefined
      ? 0
      : ease((2.03 - frame.opponentGap) / 0.74) * (1 - max(bind, airborne, fall, attack));
  // A rising strike leads with the forward knee. Keep the rear boot
  // extended through contact, then fold it in to clear the jaw on recoil.
  const leapCut = ease(flyingCut / 0.46);
  const tuck = vault ? sin(PI * dodge) ** 2 : 0;
  const impact = sin(PI * ease(defeat / 0.58));
  const land = sin(PI * flow.landing);
  const block =
    max(bind, ease(flow.guard) * guardWeight) * (1 - victoryPose) * (1 - max(airborne, stamp));
  const stagger = ease(flow.stagger) * (1 - bind) * (1 - airborne);
  const hurt = saturate(hit);
  const recoil = ease((1 - hurt) / 0.2) * ease(hurt / 0.73) * (1 - bind) * (1 - staggerOut);
  const slide = sin(dodge * PI);
  const stance = flow.stance;
  const track = flow.sword;
  if (track) {
    const { arm, elbow, hand } = m.arms[0];
    pivot.multiplyQuaternions(m.hips.quaternion, m.body.quaternion);
    solvedPalm(palm, m.arms[0]);
    sword
      .copy(pivot)
      .multiply(arm.quaternion)
      .multiply(elbow.quaternion)
      .multiply(hand.quaternion);
    track.update(frame, flow.dt, palm, sword);
  }
  const settling = hero && track ? track.finish : 0;
  const brace = settling * (1 - (track?.release ?? 0));
  const recover = hero && track && !track.raised && !run ? track.recover : 0;
  const pickup = hero && stance && !attack && !dodge && !run && !hit
    ? sin(PI * stance.plants[0].collect) * intensity : 0;
  const offer = hero ? ease(flow.feint) * (1 - max(bind, attack, hit, fall)) * intensity : 0;
  const slipBack = hero && frame.feint && !!dodge;
  const yielding = hero && hit && !attack ? (1 - max(bind, slide, fall)) * intensity : 0;
  const lash = yielding * ease(flow.reaction / 0.081) * (1 - ease((flow.reaction - 0.08) / 0.32));
  const absorb = yielding * ease((flow.reaction - 0.09) / 0.31) * (1 - ease((flow.reaction - 0.53) / 0.47));
  stance?.prepare(
    m,
    flow.dt,
    !!(
      defeat ||
      vault ||
      airborne > 0.1 ||
      (spring > 0.1 && !(bounding && retreat > 0.76)) ||
      leapCut > 0.1 ||
      (slide > 0.13 && !slipBack) ||
      floating ||
      liftedFoe
    ),
    hero && flow.landing > 0,
    recover,
  );
  const bounce = sin(PI * flow.deflect ** 2) * (1 - bind) * intensity;
  const flinch = fox || hero ? recoil * flow.response * flow.weight : 0;
  const strike = attack
    ? hero
      ? mix(flow.load, 1, ease(attack / 0.39))
      : 1
    : ease((recovery - 0.055) * 1.69);
  const follow = attack ? 0 : sin(saturate(recovery) * PI);
  const action = 1 - max(stagger, block, victoryPose, slide, airborne, fall, spring);
  const orbit = (frame.traverse ?? 0) / 2.42;
  const bank = orbit * sin(PI * attack) * intensity;
  const reversal = hero && flow.riposte && attack ? bank : 0;
  const outside = hero && flow.backcut
    ? Math.sign(flow.backcut) * (attack ? ease(attack / 0.28) : ease(recovery / 0.76)) * action
    : 0;
  const drawAcross = outside * sin(PI * attack) * intensity;
  const chamberSide = hero && flow.flank && (!attack || flow.backcut)
    ? Math.sign(flow.flank) * ease(Math.abs(flow.flank)) * (1 - max(bind, dodge, hit, fall))
    : 0;
  // Before the return, let the head lead the outside shoulder down
  // into the turn. The loaded leg releases before the wrists do.
  const gatherCut = chamberSide * (1 - ease(attack / 0.41)) * intensity;
  const setCut = Math.abs(gatherCut);
  const crossing = hero && (flow.riposte || flow.backcut) && !dodge && !hit;
  const arena = m.root.parent?.parent;
  if (fox && arena && !m.boss && !defeat) opponents.set(arena, m);
  const opponent = outside && crossing && arena ? opponents.get(arena) : undefined;
  const paired = !!opponent && opponent.root.parent?.parent === arena;
  const elapsed = track?.impactAge ?? 1;
  const sweepOut = outside && !attack ? ease((elapsed - 0.005) / 0.127) : 0;
  if (paired && !attack && elapsed === 0)
    strokes.set(opponent, { time, side: Math.sign(outside), pending: true });
  if (fox && !pulse) strokes.delete(m);
  const struckSide = pulse && time >= pulse.time && time - pulse.time < 0.2 ? pulse.side : 0;
  const knock = struckSide ? ease((flow.reaction - 0.032) / 0.158) *
    (1 - ease((flow.reaction - 0.29) / 0.334)) * intensity : 0;
  const yieldStep = struckSide ? ease((flow.reaction - 0.24) / 0.337) *
    (1 - ease((flow.reaction - 0.64) / 0.36)) * intensity : 0;
  const arrive = crossing ? attack ? ease((attack - 0.672) / 0.328) : ease((recovery - 0.34) / 0.56) : 0;
  const landCut = arrive * (1 - (attack ? 1 : track?.compression ?? 0));
  // Finish the preceding cut, then start collecting the pommel while
  // recovery is still running in slow motion. The chime needs both hands.
  const drawLoad = attack
    ? 0
    : (frame.drawLoad ?? 0) * action * (1 - ease((recovery - 0.62) / 0.31));
  const cut = strike * action;
  const prepare = wind * (1 - strike) * action;
  const finish = Number(finisher);
  const counter = hero ? flow.counter * cut * intensity : 0;
  const chamber = hero
    ? ease(flow.hold) * (1 - strike) * (1 - max(slide, block, victoryPose, wind))
    : 0;
  const stride = saturate(run) * (1 - max(cut, prepare, slide, stagger, victoryPose));
  const cycle = stance?.phase(step / turn, stride, frame.sidestep) ?? step / turn;
  // While strafing, the legs follow roof velocity independently of
  // the shoulders. Lower the pelvis over each receiving foot.
  const acrossStep = frame.sidestep && stance ? ease((Math.abs(stance.lateral) - 0.18) / 0.42) * stride : 0;
  const sideLoad = acrossStep * (0.5 + 0.5 * cos(2 * turn * (cycle - 0.114)));
  const gait = sin(cycle * turn) * stride;
  // A long approach leaves the floor. A cut within sword reach keeps
  // the supporting toe down. Aerial strikes already have their own arc.
  const flight = stance?.flight(hero ? (flyingCut || sky ? 0 : attack) : clash) ?? 0;
  // Rotation starts at the planted foot. The sword comes through a beat later.
  const u = attack || 1;
  const timing = hero ? 0.81 : 0.69;
  const hip = ease((u + 0.074 + 0.052 * counter) / timing);
  const chest = ease((u - 0.064 + 0.035 * counter) / (timing + 0.087));
  // The simulation holds the final attack frame at contact. Finish the
  // arc in the first 109 ms of recovery, then pull the blade back to guard.
  const edge = hero
    ? attack
      ? 0.53 * ease((u - 0.16) / 0.84) ** 1.38
      : 0.53 + 0.47 * sin(PI * 0.5 * saturate((1 - recovery) / 0.455))
    : ease((u - 0.075) / 0.73);
  // The Fox leads with the cross-guard before the strike. If the hero
  // parries, the near blade is already travelling into the lock.
  const extend =
    fox && !toll ? (attack ? 1 - ease((attack - 0.15) / 0.31) : ease((wind - 0.727) / 0.239)) : 0;
  const twist = direction * (1 - 0.59 * finish);
  const low = prepare + cut * (1 - hip);
  const reverse = (hero && recovery > 0) || overlap ? -1 : 1;
  const drawSide = direction * reverse;
  const load = reverse * prepare + cut * (1 - hip);
  const press = cut * hip;
  const idle = 1 - max(cut, prepare, stride, slide, stagger, block);
  const weight = sin(time * 1.42) * idle;
  const lead = fox ? 1 : -1;
  const rise = sin(PI * u) * cut;
  // The body loads through three different arcs. A return clears the hip
  // and rolls upward. The heavy stroke folds through the knees. The heel
  // and shoulder continue to rotate after the blade has found its mark.
  const returning = Number(hero && direction < 0 && !finish);
  // A linked low stroke stays outside the leading knee until the wrist
  // rolls through. A linked rising stroke feeds the two-handed lift.
  const link =
    hero && combo > 0 && combo < 3 && !attack
      ? ease((1 - recovery - 0.15) / 0.4) *
        (1 - max(block, stagger, slide, fall, victoryPose, leapCut)) *
        ease(flow.hold)
      : 0;
  const coil =
    fox && !toll ? sin(PI * ease(wind)) * (1 - max(cut, bind, stagger, airborne)) * intensity : 0;
  const stalk = fox ? block * (1 - max(bind, stagger, slide, spring)) * intensity : 0;
  // Only an anticipated attack closes the ordinary open (0.67) guard.
  const read = fox ? ease((flow.guard - 0.67) / 0.33) * (1 - bind) : 0;
  // Shift the attacker's hips before the blades extend. In response, the
  // Ronin settles into the rear leg and brings the open hand to the guard.
  const warning = hero
    ? (frame.threat ?? 0) *
      (1 -
        max(
          prepare,
          cut,
          stride,
          slide,
          stagger,
          block,
          chamber,
          victoryPose,
          recoil,
          flow.landing,
        )) *
      intensity
    : 0;
  // Three cuts made from the same spot cannot all step out on the same
  // leg. The first stamps into the forehand, the return draws back over
  // the rear foot and the two-handed stroke drives across the gap again.
  // Work in the planted fighter's frame. A vault, flanking cut or thrust
  // already has its own momentum and must not acquire a second stride.
  const grounded =
    hero && !sky && !frame.thrust && !orbit && !flyingCut && !track?.raised
      ? intensity * action * (1 - max(flight, drawLoad, recoil))
      : 0;
  const readGuard = warning * (1 - drawLoad);
  const preload = grounded * prepare;
  const strideCut = grounded * (attack ? ease((attack - 0.11) / 0.6) : ease(recovery / 0.72));
  const stepIn = strideCut * (1 - returning);
  const stepBack = strideCut * returning;
  // Lead the blade with the pelvis. At the top of the rising return the
  // trailing knee catches the hips under the lifted guard.
  const pushOff = grounded * (attack ? ease((attack - 0.2) / 0.53) : ease(recovery / 0.88));
  const handoff = grounded * link * returning;
  const forwardCut = pushOff * (1 - returning);
  const drawBack = pushOff * returning;
  const plant = forwardCut * (attack ? ease((attack - 0.44) / 0.52) : 1);
  const overhead = finish * forwardCut;
  // Following a committed step, lift the leading heel for the short
  // retreat into guard. A buffered return already owns that step.
  const collect =
    grounded && !queued && !attack && recovery && !returning
      ? grounded * sin(PI * ease(finish ? (recovery - 0.25) / 0.44 : recovery / 0.46))
      : 0;
  // The Fox catches her weight on the trailing leg before she lifts the
  // leading boot. Uncoil the pelvis first, leaving the shoulder wound
  // until the cross-guard starts to open. Either hand can lead the cut.
  const advance = fox && !m.boss ? action * (1 - strike) * intensity : 0;
  const sit = advance * ease((wind - 0.45) / 0.15) * (1 - ease((wind - 0.61) / 0.2));
  const uncoil = advance * ease((wind - 0.58) / 0.18) * (1 - ease((wind - 0.76) / 0.2));
  const commitStep = advance * ease((wind - 0.66) / 0.3);
  const braceGuard = read * (1 - ease(hit / 0.77));
  const catchHigh = braceGuard * Number(!!frame.highGuard);
  const thrust = frame.thrust
    ? (1 - bind) * (attack ? ease(attack / 0.47) : ease(recovery / 0.86))
    : 0;
  const reachPoint = attack ? ease((attack - 0.24) / 0.73) : ease(recovery / 0.81);
  const drawPoint =
    frame.thrust && attack ? sin(PI * ease(attack / 0.72)) * (1 - bind) * intensity : 0;
  const fold = fox ? shock(flow.reaction, 0.024) * (1 - bind) * intensity * flow.weight * (1 - staggerOut) : 0;
  const wrench = fox
    ? shock(flow.reaction, 0.18) * (1 - bind) * flow.response * intensity * flow.weight * (1 - staggerOut)
    : 0;
  const drive = rise * intensity;
  const carry = (attack ? 0 : sin(PI * ease((1 - recovery) / 0.72))) * cut * intensity;
  const liftOff = (finish * 0.153 + returning * 0.043 - 0.056) * drive;
  const sink = (0.149 * finish + 0.077 - 0.145 * returning) * carry;
  // The first stroke rolls into the rising return. The sternum stays
  // turned for the first part of the lift, trailing the leading hip.
  const sweepThrough = grounded * (1 - finish) * (returning ? rise : carry);
  const coilReturn = grounded * returning * rise;
  const heelCatch = grounded * finish * (attack ? ease((attack - 0.35) / 0.345) : 1);
  const evade =
    (stance?.dt ? T.MathUtils.clamp(stance.turn / (25 * stance.dt), -1, 1) : 0) * slide;
  const swivel = (stance?.swivel ?? 0) * (1 - max(slide, bind, airborne, spring, fall));
  // Set the back foot first after a dash. The free knee keeps turning
  // through the landing and can step straight into the next strike.
  const brake = hero ? ease((1 - flow.landing) / 0.7) * ease(flow.landing / 0.15) : 0;
  const sway = cos(cycle * turn) * stride;
  const slip = hero && !vault ? slide * intensity : 0;
  const bankStep = (stance?.lateral ?? 0) * slip;
  const backstep = (stance?.reverse ?? 0) * slip;
  const push = slip * cos(PI * dodge);
  // Shift the pelvis onto the rear leg before the lead sole comes up.
  // The hips and shoulder girdle counter-rotate as weight crosses the stance.
  const weightShift = stance
    ? lead *
      (0.126 * press -
        0.101 * low -
        0.089 * recoil +
        0.063 * land -
        0.058 * stagger +
        0.041 * carry)
    : 0;
  let hipYaw = mix(
    (hero ? 0.29 : fox ? -0.31 : 0.14) * idle +
      0.12 * gait +
      twist * (press * 0.48 - load * 0.39) +
      0.065 * direction * carry +
      0.192 * brace -
      0.17 * direction * coil -
      0.142 * stalk +
      0.16 * wrench -
      0.126 * evade +
      0.34 * block -
      0.24 * slide +
      0.332 * bankStep +
      0.57 * spring +
      0.08 * stagger +
      0.191 * flinch +
      0.34 * flow.side * chamber +
      airborne * (0.48 - 0.92 * chop) -
      0.38 * fall,
    0.426,
    bind,
  );
  let spineYaw = mix(
    twist * ((chest * 2 - 1) * 0.63 * cut - reverse * prepare * 0.64) -
      (hero ? 0.04 : 0.08) * idle -
      0.27 * gait -
      0.51 * block +
      0.35 * slide -
      0.482 * bankStep -
      0.44 * spring +
      0.2 * stagger +
      victoryPose * 0.37 -
      (fox ? -0.49 * flinch : hero ? -0.315 * flinch : recoil * 0.22) +
      0.139 * direction * carry +
      0.194 * brace -
      0.277 * direction * coil +
      0.165 * stalk -
      0.34 * wrench +
      0.253 * evade +
      (fox ? -0.271 : 0.17) * bounce +
      weight * 0.045 +
      0.39 * flow.side * chamber +
      airborne * (0.53 - 1.16 * chop) +
      fall * 1.01,
    0.213,
    bind,
  );
  let lean = mix(
    0.095 +
      0.21 * stride +
      0.146 * flight +
      0.19 * low +
      0.23 * press +
      0.12 * follow +
      0.48 * slide +
      0.277 * push -
      0.322 * backstep +
      0.09 * block +
      0.486 * stagger -
      0.31 * spring -
      (fox ? 0.61 * flow.weight : 0.44) * recoil -
      0.075 * victoryPose -
      0.08 * salute -
      0.207 * rise * finish +
      0.194 * rise * returning +
      0.85 * sink +
      0.201 * brace +
      0.208 * coil +
      0.214 * stalk -
      0.254 * fold +
      (fox ? -0.29 : 0.141) * bounce +
      0.159 * counter * rise -
      0.17 * leapCut +
      0.015 * breath +
      0.37 * land +
      0.63 * tuck +
      0.43 * airborne * (chop - 0.25) -
      0.59 * impact -
      0.45 * fall,
    0.231,
    bind,
  );
  let roll = mix(
    0.12 * twist * (press - load) +
      0.035 * sway -
      0.157 * direction * coil -
      0.135 * stalk +
      0.23 * wrench -
      0.22 * slide +
      0.17 * push -
      0.35 * bankStep +
      0.13 * block +
      0.14 * stagger -
      (fox ? 0.3 * flinch : hero ? 0.227 * flinch : 0.16 * recoil) +
      0.177 * twist * drive +
      0.181 * evade +
      (fox ? 0.191 : -0.161) * bounce +
      0.25 * airborne -
      0.34 * fall +
      0.22 * impact,
    -0.08,
    bind,
  );
  if (hero) {
    hipYaw -= 0.26 * warning + 0.078 * readGuard;
    spineYaw -= 0.23 * warning;
    lean += 0.1 * warning + 0.09 * readGuard;
    roll -= 0.115 * warning + 0.082 * readGuard;
    hipYaw += 0.146 * handoff + 0.125 * direction * grounded * rise;
    spineYaw -= 0.13 * direction * grounded * rise;
    lean += 0.158 * plant - 0.214 * drawBack - 0.066 * handoff;
    roll += 0.116 * plant - 0.167 * drawBack;
    lean += 0.233 * coilReturn - 0.121 * sweepThrough;
    roll += 0.181 * sweepThrough;
    hipYaw -= 0.162 * sweepThrough;
    spineYaw += 0.168 * sweepThrough;
    // Reopen the hips first. Hold the hilt down while the chest settles
    // and the rear leg swings around the supporting toe.
    hipYaw += 0.224 * recover;
    spineYaw += 0.117 * recover;
    lean += 0.134 * recover;
    hipYaw -= 0.176 * pickup;
    spineYaw += 0.232 * pickup;
    roll += 0.145 * pickup;
    lean += 0.117 * pickup;
    hipYaw += 0.21 * offer * (1 - 1.63 * slide);
    spineYaw -= 0.35 * offer * (1 - 1.46 * slide);
    lean -= 0.22 * offer * land;
    roll += 0.123 * offer;
    if (yielding) {
      // A glancing hit snaps the struck shoulder away first. The ribs
      // fold over the back thigh after the feet have caught the weight.
      const side = flow.response;
      hipYaw += side * (0.15 * lash - 0.39 * absorb);
      // Cancel the generic backward flinch. Otherwise it untwists the
      // spine as the wounded shoulder is turning across the torso.
      spineYaw -= 0.315 * flinch + side * (0.45 * lash + 0.54 * absorb);
      lean += -0.13 * lash + 0.71 * absorb;
      roll += side * (0.37 * lash - 0.21 * absorb);
    }
    // Sink into the back hip as the edge is drawn. The outside hip leads
    // the curved step and the shoulders lag until the blade comes down.
    hipYaw = mix(hipYaw, -0.218 * drawSide, drawLoad) - 0.27 * bank;
    spineYaw = mix(spineYaw, -0.283 * drawSide, drawLoad) + 0.44 * bank;
    lean = mix(lean, 0.218, drawLoad) + 0.15 * Math.abs(bank);
    roll = mix(roll, -0.109 * drawSide, drawLoad) + 0.21 * bank;
    // After the close bind turn the hip toward the exit, keeping the
    // ribs and the weapon behind it until the landing leg reaches out.
    hipYaw += 0.37 * reversal + 0.42 * drawAcross + 0.284 * chamberSide;
    spineYaw -= 0.55 * reversal + 0.63 * drawAcross + 0.441 * chamberSide;
    hipYaw += 0.183 * gatherCut;
    spineYaw -= 0.494 * gatherCut;
    lean += 0.383 * setCut;
    roll += 0.26 * gatherCut;
    if (stance && acrossStep) {
      lean += 0.213 * sideLoad;
      roll -= 0.28 * stance.lateral * acrossStep;
      hipYaw += 0.196 * stance.lateral * acrossStep;
    }
    roll -= 0.43 * reversal + 0.56 * drawAcross;
    lean += 0.16 * Math.abs(reversal) + 0.28 * Math.abs(drawAcross);
    // The back leg catches the turn. Unwind from the waist before the
    // shoulder follows and the hands close the last part of the arc.
    if (crossing) {
      const side = flow.riposte ? direction : -Math.sign(flow.backcut);
      hipYaw += side * 0.284 * arrive;
      spineYaw += side * (0.232 * landCut - 0.142 * arrive);
      lean += 0.165 * arrive + 0.11 * landCut;
      roll += side * 0.155 * arrive;
    }
    if (outside) {
      // Wind around the loaded leg. The heel launches the hip first,
      // the shoulder whips past it on the way out of the cut.
      const side = Math.sign(outside);
      const lead = attack ? ease((attack - 0.39) / 0.537) : 1;
      const turn = attack ? ease((attack - 0.63) / 0.469) : 0.89 + 0.11 * sweepOut;
      const weight = Math.abs(outside) * (side < 0 ? 0.62 : 1) * intensity *
        (attack ? ease((attack - 0.147) / 0.47) : ease((recovery - 0.29) / 0.487));
      hipYaw = mix(hipYaw, side * (0.54 - 1.063 * lead + 0.163 * sweepOut), weight);
      spineYaw = mix(spineYaw, side * (0.121 - 0.41 * turn - 0.462 * sweepOut), weight);
      roll = mix(roll, side * (-0.413 + 0.55 * turn + 0.284 * sweepOut), weight);
      lean = mix(lean, 0.811 - 0.447 * turn - 0.271 * sweepOut, weight);
    }
    if (thrust) {
      hipYaw = mix(hipYaw, -0.17 + 0.44 * reachPoint, thrust) - 0.16 * drawPoint;
      spineYaw = mix(spineYaw, -0.19 + 0.53 * reachPoint, thrust) - 0.13 * drawPoint;
      lean = mix(lean, 0.13 + 0.43 * reachPoint, thrust) - 0.17 * drawPoint;
      roll = mix(roll, -0.19 + 0.13 * reachPoint, thrust) - 0.13 * drawPoint;
    }
  }
  if (fox) {
    // Opening the high cross guard straightens the torso. Against the low
    // line the shoulder turns inwards and braces under the blade instead.
    hipYaw += 0.17 * braceGuard - 0.34 * catchHigh;
    hipYaw = mix(hipYaw - 0.093 * direction * sit, 0.28, 0.39 * uncoil);
    spineYaw += 0.28 * braceGuard + 0.11 * catchHigh;
    lean -= 0.12 * commitStep + 0.24 * catchHigh + 0.068 * sit;
    roll += 0.09 * commitStep + 0.16 * braceGuard - 0.29 * catchHigh + 0.108 * sit;
    if (driven) {
      // The near shoulder turns down and away. Only after the ribs
      // have folded does the pelvis swivel to catch the sideways step.
      const side = flow.response;
      hipYaw = mix(hipYaw, side * (0.43 - 0.52 * catchStep), buckle);
      spineYaw = mix(spineYaw, side * (0.55 - 0.42 * catchStep), ribs);
      lean = mix(lean, 0.76 - 0.39 * catchStep, ribs);
      roll = mix(roll, -side * (0.32 + 0.14 * ribs - 0.36 * catchStep), shoulderHit);
    }
    if (struckSide) {
      // Lift the exposed shoulder with the rising edge. The pelvis
      // catches up after the ribs as the other leg takes the load.
      hipYaw += struckSide * (0.115 * knock + 0.359 * yieldStep);
      spineYaw += struckSide * (0.394 * knock + 0.241 * yieldStep);
      lean += -0.305 * knock + 0.426 * yieldStep;
      roll += struckSide * (0.36 * knock - 0.274 * yieldStep);
    }
    if (evadeStep) {
      // Counter-rotate the ribs against the trailing hip during the
      // retreat and keep looking down the blade until the heel catches.
      lean += 0.706 * evadeStep;
      hipYaw += 0.372 * evadeStep;
      roll += 0.258 * evadeStep;
      spineYaw += (0.271 - 0.83 * retreat) * evadeStep;
    }
    lean += 0.287 * coilBack + 0.162 * landOnHeel;
    hipYaw += 0.234 * coilBack - 0.157 * landOnHeel;
    if (leap) {
      // The Fox coils then unwinds across the roof. The Moth banks on
      // the far wing then pitches into the dive, reaching past her feet.
      hipYaw += (moth ? -0.42 : 0.18) * arc * (1 - 2 * dive) - 0.29 * crouch;
      spineYaw -= (moth ? 0.37 : 0.17) * arc + (moth ? 0.13 : 0.36) * crouch;
      lean +=
        arc * (moth ? -0.18 + 0.86 * dive : -0.24 + 0.57 * dive) + (moth ? 0.65 : 0.58) * crouch;
      roll += arc * (moth ? -0.41 + 0.68 * dive : 0.26 - 0.63 * dive) - 0.21 * crouch;
    }
  }
  if (m.boss) {
    // The early bells pass weight between shoulders. The central stroke
    // commits both hands. The Moth tilts into a feint, then reverses the bank.
    const stanceWeight = (1 - max(bind, stagger, fall, recoil)) * intensity;
    if (m.boss.id === "warden") {
      const side = casting || -0.42;
      const force = heave * stanceWeight;
      hipYaw = mix(hipYaw, side * (0.21 - 0.52 * drop), force);
      spineYaw = mix(spineYaw, side * (0.25 + 0.18 * loadBell - 0.47 * drop), force);
      // The hips brake before the chest. Keep the chin up until both
      // cleavers reach the ground, then let the shoulders overshoot.
      lean = mix(lean, -0.12 - 0.21 * loadBell + 0.77 * drop + 0.14 * brakeBell, force);
      lean = mix(lean, 0.68, unwind * stanceWeight);
      roll = mix(roll, side * (0.19 + 0.08 * loadBell - 0.39 * drop), force);
    } else {
      lean -= 0.124 * stalk * stanceWeight;
      roll += (0.352 * switchback - 0.237 * airborne) * stanceWeight;
      spineYaw += 0.376 * flutter * stanceWeight;
    }
    lean -= 0.17 * room * (1 - max(drop, crouch));
  }
  if (sky) {
    // Drop the leading shoulder into a weighted crouch. Rotate the hip
    // first, letting the sternum catch it on the way up. A second stroke
    // cuts the other way, winding both arms over the head for the dive.
    const coil = sin(PI * sky.lift);
    const snap = ease((sky.lift - 0.34) / 0.61);
    const scissor = ease((sky.time - 0.24) / 0.21);
    const landing = ease(sky.dive);
    const power = ease(sky.lift * 2.75);
    hipYaw = mix(hipYaw, -0.51 + 0.85 * snap - 0.67 * scissor + 0.64 * landing, power);
    spineYaw = mix(
      spineYaw,
      -0.52 + 0.98 * ease((sky.lift - 0.42) / 0.68) - 0.67 * scissor + 0.41 * landing,
      power,
    );
    lean = mix(
      lean,
      0.16 + 0.43 * coil - 0.37 * floating + (sky.falling ? -0.21 : 0.36) * landing,
      power,
    );
    roll = mix(roll, 0.24 * coil - 0.19 * floating * sky.side + 0.19 * sin(PI * sky.dive), power);
  } else if (liftedFoe) {
    lean -= liftedFoe * 0.56;
    roll += liftedFoe * 0.18;
  }
  if (stance) {
    // Preserve angular velocity through interrupted blocks and follow-ups.
    // Resolve full contact on the exact simulation frame of a successful bind.
    if (extend) {
      hipYaw = mix(hipYaw, 0.28, extend);
      spineYaw = mix(spineYaw, 0.12 * direction, extend);
    }
    const lock = fox ? clash : bind ** 1.7;
    const lastYaw = stance.waist.at.y + stance.trunk.at.y;
    const hips = stance.waist.track(
      0.048 * low - 0.06 * press + 0.071 * land + 0.112 * (crouch + transfer),
      hipYaw,
      weightShift * 0.68 -
        0.08 * sway -
        0.072 * flinch +
        0.12 * (commitStep - warning - drawPoint) - 0.079 * sit,
      stance.dt,
      attack ? 86 : 50,
      lock,
    );
    const spine = stance.trunk.track(
      lean, spineYaw, roll, stance.dt, attack ? 62 : 42, max(lock, 0.24 * jolt, 0.39 * lash),
    );
    // A change of target rotates the whole actor at the same time as the
    // local cut. Borrow from the spine twist when those two turns add up.
    if (stance.dt) {
      const travel = hips.y + spine.y - lastYaw + stance.turn;
      const limit = 35 * stance.dt;
      const bend = 27.8 * stance.dt;
      if (Math.abs(stance.turn) < limit) {
        const allowed = T.MathUtils.clamp(travel, -limit, limit) - stance.turn;
        spine.y = T.MathUtils.clamp(
          lastYaw - hips.y + T.MathUtils.clamp(allowed, -bend, bend),
          -0.91,
          0.91,
        );
      }
    }
    hipYaw = hips.y;
    lean = spine.x;
    spineYaw = spine.y;
    roll = spine.z;
    m.hips.rotation.set(hips.x, hipYaw, hips.z, "YXZ");
  } else m.hips.rotation.set(0, hipYaw, 0);
  m.body.rotation.set(lean, spineYaw, roll, "YXZ");
  // Keep eyes on the opponent while the shoulders and hips counter-rotate.
  m.head.rotation.set(
    -0.78 * lean +
      0.09 * low +
      0.23 * stagger -
      0.13 * recoil +
      0.05 * salute -
      0.08 * victoryPose -
      0.31 * impact +
      0.18 * floating -
      0.21 * liftedFoe +
      0.22 * fall +
      0.28 * (crouch + brakeBell) +
      0.13 * arc,
    -0.83 * (hipYaw + spineYaw) + 0.52 * victoryPose + 0.03 * weight + 0.24 * wrench,
    -0.71 * roll + 0.03 * breath + 0.182 * flinch + 0.086 * bounce,
    "YXZ",
  );
  if (driven) {
    const lag = shoulderHit - buckle;
    m.head.rotation.x += (0.39 * lag + 0.19 * buckle) * intensity;
    m.head.rotation.y -= flow.response * (0.37 * lag + 0.21 * buckle) * intensity;
    m.head.rotation.z -= flow.response * (0.28 * lag + 0.12 * buckle) * intensity;
  }
  if (yielding) {
    m.head.rotation.y -= flow.response * (0.52 * lash + 0.18 * absorb);
    m.head.rotation.x += 0.48 * absorb - 0.15 * lash;
    m.head.rotation.z += flow.response * 0.32 * lash;
  }
  if (fox && !m.boss)
    emote(m.head, frame, flow.dt, max(prepare, cut, 0.72 * airborne), max(stagger, recoil), roll);
  else if (hero) firebirdEyes(m.head, frame, max(prepare, cut), max(stagger, recoil));
  for (const [i, lock] of m.tails.entries()) {
    const phase = time * 5.1 - i * 0.64;
    let pitch = 0.22 * stride + 0.33 * press - 0.17 * follow - 0.36 * stagger + 0.3 * recoil;
    if (fox && stance) {
      // The root follows the skull. The long tips lag through a turn,
      // compress during a vault and lift slightly as the body brakes.
      const curl = stance.crest[i].track(
        -0.86 * airborne +
          1.02 * arc * dive +
          0.72 * crouch +
          0.85 * land +
          0.42 * recoil +
          0.2 * sin(phase) -
          0.052 * stance.center.velocity.y,
        0.52 * flinch +
          0.28 * twist * (press - low) +
          0.13 * cos(phase * 0.93) +
          T.MathUtils.clamp(stance.turn * 4 + 0.062 * stance.trunk.velocity.y, -1, 1),
        pitch - 0.105 * airborne + 0.142 * crouch - 0.09 * sit,
        stance.dt,
        i === 1 ? 10 : i === 0 ? 20 : 14,
        0,
      );
      // The outside locks brake separately. The longer centre sweeps
      // through last, with the same response on a turn or a landing.
      pitch = mix(pitch, curl.z, 0.74 * intensity);
      const shape = (lock.children[0] as T.Mesh).morphTargetInfluences;
      if (shape) {
        shape[0] = curl.x;
        shape[1] = curl.y;
      }
    }
    lock.rotation.set(
      0.09 * sin(phase) + pitch,
      0.15 * cos(phase * 0.73) - 0.31 * twist * (press - low) + 0.08 * (i - 1) * rise,
      0.055 * sin(phase * 1.19),
    );
  }

  // The grounded interval is linear in distance traveled. It cancels root
  // translation until toe-off. During the return the heel leads the knee.
  let x =
    weightShift -
    0.069 * brace +
    0.085 * stalk +
    0.086 * direction * coil -
    0.121 * wrench -
    0.114 * evade +
    0.145 * bankStep -
    0.124 * flinch -
    0.045 * sway -
    0.093 * twist * (press - load) +
    0.017 * weight +
    0.056 * stagger -
    0.162 * fall;
  let z =
    0.03 * idle -
    0.118 * low +
    0.125 * press +
    0.083 * brace +
    0.086 * stalk -
    0.109 * coil -
    0.092 * fold -
    0.081 * bounce +
    0.069 * drive -
    0.071 * block -
    0.155 * recoil +
    0.118 * slide -
    0.24 * backstep -
    0.139 * impact -
    0.245 * fall -
    0.092 * stagger;
  let pelvis =
    1.185 +
    0.013 * breath -
    0.19 * low -
    0.109 * press -
    0.112 * follow -
    0.224 * slide -
    0.125 * push -
    0.15 * block -
    0.345 * stagger -
    0.08 * recoil +
    0.025 * victoryPose -
    stride * (0.071 + 0.061 * cos(2 * cycle * turn)) +
    0.053 * rise -
    sink +
    liftOff +
    0.069 * swivel -
    0.176 * land -
    0.237 * tuck -
    0.185 * airborne -
    0.39 * fall -
    0.114 * chamber -
    0.145 * brace * (1 - cut) -
    0.104 * coil -
    0.058 * stalk -
    0.071 * press * finish -
    0.105 * bind * Number(fox);
  if (stance) {
    x = mix(x, 0.105, drawLoad);
    z = mix(z, -0.154, drawLoad);
    pelvis = mix(pelvis, 0.884, drawLoad);
    // The return already carries the free sword toward the trailing leg.
    x -= (direction > 0 ? 0.169 : 0.072) * sit;
    z += 0.049 * uncoil - 0.017 * sit;
    pelvis -= 0.106 * sit;
    x += 0.102 * warning + 0.134 * drawPoint + 0.084 * commitStep - 0.052 * braceGuard;
    pelvis -= 0.158 * warning + 0.1 * drawPoint + 0.092 * thrust * reachPoint;
    // Let the Fox rise out of the guard squat on a running step.
    if (fox) pelvis += 0.119 * stride;
    pelvis -= 0.203 * evadeStep + 0.311 * coilBack + 0.32 * landOnHeel;
    z -= 0.034 * coilBack + 0.129 * landOnHeel;
    // Reach backward from a tucked hip. Hold the body just above the
    // landing leg through rebound, then transfer into the first stride.
    if (bounding) {
      x += 0.183 * coilBack - 0.168 * brakeStep;
      z += 0.083 * coilBack - 0.106 * brakeStep;
    }
    // In a lateral pass the head starts travelling before the feet
    // meet. Recover over the outside instep as it passes under the hips.
    x += 0.179 * stance.lateral * acrossStep * (1 - 1.64 * sideLoad);
    x -= 0.242 * gatherCut;
    pelvis -= 0.259 * setCut;
    z += 0.088 * setCut;
    pelvis -= 0.094 * acrossStep + 0.201 * sideLoad;
    x += 0.074 * sideLoad * stance.lateral;
    if (hero) {
      x += 0.074 * readGuard + 0.074 * preload + 0.082 * drawBack;
      z += 0.183 * forwardCut + 0.058 * overhead - 0.145 * readGuard -
        0.098 * preload - 0.203 * drawBack - 0.166 * handoff;
      pelvis -= 0.108 * readGuard + 0.078 * preload + 0.074 * plant -
        0.045 * drawBack + 0.14 * handoff;
      pelvis += 0.069 * sweepThrough - 0.214 * coilReturn - 0.06 * heelCatch * rise;
      x -= 0.135 * recover;
      z += 0.085 * recover;
      pelvis -= 0.113 * recover;
      // Keep the mass low as the pivot ends and the old front knee
      // rises. Settle on the rear leg, then lengthen the stance again.
      z -= 0.084 * pickup + 0.106 * offer + 0.086 * absorb;
      x += 0.155 * pickup + 0.097 * offer - 0.16 * flow.response * absorb;
      pelvis -= 0.16 * pickup + 0.176 * absorb;
      if (recover || pickup || track?.transfer)
        pelvis = min(pelvis, 1.19 - 0.21 * max(recover, track?.transfer ?? 0));
      pelvis -= 0.14 * Math.abs(reversal) + 0.29 * Math.abs(drawAcross);
      x -= 0.143 * reversal + 0.164 * drawAcross;
      z -= 0.133 * Math.abs(reversal) + 0.156 * Math.abs(drawAcross);
    }
    if (driven) {
      x = mix(x, flow.response * (0.085 - 0.23 * catchStep), buckle);
      z = mix(z, -0.225 + 0.23 * catchStep, ribs);
      pelvis = mix(pelvis, 0.715 + 0.215 * catchStep, buckle);
    }
    if (struckSide) {
      x -= struckSide * (0.061 * knock + 0.153 * yieldStep);
      z -= 0.102 * knock + 0.043 * yieldStep;
      pelvis -= 0.087 * knock + 0.131 * yieldStep;
    }
    pelvis += 0.11 * catchHigh - 0.095 * braceGuard - 0.082 * commitStep;
    z +=
      0.14 * thrust * reachPoint -
      0.115 * drawPoint -
      0.105 * warning +
      0.135 * commitStep -
      0.044 * braceGuard;
    z -= 0.18 * room;
    if (leap) {
      x += (moth ? -0.13 : 0.12) * arc * (1 - 2 * dive) + 0.134 * crouch;
      z += 0.24 * arc * (dive - 0.4) + 0.131 * crouch;
      pelvis -= arc * (moth ? 0.172 : 0.194) * (1 - dive) + 0.36 * crouch;
    }
    if (heave) {
      // Compress, rise onto the ball of the rear foot, then drive both
      // hips across the stance before the cleavers finish descending.
      const load = ease((toll - 0.265) / 0.354);
      x = mix(x, (casting || -0.72) * (0.162 - 0.27 * transfer), heave);
      z = mix(z, -0.091 - 0.126 * load + 0.343 * transfer - 0.079 * room, heave);
      pelvis = mix(pelvis, 0.858 + 0.318 * load - 0.442 * transfer + 0.037 * brakeBell, heave);
    }
    if (unwind) {
      z = mix(z, 0.1, unwind);
      pelvis = mix(pelvis, 0.776, unwind);
    }
    if (sky) {
      const drive = ease(sky.lift * 2.8);
      z = mix(z, -0.15 * sin(PI * sky.lift) + 0.14 * sky.dive, drive);
      pelvis = mix(
        pelvis,
        1.09 - 0.32 * sin(PI * sky.lift) - 0.17 * floating - 0.16 * sky.dive,
        drive,
      );
    }
    const hips = stance.center.track(
      x,
      pelvis,
      z,
      stance.dt,
      attack ? 71 : 47,
      fox ? clash ** 3 : bind ** 3,
    );
    x = hips.x;
    z = hips.z + 0.041 * flight;
    pelvis = hips.y + 0.073 * flight;
    if (crossing) {
      const load = attack ? ease((attack - 0.43) / 0.34) : arrive;
      // Extend from the crouch in one arc before catching the landing.
      const glide = !flow.riposte && attack ? sin(PI * ease((attack - 0.32) / 0.64)) * intensity : 0;
      const spring = 1 - (track?.compression ?? 0);
      x = mix(x, 0.075 - 0.213 * arrive, load);
      z = mix(z, -0.14 + 0.376 * arrive + 0.121 * landCut, load);
      pelvis = mix(pelvis, 1.095 - 0.167 * arrive - (attack ? 0 : 0.16 * spring), load);
      pelvis -= 0.102 * glide;
      z -= 0.113 * sweepOut * arrive;
      pelvis += 0.122 * sweepOut * arrive;
    }
  }
  for (const [i, { s, thigh, knee, foot }] of m.legs.entries()) {
    const p = feet[i];
    const phase = (cycle + (s > 0 ? 0.5 : 0)) % 1;
    const contact = hero ? 0.37 : 0.45;
    const span = contact * turn * (hero ? 7 / 18 : 1 / 3.4);
    const swing = saturate((phase - contact) / (1 - contact));
    const lift = sin(PI * swing);
    const heel = sin(PI * ease(swing));
    const walk = span * (phase < contact ? 0.5 - phase / contact : ease(swing) - 0.5);
    const forward = lead * s;
    const pivotStep = stance?.sweep ?? 0;
    const turnLift = swivel * (forward < 0 ? 0.159 - 0.125 * brake : 0.073)
      + (forward < 0 ? 0.135 * pivotStep : 0);
    const withdraw = forward > 0 ? saturate((dodge - 0.29) / 0.71) : saturate(dodge / 0.68);
    const plantTurn = forward > 0 && recover > 0.25 && !stance?.moving && collect < 0.001;
    const braceStep = slipBack && (forward > 0 ? dodge < 0.29 : dodge > 0.68);
    const lifted =
      floating * (forward > 0 ? 0.47 : 0.18) +
      liftedFoe * (forward > 0 ? 0.17 : 0.31) +
      leapCut * (forward > 0 ? 0.39 : 0.078) +
      (stance
        ? (0.119 + 0.111 * finish + 0.086 * counter) * rise * Number(forward > 0)
          * (1 - heelCatch)
        : 0.22 * rise * Number(forward < 0)) +
      (slipBack ? sin(PI * withdraw) * (forward > 0 ? 0.165 : 0.215)
        : slide * (forward > 0 ? 0.117 : 0.255)) +
      tuck * (forward > 0 ? 0.36 : 0.235) +
      airborne * (forward > 0 ? 0.494 : 0.26) +
      airborne * arc * (forward > 0 ? -0.19 * dive : 0.25 * dive) +
      (forward > 0 ? 0.136 * sin(PI * commitStep) : 0) +
      (forward > 0 ? 0.091 * collect : 0) +
      impact * (forward > 0 ? 0.12 : 0.033) +
      spring * (forward > 0 ? 0.364 : 0.043) +
      buckle * (forward > 0 ? 0.32 * catchStep : 0.17 * (1 - catchStep));
    const width =
      (hero ? 0.328 : fox ? 0.369 : 0.278) +
      0.104 * block +
      0.075 * low +
      0.13 * press +
      0.066 * stagger;
    const split =
      forward * ((hero || fox ? 0.244 : 0.18) + 0.121 * low + 0.15 * press + 0.208 * slide);
    p.x = s * mix(width + 0.129 * land - 0.144 * airborne + 0.031 * chamber, 0.191, stride);
    p.z = mix(
      split + 0.132 * forward * land + 0.226 * fall - 0.182 * tuck + 0.118 * spring,
      walk,
      stride,
    );
    // Recover the heel behind the hip before driving the knee past
    // the standing leg. Only the airborne part of the stride changes.
    if (fox) p.z -= 0.236 * lift ** 2 * stride;
    if (bounding) {
      // Narrow the track when the legs split on a diagonal retreat.
      // The rear ankle reaches out first while the leading knee stays raised.
      p.x = mix(p.x, 0.214 * s, scissor);
      p.z = mix(p.z, forward > 0 ? 0.531 : -0.834 + 0.251 * brakeStep, scissor);
    }
    if (stance && acrossStep) {
      const leading = s * stance.lateral > 0;
      p.x = mix(p.x, (leading ? 0.495 : 0.32) * s + (walk + 0.335) * stance.lateral, acrossStep);
      p.z = mix(p.z, 0.163 * forward - (walk + 0.273) * stance.reverse, acrossStep);
    }
    p.z -= leapCut * (forward > 0 ? 0.18 : 0.23);
    p.z -= floating * (forward > 0 ? 0.2 : 0.39) + liftedFoe * 0.15;
    p.x += floating * (forward > 0 ? -0.048 : 0.091);
    // Swing the outside knee out to catch the landing. Keep the inside
    // leg tucked while the body crosses the supporting line.
    p.x += 0.18 * bankStep * (s * bankStep > 0 ? 1 : -0.25);
    p.x -= 0.138 * bank * (s * bank < 0 ? 1 : -0.25);
    p.z -= 0.232 * forward * backstep + 0.187 * push;
    // Drive off the trailing toe, then open the stride to take the
    // landing on the lead heel. Keep the bent rear knee below the waist.
    p.z += flight * (forward > 0 ? 0.128 : -0.322);
    if (slipBack && forward < 0) p.z -= 0.275 * sin(PI * dodge);
    if (leap) {
      // Extend the front boot to catch the fall while the trailing knee
      // folds behind the hip. Reach the plant before the impact hold.
      p.x += s * (0.192 * arc * dive + 0.1 * stamp);
      p.z += arc * (forward > 0 ? 0.27 : -0.34) + forward * 0.146 * stamp;
    }
    if (forward > 0) p.z += 0.16 * commitStep + 0.203 * thrust * reachPoint;
    if (hero && forward > 0) {
      p.z += (0.19 + 0.088 * finish) * stepIn - 0.145 * stepBack;
      p.x += 0.092 * stepIn + 0.076 * stepBack;
    }
    if (driven) {
      p.z += (forward > 0 ? 0.18 - 0.42 * catchStep : -0.22 + 0.14 * catchStep) * buckle;
      p.x += s * 0.105 * buckle;
    }
    p.pitch = 0.32 * leapCut + stride * lift * (1.05 - 1.36 * swing) + lifted * 1.33;
    const sole = 0.118 * cos(p.pitch) + max(0.25 * sin(p.pitch), -0.122 * sin(p.pitch));
    p.y = max(sole, 0.118 + stride * (0.16 * lift + 0.18 * heel) + lifted);
    p.yaw = s * mix(forward > 0 ? 0.09 : 0.43, 0.041, stride);
    if (stance) {
      // Keep the supporting sole fixed. Catch the draw cut on the heel
      // and drive with the rear toe through the end of the blade arc.
      // As the outside knee takes the load, free the opposite heel
      // before driving through the ball of the foot.
      const releaseHeel = flow.backcut && attack
        ? ease(attack / 0.143) * (1 - ease((attack - 0.263) / 0.221)) : 0;
      const heelRise =
        forward < 0
          ? 0.584 * releaseHeel +
            0.51 * press +
            0.274 * brace +
            0.155 * follow +
            0.181 * land +
            0.198 * drive +
            0.28 * commitStep +
            0.33 * loadBell +
            0.3 * crouch
          : 0.137 * low + 0.19 * stagger - 0.12 * recoil - 0.12 * strain -
            (0.198 + 0.273 * stepIn) * rise * (1 - heelCatch);
      p.y = 0.118 + stride * (0.16 * lift + 0.18 * heel) + lifted;
      const catchSide = acrossStep > 0.45 && s * stance.lateral > 0 && phase > 0.335 && phase < 0.472;
      const braceFlank = (setCut > 0.57 && !stance.moving && stride < 0.65) ||
        (crossing && !flow.riposte && !!attack && attack < 0.52);
      const braceRear = forward < 0 &&
        ((bounding && retreat >= 0.802) || (fox && !m.boss && !frame.powerful && flow.landing > 0.84 && !stride));
      const planted = braceStep || catchSide || braceFlank || braceRear || catchToe ||
        (crossing && !attack && recovery > 0.51);
      stance.plants[i].solve(
        p,
        heelRise,
        lifted + turnLift + flight,
        stance.dt,
        stance.moving ||
          slipBack ||
          stride > 0.18 ||
          swivel > 0.2 ||
          (forward > 0 && (grounded * rise > 0.08 || collect > 0.08)),
        stride > 0.04 && !stance.moving,
        plantTurn ? "turn" : planted ? "hold" : false,
        acrossStep > 0.1,
      );
      p.y +=
        turnLift +
        flight * (forward > 0 ? 0.145 : 0.212) +
        (slipBack ? 0.084 * sin(PI * withdraw) : 0.054 * slide) +
        0.11 * max(0, -s * bankStep) +
        (slipBack ? 0 : 0.068 * max(0, forward * push));
      if (catchSide) {
        // Catch on a flat sole before pushing from the outside leg.
        p.y = 0.118 * cos(p.pitch) + max(0.25 * sin(p.pitch), -0.122 * sin(p.pitch));
      }
      // Curl the leading heel clear of the planted shin after the
      // step is solved, so its landing mark stays unchanged.
      if (fox && forward > 0 && stride) {
        const height = p.y - 0.118 * cos(p.pitch) - max(0.25 * sin(p.pitch), -0.122 * sin(p.pitch));
        p.z -= 0.262 * lift ** 2 * stride * ease(height / 0.185);
      }
      if (evadeStep && m.root.parent) {
        // Keep the leading toe on the roof through extension. Reach
        // down with the trailing leg before the front leg catches up.
        const down = forward > 0
          ? 1 - ease((retreat - 0.041) / 0.178)
          : ease((retreat - 0.541) / 0.256);
        const sole = 0.118 * cos(p.pitch) + 0.25 * sin(p.pitch);
        p.y = mix(p.y, sole - m.root.parent.position.y / m.root.parent.scale.y, down);
        if (forward > 0) p.y += 0.116 * landOnHeel * (1 - ease((retreat - 0.907) / 0.093));
      }
      if (driven && forward > 0) p.y += 0.147 * sin(PI * ease((retreat - 0.04) / 0.41));
      if (crossing && attack && frame.landingMark && m.root.parent) {
        stance.plants[i].cross(p, frame.landingMark, m.root.parent, attack, forward < 0, flow.riposte);
      } else if (crossing && !attack) {
        const plant = ease(recovery / 0.92);
        const sole = 0.118 * cos(p.pitch) + max(0.25 * sin(p.pitch), -0.122 * sin(p.pitch));
        p.y = mix(p.y, sole, plant);
      }
    }
    joint.copy(thigh.position).applyQuaternion(m.hips.quaternion);
    // Account for the two hip sockets moving vertically as the pelvis
    // rolls. Preserve a little knee flex on the rising draw, so the
    // front leg never snaps completely straight under a load.
    const length = -knee.position.y - foot.position.y - 0.008 - 0.028 * drawBack;
    const vertical = Math.sqrt(
      max(0.0001, length ** 2 - (p.x - x - joint.x) ** 2 - (p.z - z - joint.z) ** 2),
    );
    pelvis = min(pelvis, p.y + vertical - (hero ? joint.y : 0));
  }
  m.hips.position.set(x, pelvis, z);
  for (const [i, { s, thigh, knee, foot }] of m.legs.entries()) {
    const p = feet[i];
    pole.set(s * (0.23 + 0.3 * (1 - stride)), 0, 1);
    if ((fox && !m.boss) || setCut) {
      joint.copy(thigh.position).applyQuaternion(m.hips.quaternion).add(m.hips.position);
      rollHeel(p, joint, pole, -knee.position.y, -foot.position.y);
    }
    target.set(p.x - x, p.y - pelvis, p.z - z);
    facing.setFromEuler(angles.set(p.pitch, p.yaw, 0, "YXZ"));
    limb(m.hips.quaternion, thigh, knee, foot, 1);
  }

  pivot.multiplyQuaternions(m.hips.quaternion, m.body.quaternion);
  inverse.copy(pivot).invert();
  for (const [i, { s, arm, elbow, hand }] of m.arms.entries()) {
    const wrist = flow.arms[i];
    const blade = s < 0 || twin;
    const right = s < 0;
    let support = 0;
    let yaw = s * (hero ? 1.168 : 1.03),
      pitch = 0.18 + 0.044 * breath,
      bank = s * 0.12;
    // Hilt position and edge orientation are independent. A rising return
    // starts at the low finish of the preceding forehand.
    target.set(s * (hero ? 0.48 : 0.52), 0.054 + 0.023 * breath, 0.45);
    if (blade) {
      if (twin) {
        target.set(s * 0.68, 0.25 + s * 0.095, 0.42);
        yaw = s * 1.41;
        pitch = 0.13 - s * 0.34;
      }
      target.x += s * 0.17 * stride;
      target.y += stride * (-0.092 + 0.07 * sway);
      target.z -= stride * (0.46 + 0.11 * s * gait);
      yaw += s * stride * 0.91;
      pitch += stride * (-0.29 + 0.073 * sway);
      if (hero) {
        target.y += 0.155 * sideLoad;
        target.z += 0.242 * acrossStep;
        pitch += 0.286 * acrossStep - 0.168 * sideLoad;
        target.x += 0.17 * warning;
        target.y += 0.14 * warning;
        target.z += 0.129 * warning;
        yaw += 0.42 * warning;
        bank -= 0.68 * warning;
        pitch -= 0.23 * warning;
        // Cant the blade clear of the opponent while loading the rear
        // hip. Bring the guard up to meet the incoming cut from below.
        target.y += 0.146 * readGuard;
        target.z -= 0.125 * readGuard;
        yaw -= 0.492 * readGuard;
        pitch += 0.783 * readGuard;
        // After a cross-body cut stay low on the far hip. After the rising
        // return, bring the other hand up for a two-handed descending cut.
        const high = flow.side < 0 || combo === 2;
        const ready = high && (queued || combo === 2);
        const reverseHigh = high && flow.side > 0;
        target.lerp(
          point.set(
            high ? flow.side * 0.28 : 0.356,
            high ? 0.476 : 0.041,
            reverseHigh ? 0.59 : high ? 0.762 : 0.49,
          ),
          chamber,
        );
        yaw = mix(yaw, high ? flow.side * (ready ? 0.48 : 1.11) : 1.24, chamber);
        pitch = mix(pitch, high ? (ready ? 0.963 : 0.72) : -0.236, chamber);
        bank = mix(bank, high ? 0.51 : -1.107, chamber);
      }
      const sign = !fox && !right ? -1 : 1;
      const windSide = -direction * sign * reverse;
      if (!fox || windSide === s) {
        const start = finish ? 1 : 0.5 + 0.5 * direction * reverse;
        target.lerp(
          point.set(
            windSide * (finish ? 0.19 : 0.789),
            0.25 + 0.4 * start,
            finish ? 0.797 : 0.34,
          ),
          prepare,
        );
        yaw = mix(yaw, windSide * (finish ? 0.28 : 1.87), prepare);
        pitch = mix(pitch, finish ? 1.169 : -0.13 + start * 0.89, prepare);
        bank = mix(bank, -direction * reverse * (finish ? 0.2 : 1.13), prepare);
      } else {
        target.lerp(point.set(s * 0.87, 0.12, -0.13), prepare);
        pitch = mix(pitch, -0.23, prepare);
        yaw = mix(yaw, s * 2.08, prepare);
      }
      if (!fox || s === -direction) {
        const side = direction * (edge * 2 - 1);
        const arc = side * sign;
        const reach = sin(edge * PI);
        const high = finish ? 1 - edge : 0.5 - 0.5 * side;
        target.lerp(
          point.set(
            arc * (finish ? 0.23 : 0.63 + 0.221 * high) * (1 - 0.43 * reach),
            0.095 + 0.58 * high + 0.092 * reach - 0.064 * follow - 0.138 * high * (1 - reach),
            (finish ? 0.798 - 0.15 * reach : 0.35 + 0.327 * reach) + 0.047 * press,
          ),
          cut,
        );
        yaw = mix(yaw, arc * (finish ? 0.74 : 1.49 + 0.137 * follow), cut);
        pitch = mix(
          pitch,
          finish ? 1.195 - 1.64 * edge - 0.39 * reach : -0.21 + 1.03 * high - 0.31 * reach,
          cut,
        );
        bank = mix(bank, -direction * (finish ? 0.2 : 1.13), cut);
        if (hero) {
          if (link) {
            const high = combo === 2;
            // After a forehand, collect the pommel on the open side of the
            // chest. Taking it across both shoulders outruns the rear hand.
            const reverseHigh = high && flow.side > 0;
            target.lerp(
              point.set(
                reverseHigh ? 0.216 : high ? -0.466 : 0.338,
                high ? 0.655 : 0.011,
                reverseHigh ? 0.579 : high ? 0.644 : 0.512,
              ),
              link,
            );
            yaw = mix(yaw, high ? 0.87 * flow.side : 1.356, link);
            pitch = mix(pitch, high ? 1.11 : -0.242, link);
            bank = mix(bank, high ? -0.195 : -1.04, link);
          }
          // High two-hand hammer, low rising return and an inside riposte.
          // Rotate the edge through a late wrist snap without pulling it
          // off the hit axis at the end of the approach.
          const snap = sin(PI * edge * 2) * cut * intensity;
          target.y +=
            (0.275 * finish - 0.152 * returning + 0.103 * counter) * drive +
            (0.17 * returning - 0.134 * finish) * carry +
            0.22 * leapCut * drive;
          target.z += 0.134 * counter * drive - 0.101 * finish * drive - 0.114 * finish * carry;
          target.x -= direction * (0.143 - 0.231 * finish) * carry;
          pitch +=
            (0.129 * finish - 0.172 * returning + 0.319 * counter) * drive +
            0.169 * returning * carry +
            0.168 * leapCut * drive;
          bank += direction * (0.26 * snap + 0.21 * carry) + 0.494 * counter * drive;
          yaw += direction * (0.321 * counter * drive - 0.113 * snap);
        }
      } else {
        // Second blade guards the flank, then fans out behind the Fox.
        target.lerp(point.set(s * 0.87, 0.12, -0.13), cut);
        pitch = mix(pitch, -0.23, cut);
        yaw = mix(yaw, s * 2.08, cut);
      }
      // The Fox throws one blade over the leading ear and drops its twin
      // below the elbow. Switch their roles on the return thrust.
      if (coil) {
        const high = s === -direction;
        target.x += s * (high ? 0.079 : 0.163) * coil;
        target.y += (high ? 0.262 : -0.131) * coil;
        target.z += (high ? -0.225 : 0.113) * coil;
        pitch += (high ? 0.492 : -0.258) * coil;
        bank += s * (high ? 0.556 : -0.63) * coil;
        yaw += s * (high ? 0.191 : -0.546) * coil;
      }
      if (extend && right) {
        target.lerp(point.set(-0.058, 0.421, 0.702), extend);
        yaw = mix(yaw, -0.78, extend);
        pitch = mix(pitch, 0.52, extend);
        bank = mix(bank, -0.81, extend);
      }
      target.lerp(point.set(s * 0.69, 0.18, -0.21), slide);
      yaw = mix(yaw, s * 2.31, slide);
      pitch = mix(pitch, -0.09, slide);
      target.y += 0.198 * bankStep + 0.134 * push;
      target.z += 0.247 * backstep;
      pitch += 0.308 * backstep + 0.224 * bankStep;
      bank += 0.52 * bankStep;
      yaw += 0.294 * bankStep;
      target.lerp(point.set(s * 0.49, 0.105, 0.49), tuck);
      yaw = mix(yaw, s * 1.637, tuck);
      const settle = hero ? land * (1 - max(cut, prepare, block)) : land;
      target.lerp(point.set(s * 0.588, 0.013, 0.41), settle);
      yaw = mix(yaw, s * 1.19, settle);
      pitch = mix(pitch, -0.22, settle);
      if (hero) {
        target.lerp(point.set(-0.64, -0.04, 0.19), rest);
        yaw = mix(yaw, -1.68, rest);
        pitch = mix(pitch, -0.34, rest);
        target.lerp(point.set(-0.244, 0.34, 0.725), salute);
        yaw = mix(yaw, -0.44, salute);
        pitch = mix(pitch, 1.26, salute);
        const flourish = sin(PI * victoryPose);
        target.lerp(point.set(-0.539, 0.035 + 0.016 * breath, 0.439), victoryPose);
        target.y += flourish * 0.38;
        yaw = mix(yaw, 1.409, victoryPose);
        pitch = mix(pitch, -0.262 + 0.023 * breath, victoryPose) + flourish * 0.75;
        // Collect the blade just above the shoulder before the crosscut.
        // Release the loaded pose across the first third of the step.
        const highGuard = max(drawLoad, Number(!!orbit) * (1 - ease(attack / 0.39)));
        target.lerp(point.set(-0.21 * drawSide, 0.587, 0.65), highGuard);
        yaw = mix(yaw, -0.36 * drawSide, highGuard);
        pitch = mix(pitch, 1.292, highGuard);
        bank = mix(bank, -0.3 * drawSide, highGuard);
      }
      if (twin) {
        // The bind has its own grip target. Do not route through the
        // ordinary crossed guard on the way there.
        const guard = fox
          ? ease(flow.guard) * (1 - bind) * (1 - airborne) * (1 - victoryPose)
          : block;
        target.lerp(point.set(0.51 * s, 0.19 - s * 0.073, 0.54), guard);
        yaw = mix(yaw, -s * 1.1, guard);
        pitch = mix(pitch, 0.41, guard);
        if (stalk) {
          target.x += 0.188 * s * stalk;
          target.y -= 0.252 * s * stalk;
          target.z += 0.198 * s * stalk;
          pitch -= 0.418 * s * stalk;
          yaw += 0.258 * stalk;
          bank += 0.67 * s * stalk;
        }
      } else {
        target.lerp(point.set(0.064, 0.374, 0.665), block);
        yaw = mix(yaw, -1.22, block);
        pitch = mix(pitch, 0.418, block);
        bank = mix(bank, -0.98, block);
      }
      target.lerp(point.set(s * 0.71, 0.053, 0.34), stagger);
      yaw = mix(yaw, s * 1.59, stagger);
      pitch = mix(pitch, -0.273, stagger);
      target.lerp(
        point.set(s * 0.78, 0.39 + 0.242 * s * flinch, 0.096 + 0.245 * s * flinch),
        recoil,
      );
      pitch = mix(pitch, 0.29, recoil);
      yaw = mix(yaw, s * 1.72, recoil);
      if (hero) {
        // A Feint offers an opening under the blade. Never bury the
        // point in the roof between the backstep and the interception.
        const catchBlade = offer * (1 - block * 0.36);
        target.lerp(point.set(-0.185 - 0.101 * slide, 0.232 + 0.08 * warning, 0.661), catchBlade);
        yaw = mix(yaw, -1.085 + 0.187 * warning - 0.135 * slide, catchBlade);
        pitch = mix(pitch, 0.286 + 0.327 * warning - 0.18 * slide, catchBlade);
        bank = mix(bank, -0.82, catchBlade);
        const open = catchBlade * flow.invitation;
        target.lerp(point.set(-0.31, 0.227, 0.504), open);
        yaw = mix(yaw, -1.096, open);
        pitch = mix(pitch, -0.205, open);
        bank = mix(bank, -0.21, open);
        const recoilGrip = max(lash, absorb, recoil);
        target.lerp(point.set(-0.52 - 0.193 * lash, 0.182 - 0.14 * absorb, 0.45 - 0.189 * lash), recoilGrip);
        yaw = mix(yaw, -1.12 + 0.39 * absorb, recoilGrip);
        pitch = mix(pitch, 0.167 - 0.48 * absorb, recoilGrip);
        bank += 0.41 * absorb;
        // An unanswered return finds the chest above the low point.
        // The shock pulls the hand back, leaving the blade trailing
        // below the cut through the first part of recoil.
        if (flow.exposed) {
          const beat = yielding * (1 - ease((flow.reaction - 0.25) / 0.5));
          target.lerp(point.set(-0.395 - 0.26 * absorb, 0.19 - 0.104 * absorb, 0.437 - 0.205 * absorb), beat);
          yaw = mix(yaw, -1.108 + 0.77 * absorb, beat);
          pitch = mix(pitch, -0.237 - 0.109 * lash, beat);
          bank = mix(bank, -0.32 + 0.73 * absorb, beat);
        }
        target.y -= 0.095 * pickup;
        pitch -= 0.136 * pickup;
      }
      if (fold || wrench) {
        target.y += 0.191 * s * wrench;
        target.z += 0.188 * s * wrench - 0.104 * fold;
        yaw += 0.36 * wrench;
        bank += 0.592 * s * fold;
        pitch += 0.405 * s * wrench;
      }
      if (bounce) {
        const release = (fox ? (right ? 1 : -0.49) : 1 - cut) * bounce;
        target.y += 0.268 * release;
        target.z -= 0.163 * release;
        pitch += 0.533 * release;
        bank -= 0.441 * release;
      }
      if (thrust) {
        // Draw the guard to the rear hip. Drive straight from the planted
        // boot, extending the arm just as the point meets the cuirass.
        target.lerp(
          point.set(
            -0.36 + 0.29 * reachPoint - 0.061 * drawPoint,
            0.133 + 0.126 * reachPoint,
            0.227 + 0.556 * reachPoint - 0.104 * drawPoint,
          ),
          thrust,
        );
        yaw = mix(yaw, 0.24 - 0.18 * reachPoint, thrust);
        pitch = mix(pitch, 0.26 - 0.19 * reachPoint, thrust);
        bank = mix(bank, -1.49, thrust);
      }
      if (struckSide) {
        const side = s === struckSide;
        target.y += side ? 0.313 * knock - 0.126 * yieldStep : -0.11 * knock;
        target.z -= side ? 0.425 * knock : -0.204 * knock;
        pitch += side ? 0.156 * knock + 0.114 * yieldStep : 0.36 * knock;
        yaw += struckSide * (0.51 * knock + 0.378 * yieldStep);
      }
      if (frame.coveredSide === s && wind) {
        const guard = ease((1 - wind) / 0.36) * (1 - max(bind, cut, stagger));
        target.lerp(point.set(s * 0.83, 0.14, -0.11), guard);
        yaw = mix(yaw, s * 2.66, guard);
        pitch = mix(pitch, 0.66, guard);
      }
      if (read) {
        // Cross in front of the mask with the rear blade closer to the
        // chest. Absorb the hit through both elbows without opening the X.
        target.lerp(
          point.set(
            s * 0.486,
            (frame.highGuard ? 0.754 : 0.264) + 0.083 * recoil,
            0.59 + s * 0.066 - 0.16 * recoil,
          ),
          read,
        );
        yaw = mix(yaw, -s * 0.957, read);
        pitch = mix(pitch, (frame.highGuard ? 0.798 : 0.655) + 0.125 * recoil, read);
        bank = mix(bank, -s * 0.763, read);
      }
      if (m.boss) {
        // Keep the blades outside the face in guard. Leave both bind targets
        // untouched so that parry timing, edge and hand all meet together.
        const ready =
          block * (1 - max(prepare, cut, airborne, bind, stagger, fall, recoil, bounce, read));
        if (m.boss.id === "moth") {
          const open = max(ready, flutter);
          target.lerp(
            point.set(
              s * (0.536 + 0.123 * flutter),
              0.22 - 0.117 * s + 0.316 * flutter + 0.36 * s * switchback,
              0.427 - 0.29 * s * switchback,
            ),
            open,
          );
          yaw = mix(yaw, s * (1.04 + 0.617 * flutter), open);
          pitch = mix(pitch, -0.048 - 0.317 * s + 0.447 * flutter + 0.67 * s * switchback, open);
          bank = mix(bank, s * 1.207, open);
        } else {
          target.lerp(point.set(s * 0.57, 0.128 + 0.13 * s, 0.506), ready);
          yaw = mix(yaw, s * 1.131, ready);
          pitch = mix(pitch, 0.186 + 0.381 * s, ready);
          bank = mix(bank, s * 0.291, ready);
          if (toll) {
            const brace = heave * (1 - bind);
            if (casting && casting !== s) {
              // The spare arm counterbalances the high cleaver below the hip.
              target.lerp(point.set(s * 0.66, -0.08 + 0.21 * drop, 0.18 - 0.38 * drop), brace);
              yaw = mix(yaw, s * (1.59 + 0.51 * drop), brace);
              pitch = mix(pitch, -0.29 + 0.32 * drop, brace);
            } else {
              const edge = casting || s < 0 ? drop : ease((toll - 0.703) / 0.242);
              const sweep = sin(PI * edge);
              target.lerp(
                point.set(
                  s * (0.58 - 0.143 * edge + 0.09 * loadBell + 0.067 * sweep),
                  0.84 - 0.738 * edge + 0.18 * loadBell + 0.187 * sweep,
                  0.32 + 0.32 * edge - 0.21 * loadBell + 0.28 * sweep,
                ),
                brace,
              );
              yaw = mix(yaw, s * (0.61 - 0.47 * edge), brace);
              pitch = mix(pitch, 1.043 + 0.36 * loadBell - 1.44 * edge + 0.21 * sweep, brace);
              bank = mix(bank, s * (1.05 - 0.69 * edge), brace);
            }
          }
        }
      }
      if (moth && leap) {
        // Throw the leading sickle out from behind the wing. The second
        // blade cuts underneath it as the heels touch the warning circle.
        const open = ease(leap / 0.28);
        const slash = ease((leap - (right ? 0.41 : 0.51)) / (right ? 0.376 : 0.32));
        const sweep = sin(PI * slash);
        const reach = right ? 0.17 : -0.11;
        target.lerp(
          point.set(
            s * (0.87 - 0.63 * slash + 0.1 * sweep),
            0.53 + reach - (0.38 + 0.41 * reach) * slash + 0.24 * sweep,
            -0.13 + 0.87 * slash + 0.24 * sweep,
          ),
          open,
        );
        pitch = mix(pitch, 0.88 + reach - (right ? 1.48 : 1.02) * slash + 0.19 * sweep, open);
        yaw = mix(yaw, s * (2.38 - (right ? 2.916 : 2.683) * slash), open);
        bank = mix(bank, s * (1.22 - 0.78 * slash), open);
      } else if (fox && leap) {
        // Split the blades above the crest, then cross them through the
        // target. The rear hand trails by 32 ms, keeping both tips readable.
        const swing = ease((leap - 0.56 - (right ? 0 : 0.06)) / 0.362);
        const force = ease(leap / 0.34);
        const coil = sin(PI * ease(leap / 0.71)) * intensity;
        target.lerp(
          point.set(
            s * (0.634 - 0.687 * swing) + 0.176 * coil,
            0.79 - 0.69 * swing - s * 0.248 * coil,
            0.24 + 0.46 * swing + 0.153 * sin(swing * PI) + s * 0.317 * coil,
          ),
          force,
        );
        yaw = mix(yaw, s * (1.74 - 2.57 * swing) - 0.433 * coil, force);
        pitch = mix(pitch, 1.12 - 1.51 * swing - s * 0.317 * coil, force);
        bank = mix(bank, s * 0.63, force);
      }
      if (bounding) {
        // Keep the near edge behind the Fox through takeoff, then
        // return it along the waist to guard the exposed leading knee.
        // The other hand watches the attacker throughout the pass.
        const close = ease((retreat - 0.29) / 0.646);
        if (right) {
          // Fold the cutting wrist in toward the ribs and raise the
          // point out of reach before opening into the travelling guard.
          const open = ease((retreat - 0.145) / 0.264);
          target.set(-0.352 - 0.213 * open, 0.272 + 0.091 * open, 0.586 + 0.149 * open - 0.094 * brakeStep);
          yaw = 0.896 - 1.268 * open + 0.766 * close;
          pitch = 0.724 - 0.113 * open - 0.019 * brakeStep;
        } else {
          target.set(0.774 - 0.12 * close, 0.127 + 0.231 * sin(PI * close), -0.182 + 0.87 * close);
          yaw = 2.141 - 2.268 * close;
          pitch = -0.246 - 0.255 * sin(PI * close) + 0.203 * close;
        }
        bank = s * (0.73 - 0.441 * close);
      } else if (spring) {
        target.lerp(point.set(s * 0.824, 0.324 + s * 0.146, 0.199), spring);
        yaw = mix(yaw, s * 1.765, spring);
        pitch = mix(pitch, -0.428 * s, spring);
      }
      if (driven) {
        // Shield the wounded ribs with the near arm. The opposite wrist
        // trails the twisting shoulder and its point turns down last.
        const tucked = s === flow.response;
        const drag = ease((flow.reaction - 0.13) / 0.25);
        const take = tucked ? shoulderHit : ribs;
        target.lerp(
          tucked
            ? point.set(s * (0.46 - 0.12 * ribs), 0.038 + 0.218 * catchStep, 0.38)
            : point.set(s * (0.765 - 0.23 * catchStep), -0.025 + 0.179 * catchStep, 0.105 - 0.29 * drag),
          take,
        );
        yaw = mix(yaw, s * (tucked ? 1.72 - 0.59 * catchStep : 1.32 + 0.76 * drag), take);
        pitch = mix(pitch, tucked ? -0.206 + 0.67 * catchStep : 0.19 - 0.41 * drag, take);
        bank = mix(bank, s * (tucked ? 1.1 : -0.55), take);
      }
      if (defeat) {
        target.lerp(point.set(s * 0.828, 0.36 - 0.463 * fall, -0.032), min(1, fall + impact));
        yaw = mix(yaw, s * 1.894, min(1, fall + impact));
        pitch = mix(pitch, 0.18 * impact - 0.279 * fall, min(1, fall + impact));
      }
      // A parry cancels the windup. Carry the free cleaver from that
      // pose into the bind, so it never snaps inward through idle guard.
      const carryCleaver = bind > 0 && !right && m.boss?.id === "warden" && !flow.deflect && flow.dt > 0;
      if (bind && right) {
        // Meet the Ronin's edge 1.025 m ahead of his stance. The Warden
        // plants 0.4 m farther away. Keep the crossing above the guards
        // on the sculpted blades by drawing the sword arm slightly back.
        const weight = track?.catch ? 1 : bind;
        const scale = fox ? 1.17 : 1;
        const warden = m.boss?.id === "warden";
        const contact = (warden ? 1.425 : 1.025) / scale;
        const gx = (m.boss ? 0.49 : fox ? 0.409 : 0.337) / scale,
          gy = (fox ? 1.311 : 1.271) / scale,
          gz = (m.boss ? 0.64 : fox ? 0.734 : 0.625) / scale;
        target.lerp(point.set(gx - x, gy - pelvis - m.body.position.y, gz - z), weight);
        yaw = mix(yaw, Math.atan2(-gx, contact - gz), weight);
        pitch = mix(pitch, warden ? 0.19 : m.boss ? 0.274 : fox ? 0.348 : 0.389, weight);
        bank = mix(bank, -0.94, weight);
      } else if (bind && fox) {
        if (carryCleaver) target.copy(wrist.position);
        target.lerp(point.set(0.67, 0.177, -0.025), bind);
        yaw = mix(yaw, 1.995, carryCleaver ? 1 : bind);
        pitch = mix(pitch, -0.26, carryCleaver ? 1 : bind);
      }
      facing.setFromEuler(angles.set(-pitch, yaw, bank, "YXZ"));
      if (carryCleaver) facing.slerp(wrist.orientation, 1 - bind);
      if (sky && right) {
        // Control the wrist and blade independently. The two locked
        // contacts happen at lift == 1, then at sweep == 1. The opponent's
        // chest is lower than the jumper's hand on the second contact.
        const slot = ease((sky.lift - 0.42) / 0.58);
        const pull = ease((sky.time - 0.21) / 0.112);
        const turn = ease(sky.sweep);
        const gather = ease((sky.time - (sky.slice || 0.32)) / 0.148);
        const release = ease((sky.dive - 0.16) / 0.84);
        const wind = ease(sky.lift / 0.42);
        point.set(
          mix(-0.32, -0.1, slot) + 0.48 * pull - 0.45 * turn,
          -0.159 + 0.293 * slot + 0.391 * pull - 0.232 * turn,
          0.415 + 0.3 * slot - 0.19 * pull + 0.203 * turn,
        );
        point.lerp(toWrist.set(-0.27, 0.796, 0.567), gather);
        point.lerp(toWrist.set(-0.047, 0.37, 0.73), release);
        target.lerp(point, wind);
        let pitch = -0.392 + 0.24 * slot + 1.09 * pull - 1.49 * turn;
        // Lead the opponent's near shoulder as the hips orbit. Only
        // the hovering Architect warrants a higher second cut.
        let yaw = -1.21 + 1.399 * slot + 0.995 * pull - (1.018 + 0.094 * sky.side) * turn;
        if (sky.lifted) pitch += 0.081 * turn;
        const high = sky.towering;
        pitch = mix(pitch + (high ? 0.368 * slot : 0), 1.41, gather);
        yaw = mix(yaw, -0.41, gather);
        pitch = mix(pitch, high ? 0.195 : -0.079, release);
        yaw = mix(yaw, 0.02, release);
        desired.setFromEuler(
          angles.set(-pitch, yaw, mix(0.61 - 1.63 * pull + turn, -0.19, gather), "YXZ"),
        );
        facing.slerp(desired, wind);
      }
      if (track && right) {
        if (hero && !sky) track.guide(target, facing, attack, finisher, direction);
        if (reversal) {
          const cross = Math.abs(reversal);
          target.lerp(point.set(0.17 * reversal, 0.88, 0.49), cross);
          facing.slerp(
            desired.setFromEuler(angles.set(-0.81 + 0.66 * ease((attack - 0.43) / 0.5),
              0.41 * reversal, -0.55 * reversal, "YXZ")),
            0.52 * cross,
          );
          // Carry the edge around the outside of the shoulder as the
          // lead foot hooks back underneath the centre of mass.
          const hook = ease((attack - 0.53) / 0.23) * intensity * (1 - bind);
          const close = ease((attack - 0.73) / 0.31);
          target.y += (0.198 + 0.194 * close) * hook;
          target.z -= 0.12 * hook;
          facing.slerp(desired.setFromEuler(angles.set(
            -0.61 + 0.244 * close, Math.sign(reversal) * (0.52 - 0.24 * close), -0.42, "YXZ",
          )), hook);
        }
        if (flow.riposte && !attack && !bind) {
          const catchEdge = track.compression;
          target.y += 0.26 * catchEdge + 0.102 * arrive + 0.08 * landCut;
          target.z -= 0.064 * catchEdge;
          angles.setFromQuaternion(facing, "YXZ");
          angles.x -= 0.252 * catchEdge;
          angles.y += 0.135 * catchEdge;
          facing.setFromEuler(angles);
        }
        if (chamberSide) {
          // Once the lane is open, let the wrist follow the turning
          // waist to the outside hip before accelerating across the ribs.
          const side = Math.sign(chamberSide);
          target.lerp(point.set(side * 0.396, 0.172, 0.392), Math.abs(chamberSide));
          facing.slerp(desired.setFromEuler(angles.set(
            0.055, side * 0.908, -0.817 * side, "YXZ",
          )), Math.abs(chamberSide));
        }
        if (outside) {
          // Backcut: enter low behind the near hip and slice across
          // the open ribs. Carry up on the same side through the stop.
          const side = Math.sign(outside);
          const reach = attack ? ease((attack - 0.36) / 0.64) : 1;
          const slice = attack ? ease((attack - 0.625) / 0.415) : 1;
          const trail = attack ? ease((attack - 0.56) / 0.27) * (1 - ease((attack - 0.894) / 0.136)) : 0;
          const follow = attack ? 0 : 0.271 * (1 - track.compression) + 0.729 * sweepOut;
          const across = 1 - reach;
          target.lerp(point.set(
            side * (0.496 * across + 0.114 * reach - 0.517 * follow),
            0.129 + 0.204 * reach + 0.107 * slice + 0.378 * follow,
            0.685 - 0.411 * across - 0.174 * follow,
          ), Math.abs(outside));
          facing.slerp(desired.setFromEuler(angles.set(
            0.144 * across - 0.163 * slice - 0.58 * follow,
            side * (1.295 * across + 0.265 * trail - 0.706 * follow),
            -1.1 * side, "YXZ",
          )), Math.abs(outside));
        }
        track.receive(target, facing, clash);
      }
    } else {
      target.set(0.456 + 0.09 * stride, 0.012 + 0.232 * stride, 0.229 - 0.33 * gait);
      target.z -= 0.276 * sideLoad;
      target.x += 0.153 * acrossStep;
      target.lerp(point.set(0.198, 0.31, 0.386), warning);
      // The free hand rides the turning shoulder so it cannot snap from
      // a bent elbow to full extension in the middle of a return cut.
      target.lerp(point.set(0.707, 0.117, -0.265).applyQuaternion(pivot), cut + prepare);
      if (thrust)
        target.lerp(point.set(0.49 + 0.11 * reachPoint, 0.21, 0.34 - 0.95 * reachPoint), thrust);
      target.lerp(point.set(0.74, 0.15, 0.28), slide);
      target.y -= 0.25 * bankStep + 0.2 * push;
      target.z += 0.268 * bankStep - 0.314 * backstep;
      target.lerp(point.set(0.35, 0.182, 0.2), victoryPose);
      target.lerp(point.set(0.73, 0.39, 0.17), recoil);
      if (yielding)
        target.lerp(point.set(0.32 - 0.18 * flow.response, 0.29, 0.415), max(lash, absorb));
      if (hero) {
        // Gather the second hand during the rising return. A buffered
        // overhead stroke then starts with both hands already on the hilt.
        const gather = combo === 2 && !attack ? ease((1 - recovery) / 0.55) : 0;
        const heavy = finish * (attack ? 1 : ease((recovery - 0.33) / 0.23));
        // Start reaching when the interception starts. Waiting for the
        // blade crossing leaves only a single frame to catch the pommel.
        const hold = track?.catch
          ? 1
          : max(
              block,
              offer,
              heavy,
              sky ? ease((sky.time - (sky.slice || 0.33)) / 0.111) : 0,
              drawLoad,
              gather * (1 - slide),
              flow.side < 0 || combo === 2 ? chamber : 0,
            );
        const range = flow.dt ? flow.dt * (track?.catch ? 18 : block ? 17 : 10.5) : 1;
        flow.clasp += T.MathUtils.clamp(hold - flow.clasp, -range, range);
        support = ease(flow.clasp);
        // Circle the returning palm under the right wrist. A straight
        // interpolation from the trailing arm crosses its own shoulder.
        const scoop = sin(PI * flow.clasp);
        target.lerp(point.set(0.49, 0.059, 0.487).applyQuaternion(pivot), scoop);
        point.set(0, 0, -0.205).applyQuaternion(sword).add(palm);
        target.lerp(point, support);
        facing.setFromEuler(angles.set(-0.64, -0.15, -0.12)).slerp(sword, support);
      } else {
        facing.setFromEuler(angles.set(-0.64, -0.15, -0.12));
      }
      if (m.shield && !broken) target.set(0.302, 0.32, 0.684);
    }
    const commit = max(
      track?.catch && right ? 1 : bind,
      outside && attack ? ease(attack / 0.44) : 0,
      sky ? ease(sky.lift / 0.91) : 0,
      support ** 4,
      attack ? ease((attack - 0.57) / 0.4) : ease((recovery - 0.89) / 0.11),
      leap ? ease((leap - 0.59) / 0.28) : 0,
    );
    // During the first beat of the blow the clavicle folds before
    // either wrist. Then the hand on the struck side catches up first.
    if (driven) {
      const lag = staggerOut * (1 - ease((flow.reaction - 0.026) / (s === flow.response ? 0.112 : 0.184)));
      target.lerp(wrist.position, lag);
      facing.slerp(wrist.orientation, lag);
    }
    wrist.guide(
      target,
      facing,
      flow.dt,
      track?.catch && !blade ? 32 : attack ? 29 : dodge ? 20 : leap ? 22 : 16,
      // The support palm starts tracking the pommel before the fingers lock.
      stance && !blade ? support ** 4 : commit,
    );
    m.boss?.clearance(target, facing, pivot, bind);
    if (stance) {
      // The clavicle slides around the rib cage ahead of elbow extension.
      // Resolve in thorax space so the rear shoulder withdraws naturally.
      const local = point.copy(target).applyQuaternion(inverse);
      const reach = T.MathUtils.clamp(local.z - 0.26, -0.45, 0.49);
      const across = saturate((0.26 - s * local.x) * 1.67);
      const shoulder = stance.clavicles[i].track(
        s * (0.341 - 0.036 * across - 0.022 * reach),
        0.539 +
          0.076 * T.MathUtils.clamp(local.y - 0.22, -0.42, 0.6) +
          0.029 * rise +
          0.018 * breath +
          0.033 * block +
          s * 0.042 * flinch - (s === flow.response ? 0.147 * (shoulderHit - buckle) + 0.05 * jolt : 0),
        0.128 * reach + 0.026 * across - 0.036 * recoil -
          (s === flow.response ? 0.134 * (shoulderHit - buckle) : 0),
        stance.dt,
        48,
        max(bind ** 3, s === flow.response ? 0.61 * (shoulderHit - buckle) : 0),
      );
      arm.position.copy(shoulder);
    }
    pole.set(s * (0.79 + 0.344 * drive), -0.84 + 0.386 * finish * rise + 0.32 * block, -0.81);
    // Bring the leading elbow down under the hilt during the overhead
    // cut. A rearward bend here would carry it over the mask at impact.
    if (hero && right && direction > 0 && finisher && !flow.riposte && !track?.raised)
      pole.set(-1, -2.3, 0);
    const chain = limb(
      pivot,
      arm,
      elbow,
      hand,
      -1,
      wrist,
      flow.dt,
      blade ? commit : bind * support,
    );
    if (hero && right) {
      // Capture the solved grip, because reach limits can shorten a lunge.
      palm
        .subVectors(target, joint)
        .clampLength(0.0281, -elbow.position.y - hand.position.y - 0.0001)
        .add(joint);
      // A low follow-through can carry the kissaki into the roof. The
      // support hand should follow the corrected hilt orientation too.
      const height =
        pelvis + point.copy(m.body.position).applyQuaternion(m.hips.quaternion).y + palm.y;
      if (!vault && height < 1.72) {
        angles.setFromQuaternion(facing, "YXZ");
        const tip = m.tip.position;
        const rise = tip.y * cos(angles.z);
        const floor =
          Math.asin(saturate((height - 0.07) / Math.hypot(tip.z, rise))) +
          Math.atan2(rise, tip.z);
        if (angles.x > floor) {
          angles.x = floor;
          facing.setFromEuler(angles);
          wrist.orientation.copy(facing);
          chain.orientation.copy(facing);
        }
      }
      if (paired && (attack ? attack > 0.53 : elapsed < 0.112)) {
        // Aim from the reachable wrist. Lead the outside rim by one
        // render interval, then let the point cut free of the shoulder.
        const side = Math.sign(outside);
        const press = attack ? ease((attack - 0.53) / 0.37) : 1 - ease(elapsed / 0.112);
        const gap = attack ? 1 - attack : 0;
        const spot = opponent.arms[side > 0 ? 1 : 0].arm;
        m.root.worldToLocal(spot.getWorldPosition(pauldron));
        pauldron.sub(palm).sub(point.copy(m.body.position).applyQuaternion(m.hips.quaternion)).sub(m.hips.position);
        pauldron.x += side * (0.036 + 4.49 * gap - 0.29 * sweepOut);
        pauldron.y += (attack ? -2.58 * gap : 0.407 * ease(elapsed / 0.069)) - 0.06;
        angles.setFromQuaternion(facing, "YXZ");
        angles.y = Math.atan2(pauldron.x, Math.max(0.36, pauldron.z));
        angles.x = -Math.atan2(pauldron.y, Math.max(0.36, Math.hypot(pauldron.x, pauldron.z)));
        facing.slerp(desired.setFromEuler(angles), press);
        wrist.orientation.copy(facing);
        chain.orientation.copy(facing);
      }
      sword.copy(facing);
    }
  }
  solveLimbs();
  if (hero && m.weave) {
    // The reaching fingers stay open until the palm is actually at the
    // pommel. A cancelled heavy can pull the hilt away mid-grasp.
    solvedPalm(palm, m.arms[0]);
    solvedPalm(point, m.arms[1]);
    target.set(0, 0, -0.205).applyQuaternion(sword).add(palm);
    m.weave.clasp = ease(flow.clasp) * (1 - ease((point.distanceTo(target) - 0.04) / 0.18));
  }
  if (m.shield && !broken) {
    const { arm, elbow, hand } = m.arms[1];
    m.shield.quaternion.copy(pivot).multiply(arm.quaternion).multiply(elbow.quaternion).invert();
    m.shield.position.set(0, 0, 0.22).applyQuaternion(m.shield.quaternion).add(hand.position);
  }
  if (defeat) collapse(m, defeat);
}

// Keep the ritual wheel's angular position continuous as combat speeds up.
const vertical = new T.Vector3(0, 1, 0);
// Boot section support mapped into pelvis space. During a guard break the
// hovering stance compresses onto the toes before the second knee folds.
const sole = new T.Vector3();
const ankle = new T.Quaternion();
function guardFloor(m: Model) {
  let floor = 1;
  for (const { thigh, knee, foot } of m.legs) {
    ankle.multiplyQuaternions(m.hips.quaternion, thigh.quaternion);
    let height =
      m.hips.position.y + sole.copy(thigh.position).applyQuaternion(m.hips.quaternion).y;
    height += sole.copy(knee.position).applyQuaternion(ankle).y;
    ankle.multiply(knee.quaternion);
    height += sole.copy(foot.position).applyQuaternion(ankle).y;
    ankle.multiply(foot.quaternion).invert();
    sole.copy(vertical).applyQuaternion(ankle);
    const reach = Math.hypot(0.107 * sole.x, 0.198 * sole.z);
    const heel = -0.118 * sole.y + 0.064 * sole.z - reach;
    const toe = -0.048 * sole.y + 0.247 * sole.z - 0.035 * Math.abs(sole.x);
    floor = min(floor, height + min(heel, toe));
  }
  const penetration = max(0, 0.049 - floor);
  m.hips.position.y += penetration < 0.08 ? 6.25 * penetration ** 2 : penetration - 0.04;
}
const apparitions = new WeakMap<
  Model,
  {
    phase: number;
    spin: number;
    age: number;
    lock: number;
    clash: number;
    rebound: number;
    releasing: boolean;
    drag: number;
    speed: number;
    heldWind: number;
  }
>();
// A short impact impulse followed by a smaller rebound. The wave passes
// through each shoulder and sword tier in succession, even in hitstop.
function shock(age: number, lag: number) {
  const u = saturate((age - lag) / (1 - lag));
  return sin(2 * PI * u) * (1 - u) ** 1.8;
}
function judgement(m: Model, frame: Motion, flow: ReturnType<typeof motionFlow>) {
  const {
    time,
    run,
    wind: currentWind,
    judgement: progress = 0,
    age = 0,
    charged = false,
    attack = 0,
    recovery = 0,
    direction = 1,
    defeat = 0,
    hit = 0,
    clash = 0,
    reduced = false,
  } = frame;
  const { dt } = flow;
  let halo = apparitions.get(m);
  if (!halo || (age < halo.age && !defeat)) {
    halo = {
      phase: Number(charged),
      spin: 0,
      age,
      lock: progress,
      clash: 0,
      rebound: 1,
      releasing: false,
      heldWind: currentWind,
      drag: 0,
      speed: 0,
    };
    apparitions.set(m, halo);
  }
  if (!defeat) {
    halo.age = age;
    halo.phase = charged ? min(1, halo.phase + dt * 1.51) : 0;
  }
  // Absorb a cancelled spell in the raised shoulders over the first
  // four frames of recoil. A sword bind owns its own precise timeline.
  const wind = (halo.heldWind =
    hit && !clash && !progress && dt
      ? max(currentWind, halo.heldWind * Math.exp(-dt * 16))
      : currentWind);
  const phase = ease(halo.phase);
  const motion = reduced ? 0.33 : 1;
  const strength = (1 - clash) * (1 - ease(defeat)) * flow.weight * motion;
  const impulse = shock(flow.reaction, 0.083) * flow.response * strength;
  const lash = shock(flow.reaction, 0.181) * flow.response * strength;
  const bloom = sin(PI * halo.phase) * motion;
  // An early parry intercepts the wind-up. Carry the wrists from that
  // exact point to the crossing, hold the bind, then throw them apart.
  if (clash < halo.clash && !halo.releasing) {
    halo.releasing = true;
    halo.rebound = 0;
    halo.lock = 0.8;
  }
  if (!clash) {
    halo.lock = progress;
    halo.releasing = false;
  }
  halo.rebound = min(1, halo.rebound + dt / 0.376);
  halo.clash = clash;
  const kick = sin(PI * halo.rebound ** 0.61) ** 2 * motion;
  const t = clash ? mix(halo.lock, 0.8, ease(clash)) : progress;
  const grip = halo.releasing ? ease(clash) : 1;
  const sweep = direction < 0 && t > 0;
  const flinch =
    0.897 * kick + (1 - ease((1 - hit) / 0.49)) * ease((1 - hit) / 0.117) * (1 - clash);
  const fall = ease(defeat),
    stagger = ease(flow.stagger) * (1 - clash);
  const special = t || clash;
  const cut = special ? 0 : attack ? 1 : ease(recovery * 1.45);
  const cast = special ? grip * ease(t / 0.42) * (1 - ease((t - 0.864) / 0.136)) : 0;
  const force = max(cut, cast);
  const load = special ? cast : max(cut, ease((wind - 0.28) / 0.72));
  // Blend the stroke from its sampled progress. Applying another easing
  // curve to the moving timeline compresses almost the full thrust into
  // the middle frame of a 52 ms parry.
  const binding = clash > 0 && !halo.releasing && halo.lock > 0;
  const beat = binding
    ? mix(ease((halo.lock - 0.564) / 0.216), 1, clash)
    : special
      ? ease((t - 0.564) / 0.216)
      : ease(((attack || 1) - 0.032) / 0.697);
  // Steal a little time from the apex of a thrust. The soles and waist
  // commit before the shoulders dive into the converging point.
  const pitchIn = special && !sweep ? 0.24 * ease((t - 0.418) / 0.249) * (1 - beat) * motion : 0;
  const advance = force * (beat + pitchIn);
  const coil = load - advance;
  // The halo and ritual fabric inherit the last stroke's angular velocity.
  // A damped oscillator keeps the rebound moving after the wrists settle.
  const drive = 0.71 * coil - advance - 0.42 * stagger + 0.81 * kick;
  for (let remaining = min(dt, 0.1); remaining > 0; ) {
    const h = min(remaining, 1 / 120);
    halo.speed += ((drive - halo.drag) * 173 - 15 * halo.speed) * h;
    halo.drag += halo.speed * h;
    remaining -= h;
  }
  const drag = halo.drag * motion;
  const lag = (halo.drag - drive) * motion;
  // The third eye opens a beat before release and dims when the guard breaks.
  const pupil = (0.27 + 0.131 * phase + 0.41 * coil + 0.089 * bloom) * (1 - 0.77 * stagger);
  m.thirdEye?.scale.set(pupil * (1 + 0.491 * coil), pupil, 1);
  const calm = (1 - max(load, stagger, fall)) * motion;
  const chant = sin(time * 2.13) * calm;
  const breath = sin(time * 2.45) * motion;
  const sway = sin(time * 1.83) * calm;
  const yaw = direction * (0.64 * coil - 0.41 * advance) + 0.12 * sway + 0.336 * impulse;
  const drop = stagger * 0.432 + fall * 0.905;
  // The pelvis commits first. The high hovering silhouette compresses
  // down and over the swords just as their points meet.
  m.hips.position.set(
    0.088 * sway + 0.092 * yaw + 0.056 * drag + 0.094 * stagger - 0.102 * impulse,
    1.54 +
      0.082 * breath +
      phase * 0.105 +
      0.213 * bloom +
      0.313 * coil -
      0.347 * advance +
      0.071 * lag +
      0.134 * kick -
      drop,
    0.119 * cos(time * 1.82) * calm -
      0.233 * coil +
      0.247 * advance -
      0.126 * flinch -
      0.167 * kick -
      0.412 * fall -
      0.138 * Math.abs(impulse),
  );
  m.hips.rotation.set(
    0.045 + 0.093 * advance - 0.055 * coil - 0.174 * fall,
    0.469 * yaw,
    -0.072 * sway + 0.083 * yaw + 0.137 * flinch + 0.31 * fall,
    "YXZ",
  );
  m.body.rotation.set(
    0.05 +
      0.052 * run +
      0.044 * breath -
      0.284 * coil +
      0.457 * advance -
      0.295 * flinch +
      0.545 * stagger -
      0.634 * kick -
      0.348 * fall -
      0.201 * bloom -
      0.103 * lag,
    0.531 * yaw,
    -0.137 * yaw + 0.08 * sway - 0.15 * flinch - 0.339 * fall + 0.218 * impulse,
    "YXZ",
  );
  m.head.rotation.set(
    0.099 -
      0.071 * breath +
      0.337 * coil -
      0.366 * advance +
      0.243 * stagger -
      0.372 * kick -
      0.221 * flinch -
      0.429 * bloom -
      0.542 * fall,
    -0.845 * yaw + 0.058 * cos(1.6 * time) * calm + 0.211 * flinch - 0.634 * lash,
    0.086 * sin(2.79 * time) * calm + 0.203 * yaw - 0.142 * lag + 0.327 * lash,
    "YXZ",
  );

  halo.spin += dt * motion * (0.354 + 0.635 * phase + coil * 1.95 + advance * 5.9 + 3.8 * fall);
  m.halo.position.y = 0.903;
  m.halo.rotation.x = -0.167 * drag + 0.067 * breath;
  m.halo.rotation.y = 0.269 * (impulse - lash);
  m.halo.rotation.z = halo.spin;
  m.halo.scale.setScalar(1 + phase * 0.133 - 0.668 * fall);
  m.orbit.rotation.z = -halo.spin * 0.616;
  m.orbit.rotation.y = 0.116 * sin(time * 1.7) * motion + 0.269 * lag;
  m.orbit.scale.setScalar(
    1 +
      0.044 * breath +
      0.159 * phase +
      0.084 * bloom +
      0.199 * coil +
      0.16 * kick -
      0.183 * advance +
      fall * 0.49,
  );
  for (const { s, mask, cloth, folds } of m.regalia) {
    const wave = sin(3.42 * time + s) * motion;
    const ripple = motion * (0.62 + 0.29 * run + 0.52 * advance + 0.68 * kick + 0.41 * phase);
    folds[0] = ripple * cos(time * 5.84 + 0.951 * s) + 0.57 * lag + 0.844 * lash;
    folds[1] = -ripple * sin(time * 5.84 + 0.951 * s) + 0.032 * halo.speed * motion;
    const unfold = ease((halo.phase - 0.12) / 0.81);
    mask.visible = unfold > 0.035;
    mask.scale.setScalar(unfold * 0.744);
    mask.position.set(
      s * (0.393 * unfold + 0.026 * wave + 0.161 * coil + 0.116 * kick + 0.75 * fall),
      0.038 + 0.049 * wave + 0.091 * coil + 0.321 * fall,
      -0.144 + 0.083 * unfold,
    );
    mask.rotation.set(
      -0.088 + 0.081 * wave,
      0.773 * s - 0.409 * s * advance + 0.194 * wave,
      -s * (0.161 + 0.077 * wave),
    );
    cloth.rotation.set(
      0.088 + 0.102 * wave + 0.181 * coil + 0.311 * advance + 0.09 * run + 0.169 * lag,
      -s * (0.121 + 0.184 * wave + 0.104 * phase - 0.32 * stagger) - 0.294 * yaw,
      s *
        (0.094 + 0.089 * wave + 0.099 * phase + 0.143 * coil + 0.358 * advance - 0.146 * stagger),
    );
  }
  for (const { s, thigh, knee, foot } of m.legs) {
    const lift = s < 0 ? 1 : 0,
      cycle = 0.121 * sin(time * 2.45 + 0.88 * s) * motion;
    thigh.rotation.set(
      -0.131 -
        lift * 0.638 +
        cycle -
        0.284 * coil +
        0.447 * advance -
        0.69 * stagger -
        0.126 * lag,
      -s * 0.115,
      s * (0.171 + 0.109 * lift + 0.126 * coil),
    );
    knee.rotation.x =
      0.676 + lift * 0.38 - cycle + 0.239 * advance + 0.716 * stagger + 0.352 * fall + 0.18 * lag;
    foot.rotation.x = 0.521 - 0.381 * lift + cycle - 0.658 * stagger - 0.227 * advance;
  }

  guardFloor(m);
  pivot.multiplyQuaternions(m.hips.quaternion, m.body.quaternion);
  for (const [i, { s, k, arm, elbow, hand, grip: fingers }] of m.arms.entries()) {
    const wrist = flow.arms[i];
    const tier = 1 - k;
    const wave = sin(time * 2.43 + 0.88 * k + 0.84 * s) * motion;
    const side = s * direction;
    const lead = side > 0;
    // The struck side crumples first. A deflected high pair recoils
    // above the halo while the lowest pair sweeps clear of the floor.
    const struck = s === flow.response;
    const wavefront = 0.026 + k * 0.082 + (struck ? 0 : 0.166);
    const shockwave = shock(flow.reaction, wavefront) * strength * (struck ? 1 : -0.71);
    const peel = kick * (1 - clash) * (0.81 - 0.147 * k);
    const ready = special
      ? grip * ease((t - 0.041 * k) / 0.511) * (1 - ease((t - 0.864) / 0.136))
      : max(cut, ease((wind - 0.23 - 0.075 * k) / (0.77 - 0.075 * k)));
    // The lower pair leads the scissor. Stagger right and left to open
    // a moving corridor down the centre of the mask. Keep the final
    // crossing simultaneous even on an interrupted wind-up.
    const trigger = sweep ? 0.556 + 0.014 * k : 0.537 - 0.058 * k + (lead ? -0.031 : 0.008);
    const release = binding
      ? mix(ease((halo.lock - trigger) / (0.8 - trigger)), 1, clash)
      : special
        ? ease((t - trigger) / (0.8 - trigger))
        : ease(((attack || 1) - 0.054 - k * 0.071 - (lead ? 0 : 0.126)) / 0.684);
    const strike = release * force;
    if (fingers)
      fingers[0] = saturate(0.23 + 0.12 * wave + 0.65 * ready + 0.26 * strike - 0.24 * stagger);
    // All three shoulder girdles glide along the ribs. Separate the
    // roots before the wrists spread, then retract in descending order.
    const glide = (0.058 * ready + 0.036 * lag) * (1 - strike);
    arm.position.set(
      s * (0.334 + 0.032 * k + 0.027 * breath + glide),
      0.613 - 0.161 * k + 0.027 * wave + tier * glide - 0.047 * stagger + 0.063 * shockwave,
      0.024 - 0.131 * k + 0.127 * strike - 0.044 * ready - 0.083 * shockwave,
    );

    // Idle alternates a high guard, a wide pair and a reversed pair.
    const high = k === 0,
      mid = k === 1;
    let x = (mid ? 1.053 : high ? 0.783 : 0.711) + 0.083 * wave + 0.091 * phase;
    let y = 0.494 + 0.513 * tier + 0.106 * wave + 0.092 * lag;
    let z = (mid ? 0.139 : high ? 0.274 : 0.331) + 0.103 * sin(time * 2.12 - k) * motion;
    let yaw = s * ((high ? 1.68 : mid ? 1.209 : 0.844) + 0.207 * wave + 0.112 * phase);
    let pitch = (high ? 0.929 : mid ? 0.033 : -0.861) + 0.137 * wave - 0.095 * s;
    let bank = -s * (0.342 + 0.186 * wave) + 0.43 * tier * chant;
    // Form a moving aperture around the masked face in the quiet beats.
    const fan = sin(time * 2.13 + k * 1.18 + s) * calm;
    x += 0.091 * fan;
    y += 0.13 * fan;
    z += 0.155 * chant * tier;
    yaw -= s * 0.23 * fan;
    pitch += 0.216 * fan;
    if (sweep && !reduced) {
      // At full extension the arm stacks are staggered in depth. The
      // second pair skims the waist and the third catches a low dodge.
      const arc = ease((t - 0.526 - 0.033 * k) / 0.206) * cast;
      x = mix(x, 0.528, ready) + 0.449 * arc;
      y = mix(y, 0.326 + 0.452 * tier, ready) - 0.047 * arc;
      z = mix(z, 0.233 + 0.173 * tier, ready) - 0.162 * arc;
      yaw =
        mix(yaw, s * (1.113 - 0.352 * tier), ready) +
        arc * (s * (0.439 + 0.352 * tier) - 0.265 * tier);
      pitch =
        mix(pitch, s * 0.847 - 0.14 * tier, ready) - arc * (s * 0.847 + 0.42 - 0.264 * tier);
      bank = mix(bank, 0.79 * s, ready);
    } else if (special) {
      // Draw back in a twisting fan, then converge on the hero's guard.
      const flare = sin(PI * release) * force * motion;
      const dx = high ? 0.382 : mid ? 0.627 : 0.346,
        dy = 0.161 + 0.322 * tier,
        dz = mid ? 0.594 : 0.491;
      const drawnX = high ? 0.447 : mid ? 0.922 : 0.732;
      x = mix(x, drawnX, ready) + strike * (dx - drawnX);
      y = mix(y, 0.58 + 0.589 * tier, ready) + strike * (dy - 0.58 - 0.589 * tier);
      z = mix(z, -0.174 + 0.12 * tier, ready) + strike * (dz + 0.174 - 0.12 * tier);
      x += flare * (0.077 + 0.115 * Number(mid));
      y += flare * (0.097 * tier - 0.086 * side);
      z += flare * (lead ? 0.069 : -0.052);
      const horizontal = -s * dx - m.hips.position.x;
      const depth = 1.55 - dz - m.hips.position.z;
      const height = 0.9 - m.hips.position.y - 0.066 - dy;
      const a = s * (1.92 + 0.296 * side),
        b = 0.81 * tier - 0.139 * side;
      yaw = mix(yaw, a, ready) + strike * (Math.atan2(horizontal, depth) - a);
      pitch =
        mix(pitch, b, ready) +
        strike * (Math.atan2(height, Math.hypot(horizontal, depth)) - 0.076 - b);
      bank = mix(bank, -s * 0.851, ready) + strike * s * 0.778 + 0.359 * side * flare;
    } else {
      // One side reaches over its shoulder while the other rises from
      // below. The return passes the opposite shoulder before unwinding.
      const a = s * (lead ? 1.669 : 0.63),
        b = lead ? 0.97 + 0.251 * tier : -0.29 + 0.662 * tier;
      yaw = mix(yaw, a, ready) + strike * (-s * (0.757 - 0.253 * tier) - a);
      pitch = mix(pitch, b, ready) + strike * (-0.435 + 0.343 * tier - b);
      bank = mix(bank, -s * (lead ? 0.513 : 1.314), ready) + strike * s * 1.622;
      x = mix(x, 0.67 + 0.093 * k, ready) + strike * (-0.439 - 0.027 * k);
      y = mix(y, (lead ? 0.853 : 0.148) + 0.313 * tier, ready) + strike * (lead ? -0.792 : 0.315);
      z = mix(z, lead ? -0.143 : 0.37, ready) + strike * ((lead ? 0.846 : 0.333) - 0.061 * k);
    }
    const broken = max(stagger, fall);
    // In a guard break the wrists buckle forward and the six blades
    // droop in three terraces. Clear the flanks for the Ronin's cut
    // before the shoulders rise into another wind-up or sword bind.
    const buckle = stagger * (1 - fall) * (1 - load);
    yaw = mix(yaw, s * (0.31 + 0.21 * tier + 0.07 * wave), buckle);
    target.set(
      s *
        (mix(x, 0.617 + 0.191 * fall, broken) +
          0.183 * flinch +
          0.15 * shockwave -
          0.087 * buckle),
      mix(y, -0.172 + 0.29 * tier + 0.831 * fall + 0.616 * kick, broken) +
        0.343 * shockwave +
        0.27 * tier * peel,
      z -
        0.372 * flinch -
        0.279 * broken -
        0.261 * shockwave +
        0.173 * tier * peel +
        (0.267 + 0.132 * tier) * buckle,
    );
    pole.set(
      s * (0.912 + 0.127 * lag),
      high ? 0.16 : mid ? -0.38 : -0.901,
      -0.891 + 0.119 * wave,
    );
    facing.setFromEuler(
      angles.set(
        -mix(pitch, -0.781 + 0.373 * tier + 1.607 * fall + 1.068 * kick, broken) -
          0.486 * shockwave -
          0.656 * tier * peel,
        yaw +
          flinch * s * 0.427 +
          fall * s * 1.347 +
          s * (0.379 * shockwave - 0.303 * tier * peel),
        bank + s * (0.483 * peel - 0.629 * shockwave),
        "YXZ",
      ),
    );
    wrist.guide(target, facing, dt, force ? 23 : 8.1 + 7.9 * kick, strike);
    // A low guard drags the curved tip close to the platform. Correct
    // its pitch after damping, so a falling wrist cannot bury the blade.
    const height = m.hips.position.y + target.y;
    if (height < 1.7) {
      angles.setFromQuaternion(facing, "YXZ");
      const rise = 0.17 * cos(angles.z);
      const floor = Math.asin(saturate(height / Math.hypot(1.62, rise))) + Math.atan2(rise, 1.62);
      if (angles.x > floor) {
        angles.x = floor;
        facing.setFromEuler(angles);
        wrist.orientation.copy(facing);
      }
    }
    limb(pivot, arm, elbow, hand, -1, wrist, dt, strike);
  }
  solveLimbs();
  for (const { hand, grip } of m.arms) if (grip) claspHilt(hand, grip, grip[0], dt);
  // Solve in the spinning character frame. A three-quarter turn at
  // impact puts the right-hand blades through the centre of the ring.
  if (sweep && !reduced) m.hips.rotateOnWorldAxis(vertical, turn * ease((t - 0.478) / 0.478));
  if (defeat) collapse(m, defeat);
}
