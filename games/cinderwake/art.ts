import * as T from "three";
import {
  dice,
  tau,
  pi,
  bearing,
  dist,
  type Island,
  type World,
} from "./world.ts";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type P = [number, number, number];
const transform = new T.Matrix4(),
  rot = new T.Euler(),
  quat = new T.Quaternion();
const vec = (p: P) => new T.Vector3(...p);
const cube = new T.BoxGeometry().toNonIndexed(),
  orb = new T.IcosahedronGeometry(1, 0),
  stone = new T.DodecahedronGeometry(1, 0);
const cache = new Map<string, T.BufferGeometry>();
const tube = (ratio: number, sides: number) => {
  const key = ratio + "_" + sides;
  if (!cache.has(key))
    cache.set(
      key,
      new T.CylinderGeometry(ratio * 0.5, 0.5, 1, sides).toNonIndexed(),
    );
  return cache.get(key)!;
};
export const color = (c: string, k = 1) => new T.Color(c).multiplyScalar(k);
type C = T.Color | string;
export const matte = new T.MeshLambertMaterial({
  vertexColors: true,
  side: T.DoubleSide,
  flatShading: true,
});
export const light = new T.MeshBasicMaterial({
  vertexColors: true,
  side: T.DoubleSide,
});
export class Model {
  parts: T.BufferGeometry[] = [];
  faces: number[] = [];
  inks: number[] = [];
  add(
    shape: T.BufferGeometry,
    p: P,
    s: P,
    c: C,
    r: P | T.Quaternion = [0, 0, 0],
  ) {
    const g = shape.clone();
    transform.compose(
      vec(p),
      Array.isArray(r) ? quat.setFromEuler(rot.set(...r, "YXZ")) : r,
      vec(s),
    );
    g.applyMatrix4(transform);
    g.deleteAttribute("uv");
    g.deleteAttribute("normal");
    const a = g.attributes.position.count,
      colors = new Float32Array(a * 3),
      ink = new T.Color(c);
    for (let i = 0; i < a; i++) ink.toArray(colors, i * 3);
    g.setAttribute("color", new T.BufferAttribute(colors, 3));
    this.parts.push(g);
  }
  box(p: P, s: P, c: C, r?: P) {
    this.add(cube, p, s, c, r);
  }
  ball(p: P, s: P, c: C, r?: P, round = false) {
    this.add(round ? stone : orb, p, s, c, r);
  }
  cyl(p: P, s: P, c: C, ratio = 1, n = 8, r?: P) {
    this.add(tube(ratio, n), p, s, c, r);
  }
  rod(a: P, b: P, w: number, c: C, tip = 1, sides = 6) {
    const start = vec(a),
      end = vec(b),
      dir = end.clone().sub(start);
    this.add(
      tube(tip, sides),
      start.lerp(end, 0.5).toArray(),
      [w, dir.length(), w],
      c,
      new T.Quaternion().setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        dir.normalize(),
      ),
    );
  }
  tri(a: P, b: P, d: P, c: C) {
    this.faces.push(...a, ...b, ...d);
    const ink = new T.Color(c);
    for (let i = 0; i < 3; i++) this.inks.push(ink.r, ink.g, ink.b);
  }
  ring(
    x: number,
    y: number,
    z: number,
    r: number,
    w: number,
    c: C,
    n = 48,
    span = tau,
    mid = 0,
  ) {
    const pt = (i: number, r: number): P => [
      x + Math.sin(mid + span * (i / n - 0.5)) * r,
      y,
      z + Math.cos(mid + span * (i / n - 0.5)) * r,
    ];
    for (let j = 0; j < n; j++) {
      const a = pt(j, r),
        b = pt(j, r - w),
        d = pt(j + 1, r),
        e = pt(j + 1, r - w);
      this.tri(a, b, d, c);
      this.tri(b, d, e, c);
    }
  }
  mesh(material: T.Material = matte, cast = true) {
    if (this.faces.length) {
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.Float32BufferAttribute(this.faces, 3));
      g.setAttribute("color", new T.Float32BufferAttribute(this.inks, 3));
      this.parts.push(g);
    }
    const g = mergeGeometries(this.parts);
    g.computeVertexNormals();
    const m = new T.Mesh(g, material);
    m.castShadow = cast;
    m.receiveShadow = true;
    return m;
  }
}
export const palette = [
  {
    sky: "#39899b",
    horizon: "#ffdead",
    fog: "#f9d9b7",
    dark: "#355460",
    peak: "#669496",
    top: "#77935b",
    edge: "#536158",
    rock: "#35434c",
    road: "#b9ab87",
    grass: ["#b2bd56", "#7caa55", "#eccc5a"],
    leaves: ["#ab2731", "#e43621", "#ff6021", "#ff9d29"],
    sun: "#ffe9b9",
    ambient: "#fff3e8",
    water: "#6dafbe",
    accent: "#ffbb4b",
  },
  {
    sky: "#171743",
    horizon: "#ca8cbd",
    fog: "#9fa2ce",
    dark: "#343956",
    peak: "#495c96",
    top: "#818fc2",
    edge: "#54628b",
    rock: "#313754",
    road: "#c2c9da",
    grass: ["#8095c9", "#b8dce3", "#d6eced"],
    leaves: ["#534793", "#8b71e0", "#de94f3", "#ffe3eb"],
    sun: "#ebfaff",
    ambient: "#dddfff",
    water: "#6884b9",
    accent: "#90fcff",
  },
  {
    sky: "#51224f",
    horizon: "#ff8c54",
    fog: "#cc7661",
    dark: "#502e46",
    peak: "#953c46",
    top: "#736067",
    edge: "#4e4651",
    rock: "#332c40",
    road: "#ac7760",
    grass: ["#a54653", "#e46739", "#ffbb54"],
    leaves: ["#7d2036", "#dc2039", "#ff5820", "#ffe18f"],
    sun: "#ffcb9b",
    ambient: "#ffe3eb",
    water: "#b25452",
    accent: "#ff7435",
  },
];
const ink = "#202a36",
  gold = "#ffbe49",
  vermilion = "#c33625",
  beam = "#7e3024";
export function island(i: Island, world: World, act: number, seed: number) {
  const m = new Model(),
    c = palette[act],
    rnd = dice(seed + i.id * 1173),
    r = i.r;
  m.cyl([0, -0.54, 0], [r * 1.94, 1.07, r * 1.94], c.top, 1.035, 48);
  m.cyl([0, -2.86, 0], [r * 1.48, 4.2, r * 1.48], c.rock, 1.29, 21);
  for (let j = 0; j < 37; j++) {
    const a = (tau * j) / 37,
      x = Math.sin(a) * (r - 0.66),
      z = Math.cos(a) * (r - 0.66),
      h = 2 + rnd() * 5;
    m.cyl(
      [x, -h / 2 - 0.31, z],
      [1.15, h, r * 0.19],
      color(c.rock, 0.6 + rnd() * 0.6),
      1.6,
      5,
      [Math.sin(a) * 0.1, a, 0],
    );
    m.cyl(
      [x, -0.36, z],
      [1.43, 0.63, r * 0.23],
      color(c.edge, 0.75 + rnd() * 0.45),
      1.22,
      6,
      [0, a, 0],
    );
  }
  // Flat swathes of colour break the ground into patches of light.
  for (let j = 0; j < 105; j++) {
    const a = rnd() * tau,
      d = Math.sqrt(rnd()) * r * 0.82,
      x = Math.sin(a) * d,
      z = Math.cos(a) * d;
    const col = color(c.top, 0.75 + rnd() * 0.54);
    const n = 5,
      sz = r * 0.065 * (1 + rnd());
    for (let k = 0; k < n; k++) {
      const b = (k * tau) / n,
        q = sz * (0.65 + rnd() * 0.55);
      m.tri(
        [x, 0, z],
        [x + Math.cos(b) * q, 0.001, z + Math.sin(b) * q],
        [x + Math.cos(b + tau / n) * q, 0.002, z + Math.sin(b + tau / n) * q],
        col,
      );
    }
  }
  const roads = i.links.map((l) => bearing(i, world.isles[l]));
  const court = i.kind === "seal" || i.kind === "throne" || i.kind === "trial";
  const rad = court ? r * 0.55 : i.kind === "landing" ? 2.6 : 1.85;
  for (const a of roads) {
    for (let z = rad - 0.3; z < r - 0.4; z += 1.05)
      for (let l = -1; l <= 1; l++) {
        const x = l * 1.02 + rnd() * 0.09,
          zp = z + rnd() * 0.12;
        if (rnd() < 0.085) continue;
        m.box(
          [
            Math.sin(a) * zp + Math.cos(a) * x,
            -0.062,
            Math.cos(a) * zp - Math.sin(a) * x,
          ],
          [0.96, 0.17 + rnd() * 0.019, 0.99],
          color(c.road, 0.69 + rnd() * 0.45),
          [0, a + rnd() * 0.065, 0],
        );
      }
  }
  for (let j = 0; j < (court ? 4 : 2); j++) {
    const n = [1, 8, 14, 20][j],
      outer = (rad * (j + 1)) / (court ? 4 : 2);
    for (let k = 0; k < n; k++)
      m.ring(
        0,
        0.05,
        0,
        outer - 0.03,
        rad / (court ? 4 : 2) - 0.038,
        color(c.road, 0.77 + rnd() * 0.23),
        n === 1 ? 24 : 5,
        tau / n - (n === 1 ? 0 : 0.009),
        (k * tau) / n,
      );
  }
  m.ring(0, 0.065, 0, rad * 0.78, 0.055, c.edge);
  m.ring(0, 0.066, 0, rad * 0.85, 0.028, c.edge);
  for (let j = 0; j < 8; j++)
    m.ring(
      Math.sin((j * pi) / 4) * rad * 0.23,
      0.069,
      Math.cos((j * pi) / 4) * rad * 0.23,
      rad * 0.18,
      0.045,
      c.edge,
      12,
    );
  for (let j = 0; j < r * r * 15; j++) {
    const a = rnd() * tau,
      d = r * (0.2 + 0.79 * Math.sqrt(rnd())),
      x = Math.sin(a) * d,
      z = Math.cos(a) * d;
    const grass =
      d > rad &&
      roads.every(
        (b) => Math.cos(a - b) < 0 || Math.abs(Math.sin(a - b)) * d > 1.53,
      );
    if (grass) {
      const f = rnd(),
        h = (0.1 + f * f * 0.3) * (d > r * 0.81 ? 1.56 : 1),
        col = color(c.grass[Math.floor(rnd() * 3)], 0.78 + rnd() * 0.38);
      for (let k = 0; k < 3; k++) {
        const dx = x + rnd() * 0.3 - 0.15,
          dz = z + rnd() * 0.28 - 0.14;
        m.tri(
          [dx, 0, dz],
          [dx + 0.08, 0, dz + 0.049],
          [dx + 0.18 - rnd() * 0.18, h * rnd() + 0.09, dz + 0.07],
          col,
        );
      }
      if (f > 0.958) {
        const col = rnd() < 0.36 ? gold : "#fff5dc";
        m.tri(
          [x - 0.09, h * 0.7, z],
          [x + 0.09, h * 0.73, z],
          [x, h * 0.98, z + 0.06],
          col,
        );
      }
    }
    if (rnd() < 0.35) {
      const col = c.leaves[1 + Math.floor(rnd() * 3)];
      m.tri(
        [x - 0.1, 0.079, z],
        [x + 0.087, 0.079, z - 0.023],
        [x + rnd() * 0.14, 0.084, z + 0.11],
        col,
      );
    }
  }
  return m.mesh(matte, false);
}
export function rock(seed: number, act: number) {
  const m = new Model(),
    c = palette[act],
    rnd = dice(seed);
  for (let j = 0; j < 7; j++) {
    const a = (j * tau) / 7,
      r = j === 0 ? 1.13 : 0.49,
      d = j === 0 ? 0 : 0.78;
    m.ball(
      [Math.sin(a) * d, 0.19, Math.cos(a) * d],
      [r, r * (0.78 + rnd() * 0.34), r],
      color(c.edge, 0.65 + rnd() * 0.55),
      [0, a, 0.23],
      true,
    );
  }
  m.ball([-0.13, 0.94, 0], [0.84, 0.34, 0.79], c.top);
  return m.mesh();
}
export function maple(seed: number, act: number) {
  const m = new Model(),
    c = palette[act],
    rnd = dice(seed),
    bark = "#492d31";
  const bend: P = [-0.42, 1.7, 0.3],
    fork: P = [0.22, 3.09, 0.22];
  m.rod([0, -0.26, 0], bend, 1, bark, 0.64);
  m.rod(bend, fork, 0.71, bark, 0.67);
  for (let j = 0; j < 6; j++) {
    const a = (j * tau) / 6;
    m.rod(
      [0, 0.54, 0],
      [Math.sin(a) * 1.2, 0, Math.cos(a) * 1.2],
      0.53,
      bark,
      0.15,
    );
    const from = j % 2 ? bend : fork,
      r = j === 0 ? 0.4 : 1.7 + rnd() * 0.65;
    const tip: P = [
        Math.sin(a) * r,
        (j % 2 ? 2.98 : 4.2) + rnd() * 0.83 + (j === 0 ? 1 : 0),
        Math.cos(a) * r,
      ],
      knob: P = [tip[0] * 0.72, tip[1] - 0.98, tip[2] * 0.73];
    m.rod(from, knob, 0.41, bark, 0.68);
    m.rod(knob, tip, 0.29, bark, 0.53);
    for (let k = 0; k < 5; k++) {
      const x = tip[0] + rnd() * 1.96 - 1,
        y = tip[1] - 0.59 + rnd() * 1.3,
        z = tip[2] + rnd() * 1.96 - 1;
      if (k < 2) m.rod(knob, [x, y, z], 0.18, bark, 0.25);
      const l = Math.min(
        3,
        Math.max(0, Math.floor((y - tip[1] + 0.57) * 2.45)),
      );
      m.ball(
        [x, y, z],
        [1.32, 0.63, 1.18],
        color(c.leaves[l], 0.77 + rnd() * 0.28),
        [0, a, rnd() * 0.5 - 0.25],
        true,
      );
      for (let n = 0; n < 34; n++) {
        const angle = tau * rnd(),
          d = rnd() * 1.61,
          xx = x + Math.cos(angle) * d,
          zz = z + Math.sin(angle) * d,
          yy = y + 0.68 - d * d * 0.31 + rnd() * 0.38;
        m.tri(
          [xx - 0.23, yy, zz],
          [xx + 0.23, yy + 0.11, zz],
          [xx, yy - 0.25, zz + 0.24],
          color(c.leaves[Math.min(3, l + 1)], 0.72 + rnd() * 0.4),
        );
      }
    }
  }
  return m.mesh();
}
export function bridge(a: Island, b: Island, width: number) {
  const l = dist(a, b) - a.r - b.r + 1.42,
    m = new Model(),
    n = Math.ceil(l / 0.63);
  for (let j = 0; j < n; j++) {
    m.box(
      [0, -0.146, (l * (j + 0.5)) / n],
      [width * 2 + 0.24, 0.28, l / n - 0.029],
      color("#ae6143", 0.74 + (j % 3) * 0.11),
    );
  }
  for (const sign of [1, -1]) {
    const x = sign * width;
    m.box([x, -0.32, l / 2], [0.29, 0.53, l], beam);
    m.box([x, 0.54, l / 2], [0.14, 0.17, l], vermilion);
    for (let j = 0; j <= Math.ceil(l / 2); j++) {
      const z = (j * l) / Math.ceil(l / 2);
      m.box([x, 0.22, z], [0.21, 1.26, 0.21], vermilion);
      m.box([x, 0.88, z], [0.25, 0.13, 0.25], ink);
      m.cyl([x, 0.98, z], [0.18, 0.19, 0.18], gold, 0.35);
    }
  }
  return m.mesh();
}
export function gate() {
  const m = new Model();
  for (const x of [-2.7, 2.7]) {
    m.cyl([x, 2.62, 0], [0.57, 5.35, 0.57], vermilion, 0.83, 10, [
      0,
      0,
      x * 0.025,
    ]);
    m.cyl([x, 0.41, 0], [0.71, 0.84, 0.71], ink);
    m.cyl([x, 0.9, 0], [0.66, 0.13, 0.66], gold);
    m.box([x, 5.15, 0], [0.73, 0.49, 0.78], beam);
    m.box([x * 0.75, 3.64, 0], [0.045, 0.91, 0.054], gold);
    m.cyl([x * 0.75, 3.13, 0], [0.41, 0.72, 0.41], "#ff962d");
    for (const y of [2.76, 3.52])
      m.cyl([x * 0.75, y, 0], [0.3, 0.09, 0.32], ink);
    m.cyl([x * 0.75, 2.56, 0], [0.1, 0.32, 0.1], vermilion);
  }
  m.box([0, 4.08, 0], [7.32, 0.33, 0.35], vermilion);
  m.box([0, 5.18, 0], [8.03, 0.47, 0.8], vermilion);
  m.box([0, 5.59, 0], [8.61, 0.45, 1.09], ink);
  for (const sign of [-1, 1]) {
    m.box([4.71 * sign, 5.67, 0], [1.3, 0.47, 1.1], ink, [0, 0, 0.18 * sign]);
    m.box([4.26 * sign, 5.27, 0], [0.82, 0.32, 0.79], vermilion, [
      0,
      0,
      0.18 * sign,
    ]);
  }
  m.box([0, 4.6, 0], [1.03, 1.6, 0.53], gold);
  m.box([0, 4.6, 0], [0.91, 1.49, 0.56], ink);
  for (const z of [-0.29, 0.29])
    m.box([0, 4.64, z], [0.46, 0.46, 0.03], gold, [0, 0, pi / 4]);
  return m.mesh();
}
export function shrine(tiers = 1) {
  const m = new Model();
  m.box([0, 0.28, 0], [2.42, 0.56, 2.42], ink);
  for (let j = 0; j < tiers; j++) {
    const y = j * 2,
      w = 2 - j * 0.21;
    m.box([0, y + 1.19, 0], [w, 1.37, w], beam);
    for (const s of [-1, 1]) {
      for (const dx of [-0.33, 0, 0.33]) {
        m.box([dx, y + 1.2, s * w * 0.5], [0.24, 0.69, 0.04], gold);
        m.box([s * w * 0.5, y + 1.2, dx], [0.04, 0.69, 0.24], gold);
      }
      for (const k of [-1, 1])
        m.cyl(
          [s * w * 0.5, y + 1.21, k * w * 0.5],
          [0.19, 1.65, 0.19],
          vermilion,
        );
    }
    m.cyl([0, y + 2.23, 0], [w * 2.42, 0.76, w * 2.42], ink, 0.38, 4, [
      0,
      pi / 4,
      0,
    ]);
    m.cyl([0, y + 1.91, 0], [w * 2.46, 0.14, w * 2.46], vermilion, 1, 4, [
      0,
      pi / 4,
      0,
    ]);
  }
  m.cyl([0, tiers * 2 + 0.84, 0], [0.34, 1.76, 0.34], gold, 0.07);
  return m.mesh();
}
export function lantern() {
  const m = new Model();
  m.cyl([0, 0.53, 0], [0.41, 1.06, 0.41], ink, 0.72);
  m.box([0, 1.17, 0], [0.65, 0.15, 0.65], ink);
  m.cyl([0, 1.48, 0], [0.55, 0.52, 0.55], "#ffbc50");
  m.cyl([0, 1.89, 0], [1.09, 0.38, 1.09], ink, 0.25, 4, [0, pi / 4, 0]);
  m.ball([0, 2.18, 0], [0.14, 0.21, 0.14], gold);
  return m.mesh();
}
export function actor(kind: number, weapon: number) {
  const hero = kind === -1,
    boss = kind >= 5,
    mage = kind === 4 || kind === 6,
    brute = kind === 3 || kind === 5;
  const g = new T.Group(),
    body = new T.Group(),
    head = new T.Group(),
    arm = new T.Group();
  const cloth = hero
    ? "#116574"
    : [
        "#993341",
        "#64314f",
        "#683570",
        "#743040",
        "#344779",
        "#8c2134",
        "#493683",
        "#2e1e34",
      ][kind];
  const trim = hero ? gold : boss ? "#ffc352" : "#d18d67",
    dark = hero ? "#123041" : "#241b36",
    scarlet = hero ? "#ff3515" : "#dc193a";
  const bone = hero ? "#fff8d9" : mage ? "#d4edff" : "#eed0ad";
  const m = new Model(),
    h = new Model(),
    sword = new Model(),
    glow = new Model();
  m.cyl([0, 0.92, 0], [0.58, 0.74, 0.51], dark, 1.36);
  m.cyl([0, 0.69, 0], [0.94, 0.53, 0.69], cloth, 0.64);
  m.cyl([0, 0.49, 0], [0.9, 0.067, 0.66], trim, 0.99);
  m.cyl([0, 0.85, 0], [0.71, 0.18, 0.66], dark);
  m.cyl([0, 0.88, 0], [0.74, 0.045, 0.68], trim);
  m.box([0, 0.86, 0.34], [0.16, 0.16, 0.042], trim, [0, 0, 0.78]);
  m.box([0, 1, -0.3], [0.66, 0.94, 0.16], cloth, [0.27, 0, 0]);
  m.box([0, 1.04, -0.424], [0.24, 0.24, 0.036], trim, [0.27, 0, pi / 4]);
  m.box([0, 1.04, -0.451], [0.15, 0.15, 0.046], dark, [0.27, 0, pi / 4]);
  m.box([0, 0.64, -0.53], [0.61, 0.042, 0.06], trim, [0.27, 0, 0]);
  for (const sign of [-1, 1]) {
    for (let j = 0; j < 3; j++) {
      const r = brute ? 0.54 : 0.33;
      m.box(
        [sign * (0.38 + 0.056 * j), 1.32 - 0.094 * j, 0],
        [r, 0.13, 0.54],
        j === 0 ? trim : j === 2 ? cloth : dark,
        [0, 0, -sign * 0.14],
      );
    }

    h.rod(
      [sign * 0.24, 0.26, 0.09],
      [sign * (hero ? 0.415 : 0.68), hero ? 0.82 : 0.69, 0.04],
      hero ? 0.42 : 0.24,
      hero ? bone : trim,
      0.02,
      4,
    );
    if (hero)
      h.tri(
        [sign * 0.42, 0.722, 0.096],
        [sign * 0.211, 0.338, 0.31],
        [sign * 0.44, 0.32, 0.294],
        scarlet,
      );
    else
      h.rod(
        [sign * 0.44, 0.47, 0.074],
        [sign * 0.55, 0.85, 0.1],
        0.17,
        trim,
        0.03,
      );
    if (boss)
      h.rod(
        [sign * 0.19, 0.29, 0.13],
        [sign * 0.23, 1.03, 0.08],
        0.196,
        gold,
        0.05,
      );
  }
  h.ball([0, 0, -0.02], [0.5, 0.516, 0.49], dark, [0, 0.4, 0], true);
  h.ball([0, 0.008, 0.237], [0.477, 0.494, 0.368], bone, [0.11, 0.05, 0], true);
  if (hero) h.ball([0, -0.155, 0.48], [0.205, 0.164, 0.18], bone);
  h.ball([0, -0.115, 0.646], [0.071, 0.063, 0.054], dark);
  h.box([0, 0.251, 0.527], [0.114, 0.114, 0.048], scarlet, [0.32, 0, 0.78]);
  for (const sign of [-1, 1]) {
    h.box([sign * 0.198, 0.048, 0.553], [0.27, 0.1, 0.06], dark, [
      0,
      sign * 0.43,
      sign * 0.38,
    ]);
    glow.box(
      [sign * 0.181, 0.044, 0.584],
      [0.149, 0.038, 0.065],
      hero ? "#ff7e0d" : "#ff0631",
      [0, sign * 0.43, sign * 0.38],
    );
    h.box([sign * 0.304, -0.079, 0.47], [0.19, 0.042, 0.048], scarlet, [
      0,
      sign * 0.67,
      sign * 0.43,
    ]);
    h.box([sign * 0.292, -0.148, 0.447], [0.135, 0.04, 0.052], scarlet, [
      0,
      sign * 0.67,
      sign * 0.45,
    ]);
  }
  if (kind === 7) {
    for (let j = 0; j < 12; j++) {
      const a = (j * pi) / 6;
      h.rod(
        [Math.sin(a) * 0.71, Math.cos(a) * 0.71, -0.21],
        [Math.sin(a) * 1.09, Math.cos(a) * 1.09, -0.21],
        0.133,
        "#ff9135",
        0.01,
      );
    }
    h.rod([0, 0, -0.25], [0, 0, -0.31], 1.64, "#ff6129", 1, 24);
    h.rod([0, 0, -0.2], [0, 0, -0.33], 1.51, dark, 1, 24);
    for (const sign of [-1, 1]) {
      m.rod(
        [sign * 0.5, 1.17, 0],
        [sign * 0.89, 1.72, -0.08],
        0.4,
        trim,
        0.18,
        5,
      );
      m.rod(
        [sign * 0.67, 1.17, 0],
        [sign * 1.05, 0.49, -0.05],
        0.29,
        cloth,
        0.22,
      );
    }
  }
  if (kind === 6) {
    for (const sign of [-1, 1])
      for (let j = 0; j < 3; j++) {
        h.rod(
          [sign * (0.48 + j * 0.12), 0.21, -0.21],
          [sign * (0.61 + j * 0.19), -0.48 - j * 0.11, -0.36],
          0.073,
          "#b9efff",
          0.63,
        );
      }
  }
  if (!hero) {
    h.box([0, -0.192, 0.52], [0.27, 0.12, 0.06], dark);
    for (const x of [-0.111, 0.111])
      h.cyl([x, -0.166, 0.576], [0.084, 0.166, 0.08], bone, 0.02);
  }
  if (mage || kind === 2) {
    h.cyl([0, 0.43, 0], [1.67, 0.51, 1.68], cloth, 0.16, 12);
    h.cyl([0, 0.21, 0], [1.71, 0.071, 1.71], trim, 1, 12);
  }
  if (boss) {
    h.ring(0, 0, 0, 0.84, 0.062, trim, 40);
    for (let j = 0; j < 10; j++) {
      const a = (j * tau) / 10;
      h.rod(
        [Math.sin(a) * 0.75, 0, Math.cos(a) * 0.75],
        [Math.sin(a) * 0.99, 0, Math.cos(a) * 0.99],
        0.11,
        gold,
        0,
      );
    }
  }
  m.cyl([0, 1.423, 0], [0.91, 0.27, 0.82], hero ? scarlet : cloth, 1.07);
  m.cyl([0, 1.54, 0], [0.94, 0.06, 0.85], hero ? "#ff7022" : trim);
  if (hero) {
    h.box([0, 0.195, -0.44], [0.102, 0.52, 0.086], vermilion, [0, 0, 0.26]);
    h.ball([0, 0.28, -0.482], [0.15, 0.11, 0.12], scarlet);
  }
  if (brute || (hero && weapon === 2)) {
    sword.cyl([0, 0, 0.49], [0.11, 2.2, 0.11], beam, 1, 8, [pi / 2, 0, 0]);
    sword.cyl([0, 0, 1.27], [0.57, 0.95, 0.57], ink, 1.31, 7, [pi / 2, 0, 0]);
    for (const z of [0.83, 1.58])
      sword.cyl([0, 0, z], [0.73, 0.103, 0.73], trim, 1, 7, [pi / 2, 0, 0]);
    for (let i = 0; i < 5; i++) {
      const a = (i * tau) / 5;
      sword.rod(
        [0, 0, 1.23],
        [Math.cos(a) * 0.52, Math.sin(a) * 0.52, 1.23],
        0.25,
        bone,
        0,
      );
    }
  } else if (kind === 1 || mage || (hero && weapon === 1)) {
    sword.rod([0, 0, -1], [0, 0, 2.14], 0.088, trim);
    sword.rod([0, 0, 1.92], [0, 0, 2.77], 0.33, bone, 0, 4);
    sword.ball([0, 0, 1.89], [0.18, 0.18, 0.18], scarlet);
  } else if (kind === 2) {
    sword.rod([0, 0, -0.18], [0, 0, 1.2], 0.087, trim);
    for (const sign of [-1, 1])
      sword.rod([0, 0, 0.54], [0, sign * 0.94, -0.13], 0.126, bone, 0.3);
  } else {
    sword.rod([0, 0, -0.41], [0, 0, 0.29], 0.113, dark);
    sword.rod([0, 0, 0.134], [0, 0, 0.24], 0.47, trim);
    sword.box([0, 0, 0.91], [0.092, 0.206, 1.4], hero ? "#fff9d6" : "#cad1d5");
    sword.box([0, 0.071, 0.91], [0.104, 0.071, 1.42], hero ? gold : scarlet);
    sword.rod([0, 0, 1.58], [0, 0.105, 1.95], 0.212, bone, 0.04, 4);
  }
  head.add(h.mesh(), glow.mesh(light));
  const hip = 0.69;
  head.position.y = 1.786 - hip;
  arm.add(sword.mesh());
  const hands = [-1, 1].map((side) => {
    const sleeve = new Model();
    sleeve.rod([0, 0, 0], [side * 0.14, -0.31, 0.26], 0.235, cloth);
    sleeve.ball([side * 0.14, -0.31, 0.26], [0.151, 0.157, 0.16], dark);
    sleeve.cyl(
      [side * 0.13, -0.25, 0.22],
      [0.273, 0.055, 0.26],
      trim,
      1,
      8,
      [-0.67, 0, 0],
    );
    const hand = sleeve.mesh();
    hand.position.set(0.38 * side, 1.27 - hip, 0.05);
    body.add(hand);
    return hand;
  });
  const legs = [-1, 1].map(() => {
    const l = new Model(),
      u = new Model(),
      boot = new Model();
    u.cyl([0, -0.5, 0], [0.235, 1.1, 0.235], dark, 1.16);
    l.cyl([0, -0.5, 0], [0.228, 1.13, 0.228], dark, 1.14);
    l.cyl([0, -0.31, 0], [0.262, 0.19, 0.26], trim);
    boot.box([0, 0, 0.061], [0.26, 0.176, 0.41], dark);
    const thigh = u.mesh(),
      shin = l.mesh(),
      foot = boot.mesh();
    g.add(thigh, shin, foot);
    return { thigh, shin, foot };
  });
  const scarf: T.Mesh[] = [];
  if (hero || kind === 5)
    for (let j = 0; j < 8; j++) {
      const strip = new Model();
      strip.box(
        [0, 0, -0.143],
        [0.265 - j * 0.013, 0.055, 0.32],
        j === 6 ? gold : scarlet,
      );
      const part = strip.mesh();
      if (j === 0) {
        part.position.set(0, 1.52 - hip, -0.29);
        body.add(part);
      } else {
        part.position.z = -0.28;
        scarf[j - 1].add(part);
      }
      scarf.push(part);
    }
  const torso = m.mesh();
  torso.position.y = -hip;
  body.add(head, arm, torso);
  g.add(body);
  return { g, head, arm, body, legs, scarf, torso, hands, hip };
}
export type Actor = ReturnType<typeof actor>;

export function spirit() {
  const m = new Model(),
    ivory = "#fff3bd",
    tail: [number, number, number] = [0, 0.62, -0.49];
  m.ball([0, 0.43, 0], [0.32, 0.29, 0.58], ivory);
  m.ball([0, 0.74, 0.36], [0.438, 0.383, 0.39], ivory);
  for (const s of [-1, 1]) {
    m.rod([s * 0.23, 0.88, 0.31], [s * 0.33, 1.26, 0.28], 0.35, ivory, 0.02, 4);
    m.ball([s * 0.15, 0.773, 0.682], [0.055, 0.069, 0.076], ink);
    m.box([s * 0.16, 0.21, 0.18], [0.139, 0.37, 0.21], ivory);
    m.box([s * 0.16, 0.21, -0.22], [0.139, 0.37, 0.21], ivory);
  }
  m.ball([0, 0.568, 0.72], [0.056, 0.043, 0.074], ink);
  m.cyl([0, 0.504, 0.35], [0.68, 0.138, 0.61], vermilion);
  m.rod([0, 0.36, -0.32], tail, 0.19, "#ff6526", 2);
  m.rod(tail, [0.11, 0.973, -0.74], 0.39, ivory, 0.087);
  return m.mesh(light, false);
}
