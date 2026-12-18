import * as T from "three";
import type { Parts } from "./models.ts";

// Rolled lacquer leaves wrap around the arm. Separate ridges catch the rim light.
const ink = 0x14131b,
  gold = 0xd9a956,
  raw = 0xf7ead2;
function strip(p: Parts, c: number, f: (u: number, v: number) => number[], n = 18) {
  const v: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = i / n,
      b = (i + 1) / n;
    v.push(...f(a, 0), ...f(b, 0), ...f(b, 1), ...f(a, 0), ...f(b, 1), ...f(a, 1));
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(v, 3));
  g.setAttribute(
    "uv",
    new T.Float32BufferAttribute(
      Array.from({ length: n * 6 }, (_, i) => [
        (Math.floor(i / 6) + Number([1, 2, 4].includes(i % 6))) / n,
        Number([2, 4, 5].includes(i % 6)),
      ]).flat(),
      2,
    ),
  );
  g.computeVertexNormals();
  p.add(g, c, 0, 0, 0);
}

export function shoulder(p: Parts, s: number, shell: number, trim: number) {
  p.orb(ink, 0, -0.14, 0, 0.143, 0.245, 0.158);
  p.orb(shell, s * 0.039, 0.002, 0, 0.182, 0.139, 0.199);
  for (let i = 0; i < 4; i++) {
    const plate = (t: number, v: number) => {
      const a = (t - 0.5) * 3.74,
        r = 0.201 + 0.018 * i + v * 0.019;
      return [
        s * (0.023 + Math.cos(a) * r),
        0.125 - 0.082 * i - 0.125 * v + 0.032 * Math.cos(2 * a),
        Math.sin(a) * r,
      ];
    };
    strip(p, i === 3 ? ink : shell, plate);
    strip(p, gold, (u, v) => {
      const [x, y, z] = plate(u, 0.875 + 0.1 * v);
      return [x * 1.012, y, z * 1.012];
    });
    for (const u of [0.16, 0.24, 0.76, 0.84]) {
      const [x, y, z] = plate(u, 0.69);
      p.orb(i === 3 ? gold : trim, x * 1.02, y, z * 1.02, 0.012, 0.028, 0.012);
    }
  }
}
// The folded skirt widens toward the hem and follows each moving thigh.
export function silks(p: Parts, s: number, shade: number, trim: number) {
  const fold = (t: number, v: number) => {
    const a = t * Math.PI * 2,
      r = 0.144 + 0.068 * v + 0.017 * Math.cos(a * 9 + 0.84 * v);
    return [
      Math.sin(a) * r + s * 0.026 * v,
      -0.08 - v * (0.372 - 0.054 * Math.cos(a)),
      Math.cos(a) * r * 1.19 - 0.051 * v,
    ];
  };
  strip(p, shade, fold, 54);
  strip(
    p,
    trim,
    (t, v) => {
      const [x, y, z] = fold(t, 0.91 + v * 0.016);
      return [x * 1.015, y, z * 1.015];
    },
    54,
  );
}
export function crest(p: Parts, l: Parts, s: number, trim: number, fox: boolean) {
  if (fox) {
    const mask = 0xf6edda;
    p.orb(mask, 0.116 * s, 0.021, 0.15, 0.171, 0.235, 0.138);
    p.orb(raw, 0.069 * s, -0.074, 0.262, 0.087, 0.122, 0.085);
    p.drum(mask, s * 0.223, 0.289, 0.084, 0.001, 0.145, 0.48, 5, 0.12, 0, -0.42 * s);
    p.drum(0x731535, s * 0.222, 0.29, 0.154, 0.001, 0.077, 0.29, 4, 0.02, 0, -0.42 * s);
    p.drum(raw, 0.175 * s, -0.04, 0.143, 0.012, 0.132, 0.33, 5, 0, 0, -0.35 * s);
    p.plate(0x79112d, s * 0.158, -0.058, 0.276, 0.14, 0.025, 0.017, 0, 0.4 * s, 0.32 * s);
    p.plate(ink, 0.136 * s, 0.025, 0.282, 0.239, 0.071, 0.026, 0, s * 0.23, 0.29 * s);
    p.orb(ink, 0, -0.12, 0.345, 0.048, 0.034, 0.026);
    p.plate(0xa8193b, s * 0.084, 0.16, 0.262, 0.125, 0.034, 0.029, 0, 0.31 * s, 0.83 * s);
    p.drum(gold, s * 0.271, -0.103, 0.052, 0.018, 0.04, 0.24, 7, 0.06, 0, -0.05 * s);
    p.ring(gold, s * 0.277, -0.174, 0.07, 0.041, 0.009);
  } else {
    p.plate(gold, 0.094 * s, -0.073, 0.236, 0.139, 0.021, 0.018, 0, s * 0.36, 0.28 * s);
    p.drum(raw, 0.125 * s, -0.103, 0.222, 0.024, 0.002, 0.128, 5, 0.35, 0, s * 0.39);
    p.plate(ink, 0.109 * s, 0.011, 0.23, 0.196, 0.091, 0.035, 0, 0.12 * s, 0.23 * s);
  }
  l.plate(
    trim,
    s * 0.119,
    fox ? 0.027 : 0.009,
    fox ? 0.302 : 0.253,
    0.154,
    0.028,
    0.022,
    0,
    s * 0.22,
    0.29 * s,
  );
  l.orb(raw, s * 0.105, fox ? 0.027 : 0.01, fox ? 0.319 : 0.264, 0.012, 0.018, 0.008);
}
export function mantle(p: Parts, shade: number, trim: number) {
  for (let i = 0; i < 5; i++) {
    const plate = (t: number, v: number) => {
      const a = t * Math.PI * 2,
        x = 0.277 + 0.029 * i + v * 0.01;
      return [
        Math.sin(a) * x,
        0.084 + i * 0.096 + 0.142 * v - 0.046 * Math.cos(2 * a),
        Math.cos(a) * (0.222 + 0.011 * i + v * 0.016),
      ];
    };
    strip(p, i % 2 ? shade : ink, plate, 32);
    strip(
      p,
      i === 0 || i === 4 ? gold : trim,
      (u, v) => {
        const [x, y, z] = plate(u, 0.85 + 0.12 * v);
        return [x * 1.02, y, z * 1.02];
      },
      32,
    );
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      p.orb(gold, s * 0.17, 0.12 + i * 0.084, 0.205 + 0.011 * i, 0.012, 0.015, 0.013);
      p.orb(gold, s * 0.17, 0.12 + i * 0.084, -0.205 - 0.011 * i, 0.012, 0.015, 0.013);
    }
  }
}
