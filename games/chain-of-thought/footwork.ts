import { Vector3, MathUtils } from "three";
import type { Model } from "./models.ts";

const { sin, cos, max } = Math;
const { smoothstep } = MathUtils;
const move = new Vector3(),
  delta = new Vector3();

// Exact critically damped response to a changing target. Retain velocity
// through a combo so the new stroke absorbs some of the last one's momentum.
class Follow {
  at = new Vector3();
  velocity = new Vector3();
  track(x: number, y: number, z: number, dt: number, rate: number, lock: number) {
    if (!dt || lock === 1) {
      this.velocity.set(0, 0, 0);
      return this.at.set(x, y, z);
    }
    const fade = Math.exp(-rate * dt) * (1 - lock);
    delta.set(this.at.x - x, this.at.y - y, this.at.z - z);
    move.copy(this.velocity).addScaledVector(delta, rate);
    this.velocity.addScaledVector(move, -dt * rate).multiplyScalar(fade);
    delta.addScaledVector(move, dt);
    return this.at.set(x, y, z).addScaledVector(delta, fade);
  }
}

type Sole = { x: number; y: number; z: number; pitch: number; yaw: number };
class Plant {
  // The contact point is stored at neutral pitch. The sole rolls around
  // the actual toe or heel without slipping its contact across the floor.
  x = 0;
  z = 0;
  yaw = 0;
  pitch = 0;
  lift = 0;
  private airborne = false;

  solve(foot: Sole, roll: number, follow: number, dt: number, stepping: boolean) {
    const dx = foot.x - this.x,
      dz = foot.z - this.z;
    const distance = Math.hypot(dx, dz);
    const lift = max(0, foot.y - 0.118);
    const free = !dt || lift > 0.01 || follow > 0.015;
    const angle = Math.atan2(sin(foot.yaw - this.yaw), cos(foot.yaw - this.yaw));
    // A turn beyond the ankle's range lifts the heel before replanting.
    const pivot = smoothstep(Math.abs(angle), 0.28, 1.07);
    const released = free || pivot > 0 || distance > 0.29 || this.airborne;
    // Never teleport when locomotion blends into a locked stance.
    const k = !dt
      ? 1
      : Math.min(
          1,
          (dt * (stepping ? 12 : 8)) / max(0.001, distance),
          1 - Math.exp(-dt * (stepping ? 68 : 22 + 16 * follow)),
        );
    if (released) {
      this.x += dx * k;
      this.z += dz * k;
      this.yaw += angle * k;
    }
    this.airborne = free;
    const pitch = foot.pitch + roll + pivot * 0.31;
    this.pitch += (pitch - this.pitch) * (!dt ? 1 : 1 - Math.exp(-dt * 47));
    this.lift += (lift - this.lift) * (!dt || stepping ? 1 : 1 - Math.exp(-dt * 52));
    foot.pitch = this.pitch;
    foot.yaw = this.yaw;
    const tip = this.pitch > 0 ? 0.25 : -0.122;
    const shift = tip * (1 - cos(this.pitch)) + 0.118 * sin(this.pitch);
    foot.x = this.x + sin(foot.yaw) * shift;
    foot.z = this.z + cos(foot.yaw) * shift;
    foot.y = Math.max(0.118 + this.lift, 0.118 * cos(this.pitch) + tip * sin(this.pitch));
  }
}

export class Footwork {
  crest = [new Follow(), new Follow(), new Follow()];
  center = new Follow();
  trunk = new Follow();
  waist = new Follow();
  plants = [new Plant(), new Plant()];
  private root = new Vector3();
  private heading = 0;
  private ready = false;
  turn = 0;
  moving = false;
  dt = 0;
  prepare(m: Model, dt: number, suspended: boolean) {
    const parent = m.root.parent;
    this.dt = this.ready ? dt : 0;
    this.ready = true;
    this.turn = 0;
    this.moving = false;
    if (!parent) return;
    const heading = parent.rotation.y;
    const x = parent.position.x - this.root.x,
      z = parent.position.z - this.root.z;
    const s = sin(heading),
      c = cos(heading);
    const dx = (x * c - z * s) / parent.scale.x;
    const dz = (x * s + z * c) / parent.scale.x;
    const yaw = Math.atan2(sin(heading - this.heading), cos(heading - this.heading));
    this.moving = Math.hypot(dx, dz) > 0.205 || suspended;
    if (this.dt && !this.moving) {
      this.turn = yaw;
      for (const p of this.plants) {
        const x = p.x * cos(yaw) - p.z * sin(yaw) - dx;
        p.z = p.x * sin(yaw) + p.z * cos(yaw) - dz;
        p.x = x;
        p.yaw -= yaw;
      }
    }
    this.root.copy(parent.position);
    this.heading = heading;
  }
}
