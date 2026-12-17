import * as T from "three";
import {
  Craft,
  v,
  group,
  PI,
  tau,
  rand,
  glow,
  ink,
  cream,
  bone,
  lemon,
  teal,
  sea,
  wood,
  brass,
  red,
  iron,
  slate,
  gold,
  plane,
  paint,
} from "./craft.ts";
import type { Voyage } from "./game.ts";
import type { Deck } from "./world.ts";

function terrace(b: Craft, d: Deck, r: () => number, ch: number) {
  const { x, y, z, w, d: l, kind } = d;
  const walk = kind === "walk" || kind === "bridge",
    metal = kind === "metal",
    base = metal ? ink : wood;
  b.box(metal ? slate : iron, x, y - 0.35, z, w, 0.5, l);
  if (!walk) {
    b.box(gold, x, y - 0.65, z, w + 0.1, 0.13, l + 0.1);
    b.box(base, x, y - 1.1, z, w - 0.32, 0.89, l - 0.32);
    b.box(teal, x, y - 1.62, z, w - 0.9, 0.3, l - 0.9);
    for (let i = 0; i < 11; i++) {
      const a = (tau * i) / 11,
        s = (w + l) * 0.25;
      b.add(
        "rock",
        i % 2 ? slate : 0x595268,
        x + Math.sin(a) * w * 0.25,
        y - 4 - s * 1.6,
        z + Math.cos(a) * l * 0.25,
        s * 0.46,
        3 + s * 1.33 + r() * s * 0.22,
        s * 0.45,
        0,
        a,
        0.13,
      );
    }
  }
  const nx = walk ? 1 : Math.ceil(w / 1.85),
    nz = Math.ceil(l / (walk ? 0.47 : 1.88));
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const tone = walk
        ? [0x9a5341, 0xb57853, 0x91493c]
        : metal
          ? [slate, 0x436073, 0x374e61]
          : [0xf8dca4, 0xdeb98e, 0xefd1a1, 0xf5d19a];
      b.box(
        tone[Math.floor(r() * tone.length)],
        x - w / 2 + (w / nx) * (i + 0.5),
        y - 0.085,
        z - l / 2 + (l / nz) * (j + 0.5),
        w / nx - 0.025,
        0.165,
        l / nz - 0.026,
      );
    }
  for (const side of [-1, 1]) {
    const u = x + (w * 0.5 - 0.18) * side,
      t = z + (l * 0.5 - 0.18) * side;
    b.box(brass, u, y + 0.008, z, 0.25, 0.022, l);
    b.box(gold, x, y + 0.013, t, w - 0.22, 0.026, 0.18);
    b.box(metal ? sea : cream, u, y + 0.025, z, 0.045, 0.02, l, 0, 0, 0, metal);
    if (walk) continue;
    for (let j = 0; j < 2; j++) {
      const end = z + (l / 2 - 0.4) * (j ? 1 : -1);
      b.rod(iron, u, y + 0.36, end, 0.17, 0.82);
      b.rod(gold, u, y + 0.73, end, 0.21, 0.16);
      b.add("ball", lemon, u, y + 0.94, end, 0.16, 0.22, 0.16, 0, 0, 0, true);
      b.add("cone", teal, u, y + 1.2, end, 0.25, 0.28, 0.25);
    }
  }
  if (kind === "hall" || kind === "pier") {
    b.box(red, x, y + 0.006, z, 3.4, 0.032, l - 0.81);
    for (const k of [-1, 1]) {
      for (let j = 0; j < 3; j++)
        b.box(
          j === 2 ? iron : lemon,
          x + k * (1.62 - j * 0.092),
          y + 0.026,
          z,
          j ? 0.028 : 0.074,
          0.014,
          l - 0.98,
        );
      for (let j = 0; j < l - 1; j++)
        b.box(bone, x + k * 1.27, y + 0.03, z - l * 0.5 + 0.98 + j, 0.18, 0.015, 0.18, PI / 4);
    }
    for (let i = -1; i <= 1; i++)
      b.ring(i ? gold : lemon, x, y + 0.04, z + i * 4, 0.78, true, false, true);
  }
  if (d.shelter) {
    const r = Math.min(w, l) * 0.44;
    b.add("disc", ink, x, y + 0.01, z, r, 0.037, r);
    for (let j = 0; j < 4; j++)
      b.ring(j === 1 ? lemon : 0x61faff, x, y + 0.053, z, r * (1 - 0.075 * j), true, true, true);
    for (let k of [-1, 1])
      for (let i of [-1, 1]) {
        const u = x + k * (w / 2 - 0.45),
          t = z + i * (l / 2 - 0.45);
        b.rod(slate, u, y + 2.9, t, 0.135, 5.8);
        b.rod(0x61faff, u, y + 3, t, 0.142, 3, true);
        b.line(gold, v(u, y + 5.8, t), v(x, y + 7.3, z), 0.085);
      }
    b.ring(0x61faff, x, y + 6.3, z, r * 0.74, true, true);
  }
  if (ch === 2 || ch === 4 || kind === "hall" || walk) return;
  for (let i = 0; i < 84; i++) {
    const u = x + (i % 2 ? 1 : -1) * (w * 0.5 - r() * 0.96),
      t = z + (r() - 0.5) * l,
      s = 0.1 + r() * 0.49;
    b.add("rock", i % 3 ? 0x62823a : 0x327457, u, y + 0.02, t, s, 0.18 + r() * 0.34, s);
    if (i % 3 === 0) b.add("rock", i % 2 ? 0xd83421 : lemon, u, y + 0.43, t, 0.13);
  }
}
function tree(b: Craft, x: number, y: number, z: number, r: () => number) {
  const h = 4 + r() * 2.4;
  b.add("cap", wood, x, y + h * 0.32, z, 0.4, h * 0.71, 0.4);
  for (let i = 0; i < 8; i++) {
    const a = (i * tau) / 8,
      s = 1 + r() * 1.6;
    const u = x + Math.sin(a) * s,
      t = z + Math.cos(a) * s,
      H = y + h + r() * 1.3;
    b.line(iron, v(x, y + 1.96, z), v(u, H, t), 0.15);
    b.add("rock", i % 2 ? 0x236956 : 0x477443, u, H, t, 1.61, 1.27, 1.57, i, a);
    b.add("rock", i % 2 ? 0x96a43a : 0x73953f, u, H + 0.7, t, 1.53, 1, 1.62);
    for (let j = 0; j < 4; j++)
      b.add(
        "ball",
        j % 2 ? gold : red,
        u + 0.63 * Math.cos(j),
        H - 1.09,
        t + 0.97 * Math.sin(j),
        0.17,
        0.24,
        0.17,
      );
  }
  for (let i = 0; i < 45; i++) {
    const a = r() * tau,
      s = r() * 1.45;
    b.add(
      "leaf",
      i % 2 ? 0x569436 : 0x167455,
      x + s * Math.cos(a),
      y + 0.3,
      z + s * Math.sin(a),
      0.17,
      0.35 + r() * 0.48,
      0.22,
      r() * 1.1,
      a,
      0.64,
    );
  }
}
function flag(parent: T.Object3D, x: number, y: number, z: number) {
  const map = paint(192, 512, (c) => {
    c.fillStyle = "#ae3020";
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(192, 0);
    c.lineTo(192, 512);
    c.lineTo(96, 451);
    c.lineTo(0, 512);
    c.fill();
    c.strokeStyle = "#fbc96e";
    c.lineWidth = 4;
    c.strokeRect(10, 12, 172, 423);
    c.strokeRect(18, 19, 156, 408);
    for (const rad of [58, 46, 12]) {
      c.beginPath();
      c.arc(96, 217, rad, 0, tau);
      c.stroke();
    }
    c.beginPath();
    c.moveTo(96, 52);
    c.lineTo(133, 217);
    c.lineTo(96, 386);
    c.lineTo(59, 217);
    c.closePath();
    c.stroke();
  });
  const m = plane(parent, map, x, y, z, 1.39, 3.71);
  m.geometry = new T.PlaneGeometry(1.39, 3.71, 6, 16);
  return m;
}
export function architecture(scene: T.Scene, game: Voyage) {
  const b = new Craft(scene),
    r = rand(4838),
    flags: T.Mesh[] = [];
  const { decks, pillars, trees } = game.island;
  const hinge = group(scene, 0, 0, -11);
  const bridge = new Craft(hinge);
  for (const d of decks)
    if (d.kind === "bridge") terrace(bridge, { ...d, z: -6 }, r, 0);
    else terrace(b, d, r, game.chapter);
  bridge.finish(false);
  for (const t of trees) tree(b, t.x, t.y, t.z, r);
  for (const { x, y, z } of pillars) {
    b.rod(cream, x, y + 3, z, 0.41, 6);
    b.rod(teal, x, y + 0.67, z, 0.448, 1.35);
    for (const j of [0, 0.29, 1.31, 1.6, 4.64, 5.29, 5.7])
      b.rod(j === 0.29 || j > 5 ? teal : gold, x, y + j + 0.1, z, j < 0.4 || j > 5 ? 0.595 : 0.5, 0.19);
    for (let j = 0; j < 8; j++)
      b.rod(
        bone,
        x + 0.38 * Math.cos((j * PI) / 4),
        y + 3.1,
        z + 0.38 * Math.sin((j * PI) / 4),
        0.064,
        2.83,
      );
    b.add("cone", teal, x, y + 6.51, z, 0.8, 1.29, 0.8);
    b.rod(brass, x, y + 7, z, 0.038, 1.4);
    b.add("leaf", gold, x, y + 7.75, z, 0.157, 0.32, 0.157);
    if (pillars.some((q) => q.x === x + 6 && q.z === z)) {
      b.box(wood, x + 3, y + 5.62, z, 6, 0.4, 0.54);
      b.box(gold, x + 3, y + 5.83, z, 6, 0.1, 0.65);
      b.box(teal, x + 3, y + 6, z, 6, 0.23, 0.81);
      for (let i = 0; i < 18; i++) {
        const a = ((i + 0.5) * PI) / 18;
        b.box(
          i % 2 ? brass : gold,
          x + 3 + 2.9 * Math.cos(a),
          y + 3.64 + 1.94 * Math.sin(a),
          z,
          0.58,
          0.29,
          0.41,
          0,
          Math.atan2(1.94 * Math.cos(a), -2.9 * Math.sin(a)),
        );
      }
      for (const k of [-1, 1]) {
        const u = x + 3 + 4.25 * k;
        b.box(gold, u, y + 5.56, z, 2.1, 0.085, 0.085);
        flags.push(flag(scene, u, y + 3.7, z));
      }
    }
  }
  // Cable landing and signal pylons
  if (game.chapter === 0) {
    for (let k of [-1, 1]) {
      for (let j = 0; j < 2; j++) {
        const x = (5.1 + j * 0.78) * k;
        b.rod(wood, x, 3.7, -10, 0.18, 7.4);
        b.rod(gold, x, 7.42, -10, 0.24, 0.37);
        b.cable(v(x, 7.6, -10), v(x, 2.9, -23.5), 2.38, 0.048);
        b.cable(v(x, 7.6, -10), v(x, 2.6, 5), 2.6);
      }
      b.line(brass, v(k * 5, 7.1, -10), v(k * 2.3, 0.16, -10.7), 0.072);
      for (let j = 0; j < 7; j++) {
        const x = k * 5.1,
          y = 0.96 + 0.48 * Math.abs(j - 2);
        b.add("cap", teal, x, y * 0.5, 1 + j * 0.63, 0.36, y, 0.36);
        b.rod(gold, x, y, 1 + j * 0.63, 0.32, 0.13);
      }
      for (let j = 0; j < 2; j++) {
        const x = k * (1.5 + j * 0.25);
        b.cable(v(x, 7, -31), v(73 + x, 4, -71), 4, 0.065);
      }
    }
    b.box(iron, 0, 7, -31, 4, 0.23, 0.24);
    for (let i = 0; i < 4; i++) {
      const x = -12 - i * 1.31;
      b.box(wood, x, 0.39, -9.26, 1.22, 0.79, 1.04);
      for (const y of [0.11, 0.65]) b.box(brass, x, y, -9.26, 1.25, 0.12, 1.09);
    }
  }
  if (game.chapter === 1) {
    for (let i = 0; i < 5; i++) {
      const x = (i % 2 ? 1 : -1) * (26 + r() * 13),
        z = -i * 16;
      b.rod(bone, x, -4, z, 2.6, 23);
      b.add("cone", red, x, 10, z, 3.7, 5.5, 3.7);
      for (let j = 0; j < 4; j++) {
        const a = (j * PI) / 2 + 0.53;
        b.box(cream, x + Math.cos(a) * 3.4, 6 + Math.sin(a) * 3.4, z + 3, 0.96, 6, 0.13, 0, a - PI / 2);
      }
    }
  }
  if (game.island.storm || game.chapter === 3) {
    for (let k of [-1, 1]) {
      const x = k * (game.chapter === 2 ? 13 : 32);
      for (let j = 0; j < 2; j++) {
        const z = j ? -43 : -12;
        b.rod(ink, x, -12, z, 2, 52);
        for (let i = 0; i < 16; i++) b.rod(i % 2 ? brass : teal, x, i - 2, z, 2.32, 0.69);
        b.add("cone", gold, x, 18, z, 1.97, 8, 1.97);
        b.cable(v(x, 16, z), v(x + 41 * k, 28, z - 42), 9, 0.18);
        for (let i = 0; i < 4; i++) b.ring(0x93faff, x, 14 + i * 0.46, z, 3 - i * 0.22, true, true);
        glow(scene, x, 14, z, 0x89faff, 12);
      }
    }
  }
  if (game.chapter === 4) {
    for (let i = 0; i < 7; i++)
      b.ring(i % 2 ? gold : lemon, -3, 10, -79, 11 + i * 0.51, false, i % 2 === 0, true);
  }
  for (const q of game.island.props) {
    if (q.kind === "bell") {
      const mid = game.island.props.find((o) => o.id === "b1")!;
      b.line(iron, v(q.x, q.y + 6, q.z), v(mid.x, mid.y + 6, mid.z), 0.068);
      if (q.id === "b1") b.cable(v(q.x, q.y + 6, q.z), v(-64, 7, -54), 5, 0.062);
    }
  }
  b.finish();
  return (time: number) => {
    hinge.rotation.x = -(1 - game.bridge) * 1.57;
    flags.forEach((m, i) => {
      const pos = m.geometry.attributes.position;
      for (let j = 0; j < pos.count; j++) {
        const f = j / pos.count;
        pos.setZ(j, 0.37 * f * Math.sin(f * 5 + time * 3 + i) + 0.076 * Math.cos((j % 7) + time * 4));
      }
      pos.needsUpdate = true;
    });
  };
}
