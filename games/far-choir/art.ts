import * as T from "three";
import type { Type } from "./sim.ts";
export function random(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export type Point = [number, number, number];
const hull = new T.MeshStandardMaterial({
  vertexColors: true,
  flatShading: true,
  metalness: 0.24,
  roughness: 0.66,
  side: T.DoubleSide,
});
const glow = new T.MeshBasicMaterial({
  vertexColors: true,
  side: T.DoubleSide,
});
type Col = number;
const ink = 0x101723,
  iron = 0x323d51,
  metal = 0x637085,
  white = 0xd0d5d8,
  cream = 0xf3e8ce,
  red = 0xef4517,
  glass = 0x153543;
const cyan = -0x64faff,
  hot = -0xff3920,
  lamp = -0xffbf55;
class Parts {
  pos: number[][] = [[], []];
  colors: number[][] = [[], []];
  tri(c: Col, p: Point, q: Point, r: Point) {
    const n = c < 0 ? 1 : 0,
      col = new T.Color(Math.abs(c)).multiplyScalar(n ? 2.5 : 1);
    this.pos[n].push(...p, ...q, ...r);
    this.colors[n].push(...col, ...col, ...col);
  }
  quad(c: Col, p: Point, q: Point, r: Point, s: Point) {
    this.tri(c, p, q, r);
    this.tri(c, r, s, p);
  }
  box(
    c: Col,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rot = 0,
  ) {
    const u = Math.cos(rot),
      v = Math.sin(rot);
    const p = (a: number, b: number, l: number): Point => [
      x + (a * w * u - b * h * v) * 0.5,
      y + (a * w * v + b * h * u) * 0.5,
      z + l * d * 0.5,
    ];
    for (const i of [-1, 1]) {
      this.quad(c, p(-1, -1, i), p(1, -1, i), p(1, 1, i), p(-1, 1, i));
      this.quad(c, p(i, -1, -1), p(i, 1, -1), p(i, 1, 1), p(i, -1, 1));
      this.quad(c, p(-1, i, -1), p(1, i, -1), p(1, i, 1), p(-1, i, 1));
    }
  }
  // Cross sections specified from nose to tail as z, half beam, height radius and centerline.
  shell(c: Col, x: number, sections: number[][], n = 8) {
    let prev: Point[] = [];
    for (const [z, w, h, y = 0] of sections) {
      const ring: Point[] = Array.from({ length: n }, (_, j) => {
        const a = ((j + 0.5) * Math.PI * 2) / n;
        return [x + w * Math.cos(a), y + h * Math.sin(a), z];
      });
      for (let j = 0; j < n; j++) {
        const k = (j + 1) % n;
        if (prev.length) this.quad(c, prev[j], ring[j], ring[k], prev[k]);
        else this.tri(c, [x, y, z], ring[j], ring[k]);
        if (z === sections.at(-1)![0]) this.tri(c, [x, y, z], ring[j], ring[k]);
      }
      prev = ring;
    }
  }
  foil(c: Col, shape: Point[], depth: number) {
    const top = shape.map(([x, y, z]): Point => [x, y + depth, z]);
    for (let i = 0; i < shape.length; i++) {
      const j = (i + 1) % shape.length;
      if (i > 0 && j !== 0) {
        this.tri(c, top[0], top[i], top[j]);
        this.tri(c, shape[0], shape[i], shape[j]);
      }
      this.quad(c, shape[i], shape[j], top[j], top[i]);
    }
  }
  ring(
    c: Col,
    r: number,
    w: number,
    z: number,
    d: number,
    n = 48,
    portion = 1,
    off = 0,
  ) {
    for (let j = 0; j < n; j++) {
      const a = off + (j / n) * Math.PI * 2;
      this.box(
        c,
        Math.cos(a) * r,
        Math.sin(a) * r,
        z,
        w,
        (portion * r * 6.31) / n,
        d,
        a,
      );
    }
  }
  finish() {
    const g = new T.Group();
    for (let n = 0; n < 2; n++) {
      if (!this.pos[n].length) continue;
      const geo = new T.BufferGeometry();
      geo.setAttribute(
        "position",
        new T.Float32BufferAttribute(this.pos[n], 3),
      );
      geo.setAttribute(
        "color",
        new T.Float32BufferAttribute(this.colors[n], 3),
      );
      geo.computeVertexNormals();
      g.add(new T.Mesh(geo, n ? glow : hull));
    }
    return g;
  }
}
function needle(p: Parts, evil = false) {
  const light = evil ? hot : cyan,
    panel = evil ? 0x26263d : white,
    trim = evil ? 0x8a2249 : red;
  p.shell(iron, 0, [
    [-3.7, 0.16, 0.12],
    [-1, 0.63, 0.47],
    [0.85, 0.76, 0.6],
    [1.95, 0.41, 0.39],
  ]);
  p.shell(panel, 0, [
    [-3.72, 0.18, 0.13, 0.03],
    [-2.3, 0.47, 0.34, 0.04],
    [-1.4, 0.56, 0.44, 0.03],
    [0.5, 0.77, 0.48, 0.18],
    [1.4, 0.46, 0.4, 0.21],
  ]);
  p.shell(trim, 0, [
    [-3.76, 0.13, 0.14],
    [-2.76, 0.41, 0.31, 0.02],
  ]);
  p.shell(ink, 0, [
    [-2.24, 0.28, 0.11, 0.3],
    [-0.72, 0.55, 0.56, 0.38],
    [0.54, 0.47, 0.4, 0.43],
    [1.12, 0.3, 0.17, 0.52],
  ]);
  p.shell(glass, 0, [
    [-2.17, 0.28, 0.12, 0.33],
    [-0.74, 0.53, 0.59, 0.4],
    [0.15, 0.46, 0.45, 0.44],
  ]);
  p.shell(trim, 0, [
    [0.1, 0.48, 0.48, 0.44],
    [0.42, 0.48, 0.5, 0.44],
    [1.14, 0.32, 0.21, 0.55],
  ]);
  p.box(panel, 0, 0.58, 1.11, 0.43, 0.19, 0.79);
  p.box(light, 0, 0.5, 1.55, 0.35, 0.07, 0.07);
  for (const i of [-1, 1]) {
    p.foil(
      iron,
      [
        [0.35 * i, -0.12, -2.5],
        [2.16 * i, -0.03, -0.46],
        [3.86 * i, 0.5, 1.68],
        [2.9 * i, 0.35, 1.71],
        [0.42 * i, 0.05, 1.11],
      ],
      0.21,
    );
    p.foil(
      panel,
      [
        [0.44 * i, 0.12, -2.15],
        [1.86 * i, 0.13, -0.51],
        [3.74 * i, 0.74, 1.65],
        [3.13 * i, 0.68, 1.6],
        [0.5 * i, 0.29, 0.95],
      ],
      0.08,
    );
    p.foil(
      trim,
      [
        [1.96 * i, 0.24, -0.43],
        [2.47 * i, 0.37, 0.06],
        [3.85 * i, 0.85, 1.74],
        [3.41 * i, 0.79, 1.72],
      ],
      0.05,
    );
    p.foil(
      ink,
      [
        [1.76 * i, 0.19, 0.19],
        [3.27 * i, 0.69, 1.63],
        [2.54 * i, 0.54, 1.52],
      ],
      0.06,
    );
    p.box(light, 3.73 * i, 0.8, 1.65, 0.17, 0.088, 0.24);
    p.box(iron, 2.35 * i, 0.12, 0.33, 0.15, 0.2, 2.4);
    p.box(ink, 2.35 * i, 0.14, -1.33, 0.09, 0.12, 1.24);
    p.box(lamp, 2.35 * i, 0.14, -1.94, 0.1, 0.1, 0.05);
    const x = i * 1.36;
    p.shell(
      ink,
      x,
      [
        [-1.53, 0.32, 0.31],
        [-0.83, 0.57, 0.53],
        [1.53, 0.6, 0.61],
        [2.36, 0.49, 0.5],
      ],
      12,
    );
    p.shell(panel, x, [
      [-1.41, 0.41, 0.44],
      [-0.8, 0.59, 0.62],
      [1.02, 0.64, 0.68],
      [1.62, 0.54, 0.56],
    ]);
    p.shell(trim, x, [
      [0.85, 0.65, 0.7],
      [1.36, 0.61, 0.63],
    ]);
    p.shell(metal, x, [
      [1.63, 0.53, 0.55],
      [1.96, 0.58, 0.58],
    ]);
    p.shell(
      ink,
      x,
      [
        [1.92, 0.5, 0.52],
        [2.44, 0.56, 0.55],
      ],
      12,
    );
    p.shell(
      light,
      x,
      [
        [2.38, 0.49, 0.49],
        [2.46, 0.45, 0.45],
      ],
      12,
    );
    p.shell(
      -0xeeffff,
      x,
      [
        [2.47, 0.29, 0.29],
        [2.5, 0.27, 0.27],
      ],
      12,
    );
    p.box(iron, x, 0.61, 0.16, 0.46, 0.08, 1.28);
    for (let j = 0; j < 6; j++)
      p.box(ink, x, 0.67, j * 0.13 - 0.27, 0.38, 0.06, 0.078);
    p.box(trim, x - i * 0.39, 0.57, 1.27, 0.123, 0.57, 0.78, -i * 0.42);
    p.foil(
      panel,
      [
        [x - i * 0.49, 0.43, 0.1],
        [x - i * 0.25, 1.36, 1.76],
        [x - i * 0.16, 1.34, 2.07],
        [x - i * 0.19, 0.4, 1.58],
      ],
      0.08,
    );
    p.box(lamp, x - i * 0.21, 1.39, 1.93, 0.12, 0.05, 0.32);
    p.box(ink, 0.46 * i, 0.36, 1.09, 0.09, 0.09, 1.83);
    p.box(light, 0.46 * i, 0.36, 1.97, 0.09, 0.1, 0.17);
  }
  for (let j = 0; j < 3; j++)
    p.box(light, 0, 0.23 - j * 0.15, 1.99, 0.49, 0.063, 0.04);
}
function foe(p: Parts, k: Type) {
  const bulky = k === "bomber" || k === "prison",
    stealth = k === "shade",
    heavy = k === "fang";
  const body = stealth ? 0x775392 : bulky ? metal : 0x46223a;
  p.shell(
    body,
    0,
    [
      [-2.3, 0.33, 0.41],
      [-0.47, 1.18, 1],
      [1.77, 0.62, 0.71],
    ],
    6,
  );
  p.shell(
    hot,
    0,
    [
      [1.76, 0.55, 0.48],
      [1.92, 0.42, 0.34],
    ],
    6,
  );
  for (const i of [-1, 1]) {
    const tip = heavy ? 3 : stealth ? 2 : 1.5;
    p.foil(
      ink,
      [
        [0, 0, 1.22],
        [i * 2.4, tip * 0.23, 2.17],
        [i * 3.36, tip * 0.69, -1.8],
        [i, 0, -0.58],
      ],
      0.34,
    );
    p.foil(
      body,
      [
        [i, 0.36, 0.68],
        [i * 2.47, tip * 0.28 + 0.34, 1.88],
        [i * 3.3, tip * 0.73 + 0.34, -1.84],
      ],
      0.24,
    );
    p.foil(
      red,
      [
        [i * 2.16, 0.69, 1.73],
        [i * 2.56, tip * 0.39 + 0.32, 2.31],
        [i * 3.3, tip * 0.75 + 0.5, -1.7],
      ],
      0.06,
    );
    p.box(hot, i * 1.83, 0.48, 1.9, 1.5, 0.15, 0.27, i * 0.3);
    if (heavy || bulky)
      p.foil(
        iron,
        [
          [i, 0, -1],
          [i * 1.28, -2, 1.93],
          [i * 1.77, -1, 2.3],
          [i * 2, 0, -0.27],
        ],
        0.42,
      );
    if (bulky) {
      p.box(iron, i * 2, 0, 0, 1.65, 2, 5);
      p.box(body, i * 2, 0.9, 0.26, 1.74, 1, 3.5);
      for (let j = 0; j < 3; j++)
        p.box(
          j === 1 ? hot : red,
          i * 2,
          j * 0.45 - 0.44,
          2.54,
          1.37,
          0.26,
          0.2,
        );
    }
  }
}
function hub(p: Parts, c: number) {
  const warm = c === 5 || c === 1;
  const col = warm ? 0xb68754 : c === 2 ? white : iron;
  const rng = random(34);
  p.shell(
    ink,
    0,
    [
      [-24, 6, 6],
      [-9, 13, 13],
      [5, 8, 8],
    ],
    12,
  );
  p.ring(col, 11, 3, 0, 9, 24, 0.92);
  p.ring(iron, 8, 4, 4, 5, 24, 0.92);
  p.ring(hot, 6.3, 0.41, 6.7, 0.74);
  p.shell(
    red,
    0,
    [
      [4, 5, 5],
      [7, 4, 4],
      [8, 3, 3],
    ],
    12,
  );
  p.shell(-0xff5931, 0, [
    [8, 3, 3],
    [9, 2, 2],
  ]);
  if (c === 1 || c >= 4) {
    p.ring(col, 24, 3, -6, 7, 32, 0.86);
    p.ring(hot, 22, 0.33, -2, 1);
    p.ring(iron, 31, 1.8, -11, 4, 40, 0.93);
  }
  for (const i of [-1, 1]) {
    const w = c === 2 ? 40 : 27;
    p.box(ink, w * 0.68 * i, 0, -10, w * 1.1, 7, 14);
    if (c === 2) p.box(white, i * 29, 5, -4, 12, 7, 29);
    for (let j = 0; j < 52; j++) {
      const x = 9 + rng() * w,
        y = rng() * 9 - 4.5,
        z = rng() * 9 - 7;
      p.box(j % 3 ? col : metal, i * x, y, z, rng() * 5 + 2, rng() * 4 + 1, 8);
      if (j % 2 === 0)
        p.box(j % 4 ? hot : lamp, i * x, y, z + 4.1, 2.5, 0.17, 0.24);
    }
  }
  for (let j = 0; j < (c === 5 ? 16 : 8); j++) {
    const a = (j * Math.PI) / (c === 5 ? 8 : 4);
    const ray = (
      s: number,
      w: number,
      h: number,
      z: number,
      d: number,
      color: number,
    ) => p.box(color, s * Math.cos(a), s * Math.sin(a), z, w, h, d, a);
    ray(16, 22, 4, -5, 6, iron);
    ray(23, 19, 1, -1, 2, col);
    ray(16, 10, 0.26, 0.1, 1, hot);
    if (c !== 0) {
      ray(33, 15, 3.6, -7, 9, col);
      ray(42, 9, 0.46, -7, 2, lamp);
    }
  }
}

function tower(p: Parts) {
  const rng = random(775);
  p.box(ink, 0, -26, 0, 18, 96, 16);
  for (let j = 0; j < 85; j++) {
    const x = rng() * 23 - 11,
      y = rng() * 94 - 67,
      z = rng() * 23 - 11,
      w = rng() * 7 + 2,
      d = rng() * 6 + 2,
      h = rng() * 23 + 3;
    p.box([iron, metal, iron, white, ink][j % 5], x, y, z, w, h, d);
    for (let k = 0; k < 4; k++) {
      p.box(
        j % 3 ? lamp : cyan,
        x,
        y + k * 0.55,
        z + d / 2 + 0.05,
        w * rng() * 0.63,
        0.16,
        0.2,
      );
    }
  }
  for (let i = 0; i < 8; i++) {
    const x = rng() * 17 - 8,
      z = rng() * 13 - 6,
      h = rng() * 23 + 28;
    p.box(metal, x, 13, z, 0.47, h, 0.47);
    p.box(hot, x, 13 + h / 2, z, 0.66, 0.65, 0.66);
  }
  p.box(red, 0, -9, 16, 11, 18, 1);
  for (let i = 0; i < 3; i++)
    p.box(cream, -3 + i * 2.5, -6, 16.54, 1, 10, 0.15, -0.27);
}
function arch(p: Parts) {
  p.ring(iron, 58, 8, 0, 8, 56, 0.96);
  p.ring(metal, 53, 1.8, 0, 13, 72, 0.94);
  p.ring(ink, 63, 5, 0, 18, 40, 0.88);
  p.ring(lamp, 51, 0.4, 0, 2, 80, 0.72);
  p.ring(iron, 74, 7, 0, 6, 36, 0.98);
  for (let i = 0; i < 32; i++) {
    const a = (i * Math.PI) / 16;
    p.box(
      i % 4 ? metal : red,
      65 * Math.cos(a),
      65 * Math.sin(a),
      0,
      21,
      3,
      11,
      a,
    );
    p.box(
      i % 4 ? lamp : cyan,
      56 * Math.cos(a),
      56 * Math.sin(a),
      6,
      3,
      0.51,
      0.71,
      a,
    );
  }
}
function ark(p: Parts) {
  p.shell(white, 0, [
    [-24, 1.5, 2],
    [-13, 5, 4],
    [13, 4, 5],
    [21, 3, 3],
  ]);
  for (const u of [-1, 1]) {
    p.box(iron, 4 * u, 0, 0, 3, 6, 35);
    for (let i = 0; i < 9; i++) {
      p.box(
        i === 2 || i === 7 ? red : cream,
        4.7 * u,
        0,
        i * 3.6 - 14,
        3.5,
        5,
        3.1,
      );
      p.box(lamp, 6.5 * u, 1, i * 3.6 - 14, 0.1, 0.28, 2);
    }
    p.box(red, 0, 4, -10, 5, 0.3, 1.5);
    p.box(red, 0, 4, -10, 1.5, 0.3, 6);
    p.box(metal, 4 * u, 0, 17, 3.6, 4, 7);
    p.box(cyan, 4 * u, 0, 20.6, 3, 3, 0.2);
  }
}
function build(k: string, c: number) {
  const p = new Parts();
  switch (k) {
    case "tower":
      tower(p);
      break;
    case "arch":
      arch(p);
      break;
    case "ark":
      ark(p);
      break;
    case "ship":
    case "duel":
    case "mirror":
      needle(p, k !== "ship");
      break;
    case "hub":
      hub(p, c);
      break;
    case "gun":
    case "furnace":
      p.shell(
        iron,
        0,
        [
          [-5, 2, 2],
          [-1, 4, 4],
          [2, 3.4, 3.4],
        ],
        8,
      );
      p.ring(red, 3, 0.74, 2.4, 1, 12, 0.82);
      p.shell(ink, 0, [
        [2, 2, 2],
        [4, 2.4, 2.4],
      ]);
      p.ring(hot, 2, 0.57, 4, 0.4, 16);
      p.box(hot, 0, 0, 4.2, 1, 1, 0.3);
      break;
    case "plate":
    case "sealed":
    case "fuel":
      p.ring(
        k === "plate" ? lamp : k === "sealed" ? cyan : hot,
        4.8,
        0.33,
        2,
        2,
        12,
        0.78,
      );
      for (let i = 0; i < 8; i++) {
        const a = i * 0.7854;
        p.box(
          k === "plate" ? 0xffa717 : k === "sealed" ? glass : red,
          3.5 * Math.cos(a),
          3.5 * Math.sin(a),
          4.7,
          3.4,
          1.9,
          0.8,
          a,
        );
      }
      break;
    case "gate":
      p.ring(iron, 7.9, 0.88, 0, 2, 24, 0.82);
      p.ring(cyan, 7.36, 0.27, 0, 1.84, 48, 0.94);
      p.ring(white, 8.54, 0.85, 0, 1.84, 8, 0.36);
      for (const i of [-1, 1]) {
        p.box(cyan, 0, 6.6 * i, 0, 1.6, 0.44, 1);
        p.box(cyan, 6.6 * i, 0, 0, 0.44, 1.6, 1);
      }
      break;
    case "wall":
    case "spin":
      p.box(hot, 0, 0, 0, 91, 0.56, 0.67);
      for (const i of [-1, 1]) {
        p.box(hot, 0, i * 3.44, 0, 91, 0.21, 0.46);
        p.box(iron, 42 * i, 0, 0, 13, 8, 7);
        p.box(red, 36 * i, 0, 0, 3, 7, 5);
      }
      break;
    case "rock": {
      const geo = new T.IcosahedronGeometry(1, 1);
      const v = geo.attributes.position;
      for (let j = 0; j < v.count; j += 3) {
        const pts: Point[] = [];
        for (let i = j; i < j + 3; i++) {
          const x = v.getX(i),
            y = v.getY(i),
            z = v.getZ(i),
            s = 1 + 0.2 * Math.sin(4 * x + 7 * y + 3 * z);
          pts.push([x * s, y * s, z * s]);
        }
        p.tri(c === 1 ? 0x8395ab : 0x735964, pts[0], pts[1], pts[2]);
      }
      geo.dispose();
      break;
    }
    case "torpedo":
    case "mines":
      p.shell(ink, 0, [
        [-2, 1, 1],
        [0, 1.8, 1.8],
        [1.7, 1, 1],
      ]);
      p.ring(hot, 1.8, 0.19, 0, 0.68, 16);
      for (let j = 0; j < 6; j++) {
        const a = (j * Math.PI) / 3;
        p.box(red, 1.8 * Math.cos(a), 1.8 * Math.sin(a), 0, 1.7, 0.55, 1, a);
      }
      p.box(hot, 0, 0, 1.73, 1.2, 1.2, 0.22);
      break;
    case "pod":
    case "box":
    case "ammo":
      p.shell(white, 0, [
        [-2, 1, 1],
        [-1, 1.8, 1.8],
        [1, 1.8, 1.8],
        [2, 1, 1],
      ]);
      p.ring(
        k === "pod" ? -0x33ff85 : k === "box" ? lamp : cyan,
        1.96,
        0.33,
        0,
        1.57,
        12,
        0.84,
      );
      p.box(ink, 0, 0, 2, 1.65, 1.6, 0.2);
      p.box(
        k === "pod" ? -0x33ff85 : k === "box" ? lamp : cyan,
        0,
        0,
        2.2,
        1.2,
        0.4,
        0.1,
      );
      if (k === "pod") p.box(-0x33ff85, 0, 0, 2.2, 0.4, 1.2, 0.1);
      break;
    default:
      foe(p, k as Type);
  }
  return p.finish();
}
const assets = new Map<string, T.Group>();
export function model(k: string, c = 0) {
  const id = k + (k === "hub" || k === "rock" ? c : "");
  if (!assets.has(id)) assets.set(id, build(k, c));
  return assets.get(id)!.clone();
}
