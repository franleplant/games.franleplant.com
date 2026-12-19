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
  private height = 0;
  private elevation = 0;
  private exit = 1;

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
    const raised = this.height > 1.62 && !this.catch && !blocking && !dodge;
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
