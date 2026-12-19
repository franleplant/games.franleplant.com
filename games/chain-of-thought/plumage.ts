import * as T from "three";
import type { Parts } from "./models.ts";
import type { Motion } from "./flow.ts";
import type { Suit } from "./lacquer.ts";
import type { Tailor } from "./weave.ts";
import { line, surface, type P3 } from "./forge.ts";

const { sin, cos, PI, abs, min, max, atan2 } = Math;
const { clamp, smoothstep } = T.MathUtils;
const gold = 0xf6c369,
  ink = 0x151928,
  quill = 0xffefc5;

// Three overlapping tracts of feathers fan from a saddle on the unarmed
// shoulder. Keep all the pattern work on the same folded surface so the
// two vanes, bars and shaft continue to agree after skinning.
export function featherCape(p: Parts, suit: Suit, tailor: Tailor, body: T.Group) {
  for (let row = 0; row < 3; row++) {
    const n = [8, 9, 10][row];
    for (let j = 0; j < n; j++) {
      const t = j / (n - 1),
        phase = j * 2.258 + row * 1.853;
      const root = 0.51 + 1.91 * t - 0.19 * row,
        tip = 0.09 + 2.62 * t - 0.23 * row;
      const height = [0.769, 0.469, 0.245][row] * (0.51 + 0.48 * t + 0.121 * sin(phase));
      const reach = [0.536, 0.438, 0.328][row] * (0.639 + 0.52 * t + 0.063 * cos(phase * 3));
      const vane = (u: number, v: number, bias = 0): P3 => {
        const side = u * 2 - 1;
        const span = sin(PI * v) ** 0.65;
        // Offset the barbs at each notch. Keep the spine continuous.
        const slit = abs(sin(17 * v + side + phase)) ** 18 * smoothstep(v, 0.32, 0.78);
        const b = side * span * (0.312 - 0.163 * v) * (0.99 - 0.53 * slit * abs(side) ** 3);
        const a =
          root + (tip - root) * v + b + 0.163 * sin(PI * v) + 0.069 * span * cos(phase) * v;
        const y =
          0.588 +
          row * 0.046 +
          0.107 * sin(0.91 * PI * v) +
          0.037 * span * sin(phase) -
          height * v;
        const r = 0.06 + row * 0.009 + reach * (1 - (1 - v) ** 2) + 0.017 * span + 0.051 * v ** 4;
        const fold = (0.019 * (1 - abs(side)) - 0.012 * side * side + 0.013 * side) * span + bias;
        return [
          0.367 + (r + fold) * cos(a),
          y + fold + 0.034 * b - 0.033 * abs(side) * span,
          -0.039 - (r + fold) * sin(a) - 0.089 * v ** 2,
        ];
      };
      const base =
        row === 0
          ? j % 3 === 1
            ? 0x27324c
            : ink
          : row === 1
            ? suit.shell
            : j % 3 === 1
              ? 0xffefcf
              : suit.shell;
      const segments = row === 0 ? 14 : 8;
      surface(p, base, 4, segments, (u, v) => vane(u, v));
      const { uv, color } = p.pieces.at(-1)!.attributes;
      const shade = new T.Color(base),
        mark = new T.Color(row === 1 ? ink : row === 2 ? gold : suit.silk);
      for (let k = 0; k < uv.count; k++) {
        const f = uv.getX(k),
          v = uv.getY(k),
          x = abs(f - 0.5) * 2;
        const bar = smoothstep(v - 0.069 * x, 0.72 + 0.027 * cos(phase), 0.96);
        const a = (0.265 + 0.86 * v) * (1 - 0.4 * x) + 0.17 * sin(PI * v);
        color.setXYZ(
          k,
          (shade.r + (mark.r - shade.r) * bar) * a,
          (shade.g + (mark.g - shade.g) * bar) * a,
          (shade.b + (mark.b - shade.b) * bar) * a,
        );
      }
      surface(p, row === 2 ? gold : quill, 1, segments, (u, v) =>
        vane(0.5 + (u - 0.5) * (0.079 - 0.068 * v), v, 0.003),
      );
      if (row === 0) {
        surface(p, gold, 6, 1, (u, v) =>
          vane(u, 0.68 + 0.061 * abs(u * 2 - 1) + 0.029 * v, 0.004),
        );
        for (const edge of [-1, 1])
          for (let f = 0; f < 5; f++) {
            const x = 0.32 + 0.066 * f;
            surface(p, f === 4 ? gold : 0x53617d, 2, 1, (u, v) =>
              vane(0.5 + edge * (0.051 + 0.405 * u), x + 0.115 * u + v * 0.008, 0.003),
            );
          }
      }
    }
  }
  // The short coverts are pinned to the shoulder. The free edges lag
  // progressively farther behind, with independent inner and outer tips.
  tailor.attach(
    p,
    body,
    [
      [0.315, 0.63, -0.046],
      [0.397, 0.503, -0.233],
      [0.61, 0.311, -0.351],
      [0.19, 0.277, -0.416],
    ],
    (x, y, z) => {
      const d = Math.hypot(x - 0.315, y - 0.63, z + 0.046);
      const base = 1 - smoothstep(d, 0.118, 0.365);
      const ends = smoothstep(d, 0.365, 0.715);
      const outer = smoothstep(x, 0.134, 0.655);
      return [base, 1 - base - ends, outer * ends, (1 - outer) * ends];
    },
  );
}

export function hairRig(p: Parts, head: T.Group, tailor: Tailor) {
  for (let s = -1; s <= 1; s += 2) {
    for (let i = 0; i < 6; i++) {
      const x = 0.008 + 0.024 * i,
        y = 0.201 - 0.016 * i;
      const z = -0.086 - 0.073 * cos(i * 0.225);
      const curl = sin(3.6 * i + 1.1 * s);
      const end = -0.238 + 0.054 * curl - 0.052 * (1 - i / 5);
      const points = (u: number, v: number): P3 => {
        const edge = (u - 0.5) * (0.091 + 0.021 * sin(v * PI)) * (1 - v ** 2.7);
        return [
          s * (x * (1 - 0.24 * v) + 0.036 * sin(v * PI * 0.85) + 0.045 * v * v * curl + edge),
          y + (end - y) * v + 0.017 * sin(u * PI),
          z -
            0.116 * sin(v * PI * 0.85) -
            0.092 * v * v -
            0.115 * v ** 3 -
            0.021 * sin(u * PI) +
            0.053 * v * v * curl,
        ];
      };
      surface(p, i % 2 ? 0x2b2637 : 0x161526, 4, 8, points);
      surface(p, i % 2 ? 0x57475a : 0x40394d, 1, 10, (u, v) => points(0.39 + 0.056 * u, v));
    }
    // Loose strands break the two broad masses at the collar.
    line(
      p,
      0x312639,
      [
        [0.132, 0.14, 0.028, 0.019],
        [0.171, -0.038, -0.098, 0.013],
        [0.203, -0.13, -0.231, 0.009],
        [0.161, -0.246, -0.316, 0.005],
        [0.203, -0.258, -0.383, 0],
      ],
      s,
      5,
      3,
    );
  }
  tailor.attach(
    p,
    head,
    [
      [0, 0, 0],
      [0, 0.018, -0.164],
      [-0.104, -0.139, -0.248],
      [0.104, -0.139, -0.248],
    ],
    (x, y, z) => {
      const w = smoothstep(-z, 0.134, 0.245);
      const a = w * smoothstep(-y, -0.103, 0.112);
      const b = a * smoothstep(-y, 0.038, 0.273);
      const f = smoothstep(x, -0.069, 0.069);
      return [1 - a, a - b, b * (1 - f), b * f];
    },
  );
}

class Spring {
  x = 0;
  speed = 0;
  update(target: number, dt: number, frequency: number) {
    if (!dt) {
      this.x = target;
      this.speed = 0;
      return this.x;
    }
    // Exact damped oscillator with constant force over one render interval.
    const h = dt * frequency;
    const decay = Math.exp(-0.82 * h),
      c = cos(h),
      s = sin(h);
    const p = this.x - target,
      q = this.speed / frequency + 0.82 * p;
    this.x = target + decay * (p * c + q * s);
    this.speed = decay * frequency * ((q - 0.82 * p) * c - (p + 0.82 * q) * s);
    return this.x;
  }
}

export function bindPlumage(root: T.Group) {
  const pivots = new Map<string, T.Object3D>();
  root.traverse((o) => {
    if (o.userData.binding) pivots.set(o.userData.binding, o);
  });
  const find = (prefix: string, n: number) => pivots.get(prefix + n)!;
  const mantle = find("plume", 1),
    outer = find("plume", 2),
    inner = find("plume", 3);
  const hat = root.getObjectByName("kasa");
  const hair = find("locket", 1),
    left = find("locket", 2),
    right = find("locket", 3);
  const shoulder = root.getObjectByName("arm1_0")!;
  const roots = [find("plume", 0), mantle, outer, inner];
  const rest = roots.map((o) => o.position.clone());
  const body = root.getObjectByName("spine")!;
  const hips = root.getObjectByName("pelvis")!;
  const lift = new Spring(),
    curvature = new Spring(),
    yaw = new Spring(),
    tuft = new Spring();
  let last = NaN,
    heading = 0,
    elevation = 0;
  return (frame: Motion) => {
    const t = frame.time,
      elapsed = t - last;
    const reset = !(elapsed >= 0 && elapsed < 0.22);
    const dt = reset ? 0 : min(0.08, max(0, frame.elapsed ?? elapsed));
    if (!dt && !reset) return;
    const holder = root.parent ?? root;
    const h =
      holder.rotation.y +
      (holder === root ? 0 : root.rotation.y) +
      body.rotation.y +
      hips.rotation.y;
    const dy = holder.position.y + hips.position.y;
    const turn = dt ? clamp(atan2(sin(h - heading), cos(h - heading)) / (dt * 13), -1, 1) : 0;
    const fall = dt ? clamp((elevation - dy) / (dt * 9), -1, 1) : 0;
    last = t;
    heading = h;
    elevation = dy;
    const strength = frame.reduced ? 0.12 : 1;
    const accent = max(
      frame.dodge ?? 0,
      sin(PI * (frame.attack ?? 0)),
      frame.hit ?? 0,
      frame.clash ?? 0,
    );
    const load =
      strength * (0.44 * frame.run + 0.57 * accent + 0.31 * max(0, fall) + 0.12 * abs(turn));
    const drive = lift.update(load + 0.036 * sin(3 * t), dt, 13);
    const tip = curvature.update(drive + 0.19 * strength * turn + 0.051 * sin(t * 3.8), dt, 10);
    const sway = yaw.update(strength * turn + 0.053 * sin(3.9 * t), dt, 15);
    const trail = tuft.update(sway - 0.23 * drive, dt, 11);
    // Carry the saddle with the clavicle while allowing the outer
    // rows to settle independently through the two spring envelopes.
    for (let i = 0; i < roots.length; i++) {
      const origin = rest[i],
        w = 0.83 - 0.135 * i;
      roots[i].position.set(
        origin.x + (shoulder.position.x - 0.341) * w,
        origin.y + (shoulder.position.y - 0.539) * w,
        origin.z + shoulder.position.z * w,
      );
    }
    mantle.rotation.set(-0.26 * drive, -0.16 * sway, 0.14 * drive);
    outer.rotation.set(-0.36 * tip, -0.29 * sway - 0.12 * drive, 0.28 * drive + 0.13 * tip);
    inner.rotation.set(-0.58 * tip, -0.32 * sway + 0.14 * drive, -0.24 * drive);
    if (hat) {
      hat.rotation.set(
        0.075 * (drive - tip) - 0.032 * drive,
        -0.038 * sway,
        0.049 * (sway - trail),
      );
      hair.rotation.set(-0.36 * drive, -0.34 * sway, 0.12 * sway);
      left.rotation.set(-0.59 * tip, -0.49 * trail + 0.13 * tip, 0.16 * trail);
      right.rotation.set(-0.48 * tip, -0.48 * trail - 0.14 * tip, 0.18 * trail);
    }
  };
}
