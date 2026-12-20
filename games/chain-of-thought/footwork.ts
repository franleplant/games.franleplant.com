import { Vector3, MathUtils, type Object3D } from "three";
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
const shin = new Vector3(), bend = new Vector3();

// A deep crouch can fold a flat shoe right through the shin. Predict
// the bend of the two-segment leg in its pole plane. Roll the heel up
// around the planted toe until ankle flexion is within the boot's range.
export function rollHeel(
  foot: Sole,
  socket: Vector3,
  pole: Vector3,
  upper: number,
  lower: number,
) {
  const s = sin(foot.yaw), c = cos(foot.yaw);
  const toe = 0.25, heel = 0.118;
  for (let i = 0; i < 3; i++) {
    shin.set(socket.x - foot.x, socket.y - foot.y, socket.z - foot.z);
    const d = shin.length();
    if (d < 0.05) break;
    shin.multiplyScalar(1 / d);
    const projection = MathUtils.clamp((d * d + lower * lower - upper * upper) / (2 * d * lower), -1, 1);
    bend.copy(pole).addScaledVector(shin, -pole.dot(shin)).normalize();
    shin.multiplyScalar(projection).addScaledVector(bend, Math.sqrt(1 - projection * projection));
    const start = foot.pitch;
    const along = (s * shin.x + c * shin.z) * cos(start) - shin.y * sin(start);
    if (along <= 0.5 || start >= 1.17) break;
    const end = Math.min(1.17, start + 1.12 * (Math.PI / 3 - Math.acos(Math.min(1, along))));
    const advance = toe * (cos(start) - cos(end)) + heel * (sin(end) - sin(start));
    foot.x += advance * s;
    foot.z += advance * c;
    foot.y += toe * (sin(end) - sin(start)) + heel * (cos(end) - cos(start));
    foot.pitch = end;
  }
}

class Plant {
  // The contact point is stored at neutral pitch. The sole rolls around
  // the actual toe or heel without slipping its contact across the floor.
  x = 0;
  z = 0;
  yaw = 0;
  pitch = 0;
  lift = 0;
  adjust = 0;
  turn = 0;
  private running = false;
  private gather = 0;
  private anchored = false;
  collect = 0;

  // A crossing cut can cover more than a boot length per tick. Reach
  // toward the actual end of the arc in world space before contact.
  // Store the new stance at neutral pitch so ordinary toe locks can
  // take over without repositioning the ankle during the hit freeze.
  cross(
    foot: Sole,
    landing: { x: number; z: number; yaw: number },
    actor: Object3D,
    phase: number,
    rear: boolean,
    riposte: boolean,
  ) {
    // A lateral Backcut starts wide. Wind the rear ankle around
    // the hip more gradually as the lead foot clears the roof.
    const open = riposte ? smoothstep(phase, 0.06, 0.35)
      : smoothstep(phase, 0, rear ? 0.544 : 0.419);
    const down = rear ? smoothstep(phase, 0.61, 0.883) : smoothstep(phase, 0.75, 0.978);
    const c = cos(actor.rotation.y), s = sin(actor.rotation.y);
    const dx = (landing.x - actor.position.x) / actor.scale.x;
    const dz = (landing.z - actor.position.z) / actor.scale.x;
    const angle = landing.yaw - actor.rotation.y;
    const a = cos(angle), b = sin(angle);
    const x = rear ? 0.369 : -0.346;
    const z = rear ? -0.529 : 0.562;
    const forward = dx * s + dz * c + z * a - x * b;
    const outward = dx * c - dz * s + x * a + z * b;
    const yaw = (rear ? 0.42 : -0.1) + Math.atan2(b, a) * down;
    const roll = rear ? 0.775 - 0.2 * down : 0.422 * (1 - down);
    const height = rear ? 0.084 : riposte ? 0.386 : 0.248;
    const shift = 0.25 * (1 - cos(roll)) + 0.118 * sin(roll);
    // The trailing shin extends while the other knee folds upward.
    // Never sweep a foot across its partner to reach a distant mark.
    const goalX = MathUtils.lerp(rear ? 0.145 : -0.454, MathUtils.clamp(outward, -0.584, 0.56), down);
    const goalZ = MathUtils.lerp(rear ? -0.873 : 0.271, MathUtils.clamp(forward, -0.795, 0.704), down);
    foot.x = MathUtils.lerp(foot.x, goalX + sin(yaw) * shift, open);
    foot.z = MathUtils.lerp(foot.z, goalZ + cos(yaw) * shift, open);
    foot.y = MathUtils.lerp(foot.y, 0.118 * cos(roll) + 0.25 * sin(roll) + height * (1 - down), open);
    foot.pitch = MathUtils.lerp(foot.pitch, roll, open);
    foot.yaw = MathUtils.lerp(foot.yaw, yaw, open);
    if (down > 0.6) {
      this.x = goalX;
      this.z = goalZ;
      this.yaw = yaw;
      this.pitch = roll;
      this.lift = this.adjust = this.collect = this.gather = 0;
    }
  }

  solve(
    foot: Sole,
    roll: number,
    follow: number,
    dt: number,
    stepping: boolean,
    running: boolean,
    anchor: false | "turn" | "hold" = false,
    sideways = false,
  ) {
    const dx = foot.x - this.x,
      dz = foot.z - this.z;
    const distance = Math.hypot(dx, dz);
    const lift = max(0, foot.y - 0.118);
    const angle = Math.atan2(sin(foot.yaw - this.yaw), cos(foot.yaw - this.yaw));
    // A turn beyond the ankle's range lifts the heel before replanting.
    this.turn = Math.abs(angle);
    const pivot = smoothstep(this.turn, 0.28, 1.07);
    const pitch = foot.pitch + roll + pivot * 0.31;
    this.pitch += (pitch - this.pitch) * (!dt ? 1 : 1 - Math.exp(-dt * 47));
    const tip = this.pitch > 0 ? 0.25 : -0.122;
    const sole = 0.118 * cos(this.pitch) + tip * sin(this.pitch);
    const free = !dt || follow > 0.015 || (running ? lift + 0.118 - sole > 0.026 : lift > 0.01);
    // A foot stranded across the centre line when movement is cancelled
    // takes a short adjustment step back into guard.
    if (free || running || anchor) this.gather = this.collect = 0;
    else if (this.anchored && distance > 0.29) this.collect = 1;
    else if (this.running && distance > 0.29) this.gather = 1;
    this.running = running;
    this.anchored = anchor === "turn";
    this.gather = max(0, this.gather - dt * 10);
    // During the first stride the planted boot is still in the wide
    // fighting stance. Ignore the narrower running track until toe-off.
    const limit = running ? 0.68 : this.turn > 0.35 && !stepping ? 0.54 : 0.34;
    const turning = this.adjust > 0 || pivot > (running ? 0.8 : 0.94);
    const released = free || this.gather > 0 || turning;
    // As the supporting leg reaches its limit, concede just the excess.
    // Recentring the entire leg here jerks the toe during a short thrust.
    const k = !dt
      ? 1
      : Math.min(
          released ? 1 : max(0, distance - limit) / max(0.001, distance),
          (dt * (sideways ? 19 : stepping ? 12 : 8)) / max(0.001, distance),
          1 - Math.exp(-dt * (stepping ? 68 : 22 + 16 * follow)),
        );
    if (this.collect) {
      // The trailing foot is down. Let the knee clear the hem before
      // drawing the other boot in, and finish the travel before contact.
      const remaining = smoothstep(this.collect, 0.13, 0.91);
      this.collect = max(0, this.collect - dt / 0.155);
      const ratio = remaining ? 1 - smoothstep(this.collect, 0.13, 0.91) / remaining : 0;
      this.x += dx * ratio;
      this.z += dz * ratio;
      this.yaw += angle * ratio;
    } else if (anchor) {
      // Pivot around the ball of the loaded foot. Moving just the ankle
      // would swing the toe in a little arc across the roof.
      const next = this.yaw + angle * (1 - Math.exp(-dt * 39));
      this.x += 0.25 * (sin(this.yaw) - sin(next));
      this.z += 0.25 * (cos(this.yaw) - cos(next));
      this.yaw = next;
      this.adjust = 0;
    } else if (k) {
      this.x += dx * k;
      this.z += dz * k;
      this.yaw += angle * k;
    }
    this.lift += (lift - this.lift) * (!dt || stepping ? 1 : 1 - Math.exp(-dt * 52));
    foot.pitch = this.pitch;
    foot.yaw = this.yaw;
    const shift = tip * (1 - cos(this.pitch)) + 0.118 * sin(this.pitch);
    foot.x = this.x + sin(foot.yaw) * shift;
    foot.z = this.z + cos(foot.yaw) * shift;
    foot.y = max(0.118 + this.lift, sole) + 0.088 * sin(Math.PI * max(this.gather, this.adjust))
      + 0.185 * sin(Math.PI * this.collect);
  }
}

export class Footwork {
  crest = [new Follow(), new Follow(), new Follow()];
  clavicles = [new Follow(), new Follow()];
  center = new Follow();
  trunk = new Follow();
  waist = new Follow();
  plants = [new Plant(), new Plant()];
  private root = new Vector3();
  private heading = 0;
  private ready = false;
  private running = false;
  private offset = 0;
  private speed = 0;
  private launch = 0;
  private pivotOffset = 0;
  sweep = 0;
  turn = 0;
  swivel = 0;
  moving = false;
  lateral = 0;
  reverse = 0;
  dt = 0;
  prepare(m: Model, dt: number, suspended: boolean, landing: boolean, recover = 0) {
    const parent = m.root.parent;
    this.dt = this.ready ? dt : 0;
    this.ready = true;
    this.turn = 0;
    this.moving = false;
    this.speed = 0;
    if (!parent) {
      this.swivel = this.lateral = this.reverse = 0;
      return;
    }
    let heading = parent.rotation.y;
    // A finishing blow can throw the opponent across the player's
    // centre line. Keep combat facing exact while the skeleton catches
    // up over a single planted step. Interrupts still take priority.
    this.sweep = 0;
    if (recover || this.pivotOffset) {
      const error = Math.atan2(sin(heading - this.heading), cos(heading - this.heading));
      const speed = Math.min(10.3 * dt, Math.abs(error) * (1 - Math.exp(-dt * 24)));
      this.pivotOffset = recover && this.dt && !suspended
        ? (Math.sign(error) * speed - error) * smoothstep(recover, 0, 0.28)
        : 0;
      m.root.rotation.y = this.pivotOffset;
      heading += this.pivotOffset;
      this.sweep = smoothstep(Math.abs(this.pivotOffset), 0.012, 0.41);
    }
    const x = parent.position.x - this.root.x,
      z = parent.position.z - this.root.z;
    const s = sin(heading),
      c = cos(heading);
    const dx = (x * c - z * s) / parent.scale.x;
    const dz = (x * s + z * c) / parent.scale.x;
    const yaw = Math.atan2(sin(heading - this.heading), cos(heading - this.heading));
    this.turn = this.dt ? yaw : 0;
    // The fastest target changes need a hop turn. Unweight the feet,
    // carry the legs behind the waist and let the outside boot land first.
    const angular = this.dt && !this.sweep ? smoothstep(Math.abs(yaw) / this.dt, 6, 19) : 0;
    // End a landing pivot as soon as the target is in front. Keeping
    // the turn lift through the next lunge leaves both feet in the air.
    const rate = angular > this.swivel ? 78 : landing ? 96 : 21;
    this.swivel = this.dt ? angular + (this.swivel - angular) * Math.exp(-rate * dt) : 0;
    const distance = Math.hypot(dx, dz);
    this.speed = this.dt ? distance / this.dt : 0;
    // Use travel in the fighter's frame. On a quick sidestep the hips
    // still face the opponent while the feet move in a different direction.
    const d = this.speed > 4 ? 1 / distance : 0;
    const follow = this.dt ? 1 - Math.exp(-this.dt * (d ? 68 : 13)) : 1;
    this.lateral += (dx * d - this.lateral) * follow;
    this.reverse += (max(0, -dz * d) - this.reverse) * follow;
    this.moving = this.speed > 10 || suspended;
    // A sidestepping target can draw a stationary opponent round in a
    // semicircle. Replant the most twisted ankle first, keeping the other
    // sole still. Faster turns already have their own hop in the pose.
    const [left, right] = this.plants;
    // A recovery step already owns the trailing foot. Requesting a
    // second adjustment here pops that heel up again on slower frames.
    if (!this.dt || recover || this.speed > 1 || suspended || this.swivel > 0.25) {
      left.adjust = right.adjust = 0;
    } else {
      for (const p of this.plants) {
        p.adjust -= this.dt * 12.5;
        if (p.adjust < 0.001) p.adjust = 0;
      }
      const free = left.turn > right.turn ? left : right;
      if (!left.adjust && !right.adjust && free.turn > 0.36 && Math.abs(yaw) > 0.24 * dt)
        free.adjust = 1 - dt * 5;
    }
    if (this.dt && !this.moving) {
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

  // Start on the foot already in front. Keep the same support through
  // acceleration, then let the rear leg overtake it on the next stride.
  phase(step: number, stride: number, sidestep = false) {
    if (!this.dt || stride < 0.04) this.running = false;
    if (!this.running && stride > 0.08) {
      const start = sidestep && Math.abs(this.lateral) > 0.4
        ? this.lateral < 0 ? 0.173 : 0.673
        : this.plants[1].z > this.plants[0].z ? 0.56 : 0.06;
      this.offset = start - step;
      this.running = true;
    }
    return this.running ? step + this.offset : step;
  }

  // Local velocity distinguishes a travelling cut from one made in
  // place. Keep the push-off through deceleration until the lead foot lands.
  flight(phase: number) {
    if (!phase || phase >= 1 || !this.dt) this.launch = 0;
    else this.launch = max(this.launch, smoothstep(this.speed, 7.5, 17));
    return this.launch * Math.pow(max(0, sin(Math.PI * phase)), 0.76);
  }
}
