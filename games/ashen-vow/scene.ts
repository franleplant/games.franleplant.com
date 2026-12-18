import hero from "./hero.webp";
import horde from "./horde.webp";
import attack from "./attack.webp";
import road from "./road.webp";
import maple from "./maples.webp";
import pass from "./pass.webp";
import dusk from "./dusk.webp";
import snow from "./snow.webp";
import { fps, fx, type State, type Effect, type Enemy } from "./sim.ts";

const { cos, sin, PI, min, max, abs, random } = Math;
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const tau = PI * 2;
function load(url: string) {
  const img = new Image();
  img.src = url;
  return img;
}
function surface(w: number, h: number) {
  const node = document.createElement("canvas");
  node.width = w;
  node.height = h;
  return node.getContext("2d")!;
}
// Sprite rectangles use half-resolution atlas coordinates. Some capes, flames
// and sword tips extend past a cell, so clip along the gutter once at load.
function sprite(
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  outline?: number[],
) {
  const c = surface(w * 2, h * 2);
  if (outline) {
    c.beginPath();
    for (let i = 0; i < outline.length; i += 2)
      c.lineTo(2 * (outline[i] - x), 2 * (outline[i + 1] - y));
    c.closePath();
    c.clip();
  }
  c.drawImage(img, -2 * x, -2 * y);
  return c.canvas;
}
function white(sprite: HTMLCanvasElement) {
  const c = surface(sprite.width, sprite.height);
  c.drawImage(sprite, 0, 0);
  c.globalCompositeOperation = "source-in";
  c.fillStyle = "#fffada";
  c.fillRect(0, 0, sprite.width, sprite.height);
  return c.canvas;
}
async function art() {
  const [fox, a, b, land, props, ...skies] = [
    hero,
    horde,
    attack,
    road,
    maple,
    pass,
    dusk,
    snow,
  ].map(load);
  await Promise.all(
    [fox, a, b, land, props, ...skies].map((img) => img.decode()),
  );
  const poses = [
    sprite(fox, 7, 25, 229, 188),
    sprite(fox, 255, 20, 206, 213),
    sprite(fox, 513, 27, 210, 206),
    sprite(fox, 9, 266, 184, 227),
    sprite(fox, 231, 263, 196, 229),
    sprite(fox, 457, 321, 311, 169),
  ];
  const foes = [
    [sprite(a, 23, 51, 202, 152), sprite(b, 42, 0, 170, 225)],
    [sprite(a, 238, 20, 262, 180), sprite(b, 237, 41, 266, 166)],
    [
      sprite(a, 500, 12, 264, 190),
      sprite(
        b,
        527,
        28,
        222,
        203,
        [527, 28, 749, 28, 749, 231, 668, 231, 608, 210, 527, 213],
      ),
    ],
    [
      sprite(
        a,
        0,
        209,
        218,
        289,
        [0, 209, 218, 209, 213, 306, 205, 318, 217, 371, 218, 498, 0, 498],
      ),
      sprite(
        b,
        0,
        284,
        272,
        216,
        [0, 284, 214, 284, 218, 392, 272, 440, 272, 500, 0, 500],
      ),
    ],
    [
      sprite(
        a,
        211,
        242,
        248,
        244,
        [
          211, 242, 459, 242, 458, 435, 406, 469, 414, 486, 219, 486, 217, 371,
          207, 318, 214, 306,
        ],
      ),
      sprite(
        b,
        219,
        273,
        287,
        219,
        [219, 273, 506, 273, 506, 492, 284, 492, 219, 383],
      ),
    ],
    [
      sprite(
        a,
        412,
        207,
        356,
        294,
        [
          477, 207, 768, 207, 768, 501, 412, 501, 412, 467, 456, 433, 460, 385,
          488, 355,
        ],
      ),
      sprite(
        b,
        508,
        214,
        255,
        284,
        [508, 214, 548, 214, 651, 221, 693, 242, 763, 242, 763, 498, 508, 498],
      ),
    ],
  ];
  return {
    poses,
    foes,
    flashes: foes.map((pair) => pair.map(white)),
    land,
    skies,
    tree: sprite(
      props,
      0,
      0,
      640,
      504,
      [0, 0, 640, 0, 640, 196, 322, 202, 327, 504, 0, 504],
    ),
    gate: sprite(props, 322, 203, 291, 291),
    lamp: sprite(props, 619, 174, 148, 319),
  };
}

type Mark = Effect & { start: number; y: number; scroll: number };
type Shard = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
};
const scaleByKind = [0, 0.68, 0.56, 0.54, 1.2, 0.87, 1.54];
const flashColors = [
  "",
  "",
  "",
  "#ff501e",
  "#24c6ee",
  "#a454ff",
  "#7dff96",
  "#ec4627",
  "#34e2ff",
  "#ffac18",
  "#fff3b2",
];
export async function scene(canvas: HTMLCanvasElement) {
  const c = canvas.getContext("2d", { alpha: false })!;
  const { poses, foes, flashes, land, skies, tree, gate, lamp } = await art();
  let w = 1,
    h = 1,
    floor = 1,
    unit = 1,
    body = 1,
    ox = 1,
    portrait = true;
  let marks: Mark[] = [],
    shards: Shard[] = [];
  let lastCut = -100,
    transition = -100,
    shake = 0;
  let previousFrame: State | undefined;
  function resize() {
    const dpr = min(
      2.75,
      devicePixelRatio,
      2160 / max(canvas.clientWidth, canvas.clientHeight),
    );
    w = canvas.width = Math.round(canvas.clientWidth * dpr);
    h = canvas.height = Math.round(canvas.clientHeight * dpr);
    portrait = h > w;
    floor = h * (portrait ? 0.66 : 0.704);
    ox = w * (portrait ? 0.212 : 0.218);
    unit = (w * 0.782) / 685;
    body = min(h * 0.204, w * (portrait ? 0.222 : 0.137));
  }
  resize();
  function reset() {
    lastCut = transition = -100;
    shake = 0;
    marks = [];
    shards = [];
    previousFrame = undefined;
  }
  function draw(
    img: CanvasImageSource & { width: number; height: number },
    x: number,
    y: number,
    size: number,
    dir = 1,
    anchor = 0.5,
  ) {
    const width = (size * img.width) / img.height;
    if (dir === 1) c.drawImage(img, x - anchor * width, y - size, width, size);
    else {
      c.save();
      c.translate(x, y);
      c.scale(-1, 1);
      c.drawImage(img, -anchor * width, -size, width, size);
      c.restore();
    }
  }
  function shadow(x: number, size: number) {
    c.fillStyle = "#26172ba3";
    c.beginPath();
    c.ellipse(x, floor + size * 0.005, size * 0.39, size * 0.052, 0, 0, tau);
    c.fill();
  }
  function scenery(index: number, scroll: number, t: number, menu: boolean) {
    const bg = skies[index];
    const skyH = max(floor * 1.08, w * 0.5628);
    const skyW = (skyH * bg.width) / bg.height;
    const stretch = skyW - w;
    const drift = menu ? 0 : 0.19 * sin(scroll * 0.00048);
    const pan = portrait ? 0.37 + drift : 0.47 + drift;
    c.drawImage(bg, -stretch * pan, (floor - skyH) * 0.11, skyW, skyH);
    // The procession of shrine gates, trees and lamps moves independently of
    // the distant panorama and the stone course under the runner's feet.
    const span = max(w * 1.16, h * 0.85);
    const treeH = min(w * 0.49, h * 0.58);
    if (menu) {
      draw(tree, w * 0.036, floor, treeH * 1.06, 1, 0.22);
      draw(tree, w * 0.967, floor, treeH * 0.74, -1, 0.22);
      draw(lamp, w * 0.087, floor, treeH * 0.26);
      draw(lamp, w * 0.92, floor, treeH * 0.24);
    } else {
      const move = (scroll * unit * 0.41) % span;
      for (let j = -1; j < 3; j++) {
        const x = j * span - move;
        if (index !== 2) {
          c.globalAlpha = index === 1 ? 0.48 : 0.83;
          draw(tree, x, floor, treeH, index === 1 ? -1 : 1, 0.22);
        }
        c.globalAlpha = 0.69;
        draw(gate, x + span * 0.66, floor, treeH * 0.75);
        c.globalAlpha = 1;
      }
      const step = span * 0.435;
      for (let x = -(scroll * unit * 0.78) % step; x < w + step; x += step) {
        draw(lamp, x + 0.08 * w, floor, treeH * 0.31);
      }
    }
    const tile = max(w * 0.88, h * 0.89);
    const start = -(scroll * unit) % tile;
    const y = floor - (tile * 498) / 1672;
    c.fillStyle = "#031122";
    c.fillRect(0, floor, w, h - floor);
    for (let x = start; x < w; x += tile)
      c.drawImage(
        land,
        Math.floor(x),
        y,
        Math.ceil(tile) + 1,
        (tile * 941) / 1672,
      );
    const g = c.createLinearGradient(0, floor + tile * 0.01, 0, h);
    g.addColorStop(0, "#06112200");
    g.addColorStop(0.48, "#071220c5");
    g.addColorStop(1, "#05101df0");
    c.fillStyle = g;
    c.fillRect(0, floor, w, h - floor);
    // Floating leaves in front and distant specks behind the combat plane.
    for (let j = 0; j < 48; j++) {
      const r = (j * 89.7) % 1;
      const k = reduced ? 0 : t;
      const x =
        ((((j * 0.618 -
          k * (0.032 + r * 0.049) -
          scroll * 0.00017 +
          sin(j + k) * 0.022) %
          1) +
          1) %
          1) *
        w;
      const y = ((j * 0.373 + k * (0.046 + r * 0.064)) % 1) * floor;
      c.save();
      c.translate(x, y);
      c.rotate(j + k * 2.6);
      const s = body * (0.012 + 0.026 * r);
      c.fillStyle =
        index === 2
          ? "#fff"
          : index === 1
            ? "#ffdb75"
            : j % 2
              ? "#fc4c20"
              : "#af2614";
      c.globalAlpha = 0.45 + 0.48 * r;
      c.beginPath();
      c.ellipse(0, 0, s, s * (0.1 + 0.33 * abs(sin(k * 3 + j))), 0, 0, tau);
      c.fill();
      c.restore();
    }
  }
  function title(t: number) {
    scenery(0, 0, t, true);
    const size = min(w * 0.293, h * 0.316);
    const x = w * 0.268;
    shadow(x, size);
    draw(poses[3], x, floor, size, 1, 0.65);
    const demon = min(w * 0.335, h * 0.383);
    shadow(w * 0.765, demon);
    draw(foes[5][0], w * 0.765, floor, demon, 1, 0.58);
    const batY =
      floor -
      demon * (portrait && w / h < 0.75 ? 0.94 : 0.58) +
      sin(t * 3) * demon * 0.044;
    draw(
      foes[2][reduced ? 0 : Math.floor(t * 5) % 2],
      w * (portrait && w / h < 0.75 ? 0.614 : 0.539),
      batY,
      size * 0.47,
    );
  }
  function enemyHeight(kind: number, stage: number) {
    if (kind === 6) return 1.5 + (stage % 3 === 1 ? 0.09 : 0);
    return scaleByKind[kind];
  }
  function altitude(k: number, id: number, t: number, stage: number) {
    const fly = k === 3 || k === 5 || (k === 6 && stage % 3 === 2);
    return fly
      ? (k === 3 ? 1.03 : k === 5 ? 0.76 : 0.25) +
          (reduced ? 0 : sin(t * 4 + id) * 0.085)
      : 0;
  }
  function actor(e: Enemy, s: State, t: number, fraction: number) {
    const k = e.kind;
    const sprite = k === 6 ? 3 + ((s.stage - 1) % 3) : k - 1;
    const airborne = altitude(k, e.id, t, s.stage);
    const phase = t * (k === 2 ? 15 : 11) + e.id * 1.8;
    const active = e.tell > 0;
    const step =
      !reduced && !active && !e.stun && !airborne ? max(0, sin(phase)) : 0;
    const frame = Number(
      sprite === 2
        ? sin(phase) > 0
        : sprite === 3
          ? e.stun > 0
          : active || (!reduced && sprite === 1 && step > 0.45),
    );
    const height = body * enemyHeight(k, s.stage);
    const size =
      height * (frame ? [1.24, 0.95, 1, 0.8, 0.76, 1.27][sprite] : 1);
    const prev = previousFrame?.enemies.find((p) => p.id === e.id);
    const left = prev ? prev.x + (e.x - prev.x) * fraction : e.x;
    const x =
      ox +
      left * unit +
      (e.flash ? e.flash * 0.018 * body : 0) -
      (active && e.tell < 5 ? 0.12 * body : 0);
    const y = floor - body * (airborne + step * 0.062);
    if (x > w + size) return;
    if (!airborne) shadow(x, height);
    const anchor = frame
      ? [0.42, 0.56, 0.5, 0.59, 0.61, 0.5][sprite]
      : [0.45, 0.5, 0.53, 0.5, 0.55, 0.58][sprite];
    draw(foes[sprite][frame], x, y, size, 1, anchor);
    if (e.flash) {
      c.globalAlpha = e.flash * 0.17;
      draw(flashes[sprite][frame], x, y, size, 1, anchor);
      c.globalAlpha = 1;
    }
    if (e.soaked) {
      for (let j = 0; j < 5; j++) {
        const r = (t * 1.9 + j * 0.37) % 1;
        c.fillStyle = "#59eaff";
        c.beginPath();
        c.arc(
          x + sin(j * 52 + e.id) * size * 0.34,
          y - r * height,
          body * 0.026 * (1 - r * 0.68),
          0,
          tau,
        );
        c.fill();
      }
    }
    const top = y - size - height * 0.06;
    if (e.hp < e.maxHp && k !== 6) {
      const len = body * 0.45,
        thick = body * 0.036;
      c.fillStyle = "#201b24";
      c.fillRect(x - len / 2, top, len, thick);
      c.fillStyle = e.soaked ? "#10c4fb" : "#f04b2c";
      c.fillRect(x - len / 2, top, (len * e.hp) / e.maxHp, thick * 0.7);
    }
    if (active) {
      const r = body * 0.115;
      c.fillStyle = "#dc3417";
      c.beginPath();
      c.moveTo(x, top - r * 2.45);
      c.lineTo(x + r, top - r * 1.35);
      c.lineTo(x, top - r * 0.22);
      c.lineTo(x - r, top - r * 1.35);
      c.fill();
      c.textAlign = "center";
      c.fillStyle = "white";
      c.font = "900 " + r * 1.46 + "px sans-serif";
      c.fillText("!", x, top - r * 0.8);
    }
  }
  function runner(s: State, t: number) {
    const stride = s.distance * 0.021;
    const hit = t - lastCut;
    const fighting = hit < 0.19;
    const ready = !fighting && s.swing <= 4 && s.enemies.some((e) => e.x < 227);
    let frame = [2, 0, 0, 1][Math.floor((stride * 2) / PI) % 4];
    if (ready) frame = 4;
    if (s.dash || fighting) frame = 5;
    const size = body * [0.84, 0.92, 0.92, 1, 1, 0.76][frame];
    const anchor = [0.61, 0.65, 0.61, 0.68, 0.56, 0.45][frame];
    const offset = s.dash
      ? sin(s.dash * 0.314) * 0.52
      : fighting
        ? 0.13 * (1 - hit / 0.19)
        : 0;
    const x = ox + body * offset;
    const y = floor - (frame === 0 ? 0.072 * body : 0);
    shadow(x, body);
    if (s.shield) {
      const r = body * 0.63;
      c.strokeStyle = "#e1fff3";
      c.lineWidth = body * 0.025;
      c.fillStyle = "#20edab38";
      c.beginPath();
      c.arc(x, y - body * 0.48, r, 0, tau);
      c.fill();
      c.stroke();
      c.strokeStyle = "#03aa83";
      c.lineWidth = body * 0.014;
      c.beginPath();
      c.arc(x, y - body * 0.48, r * 1.04, t, t + (tau * s.shield) / 60);
      c.stroke();
    }
    if (s.dash) {
      for (let i = 3; i >= 1; i--) {
        c.globalAlpha = 0.52 - i * 0.12;
        draw(poses[frame], x - i * body * 0.26, y, size, 1, anchor);
      }
      c.globalAlpha = 1;
    }
    if (s.ranks[8]) {
      const ex = x - body * 0.48,
        ey = y - body * (1.03 + 0.06 * cos(t * 4));
      c.fillStyle = "#ff7939";
      c.beginPath();
      c.arc(ex, ey, body * 0.085, 0, tau);
      c.fill();
      c.fillStyle = "#ffe9a2";
      c.beginPath();
      c.arc(ex, ey, body * 0.05, 0, tau);
      c.fill();
    }
    draw(poses[frame], x, y, size, 1, anchor);
    if (!reduced) {
      for (let j = 0; j < 5; j++) {
        const f = (t * 2.25 + j * 0.19) % 1;
        c.fillStyle = "#f8bf6f";
        c.globalAlpha = (1 - f) * 0.6;
        c.beginPath();
        c.arc(
          x - body * (0.18 + f * 0.96),
          floor - body * (0.02 + f * 0.129),
          body * (0.02 + f * 0.05),
          0,
          tau,
        );
        c.fill();
      }
      c.globalAlpha = 1;
    }
  }
  function update(s: State, previous: State) {
    previousFrame = previous;
    const start = s.tick / fps;
    for (const e of s.effects) {
      if (e.kind === fx.cut || e.kind === fx.finish) lastCut = start;
      if (e.kind === fx.gate) transition = start;
      if (e.kind === fx.hit && e.damage) shake = 6;
      if ([fx.dash, fx.bolt].some((k) => e.kind === k)) shake = 4;
      const k = abs(e.target);
      const y = k
        ? altitude(k, e.id, start, s.stage) + enemyHeight(k, s.stage) * 0.56
        : 0.68;
      marks.push({ ...e, start, y, scroll: s.distance });
      const x = e.kind === fx.hit ? 0 : e.x;
      if (e.kind === fx.gate || e.kind === fx.parry) continue;
      for (let i = 0; i < (e.target < 0 ? 19 : 8) && shards.length < 210; i++) {
        const a = random() * tau,
          v = 1 + random() * 2.4;
        shards.push({
          x,
          y,
          vx: cos(a) * v,
          vy: sin(a) * v + 0.7,
          life: 0.15 + random() * 0.28,
          color:
            i % 4 === 0
              ? "#fff6cb"
              : i % 4 === 1 && e.target < 0
                ? "#18202a"
                : flashColors[e.kind] || "#ffad29",
        });
      }
    }
  }

  function line(path: Path2D, color: string, width: number) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke(path);
  }
  function lightning(x: number, y: number, seed: number) {
    const path = new Path2D();
    path.moveTo(x, y);
    for (let j = 1; j <= 25; j++) {
      const u = x + body * (j * 0.022 + sin(j * j * 2 + seed) * 0.125);
      const v = y - j * body * 0.135;
      path.lineTo(u, v);
      if (j % 6 === 0) {
        path.lineTo(u + body * 0.23, v - body * 0.1);
        path.lineTo(u + body * 0.35, v - body * 0.36);
        path.moveTo(u, v);
      }
    }
    line(path, "#6621ad55", body * 0.14);
    line(path, "#9e49ff", body * 0.065);
    line(path, "#fffaff", body * 0.024);
  }
  function slash(t: number, s: State) {
    const f = (t - lastCut) / 0.27;
    if (f >= 1) return;
    c.save();
    c.translate(ox + body * 0.08, floor - body * 0.42);
    const length = max(160 * unit, body * 0.91) * (s.combo === 3 ? 1.45 : 1);
    c.scale(length, body * (s.combo === 2 ? -1 : 1));
    c.rotate(-0.54 + f * 1.1);
    c.globalAlpha = 1 - f * f;
    for (let j = 0; j < 3; j++) {
      c.fillStyle = ["#fc451d", "#ffb020", "#fffbe0"][j];
      c.beginPath();
      c.moveTo(-0.2, -0.72);
      c.bezierCurveTo(1, -1, 1.65, 0.25, 0.4, 0.58);
      c.bezierCurveTo(
        1.24 + j * 0.15,
        0.1,
        0.79 + j * 0.09,
        -0.79 - j * 0.09,
        -0.2,
        -0.72,
      );
      c.fill();
      c.scale(0.93, 0.98);
    }
    c.restore();
  }
  function cast(kind: number, t: number) {
    const f = t / 0.49;
    if (f >= 1) return;
    c.save();
    c.globalAlpha = min(1, (1 - f) * 2);
    if (kind === fx.dash) {
      for (let j = 0; j < 9; j++) {
        const y = floor - body * (0.28 + j * 0.062);
        const x = ox + (w - ox) * f + cos(j * 41) * body * 0.54;
        c.fillStyle = ["#fa301b", "#ff7920", "#ffdd55", "#fff9ce"][j % 4];
        c.beginPath();
        c.moveTo(x - w * 0.78, y + body * 0.2);
        c.lineTo(x, y - body * 0.16);
        c.lineTo(x + body * 0.78, y - body * 0.26);
        c.lineTo(x, y);
        c.fill();
      }
    } else if (kind === fx.tide) {
      for (let j = 0; j < 5; j++) {
        const x = ox + w * (f * 1.4 - j * 0.117);
        const r = body * (1.13 - j * 0.11);
        c.save();
        c.translate(x, floor);
        c.scale(r, r);
        for (let k = 0; k < 3; k++) {
          c.fillStyle = ["#0775ca", "#14cfe9", "#fff8eb"][k];
          c.beginPath();
          c.moveTo(-1.1, 0);
          c.bezierCurveTo(-0.49, -0.06, -0.31, -1.33, 0.41, -0.95);
          c.bezierCurveTo(0.75, -0.81, 0.54, -0.58, 0.4, -0.52);
          c.bezierCurveTo(0.44, -0.94, -0.19, -0.63, 0.23, 0);
          c.fill();
          c.scale(0.94, 0.91);
        }
        c.restore();
      }
    } else if (kind === fx.bloom) {
      c.translate(ox, floor - body * 0.3);
      for (let j = 0; j < 8; j++) {
        c.rotate(tau / 8);
        c.fillStyle = "#70ffb9";
        c.beginPath();
        c.ellipse(
          0,
          -body * (0.2 + f * 0.9),
          body * 0.033,
          body * 0.14,
          0.3,
          0,
          tau,
        );
        c.fill();
      }
    }
    c.restore();
  }
  function feedback(e: Mark, age: number, s: State) {
    const k = e.kind;
    if (k === fx.gate) return;
    const hit = k === fx.hit;
    const x = hit
      ? ox
      : ox + unit * (e.x - min(110, (s.distance - e.scroll) * 0.4));
    const y = floor - body * (hit ? 0.52 : e.y);
    if (k === fx.bolt && age < 0.31) {
      c.globalAlpha = 1 - age / 0.31;
      lightning(x, y, e.x + Math.floor(age * 11));
      c.globalAlpha = 1;
    }
    if ((k === fx.ember || hit) && age < 0.16) {
      const path = new Path2D();
      path.moveTo(ox - body * 0.17, floor - body * 0.74);
      path.lineTo(ox + e.x * unit, floor - body * e.y);
      line(path, hit ? "#da2621" : "#ff7d00", body * 0.06);
      line(path, "#fff1b9", body * 0.021);
    }
    if (k === fx.tide && !e.damage) return;
    if (!e.damage && k !== fx.parry && k !== fx.bloom && !hit) return;
    const crit = e.damage < 0;
    const label =
      k === fx.parry
        ? "PARRY"
        : hit && !e.damage
          ? "BLOCK"
          : k === fx.bloom && !e.damage
            ? "GUARD"
            : (hit ? "−" : k === fx.bloom ? "+" : "") +
              abs(e.damage) +
              (crit ? "!" : "");
    const size = max(
      body * (crit ? 0.295 : 0.205),
      w * (portrait ? 0.041 : 0.016),
    );
    const ty =
      y -
      body *
        (0.32 +
          age * 0.73 +
          sin(PI * min(age * 4, 1)) * 0.11 +
          (k === fx.parry ? 0.48 : 0));
    c.font = "italic 900 " + size + "px Barlow,sans-serif";
    c.textAlign = "center";
    c.globalAlpha = min(1, (0.81 - age) * 3);
    c.lineWidth = size * 0.18;
    c.lineJoin = "round";
    c.strokeStyle = "#191626";
    c.strokeText(label, x, ty);
    c.fillStyle = crit
      ? "#ffc328"
      : k === fx.parry
        ? "#40ebff"
        : hit
          ? "#ff7157"
          : k === fx.bloom
            ? "#70ffa9"
            : "#fffbe9";
    c.fillText(label, x, ty);
    c.globalAlpha = 1;
  }
  function paint(s: State, fraction: number, dt: number) {
    const t = (s.tick + fraction) / fps;
    const prev = previousFrame?.distance ?? s.distance;
    const scroll = prev + (s.distance - prev) * fraction;
    const index = (s.stage - 1) % 3;
    scenery(index, scroll, t, false);
    c.save();
    shake = reduced ? 0 : shake * Math.exp(-12 * dt);
    c.translate(shake * sin(83 * t), shake * cos(71 * t));
    const enemies = s.enemies.slice().sort((a, b) => b.x - a.x);
    for (const e of enemies) actor(e, s, t, fraction);
    runner(s, t);
    slash(t, s);
    marks = marks.filter((m) => t - m.start < 0.81);
    let previous = 0;
    for (const m of marks) {
      if (
        m.kind !== previous &&
        [fx.dash, fx.tide, fx.bloom].some((k) => m.kind === k)
      )
        cast(m.kind, t - m.start);
      previous = m.kind;
    }
    shards = shards.filter((p) => p.life > 0);
    for (const p of shards) {
      p.x += (p.vx * dt * body) / unit;
      p.y += p.vy * dt;
      p.vy -= dt * 8;
      p.life -= dt;
      c.globalAlpha = max(0, min(p.life * 6, 1));
      c.fillStyle = p.color;
      c.save();
      c.translate(ox + p.x * unit, floor - p.y * body);
      c.rotate(p.vx * 1.7 + p.life * 10);
      c.fillRect(-body * 0.035, 0, body * 0.07, body * 0.022);
      c.restore();
    }
    c.globalAlpha = 1;
    for (const m of marks) feedback(m, t - m.start, s);
    c.restore();
    if (t - transition < 0.75) {
      c.fillStyle = "#ffedd1";
      c.globalAlpha = (1 - (t - transition) / 0.75) * 0.8;
      c.fillRect(0, 0, w, h);
      c.globalAlpha = 1;
    }
  }
  return { resize, reset, title, paint, update };
}
