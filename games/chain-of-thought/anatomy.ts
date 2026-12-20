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

// Sculpting is continuous shoulder to wrist and hip to ankle. The export
// closes each side of the half-angle ring so the two contraction keys can
// be inspected separately. Remove those caps and identify the shared loop.
function openHinge(g: T.BufferGeometry, axis: number) {
  const pos = g.attributes.position;
  const source = g.index!.array;
  const hinge = new Set<number>();
  for (let i = 0; i < pos.count; i++) {
    if (Math.abs(pos.getY(i) - axis) > 1 / 32768) continue;
    pos.setY(i, axis);
    hinge.add(i);
  }
  const angle = (i: number) => atan2(pos.getX(i), pos.getZ(i));
  g.userData.hinge = Array.from(hinge).sort((a, b) => angle(a) - angle(b));
  const shell = [];
  for (let i = 0; i < source.length; i += 3) {
    const a = source[i],
      b = source[i + 1],
      c = source[i + 2];
    if (!hinge.has(a) || !hinge.has(b) || !hinge.has(c)) shell.push(a, b, c);
  }
  g.setIndex(shell);
}

// Both surfaces are now in bind space. Reuse a single loop, including
// its skin weights, through every bend and rebuild the normal fan across it.
export function weldHinge(g: T.BufferGeometry, parts: T.BufferGeometry[]) {
  const upper = parts[0],
    lower = parts.at(-1)!;
  const offset = g.attributes.position.count - lower.attributes.position.count;
  const a = upper.userData.hinge as number[];
  const b = lower.userData.hinge as number[];
  if (!a?.length || a.length !== b?.length) throw Error("Mismatched garment hinge");
  const position = g.attributes.position;
  const map = new Map<number, number>();
  const p = new T.Vector3(),
    q = new T.Vector3();
  for (let i = 0; i < a.length; i++) {
    const j = offset + b[i];
    if (
      p.fromBufferAttribute(position, a[i]).distanceTo(q.fromBufferAttribute(position, j)) >
      0.0001
    )
      throw Error("Disconnected garment hinge");
    map.set(j, a[i]);
  }
  const indices = g.index!.array;
  for (let i = upper.index!.count; i < indices.length; i++)
    indices[i] = map.get(indices[i]) ?? indices[i];
  g.computeVertexNormals();
  const rest = g.attributes.normal.array;
  const target = new T.BufferGeometry().setIndex(g.index);
  const moved = position.clone() as T.BufferAttribute;
  target.setAttribute("position", moved);
  g.morphAttributes.position!.forEach((offset, k) => {
    for (let i = 0; i < moved.array.length; i++)
      moved.array[i] = position.array[i] + offset.array[i];
    target.computeVertexNormals();
    const delta = g.morphAttributes.normal![k].array;
    for (let i = 0; i < delta.length; i++) delta[i] = target.attributes.normal.array[i] - rest[i];
  });
  target.dispose();
}

function dress(p: Parts, s: number, c: Suit, part: Region, flex: boolean) {
  const g = limbGeometry(part, s, flex);
  const upper = part === "arm" || part === "thigh";
  const arm = part === "arm" || part === "forearm";
  const { position, uv } = g.attributes;
  const pivot = lengths[arm ? "arm" : "thigh"];
  const length = pivot + lengths[arm ? "forearm" : "calf"];
  const base = new T.Color(c.fox ? 0x70274e : arm ? 0x354773 : 0x243356);
  const light = new T.Color(c.fox ? 0xc46977 : 0x7b8da9);
  const tint = new T.Color();
  const dye = new Float32Array(position.count * 3);
  openHinge(g, upper ? -pivot : 0);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i) * s;
    const y = position.getY(i),
      z = position.getZ(i);
    const d = (upper ? 0 : pivot) - y;
    const a = atan2(x, z);
    // Fox has a narrower, higher tuck. The ronin wears the fuller sleeve.
    const shoulder = 1 - smoothstep(d, 0.087, 0.24);
    const gather = smoothstep(d, 0.12, 0.32) * (1 - smoothstep(d, 0.4, 0.55));
    const width = c.fox
      ? 0.945 - 0.121 * gather + 0.026 * shoulder
      : 1 - (arm ? 0.032 : 0.096) * gather;
    const inset = arm ? 0.13 : 0.096;
    const pull =
      smoothstep(d, pivot + (arm ? 0.089 : 0.015), pivot + (arm ? 0.143 : 0.091)) * inset;
    // The outside of the thigh rolls under the leather tab sewn to
    // the waist. Retain the breadth of the seat behind it.
    const tuck = arm ? 0 : 0.22 * (1 - smoothstep(d, 0, 0.129)) * smoothstep(z, -0.11, 0.04);
    const scale = (width - tuck) * (1 - pull);
    position.setXYZ(i, s * x * scale, y, z * scale);
    uv.setXY(i, 0.5 + 1.86 * x + 0.31 * z, 1 - (d + 0.14) / (length + 0.23));

    // Shade the ridges and troughs of the modeled pleats. Pigment on the
    // same cloth follows them across the bend, with no separate floating bands.
    const facing = cos(a);
    const edge = sin(a * 4 - 1.37 * d) ** 8;
    const height = (Math.hypot(x, z) - (arm ? 0.11 : 0.156)) * 5;
    const silk = Math.max(0, 0.047 + 0.052 * edge + 0.69 * height * gather);
    tint.copy(base).lerp(light, silk);
    const shade = 0.86 + 0.12 * sin(a) + 0.11 * facing - 0.28 * shoulder;
    if (arm) {
      // Follow the diagonal pressure folds above the elbow. The high
      // ridges catch light while the inside of the bend falls into shade.
      const crook = 1 - smoothstep(Math.abs(d - pivot), 0.015, 0.124);
      const lateral = smoothstep(sin(a), 0.26, 0.96);
      const fold =
        d - pivot + 0.031 * (sin(a + 0.26) - cos(a - 0.235)) + 0.014 * sin(2 * a + 0.19);
      const tooth = (at: number) => 1 - smoothstep(Math.abs(fold - at), 0, 0.021);
      const crease = tooth(-0.055) + 0.67 * tooth(-0.015);
      tint.lerp(light, 0.19 * lateral * (tooth(-0.076) + tooth(-0.037)));
      tint.multiplyScalar(
        1 - 0.46 * crease * lateral - 0.38 * crook * smoothstep(facing, 0.17, 0.81),
      );
    }
    tint.multiplyScalar(shade).toArray(dye, i * 3);
  }
  g.computeVertexNormals();
  p.add(g, 0, 0, 0, 0);
  g.setAttribute("color", new T.BufferAttribute(dye, 3));
  if (part === "thigh") {
    // Tool the leather over the contracted thigh itself. Each meridian
    // samples the same moving pleat and returns under it at the hem.
    const facets = 56;
    const rail = Array.from({ length: 16 }, (_, i) => cut(g, s, -i * 0.028, 0, facets));
    const plate = (u: number, v: number, offset = 0): P3 => {
      const a = -0.725 + 2.69 * u - 0.151 * v;
      const crest = sin(PI * u);
      const d = 0.034 + v * (0.167 + 0.13 * crest + 0.048 * u) - 0.013 * cos(a * 2);
      const arc = (a / tau + 0.5) * facets;
      const i = Math.floor(arc),
        j = Math.floor(d / 0.028);
      const along = (k: number) => T.MathUtils.lerp(rail[k][i], rail[k][i + 1], arc - i);
      const pad = 0.013 + 0.008 * crest + 0.013 * sin(PI * v) + 0.013 * sin(PI * u) ** 8;
      const turn = smoothstep(d, 0.021, 0.128);
      const face = T.MathUtils.lerp(along(j), along(j + 1), d / 0.028 - j);
      const r = face + T.MathUtils.lerp(-0.026, pad, turn) + offset;
      return [s * sin(a) * r, -d, cos(a) * r];
    };
    const leather = c.fox ? 0x6a2036 : 0x263454;
    surface(p, leather, 24, 14, (u, v) => plate(u, v));
    // The rolled rim, cut on a bias, is lightest at the front. Its
    // highlight runs over the crest and around both lips of the leather.
    surface(p, 0x241527, 24, 4, (u, v) =>
      plate(
        u,
        0.702 + 0.239 * v + 0.045 * cos(2 * PI * u) * (1 - v),
        0.004 + 0.008 * sin(PI * v),
      ),
    );
    surface(p, 0xe5ac58, 24, 2, (u, v) =>
      plate(u, 0.899 + (0.035 + 0.026 * sin(PI * u)) * v, 0.011 + 0.002 * sin(v * PI)),
    );
    surface(p, 0x251b26, 24, 2, (u, v) => plate(u, 1, -0.052 * v));
    for (const side of [0, 1]) surface(p, leather, 1, 14, (u, v) => plate(side, v, -0.042 * u));
  }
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
    // Bias-bound seam where the sleeve is gathered above the hinge.
    bind(arm ? -0.268 : -0.476, arm ? 0.026 : 0.038, arm ? -0.072 : -0.067, c.silk, 0.008, true);
  }
}

// Independent relative contraction keys, sharing a fixed bend loop.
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
