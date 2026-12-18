import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Kind } from "./combat.ts";

const iron = 0x293240,
  slate = 0x536472,
  black = 0x10131b,
  white = 0xe1e5d8,
  gold = 0xe9ab4c,
  bronze = 0x9b633d;
const red = 0xef1c15,
  ice = 0x5afaff;
const metal = new T.MeshPhongMaterial({
  vertexColors: true,
  shininess: 35,
  specular: 0x373b40,
  side: T.DoubleSide,
});
const light = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide });
const X = Math.PI / 2;
const PI = Math.PI;

// Bake the layers of an armor assembly into one mesh per articulated joint.
export class Parts {
  pieces: T.BufferGeometry[] = [];
  add(g: T.BufferGeometry, color: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    const geo = g.index ? g.toNonIndexed() : g;
    if (geo !== g) g.dispose();
    geo.rotateX(rx);
    geo.rotateZ(rz);
    geo.rotateY(ry);
    geo.translate(x, y, z);
    const c = new T.Color(color);
    const colors = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
    geo.setAttribute("color", new T.BufferAttribute(colors, 3));
    this.pieces.push(geo);
  }
  box(
    c: number,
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
    this.add(new T.BoxGeometry(w, h, d), c, x, y, z, rx, ry, rz);
  }
  drum(
    c: number,
    x: number,
    y: number,
    z: number,
    r: number,
    b: number,
    h: number,
    n = 12,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    this.add(new T.CylinderGeometry(r, b, h, n), c, x, y, z, rx, ry, rz);
  }
  ring(c: number, x: number, y: number, z: number, r: number, t: number, rx = 0, ry = 0, rz = 0) {
    this.add(new T.TorusGeometry(r, t, 5, 48), c, x, y, z, rx, ry, rz);
  }
  orb(c: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    this.add(new T.SphereGeometry(1, 12, 8).scale(w, h, d), c, x, y, z);
  }
  mesh(glowing = false) {
    const g = mergeGeometries(this.pieces);
    for (const p of this.pieces) p.dispose();
    this.pieces = [];
    return new T.Mesh(g, glowing ? light : metal);
  }
}

let soft: T.CanvasTexture;
export function glow(c: number, size: number, strength = 1) {
  if (!soft) {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 96;
    const ctx = cv.getContext("2d")!;
    const g = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
    for (const [r, a] of [
      [0, 1],
      [0.07, 0.75],
      [0.22, 0.31],
      [0.45, 0.11],
      [0.7, 0.03],
      [1, 0],
    ]) {
      g.addColorStop(r, "rgba(255,255,255," + a + ")");
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 96, 96);
    soft = new T.CanvasTexture(cv);
  }
  const s = new T.Sprite(
    new T.SpriteMaterial({
      map: soft,
      color: c,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      opacity: strength,
    }),
  );
  s.scale.set(size, size, 1);
  return s;
}
function flare(parent: T.Group, x: number, y: number, z: number, c: number, size: number) {
  const light = glow(c, size);
  light.position.set(x, y, z);
  parent.add(light);
}

type Role = Kind | "hero";
function warrior(kind: Role) {
  const hero = kind === "hero",
    god = kind === "god",
    guard = kind === "guard";
  const shell = hero ? white : god ? 0xf8c674 : guard ? 0x706c77 : 0x364253;
  const trim = hero ? red : god ? gold : guard ? 0xff982d : ice;
  const root = new T.Group(),
    body = new T.Group(),
    p = new Parts(),
    l = new Parts();
  root.add(body);
  if (kind === "eye") {
    p.orb(black, 0, 1.25, 0, 0.48, 0.5, 0.45);
    p.ring(bronze, 0, 1.26, 0, 0.62, 0.062);
    p.ring(slate, 0, 1.26, 0, 0.53, 0.05);
    for (let i = 0; i < 8; i++) {
      const a = (i * PI) / 4;
      const x = Math.sin(a),
        y = Math.cos(a);
      p.box(iron, 0.64 * x, 1.25 + 0.64 * y, 0, 0.22, 0.46, 0.27, 0, 0, -a);
      l.box(ice, 0.78 * x, 1.25 + 0.78 * y, 0.149, 0.088, 0.26, 0.04, 0, 0, -a);
    }
    body.add(p.mesh(), l.mesh(true));
    l.orb(0xe0ffff, 0, 1.25, 0.37, 0.24, 0.24, 0.18);
    l.ring(ice, 0, 1.25, 0.4, 0.31, 0.035);
    root.add(l.mesh(true));
    flare(root, 0, 1.25, 0.55, 0x008aff, 2.3);
    return { root, body, legs: [], arms: [], kind };
  }
  // Hip, cuirass, articulated abdominal scales and back battery.
  p.drum(black, 0, 1.16, 0, 0.3, 0.23, 0.67, 8);
  p.drum(iron, 0, 1, 0, 0.26, 0.33, 0.26, 8);
  for (let i = 0; i < 3; i++) {
    p.drum(i % 2 ? slate : iron, 0, 1.14 + 0.095 * i, 0, 0.282, 0.29, 0.08, 8);
    p.box(shell, 0, 1.15 + i * 0.092, 0.255, 0.29 + i * 0.052, 0.065, 0.08, -0.18);
  }
  p.drum(shell, 0, 1.52, 0, 0.39, 0.262, 0.31, 8);
  p.box(black, 0, 1.5, -0.29, 0.23, 0.52, 0.145, 0.12);
  for (const sign of [-1, 1]) {
    p.box(iron, sign * 0.16, 1.54, -0.284, 0.12, 0.32, 0.11, 0, 0, sign * -0.21);
    p.box(shell, sign * 0.22, 1.54, 0.24, 0.29, 0.195, 0.14, -0.25, sign * 0.48, sign * 0.28);
    l.box(trim, sign * 0.14, 1.53, 0.336, 0.16, 0.033, 0.035, 0, sign * 0.3, sign * 0.38);
    for (let i = 0; i < 3; i++) {
      p.box(
        i === 2 ? iron : shell,
        sign * (0.285 + i * 0.037),
        1.026 - i * 0.104,
        0,
        0.1,
        0.16,
        0.345,
        0,
        0,
        sign * 0.26,
      );
      p.box(
        bronze,
        sign * (0.333 + i * 0.037),
        0.985 - i * 0.104,
        0.025,
        0.022,
        0.019,
        0.33,
        0,
        0,
        sign * 0.26,
      );
    }
  }
  for (let i = 0; i < 4; i++) l.box(trim, 0, 1.32 + i * 0.085, -0.362, 0.117, 0.034, 0.02);
  p.drum(gold, 0, 1.08, 0, 0.31, 0.31, 0.044, 10);
  p.box(black, 0, 1.08, 0.302, 0.172, 0.09, 0.05);
  p.drum(hero ? red : iron, 0, 1.71, 0, 0.255, 0.32, 0.168, 10);
  p.orb(black, 0, 1.92, 0, 0.227, 0.265, 0.226);
  p.drum(slate, 0, 1.81, 0.085, 0.19, 0.115, 0.157, 6);
  for (let i = -1; i <= 1; i++) p.box(black, 0.057 * i, 1.805, 0.239, 0.03, 0.108, 0.025);
  l.box(trim, 0, 1.953, 0.224, 0.32, 0.044, 0.046);
  if (hero) {
    p.drum(black, 0, 2.218, 0, 0.11, 0.67, 0.32, 32, -0.16);
    p.drum(iron, 0, 2.058, 0.026, 0.668, 0.47, 0.052, 32, -0.16);
    p.drum(gold, 0, 2.381, -0.026, 0.105, 0.129, 0.041, 16, -0.16);
    l.ring(0xff3014, 0, 2.049, 0.026, 0.654, 0.021, X - 0.16);
    l.box(0xff4e27, 0, 1.945, 0.248, 0.27, 0.026, 0.03);
    flare(body, 0, 1.944, 0.279, 0xff0800, 0.67);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        p.box(
          iron,
          0.147 * side,
          1.87 - i * 0.038,
          0.196,
          0.09,
          0.019,
          0.026,
          0,
          side * 0.38,
          side * 0.19,
        );
        p.box(bronze, 0.263 * side, 1.6 - i * 0.039, 0.362, 0.017, 0.02, 0.017, 0, side * 0.48);
      }
      p.box(slate, 0.206 * side, 1.538, 0.36, 0.121, 0.011, 0.008, 0, side * 0.48, side * 0.28);
      p.box(iron, 0.18 * side, 1.501, 0.374, 0.049, 0.018, 0.006, 0, side * 0.48, side * 0.28);
    }
    for (let i = 0; i < 24; i++) {
      const a = (PI * i) / 12;
      p.box(
        0x39404b,
        0.379 * Math.sin(a),
        2.218 + 0.061 * Math.cos(a),
        0.38 * Math.cos(a),
        0.012,
        0.014,
        0.635,
        0.51 - 0.16 * Math.cos(a),
        a,
      );
    }
    p.box(black, 0.295, 1.04, 0, 0.105, 0.1, 1.98, 0.26, -0.16);
    p.box(gold, 0.225, 1.178, 0.51, 0.17, 0.18, 0.055, 0.26, -0.16);
  } else {
    p.drum(shell, 0, 2.063, -0.018, 0.195, 0.27, 0.24, 8);
    for (const side of [-1, 1]) {
      p.drum(
        god ? gold : slate,
        0.237 * side,
        2.26,
        0,
        0.015,
        0.085,
        god ? 0.59 : 0.355,
        5,
        0,
        0,
        -side * 0.54,
      );
      l.box(trim, 0.212 * side, 1.955, 0.114, 0.036, 0.092, 0.24);
    }
    if (god) {
      for (let i = 0; i < 3; i++)
        p.ring(i === 1 ? iron : gold, 0, 1.77, -0.6, 1.05 + 0.13 * i, 0.052);
      l.ring(0xff8c28, 0, 1.77, -0.61, 1.43, 0.016);
      for (let i = 0; i < 16; i++) {
        const a = (i * PI) / 8;
        const x = Math.sin(a),
          y = Math.cos(a);
        p.drum(gold, 1.39 * x, 1.77 + 1.39 * y, -0.59, 0.015, 0.1, 0.4, 5, 0, 0, -a);
        l.orb(0xff7635, 1.19 * x, 1.77 + 1.19 * y, -0.51, 0.072, 0.072, 0.04);
      }
    }
    flare(body, 0, 1.95, 0.29, trim, 0.95);
  }
  body.add(p.mesh(), l.mesh(true));
  const legs: T.Group[] = [],
    arms: T.Group[] = [];
  for (const side of [-1, 1]) {
    const leg = new T.Group();
    root.add(leg);
    legs.push(leg);
    leg.position.set(0.167 * side, 0.982, 0);
    p.drum(iron, 0, -0.239, 0, 0.164, 0.121, 0.434, 8, -0.18);
    p.box(black, 0, -0.448, 0.05, 0.219, 0.22, 0.2, 0.12);
    p.box(shell, 0, -0.453, 0.143, 0.192, 0.199, 0.085, -0.15);
    p.drum(shell, 0, -0.657, 0, 0.143, 0.085, 0.415, 7, 0.19);
    p.drum(black, 0, -0.815, -0.038, 0.101, 0.101, 0.125, 7, 0.19);
    p.box(black, 0, -0.89, 0.025, 0.218, 0.168, 0.39, 0.1);
    p.box(slate, 0, -0.912, 0.17, 0.206, 0.106, 0.129);
    leg.add(p.mesh());
    for (let k = 0; k < (god ? 3 : 1); k++) {
      const arm = new T.Group();
      arm.position.set(side * (0.395 + k * 0.09), 1.57 - k * 0.136, -k * 0.18);
      body.add(arm);
      arms.push(arm);
      p.drum(black, 0, -0.215, 0, 0.115, 0.085, 0.46, 8);
      p.drum(shell, 0, -0.53, 0.078, 0.136, 0.091, 0.328, 7, -0.47);
      p.orb(iron, 0, -0.704, 0.154, 0.12, 0.123, 0.126);
      for (let i = 0; i < (guard ? 5 : 3); i++) {
        p.box(
          shell,
          side * (0.05 + i * 0.037),
          0.052 - i * 0.097,
          0,
          guard ? 0.428 : 0.31,
          0.126,
          0.49,
          0,
          0,
          -side * 0.25,
        );
        p.box(
          i === 1 ? trim : iron,
          side * (0.114 + i * 0.037),
          0.015 - i * 0.097,
          0.248,
          0.22,
          0.023,
          0.013,
          0,
          0,
          -side * 0.25,
        );
      }
      if (side === -1 || god || guard) {
        const length = hero ? 2 : god ? 1.25 : guard ? 1.39 : 1.05;
        p.drum(black, 0, -0.69, 0.117, 0.048, 0.048, 0.68, 10, X);
        p.drum(gold, 0, -0.69, 0.376, 0.146, 0.146, 0.046, 8, X);
        p.box(slate, 0, -0.69, 0.39 + length * 0.5, 0.057, 0.086, length);
        l.box(hero ? 0xff4019 : trim, 0, -0.722, 0.39 + length * 0.5, 0.072, 0.081, length);
        l.box(hero ? 0xfff1d9 : 0xe1ffff, 0, -0.733, 0.39 + length * 0.5, 0.079, 0.029, length);
        flare(arm, 0, -0.69, 0.35 + length * 0.8, hero ? 0xff2300 : trim, 0.78);
        arm.add(l.mesh(true));
      }
      arm.add(p.mesh());
    }
  }
  return { root, body, legs, arms, kind };
}
export type Model = { root: T.Group; body: T.Group; arms: T.Group[]; legs: T.Group[]; kind: Role };
const prefabs = new Map<Role, Model>();
export function model(kind: Role) {
  let ref = prefabs.get(kind);
  if (!ref) {
    ref = warrior(kind);
    prefabs.set(kind, ref);
  }
  const root = ref.root.clone();
  const body = root.children[0] as T.Group;
  const arms = body.children.filter((c) => c instanceof T.Group) as T.Group[];
  return {
    root,
    body,
    arms,
    legs: root.children.slice(1).filter((c) => c instanceof T.Group) as T.Group[],
    kind,
  };
}

export function pose(m: Model, step: number, time: number, run: number, cut: number, wind: number) {
  if (m.kind === "eye") {
    m.root.position.y += Math.sin(time * 2 + step) * 0.16;
    m.body.rotation.z = time * 1.6;
    m.body.position.set(Math.sin(time * 1.6) * 1.25, 1.25 - Math.cos(time * 1.6) * 1.25, 0);
    return;
  }
  const hero = m.kind === "hero";
  const god = m.kind === "god";
  const stride = Math.sin(step) * run;
  m.body.rotation.x = 0.055 + run * 0.22 + wind * 0.12 + cut * 0.28;
  m.body.rotation.y = -wind * 0.74 + cut * 1.5 + stride * 0.085;
  m.body.position.y = Math.sin(time * 2) * 0.025 + Math.abs(stride) * 0.057;
  for (const [i, leg] of m.legs.entries()) {
    const side = i ? 1 : -1;
    leg.rotation.z = side * (0.16 + cut * 0.18);
    leg.rotation.x = side * (0.24 + stride * 0.51 + cut * 0.4);
  }
  for (const [i, arm] of m.arms.entries()) {
    const side = i < m.arms.length / 2 ? -1 : 1;
    const k = god ? i % 3 : 0;
    arm.rotation.order = "YXZ";
    arm.rotation.x = god
      ? -1.28 + k * 0.58 + Math.sin(time * 2 + k) * 0.26
      : side === -1
        ? 0.23 - 0.4 * run - wind * 1.63
        : -0.3 + stride * 0.39;
    arm.rotation.y = side * (god ? 1.31 : hero ? 1.2 : 0.87) + cut * 1.85 - wind * 0.74;
    arm.rotation.z = side * (god ? 1.12 - k * 0.54 : 0.21 + run * 0.45 + wind * 0.74);
  }
}
