import * as T from "three";
import type { Site } from "./routes.ts";
import { X, Y } from "./routes.ts";

const cube = new T.BoxGeometry().toNonIndexed();
const rock = new T.DodecahedronGeometry(0.54);
const oct = new T.IcosahedronGeometry(0.58);
const pipes = new Map<string, T.BufferGeometry>();
const mat = new T.MeshLambertMaterial({
  vertexColors: true,
  side: T.DoubleSide,
});
type Tint = number | string | T.Color;
type XYZ = [number, number, number];
const v = new T.Vector3(),
  c = new T.Color(),
  e = new T.Euler(),
  tr = new T.Matrix4(),
  q = new T.Quaternion(),
  u = new T.Vector3(),
  scale = new T.Vector3();
// Bake each rigid miniature into one mesh, including face normals and paint.
export class Model {
  p: number[] = [];
  rgb: number[] = [];
  geo(
    source: T.BufferGeometry,
    col: Tint,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    const a = source.attributes.position;
    c.set(col);
    tr.compose(
      u.set(x, y, z),
      q.setFromEuler(e.set(rx, ry, rz)),
      scale.set(w, h, d),
    );
    for (let i = 0; i < a.count; i++) {
      v.fromBufferAttribute(a, i).applyMatrix4(tr);
      this.p.push(v.x, v.y, v.z);
      this.rgb.push(c.r, c.g, c.b);
    }
  }
  box(
    col: Tint,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rz = 0,
    ry = 0,
    rx = 0,
  ) {
    this.geo(cube, col, x, y, z, w, h, d, rx, ry, rz);
  }
  orb(
    col: Tint,
    x: number,
    y: number,
    z: number,
    w: number,
    h = w,
    d = w,
    rough = false,
  ) {
    this.geo(rough ? oct : rock, col, x, y, z, w, h, d);
  }
  tube(
    col: Tint,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    ratio = 1,
    n = 10,
    rx = 0,
    rz = 0,
  ) {
    const key = ratio + "-" + n;
    if (!pipes.has(key))
      pipes.set(key, new T.CylinderGeometry(ratio, 1, 1, n).toNonIndexed());
    this.geo(pipes.get(key)!, col, x, y, z, r, h, r, rx, 0, rz);
  }
  line(
    col: Tint,
    x: number,
    y: number,
    z: number,
    b: number,
    a: number,
    t: number,
    w: number,
  ) {
    const l = Math.hypot(a - y, b - x, t - z);
    this.box(
      col,
      (b + x) / 2,
      (a + y) / 2,
      (z + t) / 2,
      l,
      w,
      w,
      Math.atan2(a - y, Math.hypot(b - x, t - z)),
      -Math.atan2(t - z, b - x),
    );
  }
  tri(col: Tint, a: XYZ, b: XYZ, d: XYZ) {
    c.set(col);
    for (const i of [a, b, d]) {
      this.p.push(...i);
      this.rgb.push(c.r, c.g, c.b);
    }
  }
  mesh(material = mat) {
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(this.p, 3));
    geo.setAttribute("color", new T.Float32BufferAttribute(this.rgb, 3));
    geo.computeVertexNormals();
    const mesh = new T.Mesh(geo, material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
}
export function random(seed: number) {
  let state = (72173 + seed * 1009) >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
export const ink = 0x213046,
  iron = 0x405067,
  cream = 0xfff1c9,
  gold = 0xffb836,
  red = 0xe64331,
  mint = 0x2dbfaf;
export const paints = [red, 0x13ac94, 0xffbc25, 0x865ae3, 0xe95294];
export function rollingStock(car: number, heavy: boolean, paint: number) {
  const m = new Model(),
    t = paints[paint],
    brass = 0xffba42;
  m.box(ink, 0, 0.195, 0, 1.04, 0.09, 0.49);
  m.box(car ? 0xac5835 : red, 0, 0.256, 0, 1.065, 0.07, 0.535);
  m.box(ink, -0.57, 0.18, 0, 0.18, 0.06, 0.07);
  for (const i of [-1, 1]) {
    m.box(iron, i * 0.55, 0.21, 0, 0.045, 0.075, 0.38);
    m.box(gold, 0, 0.28, i * 0.27, 1.04, 0.018, 0.014);
  }
  if (!car) {
    // Boiler, brass bands, smokebox, working headlight and whistle.
    m.tube(t, 0.146, 0.464, 0, 0.21, 0.636, 1, 16, 0, Math.PI / 2);
    for (const x of [-0.08, 0.19, 0.364])
      m.tube(brass, x, 0.464, 0, 0.219, 0.027, 1, 16, 0, Math.PI / 2);
    m.tube(ink, 0.452, 0.464, 0, 0.217, 0.105, 1, 16, 0, Math.PI / 2);
    m.tube(iron, 0.51, 0.464, 0, 0.156, 0.018, 1, 12, 0, Math.PI / 2);
    m.tube(gold, 0.54, 0.47, 0, 0.075, 0.076, 1, 12, 0, Math.PI / 2);
    m.tube(0xfffcbb, 0.586, 0.47, 0, 0.061, 0.04, 1, 12, 0, Math.PI / 2);
    m.tube(ink, 0.325, 0.735, 0, 0.069, 0.235, 1.25);
    m.tube(ink, 0.325, 0.86, 0, 0.085, 0.096, 1.55);
    m.tube(brass, 0.325, 0.91, 0, 0.134, 0.035);
    m.tube(brass, 0.034, 0.691, 0, 0.077, 0.1);
    m.orb(brass, 0.034, 0.747, 0, 0.16, 0.096, 0.16);
    m.box(t, -0.325, 0.5, 0, 0.394, 0.45, 0.495);
    m.box(ink, -0.325, 0.637, 0, 0.39, 0.206, 0.51);
    for (const i of [-1, 1]) {
      for (const x of [-0.41, -0.246]) {
        m.box(brass, x, 0.638, i * 0.26, 0.137, 0.183, 0.02);
        m.box(0x7cdbe2, x, 0.638, i * 0.274, 0.108, 0.147, 0.013);
        m.box(cream, x, 0.683, i * 0.281, 0.105, 0.025, 0.006);
      }
      m.box(ink, -0.328, 0.396, i * 0.26, 0.21, 0.098, 0.017);
      m.box(brass, -0.328, 0.396, i * 0.272, 0.147, 0.04, 0.022);
      m.line(brass, -0.115, 0.508, i * 0.238, 0.435, 0.508, i * 0.238, 0.021);
      for (let k = 0; k < 3; k++)
        m.box(red, 0.585, 0.165, 0.09 * i * k, 0.038, 0.207, 0.045, 0.53);
    }
    m.box(ink, -0.32, 0.79, 0, 0.51, 0.076, 0.605);
    m.box(iron, -0.32, 0.84, 0, 0.425, 0.037, 0.57);
    m.box(gold, -0.32, 0.757, 0, 0.5, 0.02, 0.606);
  } else if (heavy || car % 3 === 1) {
    const body = heavy ? 0xb34730 : 0x168a93;
    m.box(body, 0, 0.49, 0, 0.94, 0.41, 0.47);
    m.box(ink, 0, 0.728, 0, 1, 0.068, 0.51);
    for (const i of [-1, 1]) {
      m.box(cream, 0, 0.395, 0.24 * i, 0.944, 0.058, 0.018);
      for (let j = -2; j <= 2; j++) {
        m.box(
          heavy ? iron : gold,
          j * 0.18,
          0.56,
          0.25 * i,
          0.148,
          0.157,
          0.017,
        );
        if (!heavy)
          m.box(0xffec9d, j * 0.18, 0.57, 0.26 * i, 0.115, 0.109, 0.019);
        else m.box(ink, j * 0.18, 0.56, 0.27 * i, 0.104, 0.12, 0.021);
      }
    }
  } else if (car % 3 === 2) {
    for (let i = -1; i <= 1; i++)
      for (let j = 0; j < 2; j++) {
        m.tube(
          0xa65b34,
          0,
          0.37 + j * 0.153,
          i * 0.153,
          0.08,
          0.96,
          1,
          8,
          0,
          Math.PI / 2,
        );
        m.tube(
          0xffc572,
          0,
          0.37 + j * 0.153,
          i * 0.153,
          0.062,
          0.966,
          1,
          8,
          0,
          Math.PI / 2,
        );
      }
    for (const i of [-1, 1])
      m.box(iron, i * 0.31, 0.467, 0, 0.045, 0.374, 0.51);
  } else {
    m.tube(cream, 0, 0.51, 0, 0.22, 0.9, 1, 14, 0, Math.PI / 2);
    for (const i of [-1, 1])
      m.tube(mint, i * 0.286, 0.51, 0, 0.23, 0.075, 1, 14, 0, Math.PI / 2);
    m.box(iron, 0, 0.744, 0, 0.23, 0.06, 0.186);
  }
  return m.mesh();
}
export function wheels() {
  const m = new Model();
  for (const i of [-1, 1]) {
    m.tube(ink, 0, 0, i * 0.211, 0.142, 0.078, 1, 16, Math.PI / 2);
    m.tube(0xb92e26, 0, 0, i * 0.253, 0.106, 0.015, 1, 14, Math.PI / 2);
    m.tube(gold, 0, 0, i * 0.27, 0.036, 0.026, 1, 12, Math.PI / 2);
    for (let j = 0; j < 4; j++)
      m.box(0xff8951, 0, 0, i * 0.269, 0.2, 0.011, 0.01, (Math.PI * j) / 4);
  }
  return m.mesh();
}
export function track() {
  const m = new Model();
  m.box(0x6c4041, 0.5, -0.065, 0, 1, 0.1, 0.53);
  for (let j = 0; j < 6; j++)
    m.box(
      j % 2 ? 0xc88047 : 0xe59d53,
      (j + 0.5) / 6,
      0.001,
      0,
      0.128,
      0.065,
      0.72,
    );
  for (const z of [-0.202, 0.202]) {
    m.box(ink, 0.5, 0.05, z, 1, 0.066, 0.061);
    m.box(0xc3e4e5, 0.5, 0.086, z, 1, 0.015, 0.066);
    m.box(iron, 0.5, -0.058, z * 1.38, 1, 0.084, 0.046);
  }
  return m.mesh();
}
export const palettes = [
  {
    sky: 0x328fee,
    haze: 0xffefb2,
    fog: 0x90d6ea,
    pine: 0x117464,
    tip: 0x50ac5d,
    grass: 0xaccb46,
    leaf: 0xff9c29,
    cliff: 0x445371,
    ridge: 0x4285ac,
    water: 0x008fa2,
    sun: 0xffffcc,
  },
  {
    sky: 0x6b62c9,
    haze: 0xffba72,
    fog: 0xf59387,
    pine: 0x992e38,
    tip: 0xea5425,
    grass: 0xe89933,
    leaf: 0xffca27,
    cliff: 0x64405c,
    ridge: 0xb06072,
    water: 0x35699b,
    sun: 0xffdb58,
  },
  {
    sky: 0x145093,
    haze: 0xbdffef,
    fog: 0x98d6ed,
    pine: 0x145881,
    tip: 0x6badd6,
    grass: 0xe3faff,
    leaf: 0xf5feff,
    cliff: 0x354772,
    ridge: 0x4b83ae,
    water: 0x2769af,
    sun: 0xfffbe8,
  },
  {
    sky: 0x130e43,
    haze: 0xca5481,
    fog: 0x805bad,
    pine: 0x203760,
    tip: 0x068682,
    grass: 0x59897c,
    leaf: 0xe8415a,
    cliff: 0x35345e,
    ridge: 0x42347a,
    water: 0x233e86,
    sun: 0xfff6a9,
  },
];
export function scenery(s: Site) {
  const R = random(s.seed),
    p = palettes[s.biome],
    snow = s.biome === 2,
    night = s.biome === 3;
  const m = new Model(),
    distance = new Model(),
    n = s.n;
  const pick = (...a: number[]) => a[Math.floor(R() * a.length)];
  const shade = (a: number, t: number) => new T.Color(a).multiplyScalar(t);
  function tree(x: number, y: number, z: number, h: number, leaf = false) {
    m.tube(0x683e38, x, y + h * 0.247, z, h * 0.05, h * 0.52, 0.72, 5);
    if (leaf) {
      m.orb(p.leaf, x, y + h * 0.667, z, h * 0.49, h * 0.72, h * 0.55, true);
      m.orb(
        shade(p.leaf, 0.76),
        x + h * 0.15,
        y + h * 0.52,
        z,
        h * 0.38,
        h * 0.43,
        h * 0.46,
        true,
      );
    } else {
      const k = 0.6 + R() * 0.6;
      for (let j = 0; j < 3; j++)
        m.tube(
          snow && j > 0 ? p.grass : shade(j ? p.tip : p.pine, k),
          x,
          y + h * (0.43 + j * 0.195),
          z,
          h * (0.247 - 0.042 * j),
          h * 0.47,
          0,
          7,
        );
    }
  }
  function house(x: number, y: number, z: number, h: number) {
    const body = pick(cream, 0xffb84a, 0xeb6b43, 0x6dc5ba);
    const roof = pick(red, 0x265172, 0xd0312a);
    m.box(body, x, y + h * 0.38, z, h * 0.91, h * 0.77, h * 0.77);
    for (const i of [-1, 1]) {
      m.box(
        snow ? cream : roof,
        x + i * h * 0.255,
        y + h * 0.87,
        z,
        h * 0.61,
        h * 0.11,
        h * 0.98,
        -i * 0.53,
      );
      for (const j of [0.26, 0.58]) {
        m.box(
          ink,
          x + i * h * 0.24,
          y + h * j,
          z + h * 0.398,
          h * 0.179,
          h * 0.215,
          h * 0.029,
        );
        m.box(
          0xffe98c,
          x + i * h * 0.24,
          y + h * j,
          z + h * 0.42,
          h * 0.119,
          h * 0.16,
          h * 0.023,
        );
      }
    }
    m.tri(
      body,
      [x - 0.45 * h, y + h * 0.75, z + h * 0.39],
      [x + 0.45 * h, y + h * 0.75, z + h * 0.39],
      [x, y + h * 1.05, z + h * 0.39],
    );
    m.box(iron, x - h * 0.27, y + h * 0.997, z, h * 0.129, h * 0.442, h * 0.14);
  }
  for (const sign of [-1, 1]) {
    const edge = sign > 0 ? n : 0;
    // Weathered basalt columns with a grass lip and small scree ledges.
    for (let j = 0; j < 17; j++)
      for (let k = 0; k < 6; k++) {
        const d = 0.5 + j * 0.71;
        const x = edge + sign * (d + R() * 0.11);
        const z = 0.74 - k * 0.704 + R() * 0.21;
        const top =
          k < 2
            ? -0.175 - R() * 0.089
            : k === 2
              ? -0.12
              : (0.08 + R() * 0.54) * Math.min(1, d * 0.6);
        const r = 0.54 + R() * 0.1;
        m.tube(
          shade(p.cliff, 0.45 + R() * 0.56),
          x,
          top - 2.41,
          z,
          r,
          4.8,
          1,
          6,
        );
        m.tube(
          shade(p.cliff, 1.12 + R() * 0.65),
          x,
          top - 0.37,
          z,
          r * 1.014,
          0.38 + R() * 0.65,
          1,
          6,
        );
        m.tube(0x85503d, x, top - 0.112, z, r * 1.026, 0.207, 1, 6);
        m.tube(
          shade(p.grass, 0.76 + R() * 0.4),
          x,
          top,
          z,
          r * 1.038,
          0.118,
          1,
          6,
        );
        if (k >= 3) {
          if (k === 3 && j % 4 === 3) house(x, top, z, 0.78 + R() * 0.42);
          else if (j !== 1 || sign < 0)
            tree(x, top, z, 0.64 + R() * 1.53, R() < 0.24);
        }
        if (k === 0) {
          for (let i = 0; i < 5; i++) {
            const a = R();
            m.orb(
              a < 0.4 ? p.pine : p.tip,
              x + R() * 0.54 - 0.27,
              top + 0.085,
              z + R() * 0.22,
              0.235,
              0.24 * a + 0.06,
              0.25,
              true,
            );
            if (a < 0.5)
              m.orb(
                i % 2 ? gold : cream,
                x + R() * 0.513 - 0.26,
                top + 0.19,
                z + 0.13,
                0.083,
                0.083,
                0.08,
                true,
              );
          }
          for (let i = 0; i < 2; i++)
            m.orb(
              shade(p.cliff, 0.5 + R()),
              x,
              -1 - R() * 1.7,
              z + 0.39,
              R() * 0.54 + 0.3,
              R() * 0.97 + 0.25,
              0.45,
              true,
            );
        }
      }
    m.box(iron, edge + sign * 6, -0.097, 0, 12, 0.14, 0.8);
    for (let j = 0; j < 12; j++) {
      const t = track();
      const attr = t.geometry.attributes;
      const off = edge + sign * j + (sign < 0 ? -1 : 0);
      for (let i = 0; i < attr.position.count; i++) {
        m.p.push(
          attr.position.getX(i) + off,
          attr.position.getY(i),
          attr.position.getZ(i),
        );
        m.rgb.push(attr.color.getX(i), attr.color.getY(i), attr.color.getZ(i));
      }
      t.geometry.dispose();
    }
    for (let j = 0; j < 3; j++) {
      const x = edge + sign * (1.82 + j * 3.32);
      m.box(0x633833, x, 0.658, -0.68, 0.065, 1.68, 0.08);
      m.box(0x8a4a2b, x, 1.36, -0.68, 0.093, 0.07, 0.62);
      for (const side of [-1, 1]) {
        const z = -0.68 + side * 0.236;
        m.tube(mint, x, 1.43, z, 0.054, 0.115);
        for (let a = 0; a < 8; a++) {
          const h = (i: number) => 1.46 - 0.29 * Math.sin((i * Math.PI) / 8);
          m.line(
            ink,
            x + sign * a * 0.415,
            h(a),
            z,
            x + sign * (a + 1) * 0.415,
            h(a + 1),
            z,
            0.014,
          );
        }
      }
    }
    // Signal post
    const x = edge + sign * 0.39;
    m.box(ink, x, 0.359, -0.49, 0.046, 0.91, 0.051);
    m.box(ink, x, 0.801, -0.49, 0.156, 0.33, 0.127);
    for (const a of [-1, 1])
      m.tube(
        a > 0 ? red : 0x75ffd1,
        x,
        0.803 + a * 0.072,
        -0.416,
        0.053,
        0.035,
        1,
        10,
        Math.PI / 2,
      );
    m.box(cream, edge + sign * 0.125, -0.31, 0, 0.31, 0.371, 1.02);
  }
  const lx = n + 1.04,
    lz = -1.974;
  for (let j = 0; j < 5; j++)
    m.tube(
      j % 2 ? red : cream,
      lx,
      0.34 + j * 0.43,
      lz,
      0.417 - j * 0.034,
      0.435,
      0.92,
      12,
    );
  m.tube(ink, lx, 2.284, lz, 0.389, 0.103);
  m.tube(0xffcc51, lx, 2.493, lz, 0.216, 0.38);
  for (let j = 0; j < 8; j++) {
    const x = Math.sin(j * 0.7854),
      z = Math.cos(j * 0.7854);
    m.tube(ink, lx + x * 0.226, 2.49, lz + z * 0.226, 0.02, 0.398);
  }
  m.tube(red, lx, 2.776, lz, 0.346, 0.26, 0.12);
  m.tube(gold, lx, 2.981, lz, 0.017, 0.187);
  m.box(red, lx + 0.139, 3.025, lz, 0.28, 0.124, 0.027);
  // Piers and metal mooring towers
  for (const i of s.anchors) {
    const x = X(i),
      y = Y(i);
    if (!y && (x === 0 || x === n)) continue;
    if (!y) {
      m.tube(0x778296, x, -1.704, 0, 0.375, 3.41, 0.61, 8);
      for (let j = 0; j < 5; j++)
        m.box(iron, x, -0.39 - j * 0.523, 0, 0.536 + j * 0.038, 0.073, 0.879);
      m.box(cream, x, -0.136, 0, 0.55, 0.239, 1);
    } else if (y < 0) {
      m.box(iron, x, y, 0, 0.32, 0.32, 0.71);
      m.tube(gold, x, y, 0.4, 0.125, 0.11, 1, 8, Math.PI / 2);
    } else {
      for (const side of [-1, 1]) {
        const z = 0.46 * side;
        for (const a of [-1, 1])
          m.box(iron, x + a * 0.151, y / 2, z, 0.088, y, 0.127);
        for (let j = 0; j < 5; j++)
          m.line(
            0xbb5641,
            x - 0.15,
            j * 0.4,
            z,
            x + 0.15,
            j * 0.4 + 0.4,
            z,
            0.08,
          );
      }
      m.box(gold, x, 2, 0, 0.486, 0.177, 1.114);
      m.tube(red, x, 2.17, 0, 0.075, 0.18);
      if (x !== 0 && x !== n) m.box(iron, x, -1.59, -0.48, 0.463, 3.15, 0.31);
    }
  }
  for (let k = 0; k < 3; k++) {
    const z = -23 + k * 6;
    for (let i = -12; i <= 12; i++) {
      const x = n / 2 + i * 2.47 + R() * 1.35;
      const h =
        (k === 0 ? 4 : k === 1 ? 2.8 : 1.4) + R() * (k === 2 ? 2.2 : 3.6);
      const width = 6.6 + R() * 5.7;
      const summit: XYZ = [x, h - 4.23 + z * 0.165, z],
        base = -6 + z * 0.22;
      const foot = (t: number): XYZ => [
        x + width * t,
        base,
        z + (0.95 - Math.abs(t)) * (1 + R() * 3),
      ];
      let a = foot(-1);
      for (let j = 1; j <= 5; j++) {
        const b = foot(j * 0.4 - 1);
        distance.tri(
          shade(
            p.ridge,
            (k === 0 ? 1.06 : 1.13 - k * 0.19) * (0.62 + R() * 0.52),
          ),
          summit,
          a,
          b,
        );
        if (k === 0 || (snow && k === 1)) {
          const cap = (pt: XYZ, d: number): XYZ => [
            x + (pt[0] - x) * d,
            summit[1] + (base - summit[1]) * d,
            z + (pt[2] - z) * d + 0.035,
          ];
          distance.tri(
            0xfff5f3,
            [x, summit[1], z + 0.04],
            cap(a, 0.16 + R() * 0.21),
            cap(b, 0.16 + R() * 0.21),
          );
        }
        a = b;
      }
    }
  }
  for (let i = 0; i < 78; i++) {
    const x = n / 2 + (R() - 0.5) * 33,
      z = -5.8 - R() * 4;
    distance.orb(p.ridge, x, -2.775, z, 2.7 + R(), 1.25 + R(), 2.24, true);
    for (let j = 0; j < 4; j++)
      distance.tube(
        p.pine,
        x + R() * 1.4,
        -1.923,
        z,
        0.21,
        0.34 + R() * 1.39,
        0,
        5,
      );
  }
  for (let i = 0; i < 20; i++) {
    const x = (R() - 0.5) * 59,
      z = -18 - R() * 13,
      y = 1.1 + R() * 4.5 + z * 0.174;
    for (let j = -2; j <= 2; j++)
      distance.orb(
        night ? 0xca8da7 : cream,
        x + j * 1.18,
        y,
        z,
        2.53,
        0.31 + (2 - Math.abs(j)) * 0.61 * R(),
        1.5,
      );
  }
  const far = distance.mesh();
  far.castShadow = far.receiveShadow = false;
  return { ground: m.mesh(), far };
}
