import * as T from "three";
import { Track, random } from "./courses.ts";
import { MeshKit, lettering, type V } from "./mesh.ts";
import { skies } from "./sea.ts";
const ink = "#101b3c",
  ivory = "#fffae7",
  red = "#ff452a",
  gold = "#ffbe10",
  teal = "#02d6d0";
function palm(m: MeshKit, rnd: () => number, x: number, z: number, h: number) {
  const lean = (rnd() - 0.5) * h * 0.53;
  m.rod([x, 0, z], [x + lean, h, z], h * 0.044, h * 0.024, "#a36550", 6);
  for (let i = 0; i < 3; i++)
    m.post(
      x + lean + (i - 1) * 0.31,
      z + (i === 1 ? 0.26 : 0),
      h - 0.74,
      0.64,
      0.22,
      0.38,
      "#824529",
      5,
    );
  for (let i = 0; i < 10; i++) {
    const a = i * 2.396,
      r = h * (0.33 + rnd() * 0.24),
      k = rnd() * 0.3;
    const pos = (d: number, y: number, w = 0): V => [
      x + lean + r * (Math.sin(a) * d + Math.cos(a) * w),
      h + y * r,
      z + r * (Math.cos(a) * d - Math.sin(a) * w),
    ];
    const center = pos(0, 0),
      left = pos(0.5, k - 0.03, 0.17),
      right = pos(0.5, k - 0.03, -0.17),
      tip = pos(1, k - 0.4),
      mid = pos(0.54, k + 0.1);
    const col = ["#04a775", "#56bc4c", "#b1dc48", "#1a9256"][i % 4];
    m.triangle(center, left, mid, col, 0.78);
    m.triangle(center, right, mid, col);
    m.triangle(left, tip, mid, col, 0.75);
    m.triangle(right, tip, mid, col, 1.15);
  }
}
function parasol(m: MeshKit, x: number, z: number, color: string) {
  m.post(x, z, 0.91, 3.24, 0.08, 0.07, ivory, 5);
  const edge = (i: number): V => [
    x + Math.sin((i * Math.PI) / 6) * 2.38,
    3.48,
    z + Math.cos((i * Math.PI) / 6) * 2.38,
  ];
  for (let i = 0; i < 12; i++) {
    const a = edge(i),
      b = edge(i + 1),
      paint = i % 2 ? ivory : color;
    m.triangle(
      a,
      b,
      [x, 4.32, z],
      paint,
      0.9 + 0.23 * Math.sin((i * Math.PI) / 6),
    );
    m.triangle(a, b, [(a[0] + b[0]) / 2, 3.21, (a[2] + b[2]) / 2], paint, 0.65);
  }
  for (const sign of [-1, 1]) {
    m.box(x + sign * 0.87, 1.38, z + 1, 1.1, 0.19, 2.45, ivory);
    m.box(x + sign * 0.87, 1.48, z + 1, 0.81, 0.06, 2.22, color);
  }
}
function lighthouse(m: MeshKit) {
  m.post(0, 0, 0, 4, 6, 5, ink);
  for (let i = 0; i < 5; i++)
    m.post(
      0,
      0,
      4 + i * 5,
      5,
      4 - i * 0.33,
      4 - (i + 1) * 0.33,
      i % 2 ? red : ivory,
    );
  m.post(0, 0, 29, 1, 3.9, 3.9, ink);
  m.post(0, 0, 30, 4, 2, 2, "#ffdf42");
  for (let j = 0; j < 8; j++)
    m.post(
      2 * Math.cos(j * 0.785),
      2 * Math.sin(j * 0.785),
      30,
      4,
      0.17,
      0.17,
      ink,
      4,
    );
  m.post(0, 0, 34, 2, 3, 1, red);
  m.post(0, 0, 36, 3, 0.17, 0.17, ink);
  m.box(0, 23.5, 3, 1.25, 2.56, 0.28, ink);
}
function crane(m: MeshKit) {
  for (const s of [-1, 1]) {
    m.box(s * 4.3, 10, 0, 1.4, 23, 3, red);
    m.rod([s * 4, 11, 0], [0, 21, 0], 0.61, 0.61, red, 4);
    m.rod([0, 33, 0], [0, 24, s * 15], 0.1, 0.1, ink, 4);
  }
  m.box(0, 23, 0, 3, 1.8, 40, gold);
  m.box(0, 24, -12, 5, 5, 6, red);
  m.box(0, 25, -12, 5.2, 1.2, 6.2, ink);
  m.box(0, 29, 0, 1.2, 10, 2, red);
  m.box(0, 18, 14, 0.16, 8, 0.16, ink);
  m.box(0, 14, 14, 3, 1.5, 3, gold);
}
function tower(
  m: MeshKit,
  rnd: () => number,
  region: number,
  night: boolean,
  x: number,
  z: number,
) {
  const h = (region === 2 ? 28 : 6) + rnd() * (region === 2 ? 62 : 16),
    w = 11 + rnd() * 10;
  const glass = night ? "#261957" : region === 2 ? "#206eaa" : "#2489a5";
  m.box(x, h / 2, z, w, h, w, glass);
  const col = night ? "#774491" : region === 2 ? "#88c8db" : ivory;
  for (let y = 2; y <= h + 1; y += region === 2 ? 4 : 3.4) {
    m.box(x, y, z, w + 1, region === 2 ? 0.75 : 1.45, w + 1, col);
    if (!night && region !== 2) {
      for (const offset of [-0.31, -0.1, 0.1, 0.31]) {
        m.box(
          x + w * offset,
          y - 1.7,
          z + w * 0.501,
          0.16,
          2.08,
          0.1,
          "#b0edf5",
        );
      }
      m.box(x, y - 0.83, z + w * 0.515, w * 0.89, 0.14, 0.27, "#6083a0");
    }
    if (night)
      for (let j = 0; j < 4; j++)
        if (rnd() > 0.38)
          m.box(
            x + (j - 1.5) * w * 0.228,
            y + 1.35,
            z + w * 0.501,
            w * 0.17,
            1.06,
            0.15,
            rnd() > 0.55 ? "#ffbd56" : "#60efff",
          );
  }
  for (const d of [-1, 1])
    m.box(x + d * w * 0.48, h / 2, z, w * 0.12, h + 1.5, w + 0.2, col);
  m.box(x, h, z, w + 1.4, 1, w + 1.4, night ? "#ff48b2" : ivory);
  m.box(x, h + 1.5, z, w * 0.6, 2, w * 0.6, region === 2 ? glass : "#f67c5a");
  if (region === 2) m.post(x, z, h, 8, 0.32, 0.12, ivory, 5);
}
function island(
  m: MeshKit,
  x: number,
  z: number,
  r: number,
  h: number,
  rng: () => number,
) {
  const n = 8;
  for (let j = 0; j < 3; j++) {
    const y = [-5, h * 0.55, h * 0.89][j],
      t = [h * 0.55, h * 0.89, h][j],
      w = [1, 0.79, 0.62, 0.52];
    for (let i = 0; i < n; i++) {
      const v = (k: number, Y: number, R: number): V => [
        x + Math.sin(k * 0.7854) * r * R,
        Y,
        z + Math.cos(k * 0.7854) * r * R,
      ];
      const a = v(i, y, w[j]),
        b = v(i + 1, y, w[j]),
        c = v(i + 1, t, w[j + 1]),
        d = v(i, t, w[j + 1]);
      m.quad(
        a,
        b,
        c,
        d,
        j === 2 ? "#52ad54" : j === 1 ? "#ffa569" : "#b76558",
        0.55 + 0.32 * Math.cos(i * 0.7854) + rng() * 0.15,
      );
      if (j === 2) m.triangle(c, d, [x, h, z], "#97cf47");
    }
  }
}
function bridge(m: MeshKit, w: number, region: number, night: boolean) {
  const color = night ? "#f427b8" : region === 1 ? red : ivory;
  for (const s of [-1, 1]) {
    const x = s * (w + 6);
    m.box(x, 15, 0, 3.2, 34, 5, color);
    for (let i = 1; i <= 6; i++) {
      m.rod([x, 32, 0], [x - s * i * 4.3, 13.6, 0], 0.11, 0.11, color, 4);
      m.rod([x, 32, 0], [x + s * i * 4.3, 13.6, 0], 0.11, 0.11, color, 4);
    }
  }
  m.box(0, 13, 0, 180, 1.7, 8, ink);
  m.box(0, 14, 0, 180, 0.8, 8.6, color);
  for (let x = -68; x <= 68; x += 12)
    m.box(x, 15, 0, 4.3, 1.7, 2, x % 8 ? gold : ivory);
}
function arrow(
  m: MeshKit,
  x: number,
  y: number,
  z: number,
  size: number,
  dir: number,
  col: string,
) {
  for (const s of [-1, 1])
    m.quad(
      [x, y, z],
      [x - size * 0.8 * dir, y + size * s, z],
      [x - size * 0.1 * dir, y + size * s, z],
      [x + size * 0.7 * dir, y, z],
      col,
    );
}
function ramp(m: MeshKit) {
  m.box(0, 0.07, -4.5, 10.4, 1.15, 1, ink);
  for (const s of [-1, 1]) {
    m.triangle([5 * s, -0.4, -5], [5 * s, 1.45, -5], [5 * s, -0.4, 5], ink);
    m.quad(
      [5 * s, 1.45, -5],
      [4.35 * s, 1.45, -5],
      [4.35 * s, 0.06, 5],
      [5 * s, 0.06, 5],
      ivory,
    );
    m.post(5.12 * s, -5, -0.7, 4, 0.14, 0.14, ink);
    m.box(5.12 * s, 2.9, -5, 0.54, 1.2, 0.53, gold);
  }
  m.quad(
    [-4.4, 1.45, -5],
    [4.4, 1.45, -5],
    [4.4, 0.06, 5],
    [-4.4, 0.06, 5],
    red,
  );
  for (let i = -4; i < 4; i += 3)
    for (const s of [-1, 1]) {
      const pos = (x: number, z: number): V => [x * s, 0.8 - z * 0.139, z];
      m.quad(
        pos(0, i),
        pos(4.3, i + 1.4),
        pos(4.3, i + 2.7),
        pos(0, i + 1.3),
        gold,
      );
    }
}
export function scenery(track: Track, index: number) {
  const group = new T.Group(),
    c = track.config,
    w = c.width,
    len = track.length,
    rng = random(829 + index),
    night = c.light === 3;
  const m = new MeshKit();
  const clear = (x: number, z: number, r: number) => {
    for (let i = 0; i < len; i += 4) {
      const p = track.line[i];
      if ((x - p.x) ** 2 + (z - p.z) ** 2 < (r + w + 1) ** 2) return false;
    }
    return true;
  };
  const place = (s: number, x: number, turn = 0) => {
    const p = track.at(s, x);
    m.origin(p.x, 0, p.z, p.a + turn);
  };
  const sign = (
    s: number,
    x: number,
    h: number,
    turn: number,
    text: string,
    fg: string,
    bg: string,
    W: number,
    H: number,
  ) => {
    const p = track.at(s, x);
    const banner = lettering(text, fg, bg, W, H);
    banner.position.set(p.x, h, p.z);
    banner.rotation.y = -p.a - turn;
    group.add(banner);
  };
  for (let j = 0; j < 50; j++) {
    const a = (j / 50) * 6.283;
    const r = 46 + rng() * 111;
    if (clear(Math.cos(a) * 429, Math.sin(a) * 429, r))
      island(m, Math.cos(a) * 429, Math.sin(a) * 429, r, 25 + rng() * 131, rng);
  }
  for (let j = 0; j < Math.floor(len / 36); j++) {
    const s = (j * len) / Math.floor(len / 36);
    for (const d of [-1, 1]) {
      const side = d === 1,
        rot = d * Math.PI * 0.5;
      place(s, d * (w + 26), rot);
      const kind = Math.sin(s * 0.018 + index * 4) + Math.cos(s * 0.026 - 1);
      const port = c.region === 1 && (kind > -0.26 || side);
      if (!clear(m.x, m.z, 22)) continue;
      if (port) {
        m.box(0, 0.51, -3, 40, 3.8, 48, "#52667b");
        m.box(0, 2.4, 20.5, 39, 0.5, 2, night ? "#ff37cf" : gold);
        for (let a = -1; a <= 1; a++)
          for (let b = 0; b < 1 + rng() * 3; b++) {
            m.box(
              11 * a,
              4.4 + b * 3.6,
              7,
              10.6,
              3.43,
              5,
              [red, teal, ivory, "#2d58bf", gold][Math.floor(rng() * 5)],
            );
            for (let q = -4; q <= 4; q += 2)
              m.box(11 * a + q, 4.4 + b * 3.6, 9.55, 0.18, 3.3, 0.1, "#384164");
          }
        if (j % 3 === 0) {
          place(s, d * (w + 12), rot);
          crane(m);
        }
      } else if (kind > 0.25 || side || c.region === 2) {
        m.post(0, 0, -2, 2.38, 27.5, 24.74, "#ffd58b", 10);
        m.post(0, 0, -6, 7.25, 31, 23, "#ffe6aa", 10);
        if (c.region === 0) {
          parasol(m, -6.5, 18.8, j % 2 ? red : teal);
          parasol(m, 5.7, 18.8, j % 2 ? gold : red);
        }
        m.post(0, -4, 0.1, 2.3, 22, 19, "#78c34b", 9);
        for (let q = -1; q <= 1; q++)
          palm(m, rng, q * 11 + 3 * rng(), 10 + rng() * 7, 7 + rng() * 9);
        if (c.region === 2 || kind > 1.15)
          tower(m, rng, c.region, night, 0, -3);
        else if (j % 6 === 1) lighthouse(m);
        else if (j % 3 === 1 || kind < -0.75)
          island(m, 0, -7, 23, 14 + rng() * 39, rng);
        else
          for (let a = -1; a <= 1; a++) {
            m.post(a * 7, 15, 1, 3, 0.1, 0.1, ink, 4);
            m.post(a * 7, 15, 4, 0.92, 2, 0, a ? red : gold, 8);
          }
      } else if (j % 3 === 0) {
        place(s, d * (w + 38), rot);
        if (!clear(m.x, m.z, 10)) continue;
        m.box(0, 1, 0, 17, 2, 5, ivory);
        m.box(1, 2.4, 0, 8, 1.6, 4, ink);
        m.box(0, 10, 0, 0.15, 17, 0.15, ivory);
        m.triangle([0.2, 4, 0], [0.2, 18, 0], [7, 4, 0], j % 2 ? gold : ivory);
        m.triangle([-0.2, 6, 0], [-0.2, 14, 0], [-7, 6, 0], red);
      }
      if (!side && j % 2 === 0) {
        place(s, -w - 92, rot);
        if (!clear(m.x, m.z, 43)) continue;
        if (c.region === 2 || port) tower(m, rng, c.region, night, 0, 0);
        else island(m, 0, 0, 42, 26 + rng() * 46, rng);
      }
    }
  }
  for (let j = 0; j < Math.floor(len / 8); j++)
    for (const d of [-1, 1]) {
      const s = (j * len) / Math.floor(len / 8);
      place(s, (w + 1) * d);
      const col = j % 2 ? red : ivory;
      m.post(0, 0, -0.88, 1.45, 0.83, 0.61, col, 7);
      m.post(0, 0, 0.57, 0.17, 0.63, 0.58, night ? teal : ink, 7);
      if (j % 4 === 0) {
        m.post(0, 0, 0.56, 4, 0.104, 0.104, ink, 4);
        m.quad(
          [0, 4.8, 0],
          [1.23 * d, 4.27, 0],
          [0.88 * d, 1.45, 0],
          [0, 1.2, 0],
          j % 8 ? gold : red,
        );
      }
      const k = track.at(s).k;
      if (j % 5 === 2 && Math.abs(k) > 0.008 && k * d < 0) {
        place(s, d * (w + 1.55), d * 0.85);
        m.box(0, 2.9, 0, 9.1, 3.51, 0.33, ink);
        for (let i = -1; i <= 1; i++)
          arrow(m, i * 2.73, 2.9, 0.2, 1.39, -d, gold);
      }
    }
  for (const h of track.hazards) {
    place(h.s, h.x);
    m.post(0, 0, -1, 1.8, 2.6, 2.5, ink);
    for (let j = 0; j < 4; j++)
      m.post(
        0,
        0,
        0.8 + j * 0.5,
        0.5,
        2.2 - j * 0.12,
        2.08 - j * 0.12,
        j % 2 ? ink : gold,
      );
    m.post(0, 0, 2.8, 1, 0.43, 0.43, red);
    for (const d of [-1, 1])
      m.rod([-d * 0.85, 3.4, 0], [d * 0.85, 5.14, 0], 0.27, 0.27, red, 5);
  }
  for (const r of track.jumps) {
    place(r.s - 5, r.x);
    ramp(m);
  }
  place(0.405 * len, 0);
  bridge(m, w, c.region, night);
  if (c.region > 0) {
    place(0.82 * len, 0);
    bridge(m, w, c.region, night);
  }
  place(0, 0);
  for (const d of [-1, 1]) {
    m.box(d * (w + 1), 5.1, 0, 1.6, 14, 2.3, ink);
    m.box(d * (w + 1), 5.1, 1.2, 0.67, 12, 0.24, red);
  }
  m.box(0, 10.7, 0, w * 2 + 5, 3.45, 2, ink);
  m.box(0, 8.96, 0, w * 2 + 5, 0.17, 2.04, teal);
  for (let n = -Math.floor(w); n <= w; n++)
    if (Math.abs(n) > 7)
      for (let j = 0; j < 3; j++)
        if ((n + j) % 2 === 0) m.box(n, 9.7 + j, 1, 1, 1, 0.12, ivory);
  sign(-1.2, 0, 10.88, 0, "WAKE RIOT", ivory, "transparent", 13.4, 3.27);
  const land = m.blocks(skies[c.light][8]);
  group.add(land);
  // Race airship doubles as a landmark.
  const balloon = new T.Group(),
    b = new MeshKit();
  b.rod([-14, 0, 0], [-9, 0, 0], 1, 4.6, red, 14);
  b.rod([-9, 0, 0], [8, 0, 0], 4.6, 4.6, ivory, 14);
  b.rod([8, 0, 0], [12.5, 0, 0], 4.6, 1.35, red, 14);
  b.box(1, -5.1, 0, 6, 1.7, 2, ink);
  b.box(-12, 0, 0, 4, 10, 0.58, red);
  balloon.add(b.build());
  const label = lettering("RIOT", ink, "transparent", 14, 5);
  label.position.z = 4.7;
  balloon.add(label);
  const a = track.at(103, -14);
  balloon.position.set(a.x, 31, a.z);
  balloon.rotation.y = -track.at(0).a - 0.24;
  group.add(balloon);
  return { group, balloon };
}
