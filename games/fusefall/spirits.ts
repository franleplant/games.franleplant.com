import * as T from "three";
import { Sculpt } from "./spirit-sculpt.ts";

export type SpiritPose = {
  time: number;
  dt: number;
  moving: boolean;
  action: "idle" | "plant" | "dash" | "ko" | "win";
  elapsed: number;
};

// Fennec, red panda, hare, bat. The darker hues are stitched into the folds.
const coats = [
  [0x10e2f9, 0x009ccf, 0x12408b, 0xbafff3, 0x2d1d3c, 0xff342c, 0xa50e30],
  [0xff4049, 0xd51b47, 0x741236, 0xffefbf, 0x541d3d, 0x09ecc6, 0x008795],
  [0xffb21b, 0xf47508, 0xa43910, 0xfff6cb, 0xe85f54, 0x254adb, 0x251871],
  [0xad63ff, 0x7639d4, 0x43218d, 0xe4bbff, 0xf358c3, 0x55f9ba, 0x07887d],
];
const gold = 0xffbf30,
  glint = 0xfff49e,
  bronze = 0xc1650f,
  hide = 0x5a2732,
  sole = 0x28192b;
const pair = [-1, 1];

function hood(id: number) {
  const [main, base, shade, frost] = coats[id];
  const h = new Sculpt();
  // A single continuous surface from the mask, over the rolled hood edge,
  // around the cheeks to the back of the head.
  const profile = [
    [0, 0, 30, 0x282041],
    [12, 9, 29.6, 0x20193b],
    [21, 14, 28, 0x16102d],
    [25, 16, 25.5, 0x0c0920],
    [26, 17, 23.8, 0x080815],
    [26.5, 17.5, 26, shade],
    [27, 18, 26.6, gold],
    [27.8, 18.8, 26.8, glint],
    [28.5, 19.5, 26.6, base],
    [30, 21, 26.3, main],
    [32, 23, 24.6, main],
    [34, 25, 21, main],
    [36.4, 27.5, 15, main],
    [37.5, 29, 9, main],
    [38, 30, 3, main],
    [37.6, 30, -4, main],
    [36, 29, -11, main],
    [33, 27, -17, base],
    [29, 24, -22, base],
    [23, 19, -26, base],
    [15, 13, -29, base],
    [0, 0, -31, shade],
  ];
  h.surface(32, profile.length - 1, (a, j) => {
    const [w, r, z, c] = profile[j];
    const u = Math.cos(a),
      v = -Math.sin(a);
    const mask = T.MathUtils.smoothstep(16 - j, 0, 7);
    const dip = Math.pow(Math.max(v, 0), 16) * 3;
    const ridge = Math.pow(Math.abs(u), 3);
    const hem = j >= 5 && j <= 10;
    const color = new T.Color(c);
    if (j === 1) color.lerp(new T.Color(0x713425), Math.pow(Math.abs(u), 3));
    if (j >= 8) {
      color.lerp(new T.Color(base), 0.48 * ridge + 0.62 * Math.max(-v, 0));
      color.lerp(new T.Color(shade), Math.max(0, 0.35 - 0.35 * v) * (0.2 + (0.8 * (j - 8)) / 13));
      color.lerp(new T.Color(frost), Math.max(0, v - 0.8) * (j < 12 ? 0.45 : 0.12));
    }
    const warp = (0.75 + v * 0.25) * mask;
    const projected = warp * (0.4 + 3 * v * v + v);
    return [
      w * u * (1 - 0.13 * v + 0.08 * mask * v * v + 0.08 * mask),
      r * v -
        3 * mask +
        (dip - 4 * ridge) * mask * Math.min(j / 3, 1) -
        2 * ridge * Math.min(j / 3, 1, (21 - j) / 3),
      z + projected * Math.min(j / 2, 1) + (hem ? 1.1 : 0),
      color.getHex(),
    ];
  });
  for (const s of pair) {
    // Feather the side of each cheek.
    for (let i = 0; i < 2; i++) {
      const y = -4 - i * 6,
        x = 45 - i * 3;
      h.plume(
        i ? base : main,
        i ? main : frost,
        5,
        5,
        [s * 28, y - 3, 5],
        [s * 37, y - 5, 8],
        [s * 42, y, 10],
        [s * x, y + 4, 10],
      );
    }
    // Inlaid gilt leaves and a raised central jewel.
    h.plume(gold, glint, 2.2, 2, [0, 16, 32], [s * 4, 20, 34], [s * 7, 22, 32], [s * 11, 23, 27]);
    h.plume(
      bronze,
      gold,
      1.6,
      1.9,
      [s * 10, 14, 31],
      [s * 14, 17, 31],
      [s * 19, 16, 30],
      [s * 23, 13, 27],
    );
    h.plume(
      gold,
      glint,
      1.5,
      1.3,
      [s * 20, 10, 29],
      [s * 24, 13, 29],
      [s * 26, 10, 28],
      [s * 29, 7, 25],
    );
    h.plume(base, main, 4, 4, [s * 4, 25, 1], [s * 5, 30, 1], [s * 10, 31, 0], [s * 10, 34, -5]);
  }
  h.plume(gold, glint, 3.4, 2.75, [0, 14, 32], [0, 21, 35], [0, 24, 32], [0, 27, 24]);
  h.plume(bronze, gold, 3.4, 2.15, [0, 19, 31], [0, 17, 34], [0, 14, 35], [0, 10, 34]);
  h.plume(base, main, 6, 6, [0, 25, -1], [-3, 32, 0], [-2, 35, -4], [4, 37, -10]);
  return h.mesh();
}

function eyes() {
  const e = new Sculpt();
  for (const s of pair) {
    e.surface(16, 3, (a, j) => {
      const width = j === 1 ? 3.82 : j === 2 ? 4.12 : 0;
      const y = -2 * width * Math.sin(a);
      const x = width * Math.cos(a) + s * y * 0.16;
      return [s * 10 + x, y, 33 - j * 0.8 - s * 0.16 * x, j < 2 ? 0xfffedd : 0xffc665];
    });
  }
  const m = e.mesh(true);
  m.position.y = -4;
  return m;
}

// The rims and bowls of each ear follow the same swept cross-section.
// Rows go from root to tip. Width, depth and sweep change with species.
function ear(id: number, s: number) {
  const [main, base, shade, frost, lining] = coats[id];
  const e = new Sculpt();
  const round = id === 1;
  const sections = [
    [
      [0, 0, 0],
      [5, 11, 9],
      [14, 15, 10],
      [23, 14, 9],
      [32, 10, 7],
      [40, 5, 4],
      [48, 0, 0],
    ],
    [
      [0, 0, 0],
      [4, 10, 8],
      [10, 14, 9],
      [19, 15, 8],
      [25, 12, 6],
      [29, 7, 4],
      [31, 0, 0],
    ],
    [
      [0, 0, 0],
      [8, 6, 6],
      [22, 9, 7],
      [38, 10, 7],
      [47, 8, 5],
      [52, 5, 3],
      [54, 0, 0],
    ],
    [
      [0, 0, 0],
      [7, 14, 8],
      [14, 17, 9],
      [19, 11, 8],
      [27, 12, 5],
      [29, 6, 4],
      [44, 0, 0],
    ],
  ][id];
  const contour = [
    [-1, 0, base],
    [-0.96, 0.52, main],
    [-0.8, 0.95, round ? frost : main],
    [-0.7, 1, frost],
    [-0.62, 0.9, frost],
    [-0.52, 0.5, shade],
    [-0.32, 0.3, lining],
    [0, 0.22, lining],
    [0.32, 0.3, lining],
    [0.52, 0.5, shade],
    [0.62, 0.9, frost],
    [0.7, 1, frost],
    [0.8, 0.95, round ? frost : main],
    [0.96, 0.52, main],
    [1, 0, base],
    [0.8, -0.6, base],
    [0.45, -0.9, base],
    [0, -1, base],
    [-0.45, -0.9, base],
    [-0.8, -0.6, base],
  ];
  e.surface(contour.length, sections.length - 1, (_, j, i) => {
    const [y, w, d] = sections[j];
    const [u, v, c] = contour[i];
    const t = j / (sections.length - 1);
    const x = (id === 3 ? 9 : id === 2 ? -5 : 3) * s * t * t;
    return [
      x + w * u,
      y,
      -t * t * (id === 2 && s < 0 ? -10 : 7) + d * v,
      id === 0 && t >= 0.65 ? (t > 0.8 ? 0x18203e : shade) : c,
    ];
  });
  if (id === 0 || id === 1) {
    const cream = 0xffe5b9;
    e.plume(
      cream,
      0xfff6dc,
      5,
      3,
      [0, 4, 4],
      [s * 2, 11, 7],
      [0, 17, 6],
      [s * 2, id === 0 ? 30 : 19, 5],
    );
    for (const side of pair)
      e.plume(
        0xffb56d,
        cream,
        4,
        3,
        [side * 2, 3, 4],
        [side * 4, 9, 8],
        [side * 7, 12, 8],
        [side * 9, id === 0 ? 22 : 15, 7],
      );
  } else e.plume(frost, glint, 3.5, 3, [0, 5, 4], [s * 2, 11, 7], [0, 13, 6], [s * 2, 19, 5]);
  const m = e.mesh();
  m.position.set(s * (id === 2 ? 13 : 21), 16, -3);
  return m;
}

function outfit(id: number) {
  const [main, base, shade, , , silk, fold] = coats[id];
  const body = new Sculpt();
  body.oval(shade, [0, 28, 0], [18, 16, 13]);
  body.oval(id === 0 ? 0xffedda : base, [0, 34, 1], [19, 16, 14]);
  body.oval(hide, [0, 28, 1], [19.2, 6, 14.8]);
  body.oval(gold, [0, 27, 15], [4.5, 4, 2]);
  body.oval(bronze, [0, 27, 16.6], [2.6, 2.2, 1]);
  body.oval(hide, [0, 36, -14], [16, 14, 10]);
  body.oval(0x934124, [0, 39, -19], [15, 9, 6]);
  body.oval(gold, [0, 35, -25], [3, 3, 1]);
  for (const s of pair) {
    body.oval(0x934124, [s * 11, 37, 11], [3, 10, 2.5], s * 0.22);
    body.oval(main, [s * 11, 26, -21], [3, 2.5, 1.5]);
  }
  // Two overlapping folds and a scarf pin.
  body.oval(fold, [0, 42, 0], [24, 10, 18], 0.1);
  body.oval(silk, [0, 44, 2], [27, 11, 21], -0.13);
  body.oval(silk, [-2, 41, 13], [22, 8, 13], 0.19);
  body.oval(gold, [13, 42, 23], [5, 5, 2], 0, 0.48);
  body.oval(glint, [13, 42, 24], [3.2, 3.2, 2], 0, 0.48);
  return body.mesh();
}

function boot(id: number, s: number) {
  const b = new Sculpt();
  b.oval(coats[id][2], [0, -4, 0], [8, 10, 8]);
  b.oval(sole, [0, -18, 3], [10, 4.5, 13], 0, s * 0.14);
  b.oval(hide, [0, -15, 3], [10.5, 7.5, 13.5], 0, s * 0.14);
  b.oval(0x943b25, [0, -10, 0], [10, 5, 10]);
  b.oval(gold, [s * 6, -10, 8], [2, 2, 1.5], 0, 0, 8);
  const m = b.mesh();
  m.position.set(s * 10, 22, 0);
  return m;
}

function glove(id: number, s: number) {
  const g = new Sculpt();
  g.oval(id === 0 ? 0xffedda : coats[id][0], [0, -6, 0], [9, 11, 9]);
  g.oval(0x842f24, [0, -14, 0], [9.8, 5, 9.6]);
  g.oval(gold, [0, -12, 0], [10, 2.6, 10]);
  g.oval(hide, [0, -21, 1], [9.2, 9.2, 9.2]);
  g.oval(0x81352a, [-s * 4, -19, 8], [4.2, 5.5, 4.2], -0.35 * s);
  const m = g.mesh();
  m.position.set(17 * s, 39, 0);
  return m;
}

function streamers(id: number) {
  const [, , , , , silk, fold] = coats[id];
  const f = new Sculpt();
  f.oval(silk, [0, 0, 0], [9, 8, 9]);
  for (const s of pair) {
    const rows = [0, 0.15, 0.35, 0.55, 0.74, 0.79, 0.83, 0.9, 1];
    f.surface(
      6,
      rows.length - 1,
      (a, j) => {
        const t = rows[j],
          ripples = Math.sin(6 * t + s * 0.6);
        const u = Math.cos(a),
          v = Math.sin(a);
        const width = 6 + 2 * t;
        return [
          42 * t + 5 * ripples + u * width,
          s * 8 * t - 6 * ripples + u * width * 0.65 - v * 1.6,
          -t * (s === 1 ? 39 : 26) + (j === 8 ? 5 * (1 - Math.abs(u)) : 0),
          j === 5 ? gold : s === 1 ? silk : fold,
        ];
      },
      true,
    );
  }
  const m = f.mesh();
  m.position.set(20, 43, -3);
  return m;
}

function tail(id: number) {
  const [main, base, shade, frost] = coats[id];
  const t = new Sculpt();
  if (id === 0) {
    t.plume(base, main, 12, 10, [0, 0, 0], [-18, 0, -15], [-28, 0, -25], [-27, 16, -38]);
    t.plume(main, frost, 11, 9, [-14, 1, -18], [-26, 1, -28], [-33, 13, -36], [-26, 22, -43]);
  } else if (id === 1) {
    for (let i = 0; i < 6; i++)
      t.oval(i % 2 ? shade : main, [-i * 6, i * i * 0.4, -i * 6], [10, 10, 10]);
  } else if (id === 2) t.oval(frost, [0, 1, -12], [11, 11, 11]);
  else {
    for (const s of pair)
      for (let j = 0; j < 3; j++)
        t.plume(
          shade,
          base,
          6,
          4,
          [s * 6, 15, 0],
          [s * 18, 16, -9],
          [s * 20, 18, -24],
          [s * (14 + j * 11), 13 + j * 2, -40 + j * 4],
        );
  }
  const m = t.mesh();
  m.position.set(0, 22, -11);
  return m;
}

export function createSpirit(id: number) {
  const root = new T.Group();
  const torso = outfit(id),
    head = hood(id),
    gaze = eyes();
  const ears = pair.map((s) => ear(id, s)),
    legs = pair.map((s) => boot(id, s)),
    arms = pair.map((s) => glove(id, s));
  const scarf = streamers(id),
    train = tail(id);
  // The broad shapes define the shadow at tile scale.
  for (const part of [head, torso, ...ears]) part.castShadow = true;
  root.add(torso);
  torso.add(head, ...arms, ...legs, scarf, train);
  head.add(...ears, gaze);
  // Fit the sculpt to one tile. Keep the outside transform free for arena effects.
  const size = 0.0089;
  const earAngle = [0.58, 0.76, 0.31, 0.84][id];
  let stride = 0,
    run = 0,
    tilt = 0,
    speed = 0;
  function update({ time, dt, moving, action, elapsed }: SpiritPose) {
    const t = time + id * 0.83;
    const out = action === "ko" ? Math.min(1, elapsed / 0.65) : 0;
    const win = action === "win" ? 1 : 0;
    const drop = action === "plant" ? Math.sin(Math.PI * Math.min(1, elapsed / 0.28)) : 0;
    const dash = action === "dash" ? 1 : 0;
    dt = Math.min(0.05, dt);
    run += ((moving && !win && !out ? 1 : 0) - run) * (1 - Math.exp(-17 * dt));
    stride += dt * run * (16 + dash * 9);
    const step = Math.sin(stride) * run;
    const lift = Math.abs(step);
    const cheer = win * Math.max(0, Math.sin(9 * elapsed));
    const bounce = 4 * lift + cheer * 23 + Math.sin(Math.PI * out) * 35;
    const breath = Math.sin(t * 3.7);
    const squash = 1 + 0.017 * breath - 0.15 * drop + 0.07 * cheer - 0.12 * dash;
    const scale = size * (1 - T.MathUtils.smoothstep(out, 0.32, 1));
    torso.visible = scale > 0;
    torso.scale.set(scale / Math.sqrt(squash), scale * squash, scale / Math.sqrt(squash));
    torso.position.y = size * bounce;
    torso.rotation.set(0, out * 10, -0.08 * step + win * 0.16 * Math.sin(t * 8) + out * 2);
    const pitch = 0.62 + 0.21 * Math.cos(root.rotation.y);
    head.position.set(0, 74 + breath * 0.7 - 0.9 * lift, -4 + run * 2 + dash * 4);
    head.rotation.set(
      -pitch + 0.13 * run + 0.23 * drop + 0.25 * dash - 0.18 * cheer,
      0.09 * step,
      0.045 * breath + 0.08 * step,
    );
    const blink = (t + 1.8) % 3.6;
    gaze.scale.y =
      out > 0.1 ? 0.09 : (1 - 0.94 * Math.max(0, 1 - 13 * Math.abs(blink - 0.09))) * (1 - 0.32 * dash);
    // A damped spring keeps soft ears moving after the feet stop.
    speed += dt * (145 * (0.23 * run + 0.35 * dash - 0.26 * drop - 0.19 * lift - tilt) - 13 * speed);
    tilt += speed * dt;
    for (let i = 0; i < 2; i++) {
      const s = pair[i];
      ears[i].rotation.set(
        -0.05 - tilt + 0.09 * Math.sin(t * 3 + i),
        s * 0.22,
        -s * (earAngle + 0.07 * breath + 0.05 * step + out * 0.6),
      );
      legs[i].rotation.x = -s * step * 0.93 + s * 0.7 * cheer;
      arms[i].rotation.set(
        s * step * 0.96 + dash * 0.9 - drop * 1.1,
        0,
        s * (0.54 + 0.11 * breath + 1.9 * win + 0.5 * out),
      );
    }
    train.rotation.set(0.12 + 0.18 * breath + 0.3 * run, 0.18 * Math.cos(t * 4) + step * 0.36, 0);
    scarf.rotation.set(
      -0.18 + 0.18 * breath + 0.18 * step + tilt,
      -0.22 + run * 0.62 + 0.1 * Math.sin(t * 5),
      -0.25 + 0.17 * Math.sin(t * 5.5) + 0.32 * run,
    );
  }
  update({ time: 0, dt: 0, moving: false, action: "idle", elapsed: 0 });
  return { root, update };
}
