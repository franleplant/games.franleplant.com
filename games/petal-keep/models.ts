import * as T from "three";
import { type Stage, type Point, type Plant, type Trail, dist, sunThief } from "./garden.ts";

export const themes = [
  {
    grass: 0x91d74e,
    edge: 0x54ab49,
    leaf: 0x31ac63,
    tip: 0x8eda47,
    deep: 0x137359,
    sea: 0x34c5cd,
    water: 0x80ece0,
    rock: 0x928078,
    light: 0xffefd1,
  },
  {
    grass: 0xf6b949,
    edge: 0xca733e,
    leaf: 0xed6427,
    tip: 0xffcd38,
    deep: 0xa33636,
    sea: 0x4cabb9,
    water: 0x9ae5d2,
    rock: 0xb86f62,
    light: 0xffddb5,
  },
  {
    grass: 0x5f96a8,
    edge: 0x355e85,
    leaf: 0xd371bc,
    tip: 0xffbab0,
    deep: 0x6745a1,
    sea: 0x355689,
    water: 0x618bc7,
    rock: 0x706090,
    light: 0xffcfdf,
  },
  {
    grass: 0x96d575,
    edge: 0x559f68,
    leaf: 0xfb849f,
    tip: 0xffdbd5,
    deep: 0xb64977,
    sea: 0x5fbbbe,
    water: 0x8be0d6,
    rock: 0xb27b80,
    light: 0xffe2cb,
  },
  {
    grass: 0xedbc57,
    edge: 0xb87547,
    leaf: 0xe5582b,
    tip: 0xffd668,
    deep: 0x943944,
    sea: 0x409589,
    water: 0x70c694,
    rock: 0xab5153,
    light: 0xffdea2,
  },
  {
    grass: 0xc1edee,
    edge: 0x6188b9,
    leaf: 0x279cd7,
    tip: 0xcaffff,
    deep: 0x504c9c,
    sea: 0x427bbb,
    water: 0x85ceed,
    rock: 0x8094c3,
    light: 0xe2f6ff,
  },
  {
    grass: 0x90d959,
    edge: 0x40b47a,
    leaf: 0x169e63,
    tip: 0xb0ea36,
    deep: 0x0c6f66,
    sea: 0x139cb9,
    water: 0x54e2d8,
    rock: 0xb59476,
    light: 0xffefbd,
  },
  {
    grass: 0xb5686a,
    edge: 0x672749,
    leaf: 0xee4b28,
    tip: 0xffc647,
    deep: 0x48283f,
    sea: 0xbc393c,
    water: 0xff842e,
    rock: 0x512f49,
    light: 0xffbd90,
  },
  {
    grass: 0x9280c6,
    edge: 0x564f8e,
    leaf: 0x2cb5ae,
    tip: 0x9cfbd5,
    deep: 0x533769,
    sea: 0x353169,
    water: 0x565295,
    rock: 0x4a4279,
    light: 0xffe8ef,
  },
  {
    grass: 0x55b395,
    edge: 0x27877c,
    leaf: 0xff693e,
    tip: 0xffdf67,
    deep: 0x155361,
    sea: 0x15495e,
    water: 0x45b3a0,
    rock: 0x48637a,
    light: 0xffe2b7,
  },
  {
    grass: 0xffc89c,
    edge: 0xe98677,
    leaf: 0xff536c,
    tip: 0xffed9e,
    deep: 0x953766,
    sea: 0x279ec3,
    water: 0x77f6e8,
    rock: 0xae5978,
    light: 0xffe5df,
  },
  {
    grass: 0x92c5e8,
    edge: 0x5974b9,
    leaf: 0x6950af,
    tip: 0x79ffde,
    deep: 0x37316a,
    sea: 0x2c3064,
    water: 0x6191d2,
    rock: 0x6156a2,
    light: 0xdffbff,
  },
];
export const petal = [0xffb20e, 0x4ce7ff, 0xff4461];
export const accent = [0xffe451, 0xcefffa, 0xff9081];
type V = [number, number, number];
type Shade = number | T.Color;
const solids = new Map<string, T.BufferGeometry>();
function primitive(key: string, make: () => T.BufferGeometry) {
  if (!solids.has(key)) {
    const shape = make();
    solids.set(key, shape.index ? shape.toNonIndexed() : shape);
  }
  return solids.get(key)!;
}
const rock = primitive("rock", () => new T.DodecahedronGeometry(1, 0));
const orb = primitive("orb", () => new T.IcosahedronGeometry(1, 1));
const box = primitive("box", () => new T.BoxGeometry());
const matte = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true });
const ink = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide });
const shade = new T.MeshBasicMaterial({
  vertexColors: true,
  transparent: true,
  depthWrite: false,
  side: T.DoubleSide,
});

// Bake the little painted parts into one coloured mesh per moving piece.
export class Model {
  positions: number[] = [];
  colors: number[] = [];
  private matrix = new T.Matrix4();
  private tmp = new T.Vector3();
  private c = new T.Color();
  part(geometry: T.BufferGeometry, p: V, size: V, color: Shade, rotation: V = [0, 0, 0]) {
    this.matrix
      .makeRotationFromEuler(new T.Euler(...rotation, "YXZ"))
      .scale(this.tmp.set(...size))
      .setPosition(...p);
    const pos = geometry.getAttribute("position");
    const { r, g, b } = this.c.set(color);
    for (let i = 0; i < pos.count; i++) {
      const v = this.tmp.fromBufferAttribute(pos, i).applyMatrix4(this.matrix);
      this.positions.push(v.x, v.y, v.z);
      this.colors.push(r, g, b);
    }
  }
  stone(p: V, size: V, color: Shade, rotation?: V) {
    this.part(rock, p, size, color, rotation);
  }
  ball(p: V, size: V, color: Shade, rotation?: V) {
    this.part(orb, p, size, color, rotation);
  }
  block(p: V, size: V, color: Shade, rotation?: V) {
    this.part(box, p, size, color, rotation);
  }
  tube(p: V, top: number, bottom: number, height: number, color: Shade, n = 12, rotation?: V) {
    const radius = Math.max(bottom, top);
    const ratio = top / radius,
      base = bottom / radius;
    this.part(
      primitive([ratio, base, n].join("/"), () => new T.CylinderGeometry(ratio, base, 1, n)),
      p,
      [radius, height, radius],
      color,
      rotation,
    );
  }
  tri(a: V, b: V, c: V, color: Shade) {
    this.positions.push(...a, ...b, ...c);
    const rgb = this.c.set(color).toArray();
    this.colors.push(...rgb, ...rgb, ...rgb);
  }
  shadow(x: number, y: number, z: number, w: number, d: number, opacity = 0.36) {
    const before = this.positions.length;
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6,
        b = ((i + 1) * Math.PI) / 6;
      this.positions.push(
        x,
        y,
        z,
        x + Math.sin(a) * w,
        y,
        z + Math.cos(a) * d,
        x + Math.sin(b) * w,
        y,
        z + Math.cos(b) * d,
      );
      this.colors.push(0.012, 0.023, 0.05, opacity, 0.012, 0.023, 0.05, 0, 0.012, 0.023, 0.05, 0);
    }
    if (before && this.colors.length !== (this.positions.length / 3) * 4)
      throw Error("Mixed shadow geometry");
  }
  mesh(material: T.Material = matte) {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.positions, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(this.colors, material === shade ? 4 : 3));
    if (material === matte) g.computeVertexNormals();
    const m = new T.Mesh(g, material);
    m.castShadow = m.receiveShadow = material === matte;
    return m;
  }
}

function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
const tau = 2 * Math.PI;
const wood = 0x7e402b,
  cream = 0xfff1bc;
export type Sails = "plain" | "gold" | "prism";
export function island(map: Stage, trail: Trail, index: number, sails: Sails) {
  const theme = themes[index],
    rand = random(391 + index);
  const pick = (items: number[]) => items[Math.floor(rand() * items.length)];
  const land = new Model(),
    shadeMap = new Model(),
    trees = new Model(),
    trim = new Model(),
    sea = new Model();
  const radius = (a: number) =>
    1 / (Math.abs(Math.cos(a)) ** 4 + Math.abs(Math.sin(a)) ** 4) ** 0.25;
  function rim(a: number, r: number, h: number): V {
    const f =
      radius(a) *
      r *
      (1 + 0.016 * Math.cos(11 * a) + 0.018 * Math.sin(7 * a) + 0.014 * Math.sin(19 * a));
    return [Math.cos(a) * f * 8.88, h, Math.sin(a) * f * 6.56];
  }
  // Layered turf over a ring of basalt and shallow water.
  const layers = [
    [1, 0, theme.grass],
    [1.024, -0.24, theme.edge],
    [1.02, -0.48, theme.deep],
    [1, -0.56, 0x62495a],
    [1.04, -1.72, theme.rock],
    [1.16, -1.84, theme.water],
  ];
  for (let i = 0; i < 84; i++) {
    const a = (tau * i) / 84,
      b = (tau * (i + 1)) / 84;
    land.tri([0, 0, 0], rim(b, 1, 0), rim(a, 1, 0), theme.grass);
    for (let k = 1; k < layers.length; k++) {
      const [r, h, tint] = layers[k],
        [R, H] = layers[k - 1];
      const color = new T.Color(tint).multiplyScalar(0.88 + 0.14 * rand());
      const v = rim(a, R, H),
        u = rim(b, R, H),
        w = rim(a, r, h),
        q = rim(b, r, h);
      (k === 5 ? sea : land).tri(v, u, w, color);
      (k === 5 ? sea : land).tri(u, q, w, color);
    }
    if (rand() < 0.48) {
      const p = rim(a, 1.04, -1.5),
        s = 0.35 + rand() * 0.82;
      land.stone(p, [s, s * 1.16, s], pick([theme.rock, 0x796575, 0x786061]));
    }
    const p = rim(a, 1.21 + rand() * 0.16, -1.855);
    sea.stone(p, [0.1 + rand() * 0.65, 0.012, 0.06], 0xbcf7ed);
  }
  for (let i = 0; i < 400; i++) {
    const x = rand() * 56 - 28,
      z = rand() * 44 - 22;
    if ((x / 10) ** 4 + (z / 7.5) ** 4 < 1) continue;
    if (rand() < 0.13) {
      const s = 0.18 + rand() * 0.62;
      sea.tube([x, -1.86, z], s * 1.55, s * 1.55, 0.012, theme.water, 9);
      trees.stone([x, -1.83, z], [s, s * 0.91, s * 0.87], theme.rock);
      trees.stone([x + s * 0.67, -1.85, z + s * 0.5], [s * 0.57, s * 0.5, s * 0.52], theme.rock);
    } else
      sea.stone(
        [x, -1.8 - rand() * 0.06, z],
        [0.28 + rand() * 0.85, 0.012, 0.04 + rand() * 0.06],
        pick([theme.water, theme.water, 0xcefff1]),
      );
  }

  const samples = Array.from({ length: Math.ceil(trail.length * 4) }, (_, i) =>
    trail.point(i * 0.25),
  );
  function path(s: number, offset: number): Point {
    const [x, z] = trail.point(s),
      [X, Z] = trail.point(s + 0.05);
    return [x + (Z - z) * 20 * offset, z - (X - x) * 20 * offset];
  }
  const steps = Math.ceil(trail.length * 6);
  let last: V[] = [];
  for (let j = 0; j <= steps; j++) {
    const s = (trail.length * j) / steps;
    const row: V[] = [-0.87, -0.72, -0.62, 0.62, 0.72, 0.87].map((offset, k) => {
      const [x, z] = path(s, offset + (rand() - 0.5) * 0.075);
      return [x, [0.009, 0.018, 0.035, 0.035, 0.018, 0.009][k], z];
    });
    if (j > 0)
      for (let k = 0; k < 5; k++) {
        const color = [0xc5a05e, 0xeeb46c, 0xffd894, 0xeeb46c, 0xc5a05e][k];
        land.tri(last[k], row[k + 1], last[k + 1], color);
        land.tri(last[k], row[k], row[k + 1], color);
      }
    last = row;
    if (rand() < 0.65) {
      const [x, z] = path(s, (rand() - 0.5) * 1.23);
      land.stone(
        [x, 0.036, z],
        [0.04 + rand() * 0.15, 0.008, 0.044 + rand() * 0.07],
        pick([0xffe3a8, 0xf3c177]),
      );
    }
    if (rand() < 0.32) {
      const [x, z] = path(s, (rand() < 0.5 ? 1 : -1) * (0.74 + rand() * 0.16));
      const r = 0.045 + rand() * 0.076;
      land.stone([x, 0.044, z], [r * 1.3, r * 0.69, r], pick([cream, 0xffbc65, 0xe7a062]));
    }
  }
  // Painted chevrons trace the direction along the trail.
  for (let s = 1.9; s < trail.length - 1.2; s += 3.4) {
    const [x, z] = trail.point(s),
      [X, Z] = trail.point(s + 0.12);
    const a = Math.atan2(X - x, Z - z);
    for (const side of [-1, 1]) {
      const theta = a + Math.PI + side * 0.72;
      trim.block(
        [x + Math.sin(theta) * 0.17, 0.059, z + Math.cos(theta) * 0.17],
        [0.125, 0.022, 0.45],
        0xfff9d8,
        [0, theta, 0],
      );
    }
  }

  function tree(x: number, z: number, h: number) {
    shadeMap.shadow(x, 0.012, z, h * 0.64, h * 0.5, 0.56);
    trees.tube([x, h * 0.24, z], h * 0.049, h * 0.086, h * 0.48, wood, 7);
    if (index === 9) {
      // Ribbed paper lanterns on dark wooden posts.
      trees.ball([x, h * 0.68, z], [h * 0.28, h * 0.32, h * 0.28], theme.leaf);
      for (const k of [-1, 0, 1]) {
        const r = h * (k ? 0.246 : 0.28);
        trees.tube([x, h * (0.68 + 0.155 * k), z], r, r, h * 0.047, theme.tip, 10);
      }
      trees.tube([x, h * 0.99, z], h * 0.09, h * 0.24, h * 0.14, theme.deep, 8);
      trees.stone([x, h * 1.09, z], [h * 0.07, h * 0.1, h * 0.07], theme.tip);
      return;
    }
    if (index === 10) {
      // Staghorn coral, each branch tipped with a pearl.
      trees.tube([x, h * 0.47, z], h * 0.06, h * 0.13, h * 0.94, theme.leaf, 7);
      for (const k of [-1, 0, 1]) {
        const dx = k * h * 0.27;
        if (k) {
          trees.tube([x + dx / 2, h * 0.42, z], h * 0.066, h * 0.084, h * 0.39, theme.leaf, 6, [
            0,
            0,
            -k * 0.85,
          ]);
          trees.tube([x + dx, h * 0.65, z], h * 0.05, h * 0.072, h * 0.29, theme.leaf, 6);
        }
        trees.ball([x + dx, h * (k ? 0.8 : 0.96), z], [h * 0.084, h * 0.1, h * 0.084], theme.tip);
      }
      return;
    }
    if (index === 11) {
      for (let layer = 0; layer < 3; layer++) {
        const r = h * (0.36 - layer * 0.07);
        const y = h * (0.45 + 0.24 * layer);
        trees.tube([x, y, z], 0, r, h * 0.53, theme.leaf, 7);
        trees.tube(
          [x, y + h * 0.07, z],
          0,
          r * 0.82,
          h * 0.42,
          layer === 2 ? 0xf2faff : theme.tip,
          7,
        );
      }
      return;
    }
    if (index === 4) {
      trees.tube([x, h * 0.43, z], h * 0.118, h * 0.185, h * 0.8, cream, 7);
      trees.tube([x, h * 0.79, z], h * 0.12, h * 0.45, h * 0.42, theme.leaf, 9);
      for (let k = 0; k < 5; k++) {
        const a = (tau * k) / 5;
        trees.ball(
          [x + h * 0.235 * Math.sin(a), h * 0.854, z + h * 0.235 * Math.cos(a)],
          [h * 0.068, h * 0.05, h * 0.068],
          theme.tip,
        );
      }
      return;
    }
    if (index === 5 || index === 7 || index === 8) {
      for (let k = -1; k < 2; k++) {
        const size = h * (k === 0 ? 1 : 0.56);
        trees.tube(
          [x + k * h * 0.19, size * 0.39, z + Math.abs(k) * 0.08],
          size * 0.098,
          size * 0.185,
          size * 0.79,
          k === 0 ? theme.deep : theme.leaf,
          5,
          [0, 0.33, k * -0.23],
        );
        trees.tube(
          [x + k * h * 0.24, size * 0.877, z + Math.abs(k) * 0.08],
          0,
          size * 0.099,
          size * 0.21,
          theme.tip,
          5,
          [0, 0.33, k * -0.23],
        );
      }
      if (index === 8) {
        trees.stone([x, h * 1.12, z], [0.14, 0.24, 0.14], 0xffeaaa);
        trees.stone([x, h * 1.12, z], [0.23, 0.075, 0.078], 0xfff3bf);
      }
      return;
    }
    if (index === 6) {
      trees.tube([x, h * 0.57, z], h * 0.038, h * 0.057, h * 0.57, wood, 7);
      for (let k = 0; k < 7; k++) {
        const a = (k * tau) / 7;
        trees.stone(
          [x + 0.21 * h * Math.sin(a), h * 0.81, z + 0.21 * h * Math.cos(a)],
          [0.14 * h, 0.075 * h, 0.35 * h],
          k % 2 ? theme.tip : theme.leaf,
          [0.13, a, 0],
        );
      }
      trees.ball([x + 0.08, h * 0.73, z + 0.09], [0.13, 0.15, 0.13], 0xbc622b);
      return;
    }
    const pine = index !== 3 && rand() < 0.65;
    for (let k = 0; k < 3; k++) {
      const r = h * (0.34 - k * 0.057);
      const color = [theme.deep, theme.leaf, theme.tip][k];
      if (pine)
        trees.tube([x, h * (0.45 + k * 0.205), z], 0, r, h * 0.5, color, 8, [0, k * 0.34, 0]);
      else
        trees.stone(
          [x + 0.12 * Math.sin(k * 3), h * (0.46 + k * 0.175), z],
          [r * 1.08, r * 1.22, r],
          color,
        );
    }
  }
  function bush(x: number, z: number, r: number) {
    shadeMap.shadow(x, 0.01, z, r * 1.7, r * 1.32);
    trees.stone([x, r * 0.24, z], [r, r * 0.85, r], theme.leaf);
    trees.stone([x + r * 0.42, r * 0.25, z + r * 0.26], [r * 0.76, r * 0.67, r * 0.8], theme.tip);
  }
  const safe = (x: number, z: number, d: number) =>
    map.plots.every((p) => dist(p, [x, z]) > 1.1 + d) &&
    samples.every((p) => dist(p, [x, z]) > 1.01 + d) &&
    [map.waypoints[0], map.waypoints.at(-1)!].every((p) => dist(p, [x, z]) > 1.65 + d);
  for (let i = 0; i < 88; i++) {
    const a = ((i + rand()) * tau) / 88,
      [x, , z] = rim(a, 0.88 + rand() * 0.098, 0);
    if (!safe(x, z, 0.5) || (x < -7.6 && Math.abs(z - map.waypoints[0][1]) < 2.1)) continue;
    if (rand() < 0.57) tree(x, z, (z > 1 || x < -6 ? 1.28 : 2.12) * (0.64 + rand() * 0.71));
    else bush(x, z, 0.51 + rand() * 0.4);
  }
  for (let i = 0; i < 820; i++) {
    const x = rand() * 17 - 8.5,
      z = rand() * 12.36 - 6.18;
    if ((x / 8.8) ** 4 + (z / 6.4) ** 4 > 0.92 || !safe(x, z, 0)) continue;
    if (i < 50 && safe(x, z, 0.26)) {
      bush(x, z, 0.32 + rand() * 0.28);
    } else if (i < 125) {
      const r = 0.11 + rand() * 0.18;
      trees.stone([x, 0.028, z], [r, r * 0.84, r * 0.92], pick([0xafa28b, 0xe8d6aa, theme.rock]));
    } else if (i < 375) {
      const color = pick([theme.edge, theme.edge, theme.tip, 0xfcdf45]);
      for (const k of [-1, 1])
        trees.tube([x + k * 0.065, 0.09, z], 0, 0.06, 0.14 + rand() * 0.2, color, 4, [
          0,
          0,
          -k * 0.45,
        ]);
      if (rand() < 0.39) {
        trim.stone(
          [x, 0.24, z],
          [0.108, 0.088, 0.109],
          pick([0xfffaf3, 0xff7157, 0xffe86b, 0xfff4dd]),
        );
        trim.stone([x + 0.17, 0.17, z + 0.13], [0.078, 0.06, 0.08], 0xfff8de);
      }
    } else {
      land.stone(
        [x, 0.001, z],
        [rand() * 0.21 + 0.056, 0.006, rand() * 0.12 + 0.053],
        new T.Color(theme.grass).multiplyScalar(rand() > 0.5 ? 0.84 : 1.11),
      );
    }
  }
  // Chunky timber fences along the bluff.
  for (const [x, z, a] of [
    [-4.6, 4.72, 0],
    [4.33, -4.84, 0],
    [-7.65, 0.2, 1.57],
    [7.61, -0.36, 1.57],
    [-1.86, -5.16, 0],
  ]) {
    if (![-1, 0, 1].every((k) => safe(x + Math.cos(a) * k, z - Math.sin(a) * k, 0.11))) continue;
    for (const h of [0.19, 0.48]) trees.block([x, h, z], [2.32, 0.13, 0.105], 0xd99550, [0, a, 0]);
    for (const k of [-1, 0, 1])
      trees.block([x + Math.cos(a) * k, 0.33, z - Math.sin(a) * k], [0.17, 0.72, 0.17], 0xb66a39, [
        0,
        a,
        0.05 * k,
      ]);
  }
  const [cx, cz] = map.waypoints[0];
  shadeMap.shadow(cx, 0.07, cz, 1.96, 1.38, 0.8);
  const den = new Model(),
    eyes = new Model();
  for (let j = -3; j <= 3; j++) {
    const a = j * 0.48;
    den.stone(
      [Math.sin(a) * 1.04, 0.26 + Math.cos(a) * 1.13, 0],
      [0.66, 0.66, 0.84],
      j % 2 ? 0x676380 : 0x88819a,
      [0.2, j * 0.32, 0.2],
    );
  }
  den.ball([0, 0.32, 0.05], [1, 1.29, 0.73], 0x2c2043);
  den.ball([0, 0.21, 0.36], [0.84, 1.04, 0.59], 0x190f32);
  for (const k of [-1, 1]) {
    eyes.ball([k * 0.26, 0.65, 0.88], [0.105, 0.16, 0.09], 0xff5b3e, [0, 0, k * -0.42]);
    den.stone([k * 0.65, 1.73, 0], [0.49, 0.35, 0.56], theme.leaf);
  }
  den.stone([0, 1.94, 0], [0.77, 0.39, 0.63], theme.tip);
  // A striped mill with shingle tiers and a wood framed door.
  const [mx, mz] = map.waypoints.at(-1)!;
  shadeMap.shadow(mx, 0.06, mz, 1.93, 1.53, 0.6);
  const tower = new Model(),
    glass = new Model();
  tower.tube([0, 1.14, 0], 0.7, 1, 2.26, 0xffe8af);
  tower.tube([0, 0.22, 0], 1.04, 1.12, 0.43, 0xb06540);
  for (const [h, r] of [
    [0.52, 1.017],
    [1.85, 0.87],
    [2.21, 0.97],
  ])
    tower.tube([0, h, 0], r, r + 0.02, 0.137, wood);
  for (let i = 0; i < 3; i++)
    tower.tube(
      [0, 2.46 + i * 0.31, 0],
      0.65 - i * 0.32,
      1.11 - i * 0.325,
      0.53,
      index >= 3 ? [theme.deep, theme.leaf, theme.tip][i] : [0xce273b, 0xeb393d, 0xff583f][i],
    );
  tower.ball([0, 3.51, 0], [0.13, 0.18, 0.13], 0xffc417);
  tower.block([0, 0.62, 0.97], [0.59, 1.04, 0.13], wood);
  tower.ball([0, 1.1, 0.965], [0.31, 0.28, 0.09], wood);
  glass.ball([0.17, 0.61, 1.06], [0.057, 0.057, 0.057], 0xffd454);
  for (const k of [-1, 1]) {
    tower.block([0.86 * k, 1.19, 0], [0.1, 0.52, 0.48], wood);
    glass.block([0.91 * k, 1.19, 0], [0.05, 0.39, 0.36], 0xffd85f);
  }
  const blades = new Model();
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    blades.block([0.78 * Math.cos(a), 0.78 * Math.sin(a), 0], [1.65, 0.094, 0.092], wood, [
      0,
      0,
      a,
    ]);
    blades.block(
      [1.09 * Math.cos(a) - 0.14 * Math.sin(a), 1.09 * Math.sin(a) + 0.14 * Math.cos(a), 0.014],
      [1.1, 0.32, 0.055],
      sails === "prism"
        ? [0x56f5ff, 0xfd94fb, 0xffdb38, 0x75ff97][i]
        : sails === "gold"
          ? 0xffd039
          : cream,
      [0, 0, a],
    );
    blades.block(
      [1.49 * Math.cos(a) - 0.14 * Math.sin(a), 1.49 * Math.sin(a) + 0.14 * Math.cos(a), 0.05],
      [0.14, 0.32, 0.056],
      sails === "plain" ? 0xe74932 : 0xfff7a5,
      [0, 0, a],
    );
  }
  if (sails !== "plain")
    for (let j = 0; j < 12; j++) {
      const a = (tau * j) / 12;
      blades.stone(
        [0.31 * Math.cos(a), 0.31 * Math.sin(a), 0.11],
        [0.23, 0.09, 0.12],
        j % 2 ? 0xffec51 : 0xff9d19,
        [0, 0, a],
      );
    }
  blades.ball([0, 0, 0.1], [0.24, 0.24, 0.17], 0xffb72d);
  const mill = blades.mesh();
  mill.position.set(0, 2.33, 1.09);
  const windmill = new T.Group(),
    cave = new T.Group();
  windmill.position.set(mx, 0, mz);
  windmill.add(tower.mesh(), glass.mesh(ink), mill);
  cave.position.set(cx, 0, cz);
  cave.add(den.mesh(), eyes.mesh(ink));
  mill.castShadow = false;
  const group = new T.Group();
  const ground = land.mesh();
  ground.castShadow = false;
  group.add(
    ground,
    trees.mesh(),
    trim.mesh(ink),
    shadeMap.mesh(shade),
    sea.mesh(ink),
    windmill,
    cave,
  );
  return { group, mill, cave, windmill };
}

export function bed() {
  const m = new Model(),
    s = new Model(),
    plus = new Model();
  s.shadow(0, 0.042, 0, 1.28, 1.2, 0.6);
  m.tube([0, 0.113, 0], 0.882, 0.91, 0.175, 0x80442c);
  m.tube([0, 0.208, 0], 0.849, 0.902, 0.134, 0xffd584);
  m.tube([0, 0.286, 0], 0.75, 0.79, 0.065, 0x6e3927);
  m.tube([0, 0.308, 0], 0.665, 0.72, 0.068, 0x9c5230);
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12;
    m.tube(
      [0.794 * Math.cos(a), 0.302, 0.794 * Math.sin(a)],
      0.108,
      0.128,
      0.119,
      i % 2 ? 0xffd983 : 0xffe7aa,
      6,
    );
  }
  plus.block([0, 0.402, 0], [0.784, 0.075, 0.21], cream);
  plus.block([0, 0.402, 0], [0.21, 0.078, 0.784], cream);
  const body = m.mesh(),
    mark = plus.mesh(ink);
  body.castShadow = false;
  const group = new T.Group();
  group.add(s.mesh(shade), body, mark);
  return { group, mark };
}

export function flower(p: Plant) {
  const m = new Model(),
    head = new Model();
  const k = p.kind;
  m.tube([0, 0.86, 0], 0.104, 0.147, 1.21, 0x29964a, 7);
  for (let j = 0; j < 6; j++) {
    const a = (tau * j) / 6;
    m.stone(
      [Math.sin(a) * 0.34, 0.61 + 0.05 * (j % 2), Math.cos(a) * 0.34],
      [0.251, 0.134, 0.491],
      j % 2 ? 0x68c229 : 0x18994a,
      [-0.49, a, 0],
    );
  }
  if (p.tier) {
    m.tube([0, 0.418, 0], 0.665, 0.704, 0.107, 0xffaf14);
    m.tube([0, 0.497, 0], 0.66, 0.668, 0.06, 0xffeb74);
    for (let j = 0; j < 6; j++) {
      const a = (tau * j) / 6;
      m.stone([Math.sin(a) * 0.576, 0.567, Math.cos(a) * 0.576], [0.095, 0.126, 0.097], accent[k]);
    }
  }
  if (p.crown) {
    head.tube([0, 0.68, 0.12], 0.38, 0.28, 0.16, 0xf79919, 8);
    for (let j = -1; j <= 1; j++) {
      head.tube([j * 0.233, 0.872, 0.125], 0, 0.149, 0.37 - 0.11 * Math.abs(j), 0xffdf42, 5, [
        0,
        0,
        -j * 0.26,
      ]);
      const gem = j < 0 && p.powerRank ? 0xff502d : j > 0 && p.speedRank ? 0x2ddfff : 0xfffac3;
      const r = gem === 0xfffac3 ? 0.058 : 0.096;
      head.stone([j * 0.268, 1.03 - 0.05 * Math.abs(j), 0.125], [r, r + 0.02, r + 0.01], gem);
    }
  }
  const n = k === 0 ? 10 : k === 1 ? 6 : 5;
  const c = k === 0 ? 0xb05a25 : k === 1 ? 0x2869bd : 0xffb128;
  for (let j = 0; j < n; j++) {
    const a = (j * tau) / n;
    const pos: V = [Math.cos(a) * 0.471, Math.sin(a) * 0.471, 0];
    if (k === 1) {
      head.tube(pos, 0, 0.234, 0.647, petal[k], 5, [0, 0, a - 1.57]);
      head.stone([pos[0] * 0.8, pos[1] * 0.8, 0.089], [0.226, 0.163, 0.14], accent[k], [0, 0, a]);
    } else {
      head.ball(
        pos,
        k === 0 ? [0.271, 0.165, 0.16] : [0.292, 0.361, 0.225],
        k === 0 && j % 2 ? accent[k] : petal[k],
        [0, 0, a],
      );
    }
  }
  head.ball([0, 0, 0.036], [0.426, 0.426, 0.326], c);
  for (const side of [-1, 1]) {
    head.ball([0.15 * side, 0.036, 0.34], [0.051, 0.091, 0.058], 0x241735);
    head.stone([0.216 * side, -0.077, 0.307], [0.075, 0.043, 0.04], k === 1 ? 0x61d7ff : 0xff8361);
    if (p.tier) head.stone([0.27 * side, 0.616, 0.153], [0.181, 0.189, 0.131], 0xffbe0a);
  }
  head.ball([0, -0.074, 0.38], [0.077, 0.048, 0.05], 0xffdb71);
  if (p.tier) head.stone([0, 0.703, 0.164], [0.15, 0.25, 0.12], p.tier === 1 ? 0xffdb39 : 0xfc5dbc);
  if (p.tier === 1) {
    // Paired buds echo the split attack, frost crystals and fire seeds.
    for (const sign of [-1, 1]) {
      const x = sign * 0.58;
      m.tube([0.5 * x, 0.996, 0], 0.056, 0.073, 0.74, 0x29964a, 6, [0, 0, -sign * 0.97]);
      m.stone([x, 1.18, 0], [0.18, 0.24, 0.18], petal[k]);
      m.ball([x, 1.3, 0], [0.118, 0.107, 0.118], accent[k]);
    }
  }
  if (p.tier === 2) {
    for (let j = 0; j < n; j++) {
      const a = ((j + 0.5) * tau) / n;
      const at: V = [Math.cos(a) * 0.66, Math.sin(a) * 0.66, -0.15];
      head.stone(at, [0.28, 0.103, 0.109], k === 1 ? 0xe4ffff : k === 0 ? 0xfff188 : 0xff902e, [
        0,
        0,
        a,
      ]);
    }
  }
  const stem = m.mesh(),
    face = head.mesh();
  stem.castShadow = face.castShadow = false;
  face.position.y = 1.48;
  face.rotation.order = "YXZ";
  const group = new T.Group();
  group.add(stem, face);
  return { group, face };
}

export function enemy(kind: number) {
  const m = new Model();
  const shell = [0xef3449, 0xa646f2, 0x5162bb, 0x69245b, 0x17c984, 0xe56b19, 0x472d8d, 0xffac18][
      kind
    ],
    black = 0x241b43;
  m.ball([0, 0.29, 0], [0.426, 0.277, 0.55], black);
  m.ball([0, 0.408, -0.067], [0.452, 0.365, 0.513], shell);
  m.block([0, 0.663, -0.1], [0.038, 0.232, 0.54], black);
  for (const s of [-1, 1]) {
    for (const z of [-0.31, 0, 0.297]) {
      m.stone([0.392 * s, 0.16, z], [0.145, 0.124, 0.131], black);
      if (z < 0.2)
        m.stone([0.255 * s, 0.664, z + 0.023], [0.09, 0.039, 0.09], kind > 1 ? 0xffdc4b : black, [
          0,
          0,
          -s * 0.52,
        ]);
    }
    if (kind === 1)
      m.ball([0.365 * s, 0.56, -0.31], [0.22, 0.098, 0.404], 0xffbafa, [-0.53, -s * 0.45, 0]);
    if (kind >= 2 && kind !== 4)
      m.tube([0.325 * s, 0.6, -0.16], 0, 0.14, 0.44, cream, 5, [0, 0, -0.46 * s]);
    m.stone([0.18 * s, 0.57, 0.535], [0.033, 0.17, 0.029], black, [0.26, 0, -s * 0.45]);
    m.stone([0.26 * s, 0.72, 0.57], [0.062, 0.061, 0.061], 0xffbd52);
  }
  m.ball([0, 0.32, 0.41], [0.338, 0.292, 0.258], black);
  for (const s of [-1, 1])
    m.ball([0.144 * s, 0.416, 0.64], [0.059, 0.094, 0.054], kind === 3 ? 0xff6e41 : 0xfff9db);
  if (kind === 4) {
    for (const side of [-1, 1])
      m.ball([side * 0.45, 0.54, -0.12], [0.21, 0.07, 0.4], 0x8dffce, [
        0,
        side * -0.4,
        side * 0.33,
      ]);
    m.block([0, 0.787, -0.04], [0.19, 0.08, 0.63], cream);
    m.block([0, 0.788, -0.04], [0.63, 0.08, 0.19], cream);
  }
  if (kind === 5) {
    for (const side of [-1, 1]) {
      m.tube([side * 0.27, 0.72, 0.44], 0.047, 0.125, 0.62, 0xffe98a, 6, [0.56, 0, -side * 0.38]);
      m.tube([side * 0.32, 0.828, 0.51], 0, 0.076, 0.32, 0xffefa6, 5, [0.42, 0, side * 0.56]);
    }
  }
  if (kind === sunThief) {
    for (const side of [-1, 1]) {
      m.stone([side * 0.5, 0.58, -0.24], [0.36, 0.07, 0.17], 0xffed76, [
        0,
        side * 0.58,
        side * 0.36,
      ]);
      m.stone([side * 0.47, 0.53, 0.06], [0.26, 0.06, 0.12], 0xff9023, [
        0,
        side * 0.2,
        side * 0.29,
      ]);
    }
    m.tube([0, 0.78, -0.06], 0.36, 0.34, 0.12, 0xffbd24, 12);
    m.tube([0, 0.85, -0.06], 0.28, 0.28, 0.035, 0xffee7c, 12);
    m.stone([0, 0.9, -0.06], [0.13, 0.12, 0.2], 0xff6725);
  }
  if (kind === 6)
    for (const side of [-1, 1]) {
      m.stone([0.49 * side, 0.67, -0.28], [0.202, 0.115, 0.576], 0xff72b0, [
        -0.48,
        -side * 0.55,
        side * 0.3,
      ]);
      m.stone([0.52 * side, 0.61, 0.02], [0.175, 0.088, 0.31], 0xffba56, [-0.28, -side * 1.23, 0]);
    }
  if (kind === 3 || kind === 6) {
    m.tube([0, 0.787, 0], 0.335, 0.264, 0.18, 0xff9e0f);
    for (let j = 0; j < 6; j++)
      m.tube(
        [0.237 * Math.cos((j * tau) / 6), 0.971, 0.237 * Math.sin((j * tau) / 6)],
        0,
        0.134,
        0.293,
        0xffe33d,
        5,
      );
  }
  const body = m.mesh();
  body.castShadow = false;
  const s = new Model();
  s.shadow(0, 0.088, 0, 0.734, 0.738, 0.62);
  const group = new T.Group();
  group.add(s.mesh(shade), body);
  return { group, body };
}
