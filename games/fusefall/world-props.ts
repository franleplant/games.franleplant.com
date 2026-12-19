import * as T from "three";
import { Model, seed, tau } from "./world-mesh.ts";
import { RANGE, STOCK, SPEED } from "./types.ts";

export function floor() {
  const m = new Model();
  m.box([0, -0.14, 0], [0.998, 0.28, 0.998], 0xffffff, 0.058);
  return m.geometry();
}

export function pillar() {
  const m = new Model();
  m.box([0, 0.09, 0], [0.96, 0.18, 0.96], 0x395360, 0.1);
  m.box([0, 0.16, 0], [0.94, 0.1, 0.94], 0x789d98, 0.083);
  m.box([0, 0.32, 0], [0.8, 0.34, 0.8], 0x416974, 0.07);
  m.box([0, 0.45, 0], [0.884, 0.08, 0.884], 0xb1ba91, 0.07);
  m.box([0, 0.56, 0], [0.95, 0.21, 0.95], 0x65918e, 0.12);
  m.box([0, 0.652, 0], [0.9, 0.104, 0.9], 0x9fbdb0, 0.115);
  const diamond: [number, number, number] = [0, tau / 8, 0];
  m.box([0, 0.708, 0], [0.43, 0.022, 0.43], 0x587d76, 0.041, diamond);
  m.box([0, 0.728, 0], [0.345, 0.04, 0.345], 0xc2d3b4, 0.034, diamond);
  m.box([0, 0.751, 0], [0.22, 0.018, 0.22], 0x446963, 0.03, diamond);
  m.oval([0, 0.76, 0], [0.133, 0.046, 0.133], 0x13b69a, diamond);
  for (const x of [-1, 1]) {
    m.box([x * 0.25, 0.315, 0.4], [0.088, 0.22, 0.05], 0x759596, 0.018);
    m.box([x * 0.25, 0.315, -0.4], [0.088, 0.22, 0.05], 0x759596, 0.018);
  }
  const rand = seed(72);
  for (let i = 0; i < 11; i++) {
    const t = rand();
    m.oval(
      [-0.395 + t * t * 0.38, 0.708, 0.39 - (1 - t) ** 2 * 0.39],
      [0.06 + rand() * 0.065, 0.045 + rand() * 0.056, 0.08],
      [0x3a8750, 0x76b12e, 0x99ce39][i % 3],
      [0, t * 2, 0],
    );
  }
  return m.geometry();
}

export function crate() {
  const m = new Model();
  m.box([0, 0.29, 0], [0.855, 0.575, 0.855], 0x934020, 0.065);
  for (let j = 0; j < 4; j++) {
    const x = 0.198 * (j - 1.5),
      wood = [0xdb7933, 0xf1963e, 0xe28432, 0xf39437][j];
    m.box([x, 0.567, 0], [0.186, 0.061, 0.776], wood);
    m.box([x - 0.073, 0.599, 0], [0.017, 0.004, 0.72], 0xffc26a);
    m.box([x, 0.297, 0.423], [0.186, 0.525, 0.038], wood);
  }
  for (const s of [-1, 1]) {
    m.box([0, 0.328, 0.449], [0.78, 0.099, 0.043], 0xffb340, 0, [0, 0, s * 0.53]);
    for (const z of [-1, 1]) m.box([s * 0.383, 0.31, z * 0.383], [0.126, 0.55, 0.13], 0xfba446, 0.023);
    m.box([0, 0.27 + s * 0.214, 0.438], [0.878, 0.1, 0.064], 0xffb44a);

    m.box([0, 0.618, s * 0.38], [0.89, 0.113, 0.129], 0xffb951, 0.033);
    m.box([s * 0.38, 0.618, 0], [0.129, 0.113, 0.655], 0xffb951, 0.033);
    const rot: [number, number, number] = [0, (tau / 8) * s, 0];
    m.box([0, 0.607, 0], [0.98, 0.021, 0.149], 0x9a4720, 0, rot);
    m.box([0, 0.635 + (s + 1) * 0.008, 0], [0.96, 0.052, 0.119], 0xffcc66, 0.014, rot);
    for (const z of [-1, 1]) {
      m.rod([s * 0.372, 0.674, z * 0.372], [s * 0.372, 0.692, z * 0.372], 0.036, 0x70351d, 0.031, 5);
    }
  }
  return m.geometry();
}

export function bomb(shell = 0x24203c) {
  const m = new Model();
  m.add(new T.SphereGeometry(0.366, 16, 11), [0, 0.37, 0], [1, 1, 1], shell);
  m.rod([0.098, 0.65, 0], [0.128, 0.775, -0.03], 0.14, 0xf8991d, 0.113, 16);
  m.rod([0.125, 0.773, -0.03], [0.132, 0.805, -0.037], 0.076, 0x702d27, 0.07, 16);
  const curve = new T.CatmullRomCurve3([
    new T.Vector3(0.13, 0.79, -0.03),
    new T.Vector3(0.18, 0.921, -0.05),
    new T.Vector3(0.3, 0.935, -0.074),
    new T.Vector3(0.365, 1, -0.08),
  ]);
  m.add(new T.TubeGeometry(curve, 10, 0.029, 6), [0, 0, 0], [1, 1, 1], 0xffce73);
  m.oval([-0.182, 0.66, 0.109], [0.076, 0.024, 0.063], 0xfff9ef, [0.27, 0, 0.52], true);
  m.oval([-0.091, 0.696, 0.127], [0.025, 0.012, 0.024], 0xeef7ff, [0.34, 0, 0.21], true);
  return m.geometry();
}

function paint(size: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const c = canvas.getContext("2d")!;
  c.scale(size / 128, size / 128);
  draw(c);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}
export function haze(square = false) {
  const map = paint(128, (c) => {
    if (square) {
      for (let i = 0; i < 25; i++) {
        const s = i * 1.25 + 2;
        c.fillStyle = "rgba(255,255,255," + (0.005 + i * 0.0038) + ")";
        c.beginPath();
        c.roundRect(s, s, 128 - s * 2, Math.max(2, 24 - i));
        c.fill();
      }
    } else {
      const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, "#fff");
      g.addColorStop(0.34, "#ffffffab");
      g.addColorStop(0.7, "#ffffff2e");
      g.addColorStop(1, "#ffffff00");
      c.fillStyle = g;
      c.fillRect(0, 0, 128, 128);
    }
  });
  return new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
}

export function charm(kind: number) {
  const map = paint(160, (c) => {
    const ring = (x: number, y: number, r: number, fill: string | CanvasGradient) => {
      c.fillStyle = fill;
      c.beginPath();
      c.arc(x, y, r, 0, tau);
      c.fill();
    };
    const symbol = (path: string, color: string) => {
      const p = new Path2D(path);
      c.strokeStyle = "#4b2b3d";
      c.lineWidth = 8;
      c.lineJoin = "round";
      c.stroke(p);
      c.fillStyle = color;
      c.fill(p);
    };
    const gradient = c.createLinearGradient(0, 8, 0, 119);
    gradient.addColorStop(0, "#fff5be");
    gradient.addColorStop(0.5, "#ffec89");
    gradient.addColorStop(1, "#ffad28");
    ring(64, 64, 63, "#65302c");
    ring(64, 63, 58, gradient);
    ring(64, 62, 49, "#9b4a29");
    ring(64, 64, 45, ["", "#ff6336", "#e8baff", "#45d4af", "#57bfff"][kind]);
    if (kind === RANGE) {
      symbol("M66 17 Q82 34 85 52 L94 43 C129 124 0 124 37 51 L46 61 Q42 40 66 17", "#ff991d");
      c.fillStyle = "#fff8b5";
      c.fill(new Path2D("M69 52 C15 102 106 113 69 52"));
    } else if (kind === STOCK) {
      symbol("M63 62 Q62 20 86 32 L84 40 Q70 35 71 62 Z", "#ffde64");
      ring(58, 72, 31, "#352342");
      ring(48, 58, 8, "#fff");
      symbol("M87 16 L92 27 L105 30 L94 37 L92 49 L83 38 L73 38 L80 28 Z", "#ffef4c");
    } else if (kind === SPEED) symbol("M66 24 L92 24 L72 54 L95 54 L42 108 L55 72 L34 72 Z", "#fff854");
    else {
      symbol("M64 24 Q81 35 96 35 Q98 80 64 102 Q29 81 32 35 Q48 35 64 24", "#eaffff");
      c.fillStyle = "#3891f9";
      c.fill(new Path2D("M64 37 L84 44 Q81 73 64 87 Z"));
    }
    ring(27, 29, 6, "white");
  });
  return new T.MeshBasicMaterial({ map, alphaTest: 0.3 });
}

// Project hand-painted grain and chips onto upward-facing surfaces. Leaving
// the sides at a single UV avoids streaks down the faces of the crates.
export function weathered(g: T.BufferGeometry, wood = false) {
  const uv: number[] = [];
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    if (g.attributes.normal.getY(i) > 0.45) uv.push(pos.getX(i) + 0.5, 0.5 - pos.getZ(i));
    else uv.push(0.5, 0.5);
  }
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  const rand = seed(711);
  const map = paint(192, (c) => {
    const grad = c.createRadialGradient(51, 42, 6, 64, 64, 84);
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(0.62, "#fbfcff");
    grad.addColorStop(0.92, wood ? "#f6f0ea" : "#e8eee9");
    grad.addColorStop(1, wood ? "#ead5b9" : "#d4e4de");
    c.fillStyle = grad;
    c.fillRect(0, 0, 128, 128);
    if (wood) {
      for (let j = 0; j < 60; j++) {
        const x = rand() * 128,
          z = rand() * 128;
        c.lineWidth = rand() * 1.65 + 0.25;
        c.strokeStyle = "rgba(104,38,14," + (rand() * 0.18 + 0.06) + ")";
        c.beginPath();
        c.moveTo(x, z);
        c.quadraticCurveTo(x + rand() * 5 - 2, z + 14, x, z + 7 + rand() * 22);
        c.stroke();
      }
      for (const x of [22, 78, 105]) {
        c.beginPath();
        c.ellipse(x, 23 + rand() * 80, 1.9, 4.8, 0, 0, tau);
        c.stroke();
      }
    } else {
      c.lineWidth = 1.8;
      c.strokeStyle = "#98816442";
      for (const x of [12, 116]) {
        for (const y of [12, 116]) {
          c.beginPath();
          c.moveTo(x, y + Math.sign(64 - y) * 12);
          c.lineTo(x, y);
          c.lineTo(x + Math.sign(64 - x) * 12, y);
          c.stroke();
        }
      }
      c.strokeStyle = "#305f5052";
      c.beginPath();
      c.moveTo(2, 64);
      c.lineTo(14, 69);
      c.lineTo(19, 65);
      c.lineTo(27, 68);
      c.stroke();
      c.beginPath();
      c.moveTo(85, 125);
      c.lineTo(83, 119);
      c.lineTo(86, 116);
      c.stroke();
    }
    for (let i = 0; i < 710; i++) {
      c.fillStyle = "rgba(91,67,33," + rand() * 0.118 + ")";
      c.fillRect(rand() * 128, rand() * 128, 0.6 + rand() * 1.6, rand() * 2);
    }
    for (let i = 0; i < 22; i++) {
      const x = rand() * 128,
        z = rand() * 128;
      c.fillStyle = "#ffffff9e";
      c.beginPath();
      c.ellipse(x, z + 1, 2, 1, 0.38, 0, tau);
      c.fill();
      c.fillStyle = "#81634232";
      c.beginPath();
      c.ellipse(x, z, 2, 1, 0.38, 0, tau);
      c.fill();
    }
  });
  return [g, new T.MeshLambertMaterial({ vertexColors: true, map })] as const;
}

// Flame tongues lean at their tips as they lift out of the central fireball.
export function flame() {
  const g = new T.SphereGeometry(1, 8, 6);
  const pos = g.attributes.position,
    ink: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i),
      lift = Math.max(0, y);
    pos.setX(i, pos.getX(i) * (1 - 0.42 * lift) + 0.26 * lift ** 3);
    pos.setZ(i, pos.getZ(i) * (1 - 0.42 * lift));
    ink.push(1, 1 + 0.68 * y, 1 + 0.85 * y);
  }
  g.setAttribute("color", new T.Float32BufferAttribute(ink, 3));
  return [g, new T.MeshBasicMaterial({ vertexColors: true })] as const;
}

// A narrow chevron while a fuse is long, a full ember trail at the final beat.
export function blastMark(urgent: boolean) {
  const map = paint(128, (c) => {
    const g = c.createLinearGradient(0, 0, 128, 0);
    g.addColorStop(0, "#ff500000");
    g.addColorStop(0.5, urgent ? "#ff2300db" : "#ff751068");
    g.addColorStop(1, "#ff500000");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
    const arrow = new Path2D("M28 40 L64 61 L100 40 L100 63 L64 87 L28 63 Z");
    c.lineJoin = "round";
    c.lineWidth = 9;
    c.strokeStyle = urgent ? "#ac1a0b" : "#923d1c";
    c.stroke(arrow);
    c.fillStyle = urgent ? "#ffef72" : "#ffb72b";
    c.fill(arrow);
  });
  return new T.MeshBasicMaterial({ map, transparent: true, opacity: urgent ? 1 : 0.72, depthWrite: false });
}
