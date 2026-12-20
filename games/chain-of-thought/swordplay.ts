import { Euler, MathUtils, Quaternion, Vector3 } from "three";
import type { Motion } from "./flow.ts";

const { smoothstep } = MathUtils;
const { sin, PI } = Math;
const to = new Vector3();
const through = new Quaternion();
const angles = new Euler();

// Project a confirmed hit onto the visible blade in the roof plane. Bias
// toward the near face of the armor, keeping clear of the guard on a pass
// through a mark. The higher the aim, the higher the contact flash.
export function cutPoint({ a, b }: { a: Vector3; b: Vector3 }, mark: { x: number; z: number }) {
  const x = b.x - a.x,
    z = b.z - a.z;
  const length = x * x + z * z;
  if (length < 0.001) return;
  const t = ((mark.x - a.x) * x + (mark.z - a.z) * z) / length;
  const contact = a.clone().lerp(b, MathUtils.clamp(t - 0.16, 0.24, 1));
  if (Math.hypot(contact.x - mark.x, contact.z - mark.z) < 0.8) return contact;
}

// A new stroke inherits the actual solved hilt in actor space. The origin
// follows the root but never the torso, which has already begun to turn.
export class Swordplay {
  private from = new Vector3();
  private blade = new Quaternion();
  private previousSwing = 0;
  private previousBind = 0;
  private join = false;
  private time = 1;
  catch = false;
  release = 0;
  finish = 0;
  recover = 0;
  transfer = 0;
  private height = 0;
  private elevation = 0;
  private sink = 0;
  private descend = 0;
  private impactAge = 1;
  private groundCut = false;
  private reach = 0;
  private exit = 1;

  get raised() {
    return this.height > 1.62;
  }

  get compression() {
    return (1 - Math.min(1, this.impactAge / 0.062)) ** 2;
  }

  update(frame: Motion, dt: number, grip: Vector3, rotation: Quaternion) {
    const {
      clash = 0,
      attack = 0,
      combo = 0,
      finisher = false,
      recovery = 0,
      hit = 0,
      dodge = 0,
      blocking = 0,
      wind = 0,
    } = frame;
    if (!dt) {
      this.time = 1;
      this.height = 0;
      this.previousSwing = this.previousBind = 0;
      this.join = this.catch = false;
    }
    if (!clash || clash < this.previousBind) this.catch = false;
    if (dt && clash && !this.previousBind) {
      this.catch = true;
      this.from.copy(grip);
      this.blade.copy(rotation);
    }
    if (attack && (!this.previousSwing || attack < this.previousSwing)) {
      this.join = !!(dt && !clash && (combo === 1 || combo === 2));
      if (this.join) {
        this.from.copy(grip);
        this.blade.copy(rotation);
      }
    }
    if (!attack || clash) this.join = false;
    if (attack || !recovery) this.height = frame.targetHeight ?? 0;
    // Take the cleave through the floating waist rather than between
    // the knees. Shape the entire descending stroke around that height
    // and carry it through the freeze before letting the blade fall.
    // A parry can interrupt the impact hold itself. The lock has its
    // own precise contact target until a counter peels off the bind.
    const raised = this.raised && !this.catch && !blocking && !dodge;
    if (attack || !recovery || !dt)
      this.groundCut = !!attack && finisher && !this.raised && !frame.traverse && !frame.backcut;
    // The simulation drops the live dash on contact. Reserve one
    // rendered interval for that last sample, including at 120 Hz.
    this.reach = frame.swingDuration && attack < 1
      ? attack / (1 + Math.min(dt, 1 / 30) / frame.swingDuration)
      : attack;
    // The shoulders initiate the cut. Leave the point above the mask
    // until the collision tick, then let the grip sink through hitstop.
    // Recovery can stay at 1 for several real frames.
    this.impactAge = this.previousSwing && !attack ? 0 : this.impactAge + dt;
    this.descend = this.groundCut && !clash && !attack ? this.compression : 0;
    this.sink = finisher && !this.raised && recovery && !attack
      ? 1 - smoothstep(1 - recovery, 0, 0.17)
      : 0;
    const approach = attack ? smoothstep(attack, 0.53, 0.94) : smoothstep(recovery, 0.53, 1);
    this.elevation = raised
      ? Math.min(0.515, Math.atan2(this.height - (finisher ? 1.54 : 1.62), 1.76)) *
        approach *
        (1 - clash) ** 3
      : 0;
    this.previousBind = clash;
    this.previousSwing = attack;
    // The heavy cleave spends its momentum at the floor. Leave the tip
    // out past the front foot while the rear hand lets go, then pull the
    // hilt back. An interrupt takes the blade immediately.
    if (
      attack ||
      clash ||
      dodge ||
      hit ||
      blocking ||
      wind > 0.1 ||
      frame.victory ||
      frame.defeat
    )
      this.time = 1;
    else if (finisher && recovery) {
      this.exit = frame.direction ?? 1;
      this.time = (1 - recovery) * 0.24;
    } else this.time += dt;
    const amplitude = frame.reduced ? 0.35 : 1;
    this.finish =
      smoothstep(this.time, 0.066, 0.132) * (1 - smoothstep(this.time, 0.198, 0.435)) * amplitude;
    this.release = smoothstep(this.time, 0.169, 0.362);
    this.recover = smoothstep(this.time, 0.125, 0.219) * (1 - smoothstep(this.time, 0.302, 0.47));
    this.transfer = smoothstep(this.time, 0.255, 0.362) * (1 - smoothstep(this.time, 0.416, 0.574));
  }

  receive(target: Vector3, facing: Quaternion, clash: number) {
    // The interception lasts a fixed 52 ms. Move straight to the crossing
    // instead of easing back to block before moving out to meet the blade.
    if (!this.catch) return;
    const t = Math.min(1, clash / 0.974);
    target.lerp(this.from, 1 - t);
    target.y += 0.054 * sin(t * PI);
    facing.slerp(this.blade, 1 - t);
  }

  guide(target: Vector3, facing: Quaternion, attack: number, heavy: boolean, direction: number) {
    if (this.join) {
      // Lead the turn with the elbow. The point drifts behind the hand on
      // the return, then cleaves down as both hands extend from high guard.
      const rise = sin(PI * attack);
      const weight = 1 - smoothstep(attack, 0.432, 0.816);
      const hand = smoothstep(attack, 0, 0.95);
      const u = smoothstep(attack, 0.04, 0.97);
      const peak = heavy ? 0.958 : 0.215;
      to.set(-direction * (heavy ? 0.17 : 0.23), peak, 0.69);
      to.lerp(this.from, (1 - hand) ** 2);
      to.lerp(target, hand ** 2);
      target.lerp(to, weight);
      const yaw = -direction * (heavy ? 0.535 : 1.083);
      const pitch = heavy ? 1.34 : direction > 0 ? 0.89 : -0.285;
      through.setFromEuler(angles.set(-pitch, yaw, heavy ? -0.41 : -direction * 1.12, "YXZ"));
      through.slerp(this.blade, 1 - smoothstep(attack, 0, 0.47)).slerp(facing, u * u);
      facing.slerp(through, weight * (1 - 0.08 * rise));
    }
    if (heavy && attack && this.groundCut) {
      const wind = smoothstep(attack, 0.33, 0.645);
      const t = this.reach;
      const cut = Math.max(0, (t - 0.445) / 0.555) ** 1.7;
      const drive = smoothstep(t, 0.705, 1);
      const open = smoothstep(t, 0.879, 1);
      const swing = smoothstep(attack, 0.42, 1.2);
      angles.setFromQuaternion(facing, "YXZ");
      angles.x = MathUtils.lerp(angles.x, -1.30 + 1.343 * cut + 0.052 * swing * (1 - open), wind);
      angles.y = MathUtils.lerp(angles.y, direction * (-1.02 + 1.02 * drive), wind);
      facing.setFromEuler(angles);
      // Unfold the forehand elbow before dropping the grip. The edge
      // stays over the mask until the last downstroke on both sides.
      const extend = smoothstep(t, 0.787, 1);
      target.lerp(to.set(
        direction < 0 ? 0.227 - 0.239 * smoothstep(t, 0.58, 0.962)
          : -(0.353 - 0.07 * drive) * (1 - extend),
        MathUtils.lerp(0.926 + 0.081 * swing, 0.71, open),
        direction < 0 ? 0.51 + 0.153 * drive : MathUtils.lerp(0.536 - 0.235 * swing, 0.67, extend),
      ), wind);
    } else if (heavy && attack && !this.raised) {
      // Open the shoulder while the blade is still high. Turning it
      // edge-on to the camera at mid-descent would compress nearly half
      // the visible arc into one beat. Keep descending into the freeze.
      const sweep = smoothstep(attack, 0.32, 0.59) * (1 - smoothstep(attack, 0.747, 1) ** 2);
      const drop = smoothstep(attack, 0.224, 0.862);
      const bite = smoothstep(attack, 0.824, 1);
      angles.setFromQuaternion(facing, "YXZ");
      angles.y -= direction * (0.59 + 0.15 * smoothstep(attack, 0.64, 0.84)) * sweep;
      angles.x = MathUtils.lerp(
        angles.x, -1.31 + 1.384 * drop + 0.126 * bite, smoothstep(attack, 0.3, 0.505),
      );
      target.x -= direction * 0.185 * sweep;
      target.y += 0.073 * bite;
      target.z -= 0.16 * sweep;
      facing.setFromEuler(angles);
    }
    if (this.sink) {
      angles.setFromQuaternion(facing, "YXZ");
      angles.x += 0.139 * this.sink;
      target.y += 0.073 * this.sink;
      facing.setFromEuler(angles);
    }
    if (this.descend) {
      angles.setFromQuaternion(facing, "YXZ");
      angles.x -= 0.144 * this.descend;
      angles.y -= this.exit * 0.089 * this.descend;
      target.y += 0.184 * this.descend;
      target.z -= 0.084 * this.descend;
      facing.setFromEuler(angles);
    }
    if (this.elevation) {
      angles.setFromQuaternion(facing, "YXZ");
      angles.x -= this.elevation;
      facing.setFromEuler(angles);
    }
    if (this.finish) {
      const r = this.release;
      target.lerp(
        to.set(
          MathUtils.lerp(this.exit * 0.141, -0.325, r),
          -0.057 + 0.132 * r,
          0.635 - 0.475 * r,
        ),
        this.finish,
      );
      through.setFromEuler(
        angles.set(
          0.37 + 0.24 * r,
          MathUtils.lerp(this.exit * 0.653, -0.107, r),
          -0.35 - 0.93 * r,
          "YXZ",
        ),
      );
      facing.slerp(through, this.finish);
    }
  }
}
