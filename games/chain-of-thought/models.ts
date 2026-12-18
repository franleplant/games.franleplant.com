import { crest, mantle, shoulder as lamellae, silks } from "./lacquer.ts";
import { armor } from "./armor.ts";
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Kind } from "./combat.ts";

const iron = 0x293240,
  slate = 0x536472,
  black = 0x10131b,
  gold = 0xe9ab4c,
  bronze = 0x9b633d;
const ice = 0x5afaff;
const metal = new T.MeshPhongMaterial({
  vertexColors: true,
  shininess: 35,
  specular: 0x373b40,
  side: T.DoubleSide,
});
// Small chips collect on the bevels and corners of the ceramic panels.
let ceramic: T.MeshPhongMaterial | undefined;
function enamel() {
  if (ceramic) return ceramic;
  let seed = 73281;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const size = 256,
    canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fdfbf9";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 8000; i++) {
    const x = rnd() * size,
      y = rnd() * size;
    const edge = Math.min(x, y, size - x, size - y) < 14;
    ctx.fillStyle = edge && rnd() < 0.19 ? "#453530a8" : "#3826291c";
    ctx.fillRect(x, y, 1 + rnd() * 1.8, 1 + rnd() * 1.25);
    if (i % 160 === 0) {
      ctx.strokeStyle = "#6050486a";
      ctx.lineWidth = 0.42 + rnd();
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + rnd() * 24, y - rnd() * 13);
      ctx.stroke();
    }
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  ceramic = metal.clone();
  ceramic.map = map;
  ceramic.bumpMap = map;
  ceramic.bumpScale = 0.012;
  ceramic.specular.setHex(0x444b50);
  ceramic.shininess = 37;
  return ceramic;
}
const light = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide });
const X = Math.PI / 2;
const PI = Math.PI;

// Bake the layers of an armor assembly into one mesh per articulated joint.
export class Parts {
  pieces: T.BufferGeometry[] = [];
  plate(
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
    this.add(
      new RoundedBoxGeometry(w, h, d, 1, Math.min(0.051, Math.min(w, h, d) * 0.28)),
      c,
      x,
      y,
      z,
      rx,
      ry,
      rz,
    );
  }
  shell(
    c: number,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    d: number,
    crown = 1,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    const rings = [
      [0.75, -0.5],
      [0.93, -0.43],
      [1, -0.29],
      [crown, 0.28],
      [crown * 0.91, 0.46],
      [crown * 0.76, 0.5],
    ];
    const g = new T.LatheGeometry(
      rings.map(([a, b]) => new T.Vector2(a * r, b * h)),
      14,
    );
    this.add(g.scale(1, 1, d / r), c, x, y, z, rx, ry, rz);
  }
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
const sides = [-1, 1];
function joint(parent: T.Group, name: string, x = 0, y = 0, z = 0) {
  const pivot = new T.Group();
  pivot.name = name;
  pivot.position.set(x, y, z);
  parent.add(pivot);
  return pivot;
}
// A repeating twill texture follows the radial UVs of the kasa.
function kasa(head: T.Group, style: number) {
  const cloth = document.createElement("canvas");
  cloth.width = cloth.height = 128;
  const ctx = cloth.getContext("2d")!;
  for (let y = 0; y < 128; y += 4)
    for (let x = 0; x < 128; x += 4) {
      const dark = (x + y) % 16 < 8;
      ctx.fillStyle = dark ? "#10131a" : "#232730";
      ctx.fillRect(x, y, 4, 4);
      ctx.fillStyle = dark ? "#303742" : "#444b56";
      ctx.fillRect(x, y, dark ? 1 : 4, dark ? 4 : 1);
    }
  const map = new T.CanvasTexture(cloth);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(7, 1.5);
  map.anisotropy = 4;
  const cone = new T.Mesh(
    new T.CylinderGeometry(0.067, 0.71, 0.325, 64),
    new T.MeshPhongMaterial({
      map,
      bumpMap: map,
      bumpScale: 0.008,
      specular: 0x434a51,
      shininess: 25,
    }),
  );
  cone.position.set(0, 0.297, 0);
  head.add(cone);
  const p = new Parts(),
    l = new Parts();
  p.drum(black, 0, 0.129, 0, 0.71, 0.67, 0.042, 64);
  p.drum(bronze, 0, 0.455, 0, 0.049, 0.089, 0.043, 20);
  p.ring(iron, 0, 0.132, 0, 0.697, 0.023, X);
  const { trim, shell } = armor[style];
  l.ring(trim, 0, 0.126, 0, 0.714, 0.011, X);
  if (style === 1) {
    for (let i = 0; i < 14; i++) {
      const a = (i * PI) / 7;
      p.drum(
        i % 2 ? slate : shell,
        0.44 * Math.sin(a),
        0.306,
        0.44 * Math.cos(a),
        0.004,
        0.038,
        0.211,
        5,
        0,
        a,
        -0.36,
      );
      l.orb(trim, 0.56 * Math.sin(a), 0.226, 0.56 * Math.cos(a), 0.02, 0.021, 0.024);
    }
  }
  if (style === 2) {
    const crescent = new T.TorusGeometry(0.314, 0.034, 6, 35, PI * 1.36);
    p.add(crescent, gold, 0, 0.58, 0.426, 0, 0, PI * 0.82);
    l.orb(trim, 0, 0.498, 0.442, 0.067, 0.094, 0.054);
  }
  if (style === 3) {
    for (const s of sides) {
      p.drum(bronze, 0.297 * s, 0.442, 0.14, 0.064, 0.128, 0.44, 8, 0, 0, -0.98 * s);
      p.drum(gold, 0.54 * s, 0.721, 0.14, 0.002, 0.08, 0.41, 8, 0, 0, -0.317 * s);
      l.ring(trim, 0.311 * s, 0.431, 0.14, 0.11, 0.015, X, 0, -s * 0.95);
    }
  }
  if (style === 5) {
    for (const s of sides) {
      // Forked horns follow the silhouette of Stormcoil's crown.
      p.drum(gold, s * 0.276, 0.413, 0.22, 0.065, 0.103, 0.36, 8, 0, 0, -s * 1.06);
      p.drum(shell, s * 0.505, 0.644, 0.22, 0.04, 0.075, 0.35, 8, 0, 0, -s * 0.47);
      l.drum(trim, s * 0.684, 0.864, 0.22, 0.001, 0.046, 0.25, 8, 0, 0, -s * 0.94);
      p.drum(gold, s * 0.67, 0.611, 0.22, 0.003, 0.052, 0.33, 8, 0, 0, -s * 1.21);
      l.ring(trim, s * 0.29, 0.425, 0.22, 0.092, 0.016, X, 0, -s * 1.06);
    }
    l.orb(trim, 0, 0.441, 0.377, 0.059, 0.092, 0.054);
  }
  if (style === 4) {
    for (const s of sides)
      for (let i = 0; i < 6; i++) {
        p.drum(
          i % 2 ? gold : 0xffe8ac,
          s * (0.167 + i * 0.079),
          0.508 - i * 0.041,
          0.305,
          0.006,
          0.082,
          0.655 - i * 0.027,
          5,
          0,
          0,
          -s * (0.49 + i * 0.137),
        );
      }
    l.orb(trim, 0, 0.442, 0.422, 0.087, 0.152, 0.064);
  }
  for (let i = 0; i < 32; i++) {
    const a = (i * PI) / 16;
    p.box(
      i % 8 ? iron : bronze,
      0.394 * Math.sin(a),
      0.298,
      0.394 * Math.cos(a),
      0.007,
      0.007,
      0.69,
      0.465,
      a,
    );
    p.box(gold, 0.688 * Math.sin(a), 0.148, 0.688 * Math.cos(a), 0.019, 0.016, 0.025, 0, a);
  }
  head.add(p.mesh(), l.mesh(true));
}

function warrior(kind: Role, style: number) {
  const fox = kind === "duelist",
    dressed = fox || kind === "hero",
    hero = kind === "hero",
    god = kind === "god",
    guard = kind === "guard",
    mirror = kind === "mirror";
  const shell = fox
    ? 0x372245
    : hero
      ? armor[style].shell
      : god
        ? 0xffc14c
        : mirror
          ? 0x9b4885
          : guard
            ? 0x7c7783
            : 0x43586d;
  const trim = fox
    ? 0xef61fc
    : hero
      ? armor[style].trim
      : god
        ? 0xffc231
        : guard
          ? 0xff8a21
          : mirror
            ? 0xff2273
            : ice;
  const root = new T.Group(),
    hips = joint(root, "pelvis", 0, 1),
    body = joint(hips, "spine", 0, 0.08);
  const p = new Parts(),
    l = new Parts();
  const flush = (parent: T.Group) => {
    if (p.pieces.length) {
      const mesh = p.mesh();
      if (dressed) mesh.material = enamel();
      parent.add(mesh);
    }
    if (l.pieces.length) parent.add(l.mesh(true));
  };
  if (kind === "eye") {
    const eye = joint(root, "lens", 0, 1.28);
    const disc = joint(eye, "halo");
    p.ring(iron, 0, 0, 0, 0.66, 0.085);
    p.ring(gold, 0, 0, 0.03, 0.54, 0.029);
    l.ring(trim, 0, 0, 0.076, 0.65, 0.018);
    for (let i = 0; i < 10; i++) {
      const a = (PI * i) / 5,
        x = Math.sin(a),
        y = Math.cos(a);
      p.plate(shell, 0.73 * x, 0.73 * y, 0, 0.207, 0.38, 0.21, 0.1, 0, -a);
      l.box(trim, 0.74 * x, 0.74 * y, 0.113, 0.044, 0.19, 0.025, 0, 0, -a);
    }
    flush(disc);
    p.orb(black, 0, 0, 0, 0.48, 0.48, 0.42);
    for (let i = 0; i < 4; i++)
      p.ring(i % 2 ? slate : bronze, 0, 0, 0.208 + i * 0.06, 0.426 - i * 0.057, 0.035);
    l.orb(0xaaffff, 0, 0, 0.37, 0.23, 0.23, 0.16);
    flare(eye, 0, 0, 0.61, 0x0099ff, 2);
    flush(eye);
    return root;
  }
  p.shell(black, 0, -0.02, 0, 0.305, 0.28, 0.23);
  p.shell(iron, 0, 0.059, 0, 0.361, 0.135, 0.271);
  p.shell(bronze, 0, 0.088, 0, 0.369, 0.026, 0.284);
  p.plate(gold, 0, 0.044, 0.282, 0.153, 0.104, 0.036);
  for (const s of sides) {
    for (let i = 0; i < 4; i++) {
      const y = -0.031 - i * 0.079;
      p.plate(
        i === 3 ? iron : shell,
        s * (0.291 + i * 0.027),
        y,
        0,
        0.087,
        0.135,
        0.358,
        0,
        0,
        s * 0.32,
      );
      p.box(gold, s * (0.337 + i * 0.027), y - 0.028, 0.064, 0.014, 0.014, 0.195, 0, 0, s * 0.32);
    }
    p.plate(iron, s * 0.146, -0.097, -0.222, 0.237, 0.338, 0.068, 0.24, 0, s * 0.08);
  }
  if (hero) {
    // Scabbard, braided bindings and rain cap at the hip.
    p.drum(black, 0.344, 0.012, -0.711, 0.056, 0.048, 1.963, 10, X - 0.24, -0.173);
    for (let i = 0; i < 7; i++)
      p.drum(
        i === 0 ? gold : bronze,
        0.19 + i * 0.014,
        0.226 - i * 0.016,
        0.147 - i * 0.065,
        0.06,
        0.06,
        0.023,
        10,
        X - 0.24,
        -0.173,
      );
    p.plate(bronze, 0.506, -0.21, -1.64, 0.104, 0.126, 0.14, -0.24, -0.173);
  }
  flush(hips);
  p.shell(black, 0, 0.282, 0, 0.224, 0.53, 0.17, 1.45);
  for (let i = 0; i < 4; i++) {
    p.shell(
      i % 2 ? iron : slate,
      0,
      0.109 + i * 0.066,
      0,
      0.245 + i * 0.015,
      0.067,
      0.19 + i * 0.01,
      1.086,
    );
    p.plate(iron, 0, 0.141 + i * 0.069, 0.202 + i * 0.009, 0.205 + i * 0.032, 0.064, 0.056, -0.3);
  }
  if (dressed) {
    mantle(p, fox ? 0x382846 : 0x303344, fox ? 0xa23a6b : 0x956632);
    for (const s of sides) {
      p.plate(black, 0.154 * s, 0.477, 0.14, 0.127, 0.309, 0.124, 0.023, 0.23 * s, -0.55 * s);
      p.ring(gold, 0.143 * s, 0.461, 0.254, 0.059, 0.009);
      p.orb(gold, 0.143 * s, 0.461, 0.256, 0.028, 0.027, 0.017);
    }
  } else {
    p.shell(iron, 0, 0.405, 0, 0.367, 0.37, 0.235, 1.06);
    p.shell(shell, 0, 0.476, 0, 0.39, 0.19, 0.251, 1.07);
    for (let i = 0; i < 6; i++) {
      p.plate(black, 0, 0.145 + i * 0.073, -0.237, 0.167, 0.076, 0.091);
      l.box(trim, 0, 0.15 + i * 0.073, -0.288, 0.096, 0.019, 0.01);
    }
    for (const s of sides) {
      p.plate(shell, 0.187 * s, 0.435, 0.211, 0.306, 0.209, 0.132, -0.18, s * 0.39, s * 0.187);
      p.plate(shell, 0.228 * s, 0.447, -0.189, 0.233, 0.29, 0.125, 0.105, -s * 0.49, -s * 0.186);
      p.box(iron, 0.17 * s, 0.392, 0.292, 0.169, 0.016, 0.015, 0, 0.413 * s, 0.187 * s);
      for (let i = 0; i < 3; i++)
        p.orb(bronze, 0.288 * s, 0.372 + 0.047 * i, 0.246, 0.014, 0.014, 0.014);
    }
    p.plate(black, 0, 0.416, 0.28, 0.136, 0.168, 0.055);
    l.box(trim, 0, 0.425, 0.316, 0.043, 0.102, 0.019);
  }
  p.shell(hero ? armor[style].silk : fox ? 0xa52449 : iron, 0, 0.611, 0, 0.291, 0.167, 0.26, 0.87);
  if (hero)
    for (let i = 0; i < 3; i++)
      p.shell(
        i === 1 && style === 0 ? 0x8c1218 : armor[style].silk,
        0,
        0.604 + i * 0.039,
        0.015,
        0.312 - i * 0.015,
        0.083,
        0.271,
        0.99,
        0.07,
        0,
        0.12 - i * 0.13,
      );
  if (god) {
    p.ring(bronze, 0, 0.41, 0.334, 0.188, 0.037);
    l.orb(0xffedb5, 0, 0.41, 0.332, 0.143, 0.143, 0.122);
    flare(body, 0, 0.41, 0.49, 0xff7a04, 1.36);
  }
  flush(body);
  joint(body, "knot", -0.136, 0.636, -0.224);
  const head = joint(body, "head", 0, 0.862);
  p.orb(black, 0, 0, 0, 0.234, 0.274, 0.22);
  p.shell(iron, 0, -0.085, 0.056, 0.156, 0.214, 0.177, 1.38);
  p.plate(black, 0, 0.013, 0.164, 0.35, 0.107, 0.144);
  if (!dressed) l.plate(trim, 0, 0.014, 0.244, 0.303, 0.033, 0.027);
  if (!dressed) l.box(0xffecdc, 0, 0.014, 0.261, 0.098, 0.014, 0.009);
  for (let i = -2; i <= 2; i++)
    p.plate(
      black,
      i * 0.046,
      -0.127,
      0.225 - 0.01 * Math.abs(i),
      0.029,
      0.105 - 0.013 * Math.abs(i),
      0.028,
      0.22,
      0.14 * i,
      0.087 * i,
    );
  for (const s of sides) {
    p.drum(bronze, s * 0.224, 0.004, 0.004, 0.079, 0.079, 0.084, 10, 0, 0, X);
    p.plate(slate, s * 0.157, -0.082, 0.161, 0.116, 0.141, 0.103, 0.23, s * 0.69, -s * 0.27);
    p.plate(iron, s * 0.179, 0.07, 0.156, 0.099, 0.043, 0.121, 0.01, s * 0.72, -s * 0.25);
    if (dressed) crest(p, l, s, trim, fox);
    if (!dressed) {
      p.drum(shell, 0.216 * s, 0.179, 0, 0.012, 0.082, guard ? 0.48 : 0.39, 6, 0, 0, -s * 0.61);
      l.box(trim, 0.238 * s, 0.098, 0.099, 0.019, 0.176, 0.04, 0, 0, -s * 0.39);
    }
  }
  if (hero) {
    kasa(head, style);
    for (let i = 0; i < 54; i++) {
      const a = (i * PI * 2) / 54;
      p.drum(
        black,
        0.688 * Math.sin(a),
        0.12,
        0.688 * Math.cos(a),
        0.012,
        0.001,
        0.066 + 0.058 * Math.sin(a * 12),
        4,
        -0.86,
        a,
      );
    }
  } else if (fox) {
    // Long swept crest and curved fan of layered silk tails.
    for (let i = -5; i <= 5; i++) {
      const q = i / 5;
      p.drum(
        Math.abs(i) % 2 ? 0xe1d8c6 : 0xf2eadf,
        0.17 * q,
        0.268,
        -0.23,
        0.003,
        0.097,
        0.72,
        6,
        -1.05 + 0.34 * q * q,
        -0.44 * q,
        0.16 * q,
      );
      p.drum(
        i % 2 ? 0x5c1a63 : 0x332347,
        0.22 * q,
        0.076,
        -0.64,
        0.072,
        0.004,
        0.95,
        6,
        0.5,
        0.54 * q,
        -0.3 * q,
      );
    }
  } else p.shell(shell, 0, 0.116, -0.043, 0.277, 0.202, 0.269, 0.77);
  flare(head, 0, 0.016, 0.276, trim, hero ? 0.56 : 0.88);
  flush(head);
  if (god || mirror) {
    for (let k = 0; k < 2; k++) {
      const halo = joint(body, k ? "orbit" : "halo", 0, 0.687, -0.61 - k * 0.06);
      const r = (mirror ? 0.73 : 1.16) + 0.194 * k;
      p.ring(god ? gold : iron, 0, 0, 0, r, 0.045);
      l.ring(trim, 0, 0, 0, r + 0.053, 0.012);
      for (let i = 0; i < 16; i++) {
        const a = (i * PI) / 8,
          x = Math.sin(a),
          y = Math.cos(a);
        if (k)
          p.drum(
            god ? gold : shell,
            r * x,
            r * y,
            0,
            0.009,
            0.073,
            i % 2 ? 0.222 : 0.467,
            5,
            0,
            0,
            -a,
          );
        else p.plate(bronze, r * x, r * y, 0, 0.081, 0.149, 0.134, 0.1, 0, -a);
        l.orb(trim, r * x, r * y, 0.062, 0.043, 0.043, 0.043);
      }
      flush(halo);
    }
  }
  for (const s of sides) {
    const upper = joint(hips, "leg" + s, 0.166 * s, 0);
    p.shell(black, 0, -0.236, 0, 0.135, 0.463, 0.148, 1.22);
    p.plate(iron, 0, -0.22, 0.101, 0.201, 0.261, 0.108, -0.146);
    p.plate(shell, 0.097 * s, -0.214, 0, 0.125, 0.3, 0.217, 0, 0.18 * s);
    p.drum(bronze, 0, -0.347, 0, 0.148, 0.148, 0.042);
    silks(p, s, fox ? 0x291c36 : 0x191e29, dressed ? gold : iron);
    flush(upper);
    const knee = joint(upper, "knee" + s, 0, -0.448);
    p.orb(iron, 0, 0, 0, 0.151, 0.151, 0.151);
    p.plate(shell, 0, 0, 0.103, 0.208, 0.18, 0.118, -0.163);
    p.shell(black, 0, -0.217, 0, 0.104, 0.396, 0.119, 1.21);
    p.shell(shell, 0, -0.203, 0.019, 0.109, 0.273, 0.135, 1.34);
    for (let i = 0; i < 3; i++)
      p.plate(iron, 0, -0.137 - i * 0.05, 0.147 - i * 0.01, 0.108, 0.019, 0.019, 0.2);
    flush(knee);
    const ankle = joint(knee, "foot" + s, 0, -0.431);
    p.plate(black, 0, -0.05, 0.071, 0.229, 0.144, 0.392);
    p.plate(slate, 0, -0.036, 0.159, 0.21, 0.146, 0.23, 0.152);
    p.plate(iron, 0, -0.102, 0.069, 0.243, 0.058, 0.399);
    flush(ankle);
    for (let k = 0; k < (god ? 3 : 1); k++) {
      const tag = s + "_" + k;
      const shoulder = joint(
        body,
        "arm" + tag,
        s * (0.393 + 0.058 * k),
        0.479 - 0.094 * k,
        -k * 0.142,
      );
      p.orb(black, 0, 0, 0, 0.148, 0.159, 0.152);
      p.shell(iron, 0, -0.207, 0, 0.091, 0.352, 0.113, 1.27);
      if (dressed) lamellae(p, s, shell, fox ? 0xe5c164 : armor[style].silk);
      else {
        p.shell(
          shell,
          s * 0.063,
          -0.015,
          0,
          guard ? 0.249 : 0.186,
          0.234,
          0.224,
          1.04,
          0.02,
          0,
          0.3 * s,
        );
        p.orb(shell, s * 0.022, 0.051, 0, 0.19, 0.14, 0.214);
        for (let i = 0; i < 3; i++) {
          p.plate(
            i === 2 ? iron : shell,
            s * (0.147 + i * 0.028),
            -0.065 * i,
            -0.003,
            0.091,
            0.114,
            0.354,
            0.04,
            0,
            s * 0.33,
          );
          p.box(
            bronze,
            s * (0.197 + i * 0.028),
            -0.065 * i - 0.015,
            0.002,
            0.012,
            0.017,
            0.303,
            0,
            0,
            s * 0.33,
          );
        }
      }
      flush(shoulder);
      const elbow = joint(shoulder, "elbow" + tag, 0, -0.355);
      p.orb(black, 0, 0, 0, 0.112, 0.115, 0.112);
      p.shell(shell, 0, -0.171, 0, 0.087, 0.284, 0.102, 1.39);
      p.shell(iron, 0, -0.262, 0, 0.094, 0.125, 0.119, 1.04);
      for (let i = 0; i < 3; i++)
        p.drum(i === 1 ? gold : iron, 0, -0.238 - i * 0.036, 0, 0.109, 0.109, 0.023, 9);
      flush(elbow);
      const hand = joint(elbow, "hand" + tag, 0, -0.368);
      p.plate(black, 0, 0, 0, 0.164, 0.176, 0.202);
      for (let i = 0; i < 4; i++)
        p.plate(iron, 0.047 * s, -0.034, i * 0.043 - 0.062, 0.102, 0.131, 0.029);
      const length = fox ? 1.73 : hero ? 1.96 : god ? 1.08 : guard ? 1.46 : 1.21;
      if (s < 0 || mirror || god || fox) {
        p.drum(black, 0, 0, 0, 0.045, 0.045, 0.65, 12, X);
        for (let i = 0; i < 9; i++)
          p.drum(i % 2 ? slate : bronze, 0, 0, i * 0.067 - 0.29, 0.049, 0.049, 0.016, 9, X);
        p.drum(gold, 0, 0, 0.309, 0.137, 0.137, 0.04, 12, X);
        p.drum(iron, 0, 0, 0.342, 0.095, 0.095, 0.038, 10, X);
        // A slightly curved blade with an inset glowing edge.
        const n = hero ? 9 : 4;
        for (let i = 0; i < n; i++) {
          const t = (i + 0.5) / n,
            y = t * t * 0.12,
            z = 0.36 + length * t,
            w = length / n + 0.008;
          p.box(0xc5d5dd, 0, y, z, 0.036, 0.1 - t * 0.041, w, (-t * 0.24) / length);
          l.box(trim, 0, y - 0.044, z, 0.043, 0.043, w, (-t * 0.24) / length);
          l.box(0xffefd1, 0, y - 0.056, z, 0.046, 0.011, w, (-t * 0.24) / length);
        }
        flare(hand, 0, 0.053, length * 0.76 + 0.29, trim, 0.67);
        if (hero || (fox && s < 0)) {
          joint(hand, "tip", 0, 0.12, 0.36 + length);
          joint(hand, "hilt", 0, 0, 0.35);
        }
      }
      flush(hand);
      if (guard && s === 1) {
        const shield = joint(elbow, "shield", 0, -0.2, 0.164);
        p.plate(black, 0, 0, 0, 0.796, 1.285, 0.126);
        for (let i = -2; i <= 2; i++) {
          p.plate(shell, 0, i * 0.226, 0.087, 0.742 - Math.abs(i) * 0.05, 0.209, 0.139);
          l.box(trim, 0, i * 0.226, 0.166, 0.058, 0.184, 0.025);
        }
        for (const i of sides) p.plate(gold, i * 0.362, 0, 0.068, 0.067, 1.26, 0.138);
        flush(shield);
      }
    }
  }
  return root;
}

const prefabs = new Map<string, T.Group>();
export function model(kind: Role, style = 0) {
  const key = kind + style;
  if (!prefabs.has(key)) prefabs.set(key, warrior(kind, style));
  const root = prefabs.get(key)!.clone();
  const bone = (name: string) => root.getObjectByName(name) as T.Group;
  const legs = sides.map((s) => ({
    s,
    thigh: bone("leg" + s),
    knee: bone("knee" + s),
    foot: bone("foot" + s),
  }));
  const arms = sides.flatMap((s) =>
    Array.from({ length: kind === "god" ? 3 : 1 }, (_, k) => {
      const id = s + "_" + k;
      return { s, k, arm: bone("arm" + id), elbow: bone("elbow" + id), hand: bone("hand" + id) };
    }),
  );
  return {
    root,
    kind,
    legs,
    arms,
    hips: bone("pelvis"),
    body: bone("spine"),
    head: bone("head"),
    knot: bone("knot"),
    tip: bone("tip"),
    hilt: bone("hilt"),
    lens: bone("lens"),
    halo: bone("halo"),
    orbit: bone("orbit"),
    shield: bone("shield"),
  };
}
export type Model = ReturnType<typeof model>;
type Motion = {
  step: number;
  time: number;
  run: number;
  wind: number;
  attack?: number;
  recovery?: number;
  direction?: number;
  dodge?: number;
  victory?: number;
  blocking?: number;
  stunned?: number;
  hit?: number;
  broken?: boolean;
  charged?: boolean;
};
const saturate = (t: number) => Math.max(0, Math.min(t, 1));
const ease = (t: number) => {
  const n = saturate(t);
  return n * n * (3 - 2 * n);
};
export function pose(
  m: Model,
  {
    step,
    time,
    run,
    wind,
    attack = 0,
    recovery = 0,
    direction = 1,
    dodge = 0,
    victory = 0,
    blocking = 0,
    stunned = 0,
    hit = 0,
    broken = false,
    charged = false,
  }: Motion,
) {
  const god = m.kind === "god",
    guard = m.kind === "guard";
  const breath = Math.sin(time * 2.5);
  if (m.kind === "eye") {
    m.lens.position.y = 1.38 + 0.18 * Math.sin(time * 3 + step * 0.14);
    m.halo.rotation.z = time * 1.35 + wind * 3;
    m.halo.rotation.y = Math.sin(time) * 0.37;
    m.halo.scale.setScalar(1 + wind * 0.2);
    m.lens.rotation.x = 0.24 - wind * 0.38;
    return;
  }
  if (m.halo) {
    m.halo.rotation.z = time * (charged ? 1.86 : 0.6) + wind * 0.7;
    m.orbit.rotation.z = -time * 0.41 - wind * 1.31;
    m.orbit.rotation.y = Math.sin(time * 2) * 0.24;
    m.orbit.scale.setScalar(1 + wind * 0.17 + Number(charged) * 0.11);
  }
  if (m.shield) {
    m.shield.visible = !broken;
    m.shield.rotation.x = 0.36;
  }
  const sweep = attack ? ease((attack - 0.18) / 0.79) : 1;
  const follow = attack ? 1 : recovery;
  const cut = (sweep * 2 - 1) * direction * follow;
  const coil = wind + (1 - wind) * follow * (1 - sweep);
  const land = Math.sin(PI * recovery);
  const slide = Math.sin(PI * dodge);
  const stride = Math.sin(step) * run;
  const draw = ease((victory - 0.3) * 1.42);
  const still = 1 - Math.max(follow, slide, wind);
  m.hips.position.y =
    0.974 +
    0.014 * breath -
    0.13 * coil -
    0.184 * land -
    0.22 * slide -
    0.12 * follow -
    0.06 * Math.abs(stride) +
    (god ? 0.23 + 0.085 * breath : 0);
  const stance = m.kind === "duelist" ? 1 : m.kind === "hero" ? 0.76 : 0;
  m.hips.position.y -= 0.23 * stunned + 0.13 * blocking;
  m.hips.rotation.y = stride * 0.19 + cut * 0.407 - 0.29 * wind + 0.33 * stance * still;
  m.body.rotation.set(
    0.063 + run * 0.236 + 0.235 * coil + 0.35 * slide + 0.261 * land - 0.399 * hit,
    cut * 0.73 - wind * 0.62 - stride * 0.28 + draw * 0.396,
    cut * 0.14 - slide * 0.18 + hit * 0.15,
    "YXZ",
  );
  m.body.rotation.x += 0.74 * stunned + 0.14 * blocking;
  m.body.rotation.y -= 0.78 * blocking;
  m.head.rotation.set(
    -m.body.rotation.x * 0.73 + 0.096 * wind - 0.158 * draw + 0.4 * stunned,
    wind * 0.68 - cut * 0.61 - 0.38 * draw,
    cut * -0.149,
  );
  for (const { s, thigh, knee, foot } of m.legs) {
    const lift = Math.max(0, Math.cos(step) * s) * run;
    const front = s * direction;
    const bend = 0.31 + 0.78 * lift + 0.55 * coil + 0.81 * land + 0.71 * follow + 0.71 * slide;
    thigh.rotation.set(
      -bend * 0.54 + s * (0.105 + stride * 0.69) + front * (0.5 * follow + 0.6 * slide),
      s * 0.14,
      s * (0.18 + coil * 0.18 + slide * 0.18 + land * 0.18),
    );
    knee.rotation.x = bend;
    foot.rotation.x = -(thigh.rotation.x + bend) + lift * 0.69;
  }
  for (const { s, k, arm, elbow, hand } of m.arms) {
    if (god) {
      arm.rotation.set(
        -0.38 - 0.31 * wind + hit * 0.85,
        s * (0.18 + wind * 0.74),
        s * (2.36 - k * 0.852 + Math.sin(time * 1.56 + k) * 0.12 + wind * 0.31),
        "ZXY",
      );
      elbow.rotation.x = -0.61 + wind * 0.49;
      hand.rotation.set(-1.07 + wind * 0.9, s * 0.39, 0);
      continue;
    }
    const blade = s < 0 || m.kind === "mirror" || m.kind === "duelist";
    const reach = blade ? follow : 0.32 * follow;
    arm.rotation.set(
      0.22 + stride * s * 0.48 - 0.88 * reach - 0.66 * wind + 0.22 * draw,
      s * (0.25 + still * 0.16) + cut * 0.64 + wind * s * 0.7 + (blade ? draw * 0.8 : 0),
      s * (0.214 + 0.34 * run + 0.49 * coil + 0.3 * slide + 0.3 * reach),
      "YXZ",
    );
    elbow.rotation.x = -0.52 - 0.58 * wind - 0.46 * run - 0.33 * slide - 0.25 * draw - 0.22 * land;
    hand.rotation.set(
      0.42 + reach * 0.95 - 0.28 * coil + 0.32 * draw,
      blade ? s * (0.83 - 0.58 * follow) - cut * 0.75 + wind * s * 0.38 + draw * 1.22 : 0,
      cut * 0.51,
      "YXZ",
    );
    if (blocking > 0) {
      arm.rotation.x += 1.25 * blocking;
      arm.rotation.y += blocking * (s < 0 ? 0.21 : -0.7);
      elbow.rotation.x -= 0.52 * blocking;
      hand.rotation.x -= 1.42 * blocking;
      hand.rotation.y += s < 0 ? 1.9 * blocking : -1.9 * blocking;
      hand.rotation.z -= 0.85 * blocking;
    }
    if (guard && s === 1 && !broken) {
      arm.rotation.set(-0.35, -0.32, 0.18);
      elbow.rotation.x = -0.16;
    }
  }
}
