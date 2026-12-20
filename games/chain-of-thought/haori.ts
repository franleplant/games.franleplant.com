import * as T from "three";
import type { Parts } from "./models.ts";
import type { Suit } from "./lacquer.ts";
import { surface, type P3 } from "./forge.ts";

const { sin, cos, PI, min, max } = Math;
const { clamp } = T.MathUtils;
const columns = 6,
  rows = 5,
  count = columns * rows;
const interval = 1 / 120;
type Links = [number, number, number, number];

// Cut two flared gores on a bias. The outer edge clears the leading leg.
// Pleats start under the obi and widen toward the lining at the hem.
function cut(side: number, u: number, v: number, pad = 0, folded = true, fox = false): P3 {
  const angle = u * 1.945 + 0.014 + 0.105 * v;
  const root = 1 - T.MathUtils.smoothstep(v, 0, 0.22);
  const pleat = folded
    ? (1 - 0.84 * root) *
      ((0.016 + 0.013 * v) * sin(21 * u + 1.15 * v + 0.44 * side) +
        0.009 * cos(37 * u - 1.72 * v) +
        0.007 * cos(12.9 * v - 6.1 * u))
    : 0;
  const r = 0.292 - 0.048 * root + (0.173 + 0.105 * sin(u * PI)) * v + pleat + pad;
  // The bias rises toward the outer seam so the nearer tail can
  // sweep over a retreating calf without swallowing the planted heel.
  const reach =
    (fox ? 0.101 * sin(PI * u) - 0.009 : 0) +
    0.731 -
    0.327 * u -
    0.055 * sin(u * PI * 1.46) +
    (folded ? 0.022 * cos(21 * u + 0.44 * side) : 0);
  return [
    side * (sin(angle) * r + 0.042 * v * v),
    0.066 - v * reach,
    -cos(angle) * (0.23 - 0.05 * root + pleat + (fox ? 0.192 : 0.231) * v + pad) -
      (fox ? 0.131 : 0.187) * v * v,
  ];
}

// Record the cut coordinates of every embroidered and hemmed vertex. They
// must sample the exact same moving patch as the brocade beneath them.
export function tailorCoat(p: Parts, suit: Suit, side: number, pivot: (pos: P3) => number) {
  const guides = Array.from({ length: count }, (_, i) =>
    pivot(
      cut(
        side,
        (i % columns) / (columns - 1),
        Math.floor(i / columns) / (rows - 1),
        0,
        false,
        suit.fox,
      ),
    ),
  );
  const cloth: number[] = [];
  function stitch(u: number, v: number, pad = 0) {
    cloth.push(u, v);
    return cut(side, u, v, pad, true, suit.fox);
  }
  const thread = suit.hero ? 0xcd9956 : 0xdca573;
  const dye = suit.hero ? 0x252438 : 0x5b213e;
  surface(p, dye, 40, 18, (u, v) => stitch(u, v), true);
  // The lower fold is lined inside and out. Raise both piping edges, so a
  // turn exposes the dark reverse bordered by the same bright stitch.
  surface(p, suit.hero ? 0x490f1e : 0x26122a, 40, 3, (u, v) =>
    stitch(u, 0.82 + v * 0.18, -0.012),
  );
  surface(p, thread, 40, 1, (u, v) => stitch(u, 1, -v * 0.012));
  surface(p, suit.fox ? 0x791f44 : 0x8b1a20, 40, 4, (u, v) =>
    stitch(u, 0.836 + 0.164 * v, 0.003),
  );
  for (const t of [0.838, 0.875, 0.98])
    surface(p, t === 0.875 ? 0x975530 : thread, 40, 1, (u, v) => stitch(u, t + v * 0.014, 0.006));
  for (const edge of [0, 0.983])
    surface(p, thread, 1, 18, (u, v) => stitch(edge + u * 0.017, v, 0.004));
  // The primary feathers ascend in a spiral and separate around the back
  // slit on the Ronin. A serrated lighter inner plume crosses each pennant.
  for (let i = 0; i < 6; i++) {
    const start = 0.054 + i * 0.121;
    const point = (t: number, w: number, h: number) => {
      const span = sin(PI * t) ** 0.65;
      return stitch(
        start + 0.214 * t * t + 0.028 * t + (0.056 - 0.022 * t) * w * span,
        0.788 - t * (0.292 + 0.065 * sin(i)) - 0.05 * i + 0.064 * sin(t * PI) + 0.016 * w * span,
        h,
      );
    };
    surface(p, i % 2 ? 0xa47748 : thread, 3, 10, (u, v) => point(v, 2 * u - 1, 0.008));
    surface(p, suit.hero ? 0xf2dbad : 0xede8d0, 1, 9, (u, v) => point(v, 0.16 + 0.58 * u, 0.01));
    surface(p, dye, 1, 9, (u, v) => point(v, 0.24 * u - 0.13, 0.012));
  }
  for (let j = 0; j < 10; j++) {
    surface(p, thread, 2, 2, (u, v) =>
      stitch(0.061 + 0.098 * j + 0.018 * (u + v - 1), 0.934 + 0.024 * (u - v), 0.008),
    );
  }
  let vertex = 0;
  function weights(_x: number, _y: number, _z: number, ids: Links): Links {
    const u = cloth[vertex++] * (columns - 1),
      v = cloth[vertex++] * (rows - 1);
    const i = min(columns - 2, Math.floor(u)),
      j = min(rows - 2, Math.floor(v));
    const k = i + j * columns;
    ids[0] = guides[k];
    ids[1] = guides[k + 1];
    ids[2] = guides[k + columns];
    ids[3] = guides[k + columns + 1];
    const x = u - i,
      y = v - j;
    return [(1 - x) * (1 - y), x * (1 - y), (1 - x) * y, x * y];
  }
  return { guides, weights };
}

const d = new T.Vector3(),
  xAxis = new T.Vector3(),
  yAxis = new T.Vector3(),
  zAxis = new T.Vector3();
const axes = new T.Matrix4(),
  rotation = new T.Quaternion();
function basis(p: T.Vector3[], k: number, out: T.Quaternion) {
  const l = k % columns;
  xAxis.subVectors(p[l === columns - 1 ? k : k + 1], p[l === 0 ? k : k - 1]).normalize();
  yAxis.subVectors(
    p[k + columns < count ? k + columns : k],
    p[k - columns >= 0 ? k - columns : k],
  );
  zAxis.crossVectors(xAxis, yAxis).normalize();
  yAxis.crossVectors(zAxis, xAxis);
  return out.setFromRotationMatrix(axes.makeBasis(xAxis, yAxis, zAxis)).normalize();
}

// A moving, tapered capsule on the thigh and shin. Keep the shaft and
// closest-point query in pelvis space, independent of mirrored actor scale.
export class LoomLeg {
  hip: T.Vector3;
  thigh = new T.Vector3();
  calf = new T.Vector3();
  knee = new T.Vector3();
  private bendNormal = new T.Vector3();
  private rise = 0;
  private thighScale = 0;
  private calfScale = 0;
  private shin: T.Object3D;
  private femur: T.Object3D;
  private ankle: T.Object3D;
  constructor(hip: T.Object3D, knee: T.Object3D, foot: T.Object3D) {
    this.hip = hip.position;
    this.femur = hip;
    this.shin = knee;
    this.ankle = foot;
  }
  update() {
    this.thigh.copy(this.shin.position).applyQuaternion(this.femur.quaternion);
    this.knee.addVectors(this.hip, this.thigh);
    this.calf
      .copy(this.ankle.position)
      .applyQuaternion(this.shin.quaternion)
      .applyQuaternion(this.femur.quaternion);
    this.thighScale = 1 / max(0.00001, this.thigh.lengthSq());
    this.calfScale = 1 / max(0.00001, this.calf.lengthSq());
    // Cloth caught on a fast extension can end up on opposite sides
    // of the shin in a single tick. Span the back of the bent leg with
    // a one-sided guard from the hip to the ankle to prevent tunneling.
    const n = this.bendNormal;
    n.addVectors(this.thigh, this.calf);
    this.rise = T.MathUtils.smoothstep(-n.z, 0.16, 0.51);
    if (this.rise) {
      const r = Math.sqrt(n.x * n.x + n.z * n.z);
      n.set((-n.y * n.x) / r, r, (-n.y * n.z) / r).normalize();
    }
  }
  repel(p: T.Vector3) {
    if (this.rise) {
      const n = this.bendNormal;
      d.subVectors(p, this.hip);
      const q = d.dot(n);
      if (q < 0.225) {
        const lateral = Math.abs(n.x * d.z - n.z * d.x);
        const contact = 1 - T.MathUtils.smoothstep(lateral, 0.107, 0.355);
        p.addScaledVector(n, (0.225 - q) * contact * this.rise);
      }
    }
    const f = clamp(d.subVectors(p, this.hip).dot(this.thigh) * this.thighScale, 0, 1);
    d.addScaledVector(this.thigh, -f);
    const r = 0.22 - 0.044 * f;
    let l = d.lengthSq();
    if (l < r * r) p.addScaledVector(d, r / Math.sqrt(max(l, 1e-9)) - 1);
    const g = clamp(d.subVectors(p, this.knee).dot(this.calf) * this.calfScale, 0, 1);
    d.addScaledVector(this.calf, -g);
    l = d.lengthSq();
    const boot = 0.188 - 0.054 * g;
    if (l < boot * boot) p.addScaledVector(d, boot / Math.sqrt(max(l, 1e-9)) - 1);
  }
}

type Seam = { a: T.Vector3; b: T.Vector3; length: number; wa: number; wb: number };
const positions = (p: T.Vector3[]) => p.map((v) => v.clone());
const localMove = new T.Vector3(),
  pull = new T.Vector3(),
  up = new T.Vector3();
const heading = new T.Vector3();

// Each half has a pinned warp and a lattice of structural, diagonal shear
// and two-step bend springs. Only the guides are integrated; the dense
// sculpt and its trim continue to ride the existing GPU skin palette.
export class Train {
  private drivers: T.Bone[];
  private rest: T.Vector3[];
  private points: T.Vector3[];
  private old: T.Vector3[];
  private inverse: T.Quaternion[];
  private side: number;
  private seams: Seam[] = [];
  private lastOrigin = new T.Vector3();
  private lag = 0;
  private facing = 0;
  private hips: T.Object3D;
  private bend = 0;
  private rotate = 0;
  private leg: LoomLeg;
  private other: LoomLeg;
  private splitTail: boolean;
  constructor(bones: T.Bone[], side: number, leg: LoomLeg, other: LoomLeg, splitTail = false) {
    this.side = side;
    this.drivers = bones;
    this.hips = bones[0].parent!;
    this.rest = bones.map((b) => b.position.clone());
    this.points = positions(this.rest);
    this.old = positions(this.rest);
    this.leg = leg;
    this.other = other;
    this.splitTail = splitTail;
    this.inverse = this.rest.map((_, i) => basis(this.rest, i, new T.Quaternion()).invert());
    const link = (i: number, j: number, weight: number) => {
      const a = this.points[i],
        b = this.points[j],
        share = i < columns ? 0 : weight * 0.5;
      this.seams.push({ a, b, length: a.distanceTo(b), wa: share, wb: weight - share });
    };
    for (let i = columns; i < count; i++) {
      link(i - columns, i, 1);
      if (i >= 2 * columns) link(i - 2 * columns, i, 0.29);
      if (i % columns) {
        link(i - 1, i, 0.81);
        link(i - columns - 1, i, 0.44);
        link(i - columns, i - 1, 0.44);
      }
      if (i % columns >= 2) link(i - 2, i, 0.28);
    }
  }
  update(dt: number, time: number, reset: boolean, reduced: boolean, bend: number, turn: number) {
    if (!reset && !dt) return;
    this.hips.updateWorldMatrix(true, false);
    const m = this.hips.matrixWorld.elements;
    const scale = Math.hypot(m[1], m[5], m[9]) || 1;
    up.set(m[1], m[5], m[9]).multiplyScalar(1 / scale);
    const floor = (0.091 - m[13]) / scale;
    heading.set(m[12], m[13], m[14]);
    const face = Math.atan2(m[8], m[10]);
    const yaw = face - this.facing;
    const ease = reduced ? 0.09 : 1;
    if (reset || this.lastOrigin.distanceToSquared(heading) > 5) {
      this.lag = 0;
      this.bend = bend;
      this.rotate = turn;
      for (let i = columns; i < count; i++) {
        this.points[i].copy(this.rest[i]);
        this.old[i].copy(this.rest[i]);
      }
      localMove.set(0, 0, 0);
      reset = true;
    } else {
      // Wind in the cloth's frame, bounded through instant dash displacements.
      d.subVectors(heading, this.lastOrigin);
      localMove
        .set(
          m[0] * d.x + m[1] * d.y + m[2] * d.z,
          m[4] * d.x + m[5] * d.y + m[6] * d.z,
          m[8] * d.x + m[9] * d.y + m[10] * d.z,
        )
        .multiplyScalar(-ease / (max(0.001, dt) * scale * scale))
        .clampLength(0, 13);
    }
    const spin = reset ? 0 : clamp(Math.atan2(sin(yaw), cos(yaw)) / dt, -12, 12) * ease;
    this.facing = face;
    this.lastOrigin.copy(heading);
    this.leg.update();
    this.other.update();
    const extension = T.MathUtils.smoothstep(-this.leg.thigh.z - this.leg.calf.z, 0.12, 0.55);
    // Each rear panel folds over the boot when the leg sweeps beneath
    // it. The raised ankle catches the hem before it can cover the heel.
    const ankle = up.dot(this.leg.knee) + up.dot(this.leg.calf);
    const farAnkle = up.dot(this.other.knee) + up.dot(this.other.calf);
    const compression = T.MathUtils.smoothstep(max(ankle, farAnkle), -1.04, -0.54);
    // The two lighter Fox panels clear each calf independently. Let the
    // central pleats hang even when the other foot leaves the ground.
    const instep = this.splitTail
      ? min(-0.369, ankle + 0.249)
      : min(-0.179, max(ankle, farAnkle - 0.061) + 0.232 + 0.201 * compression);
    const loft = this.splitTail
      ? 0.063 + 0.147 * extension
      : 0.05 + 0.091 * extension + 0.48 * compression;
    this.lag += dt;
    const steps = reset ? 1 : Math.floor((this.lag + 1e-10) / interval);
    if (!reset) this.lag -= steps * interval;
    const side = this.side;
    // The Rust reach solver gives a rest bend about the waistband. The
    // free corners are driven by transverse pressure and retain their
    // own momentum at a sudden cut, snap turn or braking step.
    for (let n = 0; n < steps; n++) {
      const a = this.bend + ((bend - this.bend) * (n + 1)) / steps;
      const b = this.rotate + ((turn - this.rotate) * (n + 1)) / steps;
      for (let i = columns; i < count; i++) {
        const v = Math.floor(i / columns) / (rows - 1),
          u = (i % columns) / (columns - 1);
        const t = time - (steps - 1 - n) * interval;
        const wind = sin(6.8 * t - 3.42 * v + 2.7 * u + side * 1.6) * ease;
        const lift = this.splitTail
          ? a * (0.24 - 0.096 * u) + (0.188 * u - 0.094) * v
          : a * (0.66 - 0.42 * u);
        const swing = min(this.splitTail ? 0.374 : 0.84, lift + 0.06 * v * wind + loft * v);
        const p = this.points[i],
          prev = this.old[i],
          rest = this.rest[i];
        const y = rest.y - 0.066,
          z = rest.z + 0.22;
        const dy = cos(swing) * y - sin(swing) * z,
          dz = cos(swing) * z + sin(swing) * y;
        // Bend toward the rear and lift when the knee drives back.
        pull.set(rest.x + 0.34 * v * b + 0.049 * side * v * v * wind, 0.066 + dy, dz - 0.22);
        if (reset) {
          p.copy(pull);
          prev.copy(p);
          continue;
        }
        const stiffness = 390 - 232 * v;
        pull.sub(p).multiplyScalar(stiffness);
        pull.addScaledVector(localMove, v * 3.3).addScaledVector(up, -9.8);
        pull.x -= spin * rest.z * 4.5 * v;
        pull.z += spin * rest.x * 4.5 * v - 11 * v;
        pull.y += v * (wind * 11 + 4.7 * localMove.length());
        d.subVectors(p, prev).multiplyScalar(0.918).clampLength(0, 0.055);
        prev.copy(p);
        p.add(d).addScaledVector(pull, interval * interval);
      }
      for (let iter = 0; iter < 3; iter++) {
        for (let k = 0; k < this.seams.length; k++) {
          const { a, b, length, wa, wb } = this.seams[k];
          d.subVectors(b, a);
          const len = Math.sqrt(max(1e-10, d.lengthSq()));
          d.multiplyScalar(1 - length / len);
          a.addScaledVector(d, wa);
          b.addScaledVector(d, -wb);
        }
        for (let i = columns; i < count; i++) {
          const p = this.points[i];
          // Prevent the two gores inverting as they are dragged over a calf.
          p.x = side * max(0.018, side * p.x);
          p.z = min(p.z, this.rest[i].z + 0.18);
          this.leg.repel(p);
          if (i % columns < 3) this.other.repel(p);
          // Let the hem rise behind a lunging thigh, but keep the first
          // free row below the belt. In a landing the floor takes priority.
          if (i < 2 * columns) p.y = min(p.y, this.rest[i - columns].y - 0.062);
          const y = up.dot(p);
          const clearance =
            i >= count - columns ? max(floor, instep - 0.045 * cos((i % columns) * 1.14)) : floor;
          if (y < clearance) p.addScaledVector(up, clearance - y);
        }
      }
      if (reset) for (let i = columns; i < count; i++) this.old[i].copy(this.points[i]);
    }
    this.bend = bend;
    this.rotate = turn;
    for (let i = columns; i < count; i++) {
      const driver = this.drivers[i];
      driver.position.copy(this.points[i]);
      // Rotate the dense pleats with their local tangent frame, so the
      // normal field rolls with a fold instead of staying in its bind pose.
      basis(this.points, i, rotation).multiply(this.inverse[i]);
      driver.quaternion.identity().slerp(rotation, 0.76);
    }
  }
}
