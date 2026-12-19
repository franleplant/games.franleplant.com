import * as T from "three";
import { limbs } from "./limbs.ts";
import { sculpture } from "./sculpt.ts";
import type { Suit } from "./lacquer.ts";
import type { Parts } from "./models.ts";
import { surface, tau, type P3 } from "./forge.ts";

const { sin, cos, atan2, max, PI } = Math;
const { smoothstep } = T.MathUtils;
type Region = keyof typeof limbs;
const templates = new Map<Region, T.BufferGeometry>();
const lengths = { arm: 0.419, forearm: 0.391, thigh: 0.585, calf: 0.555 };

// Keep the paired limbs on identical topology. Reflections reverse the winding
// so the exterior normal still faces out on a left-handed rig.
export function limbGeometry(part: Region, s: number, flex = false) {
  const source = limbs[part];
  if (!templates.has(part)) templates.set(part, sculpture(source.neutral));
  const g = templates.get(part)!.clone();
  if (flex) {
    const delta = atob(source.contraction);
    const p = g.attributes.position.array;
    if (delta.length !== p.length) throw Error("Invalid Blender contraction " + part);
    for (let i = 0; i < p.length; i++) p[i] += ((delta.charCodeAt(i) << 24) >> 24) / 3072;
    g.computeVertexNormals();
  }
  if (s < 0) {
    g.scale(-1, 1, 1);
    const ix = g.index!.array;
    for (let i = 0; i < ix.length; i += 3) {
      const v = ix[i];
      ix[i] = ix[i + 1];
      ix[i + 1] = v;
    }
  }
  return g;
}

// A tape follows the actual sculpt, including the asymmetry of the two
// muscle heads. Intersect mesh edges with a bias-cut contour, then sample
// the resulting cross section at regular angles to build the folded edges.
function cut(g: T.BufferGeometry, s: number, y: number, tilt: number, count: number) {
  const p = g.attributes.position,
    ix = g.index!.array;
  const band: { a: number; r: number }[] = [];
  for (let i = 0; i < ix.length; i++) {
    const v = ix[i],
      w = ix[i % 3 === 2 ? i - 2 : i + 1];
    const ax = p.getX(v) * s,
      az = p.getZ(v),
      bx = p.getX(w) * s,
      bz = p.getZ(w);
    const dy = p.getY(v) - y - tilt * ax;
    const end = p.getY(w) - y - tilt * bx;
    if (dy > 0 || end <= 0) continue;
    const t = dy / (dy - end),
      x = ax + (bx - ax) * t,
      z = az + (bz - az) * t;
    band.push({ a: atan2(x, z), r: Math.hypot(x, z) });
  }
  band.sort((a, b) => a.a - b.a);
  const last = band[band.length - 1],
    first = band[0];
  band.unshift({ a: last.a - tau, r: last.r });
  band.push({ a: first.a + tau, r: first.r });
  const radii: number[] = [];
  let j = 1;
  for (let i = 0; i <= count; i++) {
    const a = (i / count) * tau - PI;
    while (band[j].a < a) j++;
    const left = band[j - 1],
      right = band[j];
    radii.push(left.r + ((right.r - left.r) * (a - left.a)) / max(1e-6, right.a - left.a));
  }
  return radii;
}

function dress(p: Parts, s: number, c: Suit, part: Region, flex: boolean) {
  const g = limbGeometry(part, s, flex);
  const upper = part === "arm" || part === "thigh",
    arm = part === "arm" || part === "forearm";
  const { position, uv } = g.attributes;
  const length = lengths[part];
  const base = c.fox ? 0x682852 : arm ? 0x404764 : 0x303652;
  const shade = new T.Color(base);
  const warm = new T.Color(c.fox ? 0xb74c64 : 0x827685);
  const dye = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i) * s,
      y = position.getY(i),
      z = position.getZ(i);
    const d = -y / length,
      a = atan2(x, z),
      facing = cos(a);
    const width = upper ? 1 : arm ? 0.912 : 0.94;
    // Gather cloth into chevrons at the flexion crease. The opposing
    // elbow and knee each leave their long outside tendon nearly smooth.
    const compression = 0.5 + 0.5 * facing * (arm ? 1 : -1);
    const gather = upper ? smoothstep(d, 0.475, 0.9) : 1 - smoothstep(d, 0.01, 0.355);
    const ridge = sin(36 * d + sin(a) * 3.6 + 2.17 * cos(a * 2));
    // Load bunches the inner folds and pulls the outer fibers smooth.
    const strain = flex ? 0.016 * (2 * compression - 1) : 0;
    const fold = (0.017 + 0.035 * compression + strain) * gather * ridge;
    const scale = (width + fold) * (c.fox ? 0.955 : 1);
    // The taut sleeve broadens at the seam and limits the biceps peak
    // where the cloth is compressed beneath the shoulder plate.
    const pressure = part === "arm" ? smoothstep(z, 0.127, 0.211) * 0.064 : 0;
    position.setXYZ(i, s * x * (scale + pressure * 0.35), y, z * (scale - pressure));
    uv.setXY(i, x * 2 + 0.5, 1 - smoothstep(d, -0.25, 1.25));
    const light =
      0.78 +
      0.18 * sin(a) +
      0.14 * facing +
      0.16 * ridge * gather -
      0.26 * smoothstep(d, 0.91, 1.05);
    const edge = sin(a * 4 + 3.5 * d) ** 8;
    const silk = 0.17 * edge * (0.5 + 0.5 * sin(d * PI)) + 0.15 * gather * max(0, ridge);
    dye[i * 3] = (shade.r + silk * (warm.r - shade.r)) * light;
    dye[i * 3 + 1] = (shade.g + silk * (warm.g - shade.g)) * light;
    dye[i * 3 + 2] = (shade.b + silk * (warm.b - shade.b)) * light;
  }
  g.computeVertexNormals();
  p.add(g, base, 0, 0, 0);
  g.setAttribute("color", new T.BufferAttribute(dye, 3));
  if (upper) {
    const n = 32;
    const bind = (
      center: number,
      width: number,
      tilt: number,
      color: number,
      depth: number,
      stitch = false,
    ) => {
      const rail = [-1, 0, 1].map((j) => cut(g, s, center + j * 0.5 * width, tilt, n));
      const point = (u: number, i: number, v: number, h: number): P3 => {
        const a = u * tau - PI;
        const k = v < 0.5 ? 0 : 1;
        const r =
          rail[k][i] +
          (rail[k + 1][i] - rail[k][i]) * (2 * v - k) +
          depth +
          0.002 +
          0.004 * sin(PI * v) +
          h;
        const x = r * sin(a);
        return [s * x, center + width * (v - 0.5) + tilt * x, r * cos(a)];
      };
      surface(p, color, n, 3, (u, v, i) => point(u, i, v, 0));
      // A shallow return keeps an open edge from appearing edge-on.
      for (const t of [0, 1])
        surface(p, 0x241825, n, 1, (u, v, i) => point(u, i, t, -v * (depth + 0.003)));
      if (stitch) surface(p, 0xefd495, n, 1, (u, v, i) => point(u, i, 0.16 + 0.115 * v, 0.0025));
    };
    // One spiralled wrap above the elbow and a low, bias-bound knee.
    if (arm) {
      bind(-0.318, 0.041, 0.14, c.silk, 0.004, true);
      bind(-0.354, 0.033, -0.13, c.fox ? 0x331c32 : 0x131b32, 0.009, true);
      bind(-0.382, 0.022, -0.13, 0x432834, 0.007);
    } else {
      bind(-0.416, 0.046, -0.155, c.fox ? 0x702039 : 0x191b2d, 0.007, true);
      bind(-0.455, 0.041, 0.115, c.silk, 0.011);
      bind(-0.481, 0.039, 0.115, 0x392934, 0.013, true);
    }
  }
}

// Cut both sets of wrappings in the matching Blender pose. Author one
// relative position and normal channel per segment so the tape follows
// the contracting muscle while the joint weights remain in bind space.
export function anatomy(p: Parts, s: number, c: Suit, part: Region) {
  const start = p.pieces.length;
  dress(p, s, c, part, false);
  const end = p.pieces.length;
  dress(p, s, c, part, true);
  const targets = p.pieces.splice(end);
  const upper = part === "arm" || part === "thigh";
  for (let i = start; i < end; i++) {
    const g = p.pieces[i],
      target = targets[i - start];
    g.userData.tissue = upper ? "upper" : "lower";
    g.morphTargetsRelative = true;
    for (const name of ["position", "normal"] as const) {
      const source = g.attributes[name].array;
      const morph = target.getAttribute(name) as T.BufferAttribute;
      const delta = morph.array;
      for (let j = 0; j < delta.length; j++) delta[j] -= source[j];
      const empty = new T.BufferAttribute(new Float32Array(source.length), 3);
      g.morphAttributes[name] = upper ? [morph, empty] : [empty, morph];
    }
    target.dispose();
  }
}

// For an isolated muscle, shortening and widening trade volume. The two
// transverse axes bulge differently to keep a clear bicipital groove.
export function tension(scale: T.Vector3, amount: number, aspect: number) {
  const x = 1 + amount * aspect,
    z = 1 + amount * (2 - aspect);
  return scale.set(x, 1 / (x * z), z);
}

// Two force envelopes per limb. Tendon preload follows the current flex
// angle from the Wasm pose palette, with a transient on fast reversals.
export class Antagonists {
  private previous = NaN;
  front = 0;
  rear = 0;
  twist = 0;
  distal = 0;
  update(
    leg: boolean,
    bend: number,
    load: number,
    preload: number,
    rotation: T.Quaternion,
    dt: number,
    reset: boolean,
  ) {
    if (!dt && !reset) return;
    const velocity =
      !reset && Number.isFinite(this.previous)
        ? T.MathUtils.clamp((bend - this.previous) / (dt * 6), -1, 1)
        : 0;
    const chase = reset ? 1 : 1 - Math.exp(-dt * 32);
    this.previous = bend;
    // An extending elbow fires the posterior head. A knee bracing
    // the supported mass loads the quadriceps, even at low velocity.
    const flex = leg
      ? 0.114 * load + 0.061 * (1 - bend) + 0.048 * max(0, -velocity)
      : preload * 0.91 + 0.055 * max(0, velocity);
    const extension = leg
      ? 0.143 * bend + 0.041 * max(0, velocity)
      : (0.109 + 0.092 * load) * (1 - bend) + 0.095 * max(0, -velocity);
    this.front += (flex - this.front) * chase;
    this.rear += (extension - this.rear) * chase;
    // Resolve swing-twist about the forearm axis. At the antipode,
    // where the projection is undefined, fade toward the neutral pose.
    const { y, w } = rotation,
      projection = w * w + y * y;
    const angle =
      ((2 * w * y) / max(1e-6, projection)) *
      smoothstep(projection, 0.004, 0.1) *
      (leg ? 0.146 : 0.528);
    this.twist += (angle - this.twist) * chase;
    // Plantar flexion at toe-off shortens the calf. A gripping hand
    // instead tensions the forearm with its turn and the effort of the blow.
    const toe = 2 * (rotation.x * w - rotation.z * y);
    const signal = leg
      ? 0.57 * load + 0.26 * bend + 0.34 * max(0, toe)
      : 0.47 * bend + 0.38 * load + 0.31 * Math.abs(this.twist);
    this.distal +=
      (smoothstep(signal, leg ? 0.44 : 0.25, leg ? 0.857 : 0.908) - this.distal) * chase;
  }
}
