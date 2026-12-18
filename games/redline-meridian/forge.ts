import * as T from "three";
import type { Bandit } from "./story.ts";
import type { Prop } from "./road.ts";

const half = Math.PI / 2;
const roll = new T.Euler();
const shape = new T.Matrix4();
const scale = new T.Vector3();
const origin = new T.Vector3();
const orientation = new T.Quaternion();
const normal = new T.Matrix3();
const up = new T.Vector3(0, 1, 0);
const point = new T.Vector3();
const cube = new T.BoxGeometry().toNonIndexed();
const cylinders = new Map<number, T.BufferGeometry>();
const tint = new T.Color();

// Bake each model down to a single draw call. The fourth channel stores
// the surface finish, from matte (0) to chrome (1) or a running light (2).
export class Forge {
  xyz: number[] = [];
  normals: number[] = [];
  rgba: number[] = [];
  stamp(
    g: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number,
    metal = 0,
    q = orientation,
  ) {
    shape.compose(origin.set(x, y, z), q, scale.set(w, h, d));
    normal.getNormalMatrix(shape);
    tint.setHex(c);
    const { position: p, normal: n } = g.attributes;
    for (let i = 0; i < p.count; i++) {
      point.fromBufferAttribute(p, i).applyMatrix4(shape);
      this.xyz.push(point.x, point.y, point.z);
      point.fromBufferAttribute(n, i).applyNormalMatrix(normal);
      this.normals.push(point.x, point.y, point.z);
      this.rgba.push(tint.r, tint.g, tint.b, metal);
    }
  }
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number,
    metal = 0,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    this.stamp(
      cube,
      x,
      y,
      z,
      w,
      h,
      d,
      c,
      metal,
      orientation.setFromEuler(roll.set(rx, ry, rz)),
    );
  }
  rod(
    x: number,
    y: number,
    z: number,
    r: number,
    len: number,
    c: number,
    metal = 0,
    rx = 0,
    rz = 0,
    n = 10,
    q?: T.Quaternion,
  ) {
    if (!cylinders.has(n))
      cylinders.set(n, new T.CylinderGeometry(1, 1, 1, n).toNonIndexed());
    this.stamp(
      cylinders.get(n)!,
      x,
      y,
      z,
      r,
      len,
      r,
      c,
      metal,
      q ?? orientation.setFromEuler(roll.set(rx, 0, rz)),
    );
  }
  beam(
    x: number,
    y: number,
    z: number,
    u: number,
    v: number,
    t: number,
    r: number,
    c: number,
    metal = 0,
    n = 6,
  ) {
    const dir = new T.Vector3(u - x, v - y, t - z);
    this.rod(
      (u + x) / 2,
      (v + y) / 2,
      (t + z) / 2,
      r,
      dir.length(),
      c,
      metal,
      0,
      0,
      n,
      orientation.setFromUnitVectors(up, dir.normalize()),
    );
  }
  quad(
    a: number[],
    b: number[],
    c: number[],
    d: number[],
    color: number,
    metal = 0,
  ) {
    const A = new T.Vector3().fromArray(a),
      B = new T.Vector3().fromArray(b),
      C = new T.Vector3().fromArray(c);
    const v = B.sub(A).cross(C.sub(A)).normalize();
    tint.setHex(color);
    for (const p of [a, b, c, a, c, d]) {
      this.xyz.push(...p);
      this.normals.push(v.x, v.y, v.z);
      this.rgba.push(tint.r, tint.g, tint.b, metal);
    }
  }
  bake() {
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(this.xyz, 3));
    geo.setAttribute("normal", new T.Float32BufferAttribute(this.normals, 3));
    geo.setAttribute("finish", new T.Float32BufferAttribute(this.rgba, 4));
    return geo;
  }
}

const carbon = 0x171923,
  black = 0x080d19,
  tire = 0x18161c,
  metal = 0x68667a,
  steel = 0xbeb6ad,
  glass = 0x193455,
  cream = 0xffefcc,
  red = 0xff2815,
  amber = 0xffba39,
  cyan = 0x15faff,
  blue = 0x0e59dc;

export function wheel() {
  const f = new Forge();
  f.rod(0, 0, 0, 0.505, 0.49, tire, 0.08, 0, half, 40);
  f.rod(0, 0, 0, 0.465, 0.525, 0x221f25, 0.09, 0, half, 40);
  f.rod(0, 0, 0, 0.37, 0.54, 0x1b1718, 0.28, 0, half, 36);
  f.rod(0, 0, 0, 0.341, 0.55, steel, 0.81, 0, half, 36);
  f.rod(0, 0, 0, 0.314, 0.565, carbon, 0.57, 0, half, 36);
  f.rod(0, 0, 0, 0.26, 0.572, metal, 0.61, 0, half, 36);
  f.rod(0, 0, 0, 0.23, 0.578, black, 0.13, 0, half, 36);
  f.rod(0, 0, 0, 0.119, 0.61, 0xce5c1c, 0.75, 0, half, 20);
  f.rod(0, 0, 0, 0.072, 0.64, black, 0.34, 0, half, 8);
  for (let j = 0; j < 40; j++) {
    const a = (j * Math.PI) / 20,
      cos = Math.cos(a),
      sin = Math.sin(a);
    for (const side of [-1, 1])
      f.box(
        side * 0.135,
        cos * 0.496,
        sin * 0.496,
        0.235,
        0.029,
        0.041,
        0x211e1e,
        0.06,
        a,
        0.28 * side,
      );
    if (j % 5 === 0) {
      f.box(
        0,
        cos * 0.197,
        sin * 0.197,
        0.593,
        0.246,
        0.046,
        0xaca092,
        0.92,
        a + 0.21,
      );
      f.rod(0, cos * 0.098, sin * 0.098, 0.017, 0.643, steel, 0.88, 0, half, 6);
    }
  }
  return f.bake();
}

export function jackal() {
  const f = new Forge();
  // Each station describes a transverse section of the fastback. The wide
  // quarters taper toward the grille and wrap around the rear lamp recess.
  const stations = [
    [-2.46, 0.98, 0.99],
    [-2.37, 1.145, 1.123],
    [-2.14, 1.2, 1.175],
    [-1.59, 1.235, 1.22],
    [-1.11, 1.172, 1.202],
    [-0.89, 1.161, 1.186],
    [-0.36, 1.172, 1.176],
    [0.57, 1.176, 1.176],
    [0.97, 1.217, 1.21],
    [1.53, 1.261, 1.257],
    [2.05, 1.238, 1.245],
    [2.34, 1.204, 1.208],
    [2.433, 1.151, 1.147],
  ];
  f.box(0, 0.448, 0.01, 1.67, 0.46, 4.63, carbon, 0.26);
  for (const side of [-1, 1]) {
    let previous: number[][] = [];
    for (const [z, w, h] of stations) {
      const section = [
        [0, h + 0.019, z],
        [0.224 * side, h + 0.016, z],
        [0.252 * side, h + 0.016, z],
        [0.283 * side, h + 0.014, z],
        [side * w * 0.73, h, z],
        [side * w * 0.87, h + 0.038, z],
        [side * w * 0.965, h + 0.012, z],
        [side * w, h - 0.042, z],
        [side * w, h - 0.145, z],
        [side * w * 0.984, h - 0.18, z],
        [side * w * 0.945, 0.68, z],
        [side * w * 0.871, 0.43, z],
        [side * 0.7, 0.347, z],
        [0, 0.347, z],
      ];
      const panels = [
        cream,
        blue,
        cream,
        blue,
        blue,
        0x1e75ef,
        blue,
        blue,
        0x2879fa,
        blue,
        0x07317e,
        carbon,
        black,
      ];
      if (previous.length)
        for (let i = 0; i < panels.length; i++)
          f.quad(
            previous[i],
            previous[i + 1],
            section[i + 1],
            section[i],
            panels[i],
            i >= 11 ? 0.22 : 0.55,
          );
      previous = section;
    }
    // Unbroken window line from the A-pillar to the sail panel.
    const a = [side * 1.069, 1.201, -1.115],
      b = [side * 0.871, 1.713, -0.417],
      c = [side * 0.876, 1.711, 0.743],
      d = [side * 1.076, 1.247, 1.623];
    f.quad(a, b, c, d, 0x0f1926, 0.86);
    f.quad(
      c,
      d,
      [side * 1.12, 1.24, 1.84],
      [side * 0.91, 1.68, 0.78],
      blue,
      0.72,
    );
    f.beam(
      side * 1.07,
      1.206,
      -1.115,
      side * 0.877,
      1.72,
      -0.417,
      0.051,
      blue,
      0.62,
    );
    f.beam(
      side * 0.877,
      1.72,
      -0.417,
      side * 0.882,
      1.712,
      0.753,
      0.048,
      blue,
      0.66,
    );
    f.beam(
      side * 0.882,
      1.712,
      0.753,
      side * 1.08,
      1.241,
      1.648,
      0.071,
      blue,
      0.63,
    );
    f.beam(
      side * 0.893,
      1.694,
      0.361,
      side * 1.085,
      1.191,
      0.561,
      0.046,
      carbon,
      0.55,
    );
    f.beam(
      side * 1.092,
      1.209,
      -1.123,
      side * 1.107,
      1.25,
      1.65,
      0.026,
      steel,
      0.78,
    );
    f.box(side * 1.158, 1.058, 0.536, 0.056, 0.051, 0.239, steel, 0.93);
    f.box(side * 1.195, 0.493, 0.03, 0.113, 0.1, 1.905, black, 0.38);
    for (const y of [0.574, 0.726])
      f.beam(side * 1.182, y, -0.85, side * 1.182, y, 0.91, 0.035, metal, 0.8);
    f.beam(
      side * 1.02,
      1.253,
      -0.727,
      side * 1.287,
      1.346,
      -0.748,
      0.036,
      metal,
      0.73,
    );
    f.box(side * 1.297, 1.357, -0.76, 0.259, 0.146, 0.134, blue, 0.76);
    f.box(side * 1.297, 1.357, -0.687, 0.238, 0.119, 0.014, steel, 0.99);
    for (const rear of [-1, 1]) {
      // Segmented fender flares with an inner dark lip and visible fasteners.
      const axle = 1.525 * rear;
      for (let j = 0; j < 16; j++) {
        const a = ((j - 8) * Math.PI) / 16,
          b = ((j - 7) * Math.PI) / 16;
        const p = (angle: number, r: number, width: number) => [
          side * width,
          0.509 + Math.cos(angle) * r,
          axle + Math.sin(angle) * r,
        ];
        f.quad(
          p(a, 0.55, 1.366),
          p(b, 0.55, 1.366),
          p(b, 0.72, 1.366),
          p(a, 0.72, 1.366),
          carbon,
          0.19,
        );
        f.quad(
          p(a, 0.72, 1.367),
          p(b, 0.72, 1.367),
          p(b, 0.746, 1.13),
          p(a, 0.746, 1.13),
          blue,
          0.61,
        );
        if (j % 3 === 1)
          f.rod(
            side * 1.372,
            0.51 + Math.cos(a) * 0.655,
            axle + Math.sin(a) * 0.655,
            0.021,
            0.016,
            steel,
            0.86,
            0,
            half,
            6,
          );
      }
    }
    const gun = side * 1.15;
    f.rod(gun, 1.27, -1.41, 0.139, 0.63, carbon, 0.58, half);
    f.rod(gun, 1.27, -1.64, 0.145, 0.076, amber, 0.7, half);
    for (let j = 0; j < 5; j++) {
      const theta = (j * 2 * Math.PI) / 5;
      f.rod(
        gun + 0.07 * Math.cos(theta),
        1.27 + 0.07 * Math.sin(theta),
        -2.13,
        0.034,
        0.92,
        metal,
        0.73,
        half,
        0,
        6,
      );
    }
    f.rod(gun, 1.27, -2.48, 0.113, 0.127, black, 0.8, half);
    f.rod(gun, 1.27, -2.565, 0.123, 0.056, steel, 0.84, half);
    f.rod(gun, 1.27, -2.606, 0.095, 0.036, black, 0, half, 0, 16);
  }
  f.quad(
    [-1.07, 1.2, -1.115],
    [1.07, 1.2, -1.115],
    [0.871, 1.711, -0.417],
    [-0.871, 1.711, -0.417],
    0x12253a,
    0.795,
  );
  f.quad(
    [-0.876, 1.711, 0.743],
    [0.876, 1.711, 0.743],
    [1.076, 1.249, 1.637],
    [-1.076, 1.249, 1.637],
    0x0a1626,
    0.87,
  );
  f.box(0, 1.715, 0.162, 1.757, 0.062, 1.194, blue, 0.62);
  f.box(0, 1.751, 0.162, 0.455, 0.013, 1.194, cream, 0.43);
  for (const side of [-1, 1])
    f.box(side * 0.269, 1.751, 0.162, 0.032, 0.013, 1.194, cream, 0.43);
  for (let j = 0; j < 6; j++) {
    const z = 1.65 - j * 0.151;
    f.box(
      0,
      1.296 + j * 0.078,
      z,
      2.083 - j * 0.057,
      0.035,
      0.146,
      carbon,
      0.56,
      0.197,
    );
    for (const x of [-0.5, 0.5])
      f.box(x, 1.31 + j * 0.078, z, 0.049, 0.041, 0.144, metal, 0.64, 0.197);
  }
  // Blower and front brush bar.
  f.box(0, 1.32, -1.68, 0.63, 0.261, 0.76, carbon, 0.44);
  f.box(0, 1.55, -1.68, 0.75, 0.228, 0.601, metal, 0.72);
  for (const j of [-1, 0, 1]) {
    f.rod(j * 0.225, 1.56, -1.99, 0.108, 0.145, steel, 0.92, half, 0, 24);
    f.rod(j * 0.225, 1.56, -2.068, 0.087, 0.01, black, 0.1, half, 0, 24);
    f.box(j * 0.225, 1.56, -2.081, 0.164, 0.017, 0.03, metal, 0.85);
  }
  f.box(0, 0.781, -2.372, 2.235, 0.734, 0.179, blue, 0.61);
  f.box(0, 0.879, -2.471, 2.324, 0.417, 0.044, black, 0.06);
  for (let i = 0; i < 7; i++)
    f.box(0, 0.719 + 0.049 * i, -2.515, 0.99, 0.02, 0.08, metal, 0.68);
  f.box(0, 0.56, -2.459, 2.365, 0.174, 0.181, carbon, 0.83);
  f.box(0, 0.385, -2.413, 2.42, 0.112, 0.323, carbon, 0.34);
  for (let n = -4; n <= 4; n++)
    f.box(n * 0.248, 0.566, -2.559, 0.129, 0.054, 0.023, black);
  for (const side of [-1, 1]) {
    for (const x of [0.67, 1]) {
      f.rod(side * x, 0.9, -2.487, 0.17, 0.09, steel, 0.8, half, 0, 28);
      f.rod(side * x, 0.9, -2.542, 0.141, 0.064, amber, 2, half, 0, 28);
    }
    f.beam(
      side * 0.67,
      0.42,
      -2.63,
      side * 0.48,
      0.87,
      -2.63,
      0.055,
      steel,
      0.72,
    );
  }
  f.rod(0, 0.87, -2.63, 0.053, 1, steel, 0.72, 0, half);
  // Recessed tail panel, triple light housings, registration plate.
  f.box(0, 0.696, 2.364, 2.221, 0.683, 0.144, blue, 0.62);
  f.box(0, 0.392, 2.307, 2.281, 0.211, 0.393, black, 0.3);
  for (let i = -3; i <= 3; i++)
    f.box(0.172 * i, 0.32, 2.358, 0.03, 0.215, 0.32, carbon, 0.47, -0.24);
  f.box(0, 1.146, 2.404, 2.297, 0.051, 0.113, blue, 0.62);
  f.box(0, 0.924, 2.439, 2.32, 0.43, 0.071, black, 0.4);
  f.box(0, 0.589, 2.435, 2.31, 0.18, 0.14, metal, 0.9);
  f.box(0, 0.789, 2.49, 0.518, 0.228, 0.042, cream, 0.25);
  f.box(0, 0.925, 2.518, 0.54, 0.047, 0.031, amber, 0.4);
  for (let j = -3; j <= 3; j++)
    f.box(j * 0.053, 0.79, 2.515, 0.032, 0.104, 0.016, black);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const x = side * (0.55 + i * 0.23);
      f.box(x, 0.94, 2.49, 0.19, 0.302, 0.05, 0xab1522, 0.48);
      f.box(x, 0.94, 2.52, 0.141, 0.223, 0.035, red, 2);
      f.box(x, 0.94, 2.54, 0.028, 0.184, 0.025, 0xff9f36, 2);
    }
    f.box(side * 0.8, 0.545, 2.5, 0.16, 0.29, 0.127, carbon);
    f.rod(side * 0.79, 0.373, 2.437, 0.129, 0.367, steel, 0.94, half);
    f.rod(side * 0.79, 0.373, 2.634, 0.105, 0.035, black, 0, half);
    f.box(side * 0.82, 1.28, 2.146, 0.071, 0.21, 0.19, metal, 0.51);
    f.box(side * 1.122, 1.39, 2.14, 0.06, 0.2, 0.442, carbon, 0.48);
  }
  f.box(0, 1.381, 2.14, 2.21, 0.074, 0.365, carbon, 0.53, 0.083);
  f.box(0, 1.35, 2.316, 2.22, 0.035, 0.024, 0x356cff, 0.5);
  f.beam(-0.991, 1.16, 1.88, -1.06, 2.02, 2.21, 0.014, steel);
  return f.bake();
}

function axle(f: Forge, y: number, z: number, x: number, r: number) {
  f.rod(0, y, z, r * 0.36, x * 2, carbon, 0, 0, half);
  for (const side of [-1, 1]) {
    f.rod(side * x, y, z, r, r * 0.88, tire, 0, 0, half);
    f.rod(side * (x + r * 0.446), y, z, r * 0.61, 0.08, metal, 0.72, 0, half);
    f.rod(side * (x + r * 0.492), y, z, r * 0.32, 0.066, black, 0, 0, half);
  }
}

export function tanker() {
  const f = new Forge();
  f.box(0, 0.949, 0.02, 2.81, 0.56, 12.57, carbon);
  f.box(0, 1.97, -4.95, 3, 0.98, 3.7, cream, 0.26);
  f.box(0, 2.87, -4.75, 2.91, 1.17, 2.81, glass, 0.72);
  f.box(0, 3.53, -4.75, 3, 0.23, 2.93, cream, 0.4);
  f.box(0, 1.08, -6.61, 3.1, 0.48, 0.56, steel, 0.68);
  f.box(0, 1.81, -6.83, 1.94, 1.34, 0.12, carbon);
  f.box(0, 2.92, -6.19, 0.07, 1.1, 0.11, cream, 0.42);
  for (let j = 0; j < 8; j++)
    f.box(0, 1.32 + j * 0.15, -6.91, 1.8, 0.056, 0.09, metal, 0.81);
  for (let j = -2; j <= 2; j++)
    f.box(j * 0.58, 3.65, -6, 0.18, 0.12, 0.28, 0xffad40, 2);
  f.rod(0, 2.5, 1.87, 1.46, 8.96, 0xe8ded6, 0.45, half, 0, 18);
  for (const z of [-1.65, 4.91])
    f.rod(0, 2.5, z, 1.49, 1.08, 0x19b5ab, 0.5, half, 0, 18);
  for (const z of [-2.36, -0.96, 0.75, 2.5, 4.21, 5.62, 6.28])
    f.rod(0, 2.5, z, 1.53, 0.118, metal, 0.72, half, 0, 18);
  f.rod(0, 2.5, 6.36, 1.29, 0.15, 0x0cb7b4, 0.42, half, 0, 18);
  f.rod(0, 2.5, 6.45, 0.65, 0.042, cream, 0.42, half);
  f.rod(0, 2.5, 6.51, 0.43, 0.105, carbon, 0.34, half);
  f.rod(0, 2.5, 6.58, 0.15, 0.168, cyan, 2, half);
  for (const side of [-1, 1]) {
    f.box(side * 1.22, 1.88, -6.84, 0.4, 0.24, 0.11, 0xfff6be, 2);
    f.box(side * 1.49, 2.87, -3.48, 0.14, 1.18, 0.25, cream, 0.36);
    f.box(side * 1.51, 2.06, -4.81, 0.06, 0.28, 3.12, 0x19b5ab, 0.44);
    f.box(side * 1.73, 2.96, -5.9, 0.58, 0.08, 0.1, steel, 0.6);
    f.box(side * 1.97, 2.93, -5.9, 0.27, 0.7, 0.13, carbon);
    f.rod(1.58 * side, 2.96, -3.3, 0.116, 3.64, steel, 0.9);
    f.box(side * 0.65, 4.41, 1.89, 0.08, 0.08, 8, steel, 0.65);
    for (const z of [-2, 0.46, 2.9, 5.8])
      f.box(side * 0.65, 4.08, z, 0.09, 0.7, 0.09, steel, 0.7);
    f.box(side * 1.22, 1.02, 6.43, 0.546, 0.19, 0.122, red, 2);
    f.box(side * 1.54, 1.81, 1.726, 0.064, 0.2, 7.65, cyan, 2);
    f.box(0.971 + side * 0.241, 2.57, 6.495, 0.061, 3.35, 0.104, steel, 0.77);
  }
  for (let j = 0; j < 10; j++)
    f.box(0.971, 1 + j * 0.355, 6.49, 0.45, 0.065, 0.061, metal, 0.76);
  for (const z of [-5.6, -2.49, -0.91, 3.7, 5.13]) axle(f, 0.67, z, 1.48, 0.67);
  return f.bake();
}
export function outlaw(type: Bandit) {
  const f = new Forge();
  if (type === "kite") {
    f.box(0, 0.81, 0, 2.85, 1.34, 3.42, carbon, 0.4);
    f.box(0, 1.51, 0, 2.45, 0.96, 2.93, 0x713145, 0.66);
    f.box(0, 1.51, 1.49, 2.24, 0.54, 0.23, red, 2);
    f.box(0, 1, 0, 10, 0.338, 1.2, metal, 0.55);
    for (const side of [-1, 1]) {
      f.rod(side * 4.5, 1, 0, 1.2, 1.65, carbon, 0.65);
      f.rod(side * 4.5, 0.5, 0, 1.31, 0.165, red, 2);
      f.rod(side * 4.5, 1.85, 0, 1.56, 0.29, 0xf07529, 0.48);
      f.rod(side * 1.06, 0.15, 1.67, 0.279, 1.51, steel, 0.75, half);
    }
    return f.bake();
  }
  const large = type === "bailiff" || type === "crawler",
    marshal = type === "marshal",
    heavy = large || marshal;
  const color = marshal
    ? 0xffefe0
    : type === "sheriff"
      ? 0x8255da
      : type === "torch"
        ? 0xeb3820
        : type === "miner"
          ? 0xe4a225
          : type === "crawler"
            ? 0x357775
            : 0xd9480f;
  f.box(0, 0.682, 0, 2.06, 0.61, 4.05, carbon, 0.26);
  f.box(0, 1, 0, 2.24, 0.29, 3.897, color, 0.56);
  f.box(0, 1.42, 0, 1.72, 0.707, 1.87, glass, 0.61);
  f.box(0, 1.79, 0, 1.95, 0.108, 2, color, 0.43);
  f.box(0, 0.92, 2, 1.85, 0.16, 0.126, red, 2);
  f.box(0, 0.674, 2.09, 2.36, 0.16, 0.2, metal, 0.72);
  for (const side of [-1, 1]) {
    f.beam(
      side * 0.823,
      1.839,
      0.95,
      side * 1.041,
      0.986,
      1.89,
      0.07,
      metal,
      0.53,
    );
    f.beam(
      side * 0.831,
      1.83,
      -1,
      side * 0.946,
      0.975,
      -1.84,
      0.065,
      steel,
      0.72,
    );
    f.box(side * 1.01, 1.078, 0, 0.397, 0.25, 3.676, color, 0.4);
    f.rod(side * 0.957, 1.631, 1.32, 0.092, 1.29, carbon, 0.52);
    for (const z of [-1.274, 1.43])
      f.box(side * 1.151, 1.06, z, 0.89, 0.159, 1.3, color, 0.32);
    f.rod(side * 0.917, 1.91, -0.626, 0.152, 0.261, amber, 2, half);
  }
  axle(f, 0.55, -1.32, 1.265, 0.553);
  axle(f, 0.55, 1.43, 1.265, 0.553);
  if (heavy) {
    f.rod(0, 1.931, 0, 0.811, 0.32, carbon, 0.5);
    f.box(0, 2.205, 0, 1.534, 0.53, 1.39, color, 0.51);
    for (const side of [-1, 1]) {
      f.rod(side * 0.437, 2.2, 1.46, 0.173, 2, steel, 0.63, half);
      f.rod(side * 0.437, 2.2, 2.46, 0.23, 0.235, black, 0.55, half);
      f.rod(side * 0.437, 2.2, 2.597, 0.143, 0.113, red, 2, half);
      f.box(side * 1.247, 1.339, 1.11, 0.388, 0.457, 1.94, carbon, 0.6);
      if (marshal)
        f.box(side * 1.39, 1.634, 0.987, 0.132, 1.83, 1.35, cream, 0.63, -0.45);
    }
    if (large) axle(f, 0.55, 0.127, 1.265, 0.566);
    if (type === "crawler") {
      f.box(0, 1.25, 2.165, 3.02, 1.436, 0.269, metal, 0.67);
      for (let i = -2; i <= 2; i++)
        f.box(
          i * 0.58,
          1.25,
          2.319,
          0.35,
          1.22,
          0.044,
          0xe8a125,
          0.6,
          0,
          0,
          0.263,
        );
    }
  } else if (type === "miner")
    for (const x of [-0.42, 0.42])
      f.rod(x, 1.369, 1.59, 0.37, 0.655, amber, 0.51, half);
  else {
    f.rod(0, 1.998, 0, 0.23, 0.431, carbon, 0.31);
    f.rod(0, 2.191, 0.664, 0.102, 1.494, steel, 0.61, half);
    if (type === "torch") f.box(0, 1.427, 1.5, 1.29, 0.31, 0.496, red, 2);
  }
  return f.bake();
}

export function item(kind: Prop) {
  const f = new Forge();
  switch (kind) {
    case "mine":
      f.rod(0, 0.21, 0, 0.95, 0.42, carbon);
      f.rod(0, 0.41, 0, 0.863, 0.185, red, 2);
      f.rod(0, 0.55, 0, 0.562, 0.258, black);
      f.rod(0, 0.706, 0, 0.243, 0.156, amber, 2);
      break;
    case "wall":
      f.box(0, 0.633, 0, 4.02, 1.27, 0.74, 0xb0a59a);
      f.box(0, 0.695, 0.386, 4, 0.86, 0.031, 0x28283d);
      for (let i = -2; i <= 2; i++)
        f.box(
          i * 0.742,
          0.695,
          0.411,
          0.396,
          0.927,
          0.02,
          0xff461f,
          2,
          0,
          0,
          0.393,
        );
      for (const x of [-1.72, 1.72]) f.rod(x, 1.432, 0, 0.143, 0.39, red, 2);
      break;
    case "arch":
      for (const x of [-4.16, 4.16]) {
        f.box(x, 2.946, 0, 0.432, 5.951, 0.426, metal, 0.52);
        f.box(x, 2.94, 0.241, 0.254, 5.832, 0.086, cyan, 2);
      }
      f.box(0, 5.932, 0, 8.65, 0.421, 0.421, carbon);
      f.box(0, 5.918, 0.214, 8.674, 0.126, 0.146, cyan, 2);
      f.box(0, 0.066, 0, 8.39, 0.063, 0.859, cyan, 2);
      break;
    case "ramp":
      f.box(0, 0.491, 1.815, 5.4, 0.379, 6.65, 0x1156c1, 0.35, 0.197);
      for (const side of [-1, 1]) {
        f.box(2.6 * side, 0.684, 1.814, 0.13, 0.132, 6.628, cyan, 2, 0.197);
        for (let j = 0; j < 3; j++)
          f.box(
            1.07 * side,
            1.12 - j * 0.384,
            j * 1.906,
            2.34,
            0.084,
            0.49,
            cyan,
            2,
            0.197,
            -0.43 * side,
          );
      }
      break;
    case "scrap":
    case "repair":
    case "nitro":
    case "tape": {
      const c =
        kind === "scrap"
          ? 0xffc43b
          : kind === "repair"
            ? 0x54ff82
            : kind === "nitro"
              ? cyan
              : 0xe99bff;
      const r = kind === "scrap" ? 0.965 : 1.227;
      f.box(0, 1.33, 0, r, r, 0.222, c, 2, 0, 0, 0.785);
      f.box(0, 1.33, 0, r * 0.762, r * 0.762, 0.24, carbon, 0.73, 0, 0, 0.785);
      f.rod(0, 0.035, 0, 0.763, 0.049, c, 2);
      if (kind === "scrap") f.rod(0, 1.33, 0, 0.247, 0.281, c, 2, half, 0, 6);
      if (kind === "nitro")
        f.box(0, 1.33, 0, 0.21, 0.719, 0.29, c, 2, 0, 0, -0.36);
      if (kind === "repair") {
        f.box(0, 1.33, 0, 0.227, 0.789, 0.31, c, 2);
        f.box(0, 1.33, 0, 0.797, 0.223, 0.31, c, 2);
      }
      if (kind === "tape") {
        f.box(0, 1.33, 0, 0.79, 0.427, 0.287, c, 2);
        for (const x of [-0.19, 0.19])
          f.rod(x, 1.33, 0, 0.096, 0.312, carbon, 0.2, half);
      }
    }
  }
  return f.bake();
}

// A checkered gantry doubles as a distance cue on the final approach.
export function finishLine() {
  const f = new Forge();
  for (const sign of [-1, 1]) {
    f.box(sign * 13.44, 5, 0, 1.1, 11.7, 1.19, carbon, 0.33);
    f.box(sign * 13.44, 5, 0.63, 0.65, 9.91, 0.06, amber, 2);
    f.box(sign * 13.44, 10.78, 0, 1.5, 1.2, 1.45, cyan, 2);
    for (let i = 0; i < 3; i++)
      f.box(sign * (10.18 - 2.23 * i), 7.89, 0, 1.687, 0.56, 0.36, cyan, 2);
  }
  f.box(0, 9.54, 0, 26.11, 2.25, 0.76, black);
  for (let i = 0; i < 32; i++) {
    f.box(
      (i - 15.5) * 0.808,
      i % 2 ? 9.04 : 10.01,
      0.426,
      0.808,
      0.959,
      0.071,
      cream,
      0.5,
    );
  }
  return f.bake();
}
