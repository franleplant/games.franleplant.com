import * as T from "three";
import type { Parts } from "./models.ts";
import { joinSeam, surface, type P3 } from "./forge.ts";
import { sculpture } from "./sculpt.ts";
import { fox, ronin, foxKey, roninKey } from "./masks-sculpt.ts";

const { sin, cos, PI, max, min, abs } = Math;
const { smoothstep } = T.MathUtils;
const ink = 0x100d1b;

// Keep the gold leaf and painted markings fitted to the actual exported
// ridges. Bin triangles in mask space once; no projection while animating.
function projection(g: T.BufferGeometry, key: string) {
  const raw = atob(key);
  const delta = Int8Array.from(raw, (b) => b.charCodeAt(0));
  if (delta.length !== g.attributes.position.count * 3) throw new Error("Mismatched expression");
  const n = 24,
    bins = Array.from({ length: n * n }, () => [] as number[]);
  const cell = (v: number) => min(n - 1, max(0, Math.floor((v + 0.25) * 2 * n)));
  const xyz = g.attributes.position.array,
    ids = g.index!.array;
  for (let i = 0; i < ids.length; i += 3) {
    const a = ids[i] * 3,
      b = ids[i + 1] * 3,
      c = ids[i + 2] * 3;
    const left = cell(min(xyz[a], xyz[b], xyz[c])),
      right = cell(max(xyz[a], xyz[b], xyz[c]));
    const low = cell(min(xyz[a + 1], xyz[b + 1], xyz[c + 1])),
      high = cell(max(xyz[a + 1], xyz[b + 1], xyz[c + 1]));
    for (let y = low; y <= high; y++) for (let x = left; x <= right; x++) bins[x + n * y].push(i);
  }
  let ia = -1,
    ib = 0,
    ic = 0,
    ub = 0,
    uc = 0;
  function depthAt(x: number, y: number) {
    ia = -1;
    let depth = -1;
    for (const i of bins[cell(x) + n * cell(y)]) {
      const a = ids[i] * 3,
        b = ids[i + 1] * 3,
        c = ids[i + 2] * 3;
      const dx = x - xyz[a],
        dy = y - xyz[a + 1];
      const u = xyz[b] - xyz[a],
        v = xyz[b + 1] - xyz[a + 1],
        r = xyz[c] - xyz[a],
        s = xyz[c + 1] - xyz[a + 1];
      const det = u * s - v * r;
      if (abs(det) < 1e-10) continue;
      const t = (dx * s - dy * r) / det,
        w = (u * dy - v * dx) / det;
      if (t >= -1e-5 && w >= -1e-5 && t + w <= 1.00001) {
        const z = xyz[a + 2] * (1 - t - w) + xyz[b + 2] * t + xyz[c + 2] * w;
        if (z > depth) {
          depth = z;
          ia = a;
          ib = b;
          ic = c;
          ub = t;
          uc = w;
        }
      }
    }
    return depth;
  }
  function sample(x: number, y: number, pad = 0): P3 {
    const z = depthAt(x, y);
    return [x, y, (z === -1 ? socket(abs(x)) : z) + pad];
  }
  // Attach each inlay to its underlying triangle using the same three
  // weights in both Blender poses. Small bearings behind the mask stay put.
  function conform(part: T.BufferGeometry) {
    const target = part.attributes.position.clone();
    const out = target.array;
    if (part === g) {
      for (let i = 0; i < out.length; i++) out[i] += delta[i] / 4096;
    } else {
      for (let i = 0; i < out.length; i += 3) {
        if (out[i + 2] < 0.06) continue;
        const depth = depthAt(out[i], out[i + 1]);
        if (ia < 0) continue;
        const weight = 1 - smoothstep(Math.abs(depth - out[i + 2]), 0.033, 0.067);
        for (let j = 0; j < 3; j++)
          out[i + j] +=
            (weight * (delta[ia + j] * (1 - ub - uc) + delta[ib + j] * ub + delta[ic + j] * uc)) /
            4096;
      }
    }
    return target;
  }
  return { sample, conform };
}

// The shape keys shift the cheekbone highlights. Rebuild the normals of
// those poses once before batching and let the vertex shader interpolate.
export function expressionNormals(piece: T.BufferGeometry, index: number) {
  const points = piece.morphAttributes.position![index];
  const trial = new T.BufferGeometry();
  trial.setAttribute("position", points);
  trial.setIndex(piece.index);
  trial.computeVertexNormals();
  // Shape keys need the same seam treatment as the neutral surface,
  // particularly where the highlight crosses the Fox's nose.
  if (piece.userData.wrapSegments) joinSeam(trial, piece.userData.wrapSegments);
  piece.morphAttributes.normal = piece.morphAttributes.position!.map((_, i) =>
    index === i ? trial.attributes.normal : piece.attributes.normal,
  );
}

export function porcelain(p: Parts, canine: boolean, hue: number) {
  const g = sculpture(canine ? fox : ronin);
  p.add(g, hue, 0, 0, 0);
  const { position, normal, color } = g.attributes;
  const enamel = new T.Color(hue),
    black = new T.Color(ink),
    shade = new T.Color();
  for (let i = 0; i < position.count; i++) {
    const x = abs(position.getX(i)),
      y = position.getY(i),
      z = position.getZ(i);
    const brow = y - (canine ? 0.49 : 0.41) * x;
    // Ink pools in the sockets, smile and rolled interior lips.
    const dark = canine
      ? 0
      : max(
          1 - smoothstep(y - 0.34 * x, -0.071, -0.027),
          smoothstep(z - 0.31 * y, 0.237, 0.258) * (1 - smoothstep(x, 0.051, 0.076)),
        );
    const orbit =
      smoothstep(x, 0.006, 0.027) *
      (1 - smoothstep(x, 0.17, 0.195)) *
      (1 - smoothstep(abs(brow + 0.001), 0.022, 0.05));
    const roll = 1 - smoothstep(normal.getZ(i), -0.61, 0.09);
    shade.copy(enamel).lerp(black, max(roll, dark, orbit));
    color.setXYZ(i, shade.r, shade.g, shade.b);
  }
  const { sample, conform } = projection(g, canine ? foxKey : roninKey);
  // Inlay from a quadratic centerline and a taper at each end. Keep a
  // little height on the bead so it catches light across the cheekbone.
  function paint(
    s: number,
    c: number,
    curve: [number, number, number, number, number, number],
    width: number,
    relief = 0.0025,
    lift = 0.0026,
  ) {
    const [x0, y0, x1, y1, x2, y2] = curve;
    surface(p, c, width > 0.008 ? 22 : 16, width > 0.008 ? 4 : 2, (u, v) => {
      const t = s > 0 ? u : 1 - u,
        h = 1 - t;
      const tx = h * (x1 - x0) + t * (x2 - x1),
        ty = h * (y1 - y0) + t * (y2 - y1);
      const arc = sin(PI * t);
      const w = (width * (2 * v - 1) * arc ** 0.8) / Math.hypot(tx, ty);
      return sample(
        s * (x0 * h * h + x1 * 2 * t * h + x2 * t * t - ty * w),
        y0 * h * h + y1 * 2 * t * h + y2 * t * t + tx * w,
        relief + lift * arc * sin(PI * v),
      );
    });
  }
  return { sample, paint, conform };
}
const socket = (x: number) => 0.207 + max(0, 0.024 - x * 0.54) - 2.69 * x * x;
export const lid = (x: number, canine: boolean) =>
  (canine ? 0.002 : -0.009) + x * (canine ? 0.4 : 0.34) + 0.75 * x * x;

// A cup behind the physical opening and a convex, striated iris. Rings
// share their vertices with the radial lights, giving continuous shading.
export function eye(p: Parts, l: Parts, side: number, canine: boolean, trim: number) {
  const start = l.pieces.length;
  surface(p, ink, 22, 5, (u, v) => {
    const x = 0.001 + 0.186 * (side > 0 ? u : 1 - u);
    return [
      x * side,
      lid(x, canine) + (v - 0.5) * (0.061 + 0.056 * smoothstep(x, 0.007, 0.038)),
      socket(x) - 0.019 + (canine ? 0.019 : 0.034) * (1 - smoothstep(x, 0.012, 0.041)),
    ];
  });
  const place = (x: number, y: number, d = 0): P3 => [
    x * side,
    lid(x, canine) + y,
    socket(x) + d,
  ];
  surface(l, canine ? 0xff8429 : trim, 24, 4, (u, v) => {
    const t = side > 0 ? u : 1 - u;
    return place(
      0.027 + 0.129 * t,
      (v - 0.5) * (canine ? 0.041 : 0.018) * sin(t * PI) ** 0.84,
      -0.009,
    );
  });
  const band = l.pieces.at(-1)!.attributes,
    streak = new T.Color(canine ? 0xff6820 : trim);
  for (let i = 0; i < band.uv.count; i++) {
    const h = sin(PI * band.uv.getY(i)),
      t = sin(PI * band.uv.getX(i));
    const shine = 0.24 + 0.83 * t * h;
    band.color.setXYZ(i, streak.r * shine, streak.g * shine, streak.b * shine);
  }
  const iris = 0.081;
  surface(l, trim, 32, 6, (u, v) => {
    const a = u * PI * 2;
    const x = (canine ? 0.019 : 0.014) * cos(a) * v;
    return place(iris + x, 0.023 * sin(a) * v - 0.49 * x, -0.005 + 0.011 * (1 - v * v));
  });
  const { color, uv } = l.pieces.at(-1)!.attributes;
  const amber = new T.Color(canine ? 0xffb022 : trim),
    core = new T.Color(0xffdf88);
  const c = new T.Color();
  for (let i = 0; i < uv.count; i++) {
    const a = uv.getX(i) * PI * 2,
      r = uv.getY(i);
    const light = 0.85 + 0.3 * sin(15 * a + sin(a * 5)) + 0.14 * sin(7 * a);
    c.copy(core)
      .lerp(amber, r)
      .multiplyScalar(light * (1 - 0.86 * smoothstep(r, 0.73, 0.95)));
    color.setXYZ(i, c.r, c.g, c.b);
  }
  // Cut the pupil into the luminous layer using a dark center.
  l.orb(
    canine ? ink : 0xfffbd9,
    ...place(iris, 0.001, 0.006),
    canine ? 0.004 : 0.005,
    0.016,
    0.003,
  );
  l.orb(0xffffe4, ...place(iris + 0.004 * side, 0.008, 0.011), 0.004, 0.004, 0.002);

  return l.pieces.slice(start);
}

export function blink(g: T.BufferGeometry, canine: boolean) {
  const base = g.attributes.position;
  const closed = base.clone();
  for (let i = 0; i < base.count; i++) {
    const x = abs(base.getX(i));
    closed.setY(i, lid(x, canine));
    closed.setZ(i, socket(x) - 0.01);
  }
  return closed;
}
