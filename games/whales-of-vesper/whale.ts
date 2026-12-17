import * as T from "three";
import {
  Craft,
  v,
  glow,
  rand,
  PI,
  tau,
  group,
  paint,
  gold,
  ink,
  lemon,
  brass,
  teal,
  cream,
  red,
} from "./craft.ts";

// A continuous loft from the blunt head to the caudal peduncle. One unit here is about two metres.
const sections = [
  [-7, 0.015, 0.02, 0.32],
  [-6.88, 0.48, 0.8, 0.34],
  [-6.55, 0.96, 1.44, 0.31],
  [-5.9, 1.4, 1.83, 0.24],
  [-5, 1.68, 2.03, 0.1],
  [-4, 1.84, 2.12, 0.04],
  [-3, 1.95, 2.09, 0],
  [-2, 2, 1.99, 0],
  [-1, 1.96, 1.86, 0.02],
  [0, 1.79, 1.68, 0.1],
  [1, 1.53, 1.45, 0.15],
  [2, 1.25, 1.19, 0.17],
  [3, 0.97, 0.87, 0.12],
  [4, 0.74, 0.61, 0.03],
  [5, 0.54, 0.44, -0.09],
  [6, 0.38, 0.35, -0.24],
  [7, 0.31, 0.39, -0.36],
  [7.6, 0.18, 0.43, -0.32],
  [7.97, 0.015, 0.05, -0.3],
];
function skin() {
  return paint(2048, 768, (c) => {
    const r = rand(114);
    const g = c.createLinearGradient(0, 0, 0, 768);
    for (const [stop, color] of [
      [0, "#d99762"],
      [0.115, "#ffe3af"],
      [0.176, "#e6c78b"],
      [0.181, "#894b3e"],
      [0.187, "#102037"],
      [0.27, "#164458"],
      [0.37, "#247983"],
      [0.46, "#164259"],
      [0.5, "#11293f"],
    ] as const) {
      g.addColorStop(stop, color);
      if (stop !== 0.5) g.addColorStop(1 - stop, color);
    }
    c.fillStyle = g;
    c.fillRect(0, 0, 2048, 768);
    for (let i = 0; i < 29000; i++) {
      c.fillStyle = r() < 0.52 ? "rgba(252,243,189,.082)" : "rgba(0,10,38,.073)";
      c.beginPath();
      c.ellipse(r() * 2048, r() * 768, 0.6 + r() ** 4 * 19, 0.4 + r() ** 5 * 5, 0.2, 0, tau);
      c.fill();
    }
    for (let j = 0; j < 2; j++) {
      c.save();
      if (j) {
        c.translate(0, 768);
        c.scale(1, -1);
      }
      for (let i = 0; i < 17; i++) {
        c.lineWidth = 1.1;
        c.strokeStyle = "#78422fb0";
        c.beginPath();
        c.moveTo(0, 125);
        c.bezierCurveTo(320, 9 * i, 630, 8 * i, 1430, 0);
        c.stroke();
      }
      for (let i = 0; i < 5; i++) {
        c.strokeStyle = i % 2 ? "#8bdabe" : "#e4b766";
        c.lineWidth = i === 0 ? 3 : 1.4;
        c.beginPath();
        c.moveTo(0, 178 + i * 6);
        c.bezierCurveTo(300, 175 + i * 5, 300, 85 + i * 6, 534, 191 + i * 4);
        c.bezierCurveTo(905, 342 + i * 5, 1020, 164 - i * 4, 1440, 238 + i * 7);
        c.quadraticCurveTo(1840, 300 + i * 8, 2048, 172 + i * 6);
        c.stroke();
      }
      for (let i = 0; i < 450; i++) {
        const x = r() * 2048,
          y = 210 + r() * 166,
          s = 1 + r() ** 5 * 7;
        c.fillStyle = r() > 0.38 ? "#8ee5d9aa" : "#ffe898";
        c.beginPath();
        c.ellipse(x, y, s, s * 0.55, 0, 0, tau);
        c.fill();
      }
      for (let i = 0; i < 7; i++) {
        const x = 650 + i * 158,
          y = 307 + 32 * Math.sin(i * 1.38);
        c.strokeStyle = "#e9bd6b";
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(x - 55, y);
        c.lineTo(x, y - 18);
        c.lineTo(x + 55, y);
        c.lineTo(x, y + 18);
        c.closePath();
        c.stroke();
        c.fillStyle = "#ffe7a2";
        c.beginPath();
        c.ellipse(x, y, 10, 6, 0, 0, tau);
        c.fill();
      }
      c.restore();
    }
  });
}
function loft() {
  const geometry = new T.BufferGeometry();
  const points: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  for (const [i, [x, ry, rz, offset]] of sections.entries()) {
    for (let j = 0; j <= 64; j++) {
      const a = (tau * j) / 64;
      points.push(x, offset - ry * Math.cos(a), rz * Math.sin(a));
      uv.push((x + 7) / 15, j / 64);
      const k = i * 65 + j;
      if (i && j) index.push(k - 66, k - 1, k, k - 66, k, k - 65);
    }
  }
  geometry.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}
function fin(parent: T.Object3D, outline: number[][], k: number, tail = false) {
  const path = new T.CatmullRomCurve3(
    outline.map(([x, y, z]) => v(x, y, z * k)),
    true,
  );
  const center = path
    .getPoints(40)
    .reduce((a, b) => a.add(b), v())
    .multiplyScalar(1 / 41);
  const pos: number[] = [],
    col: number[] = [];
  const tri = (a: T.Vector3, b: T.Vector3, d: T.Vector3, tint: number[]) => {
    pos.push(...a.toArray(), ...b.toArray(), ...d.toArray());
    for (const c of tint) col.push(...new T.Color(c).toArray());
  };
  const normal = tail ? v(0, 0.23, 0) : v(0, 0.165, 0.1 * k);
  for (let i = 0; i < 48; i++) {
    const a = path.getPoint(i / 48),
      b = path.getPoint((i + 1) / 48);
    const A = a.clone().lerp(center, 0.16),
      B = b.clone().lerp(center, 0.16);
    const edge = i < 20 ? 0xffdb89 : 0x42b1af;
    tri(a, b, A, [edge, edge, teal]);
    tri(A, b, B, [teal, edge, teal]);
    tri(A, B, center.clone().add(normal), [teal, teal, ink]);
    tri(a, b, center.clone().sub(normal), [edge, edge, 0x95b4aa]);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  parent.add(new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })));
}
export function whale(scene: T.Object3D, size: number, ornate = true) {
  const root = group(scene);
  root.scale.setScalar(size);
  const body = new T.Mesh(
    loft(),
    new T.MeshPhongMaterial({ map: skin(), shininess: 15, specular: 0x455257, side: T.DoubleSide }),
  );
  root.add(body);
  const pos = body.geometry.getAttribute("position"),
    rest = pos.array.slice();
  const tail = group(root, 7, -0.36),
    fins: T.Group[] = [];
  const detail = new Craft(root);
  for (const k of [-1, 1]) {
    fin(
      tail,
      [
        [-0.5, 0, 0],
        [-0.08, 0.12, 1.5],
        [1, 0.36, 3.24],
        [1.83, 0.87, 3.86],
        [1.64, 0.47, 2.39],
        [1.45, 0.18, 1],
        [0.96, 0, 0],
      ],
      k,
      true,
    );
    const f = group(root, -2.58, -0.37, k * 1.84);
    fins.push(f);
    fin(
      f,
      [
        [-0.3, 0, 0],
        [0.12, -0.56, 1.35],
        [1.21, -1.43, 2.93],
        [3.83, -2.27, 4.53],
        [4.43, -2.1, 4.7],
        [3.1, -1.89, 3.25],
        [2.2, -1.35, 2.4],
        [1.48, -0.65, 1.1],
        [1.42, 0, 0],
      ],
      k,
    );
    detail.add("ball", ink, -4.14, -0.36, 2.05 * k, 0.48, 0.29, 0.13);
    detail.add("ball", gold, -4.22, -0.35, 2.135 * k, 0.233, 0.214, 0.12, 0, 0, 0, true);
    detail.add("ball", ink, -4.26, -0.34, 2.21 * k, 0.141, 0.165, 0.075);
    detail.add("ball", 0xfff8e4, -4.32, -0.27, 2.27 * k, 0.054, 0.045, 0.03, 0, 0, 0, true);
    glow(root, -4.24, -0.35, 2.3 * k, 0xffae42, 0.95, 0.41);
    for (let j = 0; j < 9; j++) {
      const a = (j / 9) * 1.1;
      detail.add(
        "ball",
        j % 3 === 0 ? lemon : 0x368489,
        -6.61 + 0.89 * a,
        0.84 + 0.61 * a,
        (0.96 + 0.46 * a) * k,
        0.075 + 0.02 * Math.cos(j),
        0.073,
        0.076,
      );
    }
    if (ornate) {
      for (let j = 0; j < 7; j++) {
        const x = -1.55 + j * 0.46,
          y = 1.98 - 0.15 * j;
        detail.cable(
          v(x, y - 0.27, k * 0.84),
          v(x + 0.57, y - 1.52, k * (1.94 - 0.105 * j)),
          0.11,
          0.024,
          gold,
          6,
        );
        detail.add(
          "leaf",
          lemon,
          x + 0.57,
          y - 1.52,
          k * (1.94 - 0.105 * j),
          0.09,
          0.2,
          0.08,
          0,
          0,
          0,
          true,
        );
      }
      detail.cable(v(-4, 1.12, 1.79 * k), v(-1.64, 1.52, 1.49 * k), 0.75, 0.035, gold);
    }
  }
  detail.add("cone", ink, 2.6, 1.31, 0, 0.4, 1.13, 0.21, 0, 0, -0.65);
  if (ornate) {
    for (let i = 0; i < 3; i++) {
      const x = -1.6 + i * 0.95,
        h = 1.5 - i * 0.27;
      detail.rod(brass, x, 1.74, 0, 0.61, 0.44);
      detail.rod(ink, x, 1.96 + h * 0.47, 0, 0.4, h);
      for (let j = 0; j < 8; j++)
        detail.rod(
          lemon,
          x + 0.38 * Math.sin((j * PI) / 4),
          2 + h * 0.49,
          0.38 * Math.cos((j * PI) / 4),
          0.052,
          h * 0.63,
          true,
        );
      detail.add("cone", i ? teal : red, x, 2.29 + h, 0, 0.62, 0.89, 0.62);
      detail.rod(gold, x, 2.86 + h, 0, 0.032, 0.8);
      detail.add("leaf", cream, x, 3.3 + h, 0, 0.105, 0.21, 0.105, 0, 0, 0, true);
    }
  }
  detail.finish(false);
  return {
    root,
    animate(t: number) {
      const sway = Math.sin(t * 0.89);
      const offset = (x: number) =>
        Math.pow(Math.max(0, x + 1) / 8, 2) * 1.23 * Math.sin(t * 1.09 - x * 0.38);
      for (let i = 0; i < pos.count; i++) pos.setY(i, rest[i * 3 + 1] + offset(rest[i * 3]));
      pos.needsUpdate = true;
      tail.position.y = -0.36 + offset(7);
      tail.rotation.z = offset(7.5) - offset(6.5);
      fins.forEach((f, i) => {
        f.rotation.x = (i ? 1 : -1) * (0.15 * sway + 0.05);
        f.rotation.y = (i ? 1 : -1) * 0.074 * Math.cos(t * 0.74);
      });
      root.rotation.z = 0.034 * Math.cos(t * 0.67);
      root.rotation.x = 0.055 * sway;
    },
  };
}
