import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { canvas, random } from "./sky.ts";
import { surface, railHeight } from "./physics.ts";
import type { Course } from "./physics.ts";
import type { Point, Island } from "./courses.ts";

const white = 0xfff8e8,
  orange = 0xff6128,
  gold = 0xffbd17,
  dark = 0x252851,
  teal = 0x44ffef;

// Bake stationary parts into one draw call, including their individual colors.
class Parts {
  pieces: T.BufferGeometry[] = [];
  add(
    g: T.BufferGeometry,
    color: number,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    const geo = g.index ? g.toNonIndexed() : g;
    const n = geo.getAttribute("position").count;
    const colors = new Float32Array(n * 3);
    const c = new T.Color(color);
    for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
    geo.setAttribute("color", new T.BufferAttribute(colors, 3));
    geo.deleteAttribute("uv");
    geo.rotateZ(rz).rotateX(rx).rotateY(ry).translate(x, y, z);
    this.pieces.push(geo);
  }
  oval(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number,
  ) {
    this.add(new T.SphereGeometry(1, 24, 16).scale(w, h, d), c, x, y, z);
  }
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number,
    r = 0.055,
    ry = 0,
  ) {
    this.add(
      r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d),
      c,
      x,
      y,
      z,
      0,
      ry,
    );
  }
  disk(
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    c: number,
    rt = r,
  ) {
    this.add(new T.CylinderGeometry(rt, r, h, 36), c, x, y, z);
  }
  ring(x: number, y: number, z: number, r: number, width: number, c: number) {
    this.add(new T.TorusGeometry(r, width, 8, 48), c, x, y, z, Math.PI / 2);
  }
  finish() {
    const geo = mergeGeometries(this.pieces)!;
    const material = new T.MeshPhongMaterial({
      vertexColors: true,
      shininess: 26,
      specular: 0x15101e,
    });
    return new T.Mesh(geo, material);
  }
}

function outline(shape: Point[], offset: number) {
  const path = new T.Shape();
  const count = shape.length;
  for (let i = 0; i < count; i++) {
    const [x, z] = shape[i],
      [a, b] = shape[(i + count - 1) % count],
      [c, d] = shape[(i + 1) % count];
    const dx = Math.sign(x - a),
      dz = Math.sign(z - b),
      ex = Math.sign(c - x),
      ez = Math.sign(d - z);
    const u = x + offset * (dz + ez),
      v = -z + offset * (dx + ex);
    const r = Math.max(0.06, 0.38 + offset * (dx * ez - ex * dz));
    const startX = u - r * dx,
      startY = v + r * dz;
    if (!i) path.moveTo(startX, startY);
    else path.lineTo(startX, startY);
    path.quadraticCurveTo(u, v, u + r * ex, v - r * ez);
  }
  path.closePath();
  return path;
}

function extrude(s: T.Shape, depth: number, bevel: number) {
  return new T.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: !!bevel,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 5,
  });
}

function grass(course: Course, island: Island, sector: number) {
  const { hole } = course;
  const p = canvas(1024, 1024);
  const rnd = random(13243);
  const colors = [
    ["#31d497", "#3fe1a2"],
    ["#35c5d4", "#42d6dd"],
    ["#78d963", "#91e876"],
  ][sector];
  p.scale(51.2, 51.2);
  p.translate(10, 10);
  for (let i = -8; i < 8; i++) {
    for (let j = -8; j < 8; j++) {
      p.fillStyle = colors[(i + j) & 1];
      p.fillRect(i * 1.25, j * 1.25, 1.25, 1.25);
    }
  }
  for (let i = 0; i < 54000; i++) {
    p.fillStyle = i % 3 ? "#00375210" : "#fffcb934";
    p.fillRect(rnd() * 20 - 10, rnd() * 20 - 10, 0.02, 0.041);
  }
  const shadow = (x: number, z: number, r: number, dz = 0.12) => {
    const g = p.createRadialGradient(x, z + dz, 0, x, z + dz, r);
    g.addColorStop(0, "#05123e94");
    g.addColorStop(0.53, "#05285755");
    g.addColorStop(1, "#084b6200");
    p.fillStyle = g;
    p.fillRect(x - r, z - r + dz, r * 2, r * 2);
  };
  for (const { at, radius } of hole.bumpers ?? [])
    shadow(...at, radius + 0.69, 0.21);
  for (const pt of hole.portals ?? []) shadow(...pt, 1.16);
  for (const {
    rail: [x, z, a, b],
  } of course.walls) {
    p.strokeStyle = "#003d593c";
    p.lineWidth = 0.34;
    p.lineCap = "round";
    p.shadowColor = "#003650d9";
    p.shadowBlur = 14;
    p.beginPath();
    p.moveTo(x - 0.05, z + 0.1);
    p.lineTo(a - 0.05, b + 0.1);
    p.stroke();
  }
  p.shadowBlur = 0;
  p.beginPath();
  p.arc(...hole.tee, 0.63, 0, Math.PI * 2);
  p.lineWidth = 0.047;
  p.strokeStyle = "#f2ffdd9e";
  p.stroke();
  const [x, z] = hole.cup;
  p.strokeStyle = "#06496e49";
  p.lineWidth = 0.09;
  p.beginPath();
  p.moveTo(x, z);
  p.lineTo(x - 0.83, z + 1.44);
  p.stroke();
  p.fillStyle = "#08476b38";
  p.beginPath();
  p.moveTo(x - 0.63, z + 1.15);
  p.lineTo(x - 0.83, z + 1.44);
  p.lineTo(x + 0.55, z + 1.36);
  p.lineTo(x + 0.74, z + 0.99);
  p.fill();
  p.fillStyle = "#07204b";
  p.beginPath();
  p.arc(x, z, 0.56, 0, 2 * Math.PI);
  p.fill();
  p.strokeStyle = "#f7fff0a6";
  p.lineWidth = 0.043;
  p.setLineDash([0.33, 0.2]);
  p.beginPath();
  p.arc(x, z, 1, 0, 2 * Math.PI);
  p.stroke();
  const geometry = new T.ShapeGeometry(outline(island.shape, 0), 5);
  const uv = geometry.getAttribute("uv");
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, 0.5 + uv.getX(i) / 20, 0.5 + uv.getY(i) / 20);
  const map = new T.CanvasTexture(p.canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const turf = new T.Mesh(geometry, new T.MeshBasicMaterial({ map }));
  turf.rotation.x = -Math.PI / 2;
  turf.position.y = island.height;
  return turf;
}

export function buildCourse(c: Course, sector: number) {
  const group = new T.Group();
  const batch = new Parts();
  const { hole } = c;
  for (const island of hole.islands) {
    const { shape, height: y } = island;
    for (const [base, depth, pad, color] of [
      [-1.18, 0.24, -0.26, dark],
      [-0.93, 0.08, -0.18, teal],
      [-0.81, 0.28, -0.07, 0x51568b],
      [-0.5, 0.31, 0.03, orange],
      [-0.16, 0.1, 0.065, white],
    ]) {
      batch.add(
        extrude(outline(shape, pad), depth, 0.038),
        color,
        0,
        y + base,
        0,
        -Math.PI / 2,
      );
    }
    const rim = outline(shape, 0.1);
    // The inside face of a rail winds in the opposite direction.
    rim.holes.push(new T.Path(outline(shape, -0.1).getPoints(5).reverse()));
    batch.add(
      extrude(rim, railHeight + 0.05, 0.029),
      white,
      0,
      y - 0.06,
      0,
      -Math.PI / 2,
    );
    group.add(grass(c, island, sector));
    for (let i = 0; i < shape.length; i++) {
      const [x, z] = shape[i],
        [a, b] = shape[(i + 1) % shape.length];
      const len = Math.hypot(a - x, b - z);
      const ang = Math.atan2(x - a, b - z);
      const n = Math.ceil(len / 3.2);
      for (let j = 1; j < n; j++) {
        const t = j / n,
          X = x + (a - x) * t,
          Z = z + (b - z) * t;
        batch.box(X, y + 0.1, Z, 0.307, 0.51, 0.28, 0xff8735, 0.035, ang);
        batch.box(X, y - 0.477, Z, 0.38, 0.4, 0.8, dark, 0.04, ang);
        batch.box(X, y - 0.475, Z, 0.39, 0.123, 0.57, teal, 0.018, ang);
      }
    }
  }
  for (const [x, z, a, b] of hole.rails ?? []) {
    const X = (x + a) / 2,
      Z = (z + b) / 2,
      Y = surface(hole, X, Z),
      w = Math.hypot(a - x, b - z) + 0.25;
    const angle = -Math.atan2(b - z, a - x);
    batch.box(X, Y + 0.32, Z, w, 0.64, 0.29, 0x4c396c, 0.04, angle);
    batch.box(X, Y + 0.6, Z, w + 0.015, 0.17, 0.33, 0xff6339, 0.04, angle);
    for (let t = 0.1; t < 1; t += 0.7 / w) {
      batch.box(
        x + (a - x) * t,
        Y + 0.604,
        z + (b - z) * t,
        0.29,
        0.175,
        0.34,
        white,
        0.015,
        angle,
      );
    }
  }
  for (const {
    at: [x, z],
    radius: r,
  } of hole.bumpers ?? []) {
    const y = surface(hole, x, z);
    batch.disk(x, y + 0.18, z, r, 0.36, dark);
    batch.disk(x, y + 0.49, z, r, 0.46, 0xff375b);
    batch.ring(x, y + 0.42, z, r - 0.012, 0.05, white);
    batch.disk(x, y + 0.79, z, r, 0.17, 0xffb72e, r - 0.09);
    batch.disk(x, y + 0.89, z, r - 0.14, 0.1, 0xea3459);
    batch.ring(x, y + 0.942, z, r * 0.44, 0.04, white);
  }
  const [x, z] = hole.cup,
    y = c.goal;
  batch.ring(x, y + 0.018, z, 0.56, 0.067, white);
  batch.disk(x, y + 0.027, z, 0.49, 0.04, 0x0a1033);
  for (let i = 0; i < 8; i++)
    batch.disk(
      x,
      y + 0.154 + i * 0.3,
      z,
      0.052,
      0.305,
      i % 2 ? white : 0xe63550,
    );
  batch.oval(x, y + 2.5, z, 0.139, 0.139, 0.139, gold);
  group.add(batch.finish());
  return group;
}

export function flag() {
  const parts = new Parts();
  for (let i = 0; i < 6; i++) {
    for (let j = 0; j < 4; j++) {
      const x = 0.12 + i * 0.24;
      parts.box(
        x,
        2.23 - j * 0.218 + 0.035 * Math.sin(x * 4),
        0.08 * Math.sin(x * 5),
        0.253,
        0.237,
        0.06,
        i >= 2 && (j + i) % 2 === 0 ? white : 0xff2446,
        0,
        -0.36 * Math.cos(x * 5),
      );
    }
  }
  return parts.finish();
}
export function vortex() {
  const p = new Parts();
  p.disk(0, 0.029, 0, 0.78, 0.048, dark);
  p.ring(0, 0.08, 0, 0.74, 0.067, 0x4bffe0);
  p.ring(0, 0.081, 0, 0.6, 0.037, 0xa96bff);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    p.add(
      new T.TorusGeometry(0.46, 0.052, 6, 11, 1.5),
      0x67feff,
      Math.sin(a) * 0.16,
      0.09,
      Math.cos(a) * 0.16,
      -Math.PI / 2,
      0,
      a,
    );
    p.oval(
      0.77 * Math.cos(a),
      0.16,
      0.77 * Math.sin(a),
      0.104,
      0.12,
      0.104,
      white,
    );
  }
  return p.finish();
}
export function star() {
  const shape = new T.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5,
      r = i % 2 ? 0.345 : 0.625;
    const x = r * Math.sin(a),
      y = r * Math.cos(a);
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const batch = new Parts();
  batch.add(extrude(shape, 0.133, 0.058), 0xff9d14, 0, 0, -0.066);
  batch.add(extrude(shape, 0.154, 0.012), 0xffe846, 0, 0, 0.011);
  batch.add(extrude(shape, 0.154, 0.012), 0xffe846, 0, 0, -0.165);
  return batch.finish();
}

export function caddy() {
  const group = new T.Group(),
    body = new Parts(),
    eyes = new Parts(),
    arm = new Parts();
  body.oval(0, 1.07, 0, 1.03, 0.89, 0.91, white);
  body.oval(0, 1.04, 0.39, 0.936, 0.735, 0.622, 0x494a7d);
  body.oval(0, 1.06, 0.516, 0.874, 0.667, 0.557, 0x141d43);
  body.oval(-0.41, 1.47, 0.872, 0.16, 0.051, 0.05, 0x6590c6);
  for (const s of [-1, 1]) {
    body.oval(s * 0.99, 1.05, 0, 0.219, 0.43, 0.4, orange);
    body.oval(s * 1.13, 1.05, 0, 0.13, 0.25, 0.23, white);
    eyes.oval(s * 0.3, 0, 0, 0.082, 0.174, 0.082, teal);
    body.oval(s * 0.29, -0.57, 0, 0.23, 0.235, 0.29, dark);
    body.oval(s * 0.29, -0.62, 0.064, 0.22, 0.215, 0.3, orange);
  }
  body.add(
    new T.TorusGeometry(0.12, 0.028, 8, 12, Math.PI),
    teal,
    0,
    0.931,
    1.051,
    0,
    0,
    Math.PI,
  );
  body.disk(0, 2.12, 0, 0.038, 0.45, dark);
  body.oval(0, 2.396, 0, 0.149, 0.149, 0.149, gold);
  body.oval(0, 0, 0, 0.62, 0.616, 0.55, white);
  body.disk(0, 0.28, 0, 0.61, 0.18, orange);
  body.box(0, -0.075, 0.532, 0.59, 0.325, 0.1, 0x474570, 0.046);
  body.box(-0.1, -0.075, 0.59, 0.187, 0.087, 0.025, teal, 0);
  body.box(0.121, -0.075, 0.59, 0.089, 0.087, 0.025, orange, 0);
  body.oval(-0.725, -0.026, 0, 0.26, 0.365, 0.28, white);
  body.oval(-0.764, -0.28, 0, 0.25, 0.21, 0.264, orange);
  body.box(0, 0.01, -0.54, 1.18, 0.84, 0.57, 0x656aaa, 0.116);
  arm.oval(0.23, 0, 0, 0.362, 0.23, 0.236, white);
  arm.oval(0.54, 0.036, 0, 0.228, 0.246, 0.261, orange);
  arm.oval(0.5, 0.198, 0.15, 0.107, 0.158, 0.124, orange);
  const hand = arm.finish(),
    face = eyes.finish();
  hand.position.set(0.61, 0.03, 0);
  face.position.set(0, 1.13, 1.021);
  group.add(body.finish(), hand, face);
  return { group, face, hand };
}

export const balls = [
  { name: "Pearl", base: 0xffffff, band: 0xffffff, need: 0 },
  { name: "Mango", base: 0xff9422, band: 0xffffb8, need: 3 },
  { name: "Comet", base: 0xff4062, band: 0xfff6de, need: 8 },
  { name: "Lagoon", base: 0x10dcff, band: 0x38216b, need: 15 },
  { name: "Twilight", base: 0xb65aff, band: 0xffbf28, need: 24 },
  { name: "Solar", base: 0xffcf2d, band: 0xff9326, need: 34 },
];
export function marble(index: number) {
  const { base, band } = balls[index];
  const p = new Parts();
  p.oval(0, 0, 0, 0.29, 0.29, 0.29, base);
  if (index > 0) {
    p.ring(0, 0, 0, 0.274, 0.026, band);
    for (let i = -1; i <= 1; i += 2) p.ring(0, i * 0.1, 0, 0.265, 0.013, band);
  }
  const mesh = p.finish();
  mesh.material.specular.setHex(0xaaaaaa);
  mesh.material.shininess = 16;
  return mesh;
}
