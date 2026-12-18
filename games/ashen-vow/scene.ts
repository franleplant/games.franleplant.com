import poses from "./stances.webp";
import spells from "./magic.webp";
import legion from "./legion.webp";
import sanctum from "./sanctum.webp";
import halls from "./halls.webp";
import { fps, type State, type Enemy, type Effect } from "./sim.ts";

const tau = Math.PI * 2;
const { sin, cos, abs, min, max, random } = Math;
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const sprites = [
  [42, 28, 486, 422, 182],
  [595, 31, 380, 425, 122],
  [1075, 55, 423, 364, 103],
  [42, 492, 440, 462, 143],
  [541, 509, 445, 447, 169],
  [1036, 487, 452, 467, 244],
];

// Source rectangles and display height for the alternate attack poses.
const attacks = [
  [0, 0, 475, 465, 201],
  [510, 70, 488, 364, 118],
  [1004, 85, 528, 277, 77],
  [0, 534, 508, 464, 144],
  [556, 433, 413, 562, 194],
  [1018, 466, 493, 530, 253],
];
function picture(source: string) {
  const img = new Image();
  img.src = source;
  return img;
}
function buffer(w: number, h: number) {
  const layer = document.createElement("canvas");
  layer.width = w;
  layer.height = h;
  return layer.getContext("2d")!;
}
function tint(img: HTMLImageElement, color: string) {
  const layer = buffer(img.width, img.height);
  layer.drawImage(img, 0, 0);
  layer.globalCompositeOperation = "source-atop";
  layer.fillStyle = color;
  layer.fillRect(0, 0, img.width, img.height);
  return layer.canvas;
}
function lightMap(color: string) {
  const layer = buffer(128, 128);
  const g = layer.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, color);
  g.addColorStop(0.35, color + "70");
  g.addColorStop(1, color + "00");
  layer.fillStyle = g;
  layer.fillRect(0, 0, 128, 128);
  return layer.canvas;
}

type Point = { x: number; y: number };
function point(e: { radius: number; angle: number }): Point {
  return { x: e.radius * cos(e.angle), y: e.radius * sin(e.angle) * 0.855 };
}
type Burst = Effect & Point & { born: number };
type Spark = Point & {
  vx: number;
  vy: number;
  life: number;
  age: number;
  color: string;
  width: number;
};

export function scene(canvas: HTMLCanvasElement) {
  const c = canvas.getContext("2d", { alpha: false })!;
  const atlas = picture(legion),
    strike = picture(poses),
    effects = picture(spells),
    narrow = picture(sanctum),
    wide = picture(halls);
  let ice: HTMLCanvasElement, flash: HTMLCanvasElement;
  const ready = Promise.all([
    atlas.decode(),
    strike.decode(),
    effects.decode(),
    narrow.decode(),
    wide.decode(),
  ]).then(() => {
    ice = tint(atlas, "#42caff9a");
    flash = tint(atlas, "#fff2cfa3");
  });
  const glow = {
    fire: lightMap("#ff5a0a"),
    gold: lightMap("#ffab2b"),
    frost: lightMap("#2acaff"),
    storm: lightMap("#a156ff"),
    red: lightMap("#ff121f"),
    shadow: lightMap("#020105"),
  };
  const background = buffer(1, 1);
  const flares: Point[] = [];
  let unit = 1,
    cx = 0,
    cy = 0;
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const ratio = min(2.5, devicePixelRatio, 1900 / max(w, h));
    background.canvas.width = canvas.width = Math.round(w * ratio);
    background.canvas.height = canvas.height = Math.round(h * ratio);
    const portrait = w / h < 0.83;
    unit = min(canvas.width / 1024, canvas.height / (portrait ? 1260 : 1200));
    cx = canvas.width * 0.5;
    cy = canvas.height * (portrait ? 0.505 : h <= 540 ? 0.52 : 0.477);
    const image = portrait ? narrow : wide;
    const zoom = unit * (portrait ? 1.065 : 1.49);
    const x = cx - (zoom * image.width) / 2,
      y = cy - zoom * (portrait ? 696 : 456);
    background.fillStyle = "#06060b";
    background.fillRect(0, 0, canvas.width, canvas.height);
    background.drawImage(image, x, y, image.width * zoom, image.height * zoom);
    // Fade any overscan margins on tall phones and ultrawide monitors.
    const fade = (a: number, b: number, d: number, e: number) => {
      const g = background.createLinearGradient(a, b, d, e);
      g.addColorStop(0, "#06060b");
      g.addColorStop(1, "#06060b00");
      background.fillStyle = g;
      background.fillRect(0, 0, canvas.width, canvas.height);
    };
    if (y > 0) fade(0, y, 0, y + zoom * 170);
    const bottom = y + image.height * zoom;
    if (bottom < canvas.height) fade(0, bottom, 0, bottom - zoom * 240);
    if (x > 0) {
      fade(x, 0, x + zoom * 160, 0);
      fade(canvas.width - x, 0, canvas.width - x - zoom * 160, 0);
    }
    flares.length = 0;
    const fires = portrait
      ? [
          [106, 357],
          [104, 1029],
        ]
      : [
          [560, 242],
          [560, 674],
          [85, 462],
          [268, 674],
          [296, 300],
        ];
    for (const [u, v] of fires) {
      for (const side of [-1, 1])
        flares.push({
          x: ((u - image.width / 2) * side * zoom) / unit,
          y: (y + v * zoom - cy) / unit,
        });
    }
  }

  function light(
    key: keyof typeof glow,
    x: number,
    y: number,
    r: number,
    intensity = 1,
    h = r,
  ) {
    c.globalAlpha = intensity;
    c.drawImage(glow[key], x - r, y - h, r * 2, h * 2);
    c.globalAlpha = 1;
  }
  function ring(
    x: number,
    y: number,
    r: number,
    color: string,
    width: number,
    aspect = 0.855,
  ) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.ellipse(x, y, r, r * aspect, 0, 0, tau);
    c.stroke();
  }
  function line(
    x: number,
    y: number,
    tx: number,
    ty: number,
    color: string,
    width: number,
  ) {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(tx, ty);
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  }

  let bursts: Burst[] = [];
  let sparks: Spark[] = [];
  let shake = 0,
    swing = -1;
  function clear() {
    bursts = [];
    sparks = [];
    shake = 0;
    swing = -1;
  }
  function spray(x: number, y: number, n: number, color: string, speed = 275) {
    for (let i = 0; i < n && sparks.length < (reduced ? 70 : 480); i++) {
      const a = random() * tau,
        v = speed * (0.25 + random());
      sparks.push({
        x,
        y,
        vx: v * cos(a),
        vy: v * sin(a) - 100,
        life: 0.19 + random() * 0.42,
        age: 0,
        color,
        width: 1 + random() * 4,
      });
    }
  }
  function update(state: State) {
    for (const e of state.effects) {
      const { x, y } = point(e);
      const k = e.kind;
      bursts.push({ ...e, x, y, born: state.tick });
      if (k === 1) swing = state.tick;
      if (k === 4 || k === 6)
        spray(0, 0, 85, k === 4 ? "#83ecff" : "#ff5a5a", k === 4 ? 850 : 360);
      if (k === 7 || k === 5) {
        shake = max(shake, k === 7 ? 11 : 6);
        spray(x, y, k === 7 ? 62 : 18, k === 7 ? "#ffa134" : "#cc9bff", 570);
      }
      if (e.target < 0) {
        spray(x, y, 13, "#ff5a1c");
        if (e.target === -5) shake = 14;
      }
      if (k === 1 || k === 2) {
        spray(x, y, e.value < 0 ? 18 : 7, "#ffcd5d");
        if (e.value < 0) shake = max(3, shake);
      }
      if (k === 9 && e.value > 0) shake = max(shake, e.value > 30 ? 16 : 4);
    }
  }

  // Stagger footfalls and attack lunges in world space. Render back to front.
  function actor(
    e: Enemy | undefined,
    x: number,
    y: number,
    s: State,
    t: number,
  ) {
    const k = e?.kind ?? 0,
      id = e?.id ?? 0;
    const age = (t - swing) / fps;
    const ready = e
      ? !e.ice && !e.flash && e.windup <= (k === 5 ? 22 : 10)
      : swing >= 0 &&
        age > (8 - s.ranks[1]) / fps &&
        age < (12 - s.ranks[1]) / fps;
    const [sx, sy, sw, sh, h] = ready ? attacks[k] : sprites[k];
    const w = (h * sw) / sh;
    const phase = t * 0.32 + id * 3;
    const frozen = !!e?.ice;
    const run = e && !frozen && !reduced;
    const stride = run ? sin(phase) : 0;
    const lunge = run && e.windup < 8 ? sin((e.windup / 8) * Math.PI) * 17 : 0;
    const dir = e ? (x > 0 ? 1 : -1) : cos(s.facing) > 0 ? 1 : -1;
    const attack =
      !e && swing >= 0 && age < 0.22 ? sin((age / 0.22) * Math.PI) : 0;
    const jump = run
      ? k === 3
        ? sin(t * 0.12 + id) * 9 + 10
        : abs(stride) * 6
      : 0;
    const floor = y + sprites[k][4] * 0.29;
    if (k === 5) light("red", x, y, h * 0.85, 0.55);
    light("shadow", x, floor, w * 0.62, 0.92, h * 0.26);
    light("shadow", x, floor, w * 0.46, 0.86, h * 0.115);
    if (e && e.windup <= 15 && !frozen) {
      c.globalAlpha = 1 - e.windup / 22;
      ring(x, floor, w * 0.34, "#ff4926", 4, 0.36);
      c.globalAlpha = 1;
    }
    if (!e) {
      c.globalCompositeOperation = "lighter";
      light("gold", 0, 0, 170, 0.48);
      ring(0, floor, 87, "#ffd374b0", 2, 0.48);
      ring(0, floor, 96, "#ffe8a068", 1, 0.48);
      c.globalCompositeOperation = "source-over";
    }
    c.save();
    c.translate(x - dir * lunge + stride * 2, y - jump);
    c.scale(dir, 1);
    if (!reduced) c.rotate(e ? stride * 0.036 - lunge * 0.006 : attack * 0.14);
    const img = frozen ? ice : e?.flash ? flash : ready ? strike : atlas;
    const top = floor - y - h * 0.91;
    const left = k === 0 ? -w * 0.49 : -w * 0.5;
    // Fade in along the outer rim as each new enemy steps into the light.
    if (e && e.kind !== 5)
      c.globalAlpha = min(1, max(0.24, (454 - e.radius) / 48));
    c.drawImage(img, sx, sy, sw, sh, left, top, w, h);
    c.globalAlpha = 1;
    if (e && e.hp < e.maxHp && k !== 5) {
      c.fillStyle = "#0f0609";
      c.fillRect(-28, top - 11, 56, 8);
      c.fillStyle = frozen ? "#59dbff" : "#f25440";
      c.fillRect(-26, top - 9, (52 * e.hp) / e.maxHp, 4);
    }
    if (frozen) {
      c.globalCompositeOperation = "lighter";
      light("frost", 0, 0, h * 0.77, 0.42);
      c.globalAlpha = 0.9;
      c.drawImage(
        effects,
        512,
        0,
        512,
        512,
        -w * 0.69,
        -h * 0.6,
        w * 1.38,
        h * 1.25,
      );
    }
    if (!e) {
      c.globalCompositeOperation = "lighter";
      light("gold", 0, -h * 0.43, 38, 0.7);
      light("gold", w * 0.41, ready ? top + 15 : 0, 48, 0.7);
    }
    c.restore();
  }

  // A tapering ribbon follows each cut. Curvature and reach come from the victim.
  function slash(e: Burst, age: number) {
    const p = age / 0.28;
    if (p > 1) return;
    c.save();
    c.scale(1, 0.855);
    c.rotate(e.angle);
    c.globalAlpha = (1 - p) ** 1.5;
    const side = e.born % 5 < 2 ? 1 : -1;
    const r = e.radius;
    c.scale(1, side);
    c.rotate(p * 0.74 - 0.28);
    c.drawImage(
      effects,
      0,
      512,
      512,
      512,
      -r * 0.35,
      -r * 1.22,
      r * 1.73,
      r * 2.5,
    );
    c.restore();
  }
  function bolt(x: number, y: number, age: number, seed: number) {
    const p = age / 0.34;
    if (p >= 1) return;
    c.globalAlpha = 1 - p;
    c.beginPath();
    c.moveTo(x, y);
    const pulse = seed + Math.floor(p * 4);
    for (let i = 1; i < 46; i++) {
      const d = sin(i * i * 8.6 + pulse) * (16 + i * 0.32);
      const u = x + d + sin(i * 0.34 + pulse) * 29 + i * 2,
        v = y - i * 18;
      c.lineTo(u, v);
      if (i % 8 === 0) {
        const side = sin(i * 192 + pulse);
        c.lineTo(u + 41 * side, v - 30);
        c.lineTo(u + 35 * side, v - 41);
        c.lineTo(u + 71 * side, v - 65);
        c.moveTo(u, v);
      }
    }
    for (const [color, width] of [
      ["#7523ff66", 32],
      ["#ae64ff", 10],
      ["#fffaff", 4],
    ] as const) {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.stroke();
    }
    light("storm", x, y, 150, 1 - p);
  }
  function magic(e: Burst, age: number) {
    const { kind: k, x, y } = e;
    if (e.target < 0 && age < 0.7) {
      const f = age / 0.7;
      const a = e.angle + f * 0.52;
      const r = e.radius * (1 - f * f);
      light(
        "gold",
        r * cos(a),
        r * sin(a) * 0.855 - 57 * sin(f * Math.PI),
        21,
        1 - f * f,
      );
    }
    if (k === 1) slash(e, age);
    if (k === 5) bolt(x, y, age, e.angle);
    if (k === 3 && age < 0.43) {
      const z = 1 - age / 0.43;
      ring(x, y, 153, "#ff692692", 3);
      const xx = x + z * 450,
        yy = y - z * 830;
      line(xx, yy, xx + 125, yy - 230, "#ee400084", 47);
      line(xx, yy, xx + 94, yy - 173, "#ffb220df", 23);
      light("fire", xx, yy, 128);
      light("gold", xx, yy, 74);
    }
    if (k === 7 && age < 0.64) {
      const f = age / 0.64;
      const size = 330 + 140 * Math.sqrt(f);
      c.globalAlpha = 1 - f;
      c.drawImage(
        effects,
        0,
        0,
        512,
        512,
        x - size * 0.5,
        y - size * 0.57,
        size,
        size,
      );
      light("gold", x, y, 175, (1 - f) ** 3);
    }
    if ((k === 4 || k === 6) && age < 0.6) {
      const p = age / 0.6;
      const color = k === 4 ? "frost" : "red";
      const r = (k === 4 ? 570 : 160) * Math.sqrt(p);
      light(color, x, y, r + 70, 1 - p);
      c.globalAlpha = 1 - p;
      ring(x, y, r, k === 4 ? "#89f9ff" : "#ff353a", 7 * (1 - p));
      ring(x, y, r * 0.91, "#ffeecd", 2);
      for (let i = 0; i < 32; i++) {
        const a = (i * tau) / 32;
        const length = r * (0.58 + 0.25 * sin(i * 813));
        line(
          x + length * cos(a),
          y + length * sin(a) * 0.855,
          x + r * cos(a),
          y + r * sin(a) * 0.855,
          k === 4 ? "#a2e7ff" : "#ff552a",
          4,
        );
      }
    }
    if (k === 9 && age < 0.21) {
      const f = 1 - age / 0.21;
      c.globalAlpha = f;
      line(x * f, y * f, 0, 0, e.target === 3 ? "#d24aff" : "#ff4424", 6 * f);
      light("red", 0, 0, 100, f * 0.64);
    }
    if ((k === 1 || k === 2 || k === 8) && age < 0.18) {
      const f = 1 - age / 0.18;
      light("gold", x, y, 90, f);
      c.globalAlpha = f;
      line(x - 44, y + 27, x + 44, y - 27, "#fff2ac", 6 * f);
    }
    c.globalAlpha = 1;
  }
  function number(e: Burst, age: number) {
    const { value: v, kind: k } = e;
    if (!v || age > 0.84) return;
    const crit = v < 0;
    const size = max(
      crit ? 52 : k === 9 ? 37 : 33,
      min(37, ((canvas.width / canvas.clientWidth) * 13) / unit),
    );
    const x = k === 9 ? 45 : k === 6 ? -73 : e.x;
    const y = (k === 9 ? -68 : k === 6 ? -109 : e.y - 46) - age * 93;
    const label =
      (k === 6 ? "+" : k === 9 ? "−" : "") + abs(v) + (crit ? "!" : "");
    c.font = "bold " + size + "px Georgia,serif";
    c.lineWidth = 5;
    c.lineJoin = "round";
    c.strokeStyle = "#13080be0";
    c.globalAlpha = min(1, (0.84 - age) * 3.6);
    c.strokeText(label, x, y);
    c.fillStyle =
      k === 6
        ? "#87ffbc"
        : k === 9
          ? "#ff6860"
          : crit
            ? "#ffcf46"
            : k === 5
              ? "#edc2ff"
              : "#fffdeb";
    c.fillText(label, x, y);
    c.globalAlpha = 1;
  }

  function paint(state: State, fraction: number, dt: number) {
    const t = state.tick + fraction;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(background.canvas, 0, 0);
    shake = reduced ? 0 : shake * Math.exp(-12 * dt);
    c.setTransform(
      unit,
      0,
      0,
      unit,
      cx + shake * unit * sin(t * 1.7),
      cy + shake * unit * cos(t * 1.3),
    );
    c.textAlign = "center";
    c.globalCompositeOperation = "lighter";
    for (const { x, y } of flares) {
      light(
        "fire",
        x,
        y,
        100,
        reduced
          ? 0.4
          : 0.4 + 0.12 * sin(t * 0.47 + x) + 0.09 * sin(t * 1.2 + y),
      );
    }
    c.globalCompositeOperation = "source-over";
    const actors: Array<Point & { enemy?: Enemy }> = state.enemies.map(
      (enemy) => ({ ...point(enemy), enemy }),
    );
    actors.push({ x: 0, y: 0 });
    actors.sort((a, b) => a.y - b.y);
    for (const a of actors) actor(a.enemy, a.x, a.y, state, t);
    c.globalCompositeOperation = "lighter";
    if (state.ward > 0) {
      c.save();
      c.translate(0, -12);
      if (!reduced) c.rotate(t * 0.022);
      c.drawImage(effects, 512, 512, 512, 512, -163, -163, 326, 326);
      c.restore();
      light("red", 0, -16, 170, 0.37);
    }
    bursts = bursts.filter((e) => t - e.born < fps * 0.88);
    for (const e of bursts) magic(e, (t - e.born) / fps);
    sparks = sparks.filter((p) => p.age < p.life);
    for (const p of sparks) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += dt * 470;
      c.globalAlpha = max(0, 1 - p.age / p.life);
      line(p.x, p.y, p.x - p.vx * 0.029, p.y - p.vy * 0.029, p.color, p.width);
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = "source-over";
    for (const e of bursts) number(e, (t - e.born) / fps);
  }
  return { ready, clear, resize, update, paint };
}

export function embers(canvas: HTMLCanvasElement) {
  const c = canvas.getContext("2d")!;
  const flame = lightMap("#ff5012");
  const dots = Array.from({ length: 110 }, () => ({
    x: random(),
    y: random(),
    v: random(),
    d: random() * 6,
  }));
  function resize() {
    canvas.width = canvas.clientWidth;
    canvas.height = canvas.clientHeight;
  }
  function paint(time: number) {
    if (reduced) return;
    const w = canvas.width,
      h = canvas.height;
    c.clearRect(0, 0, w, h);
    for (const p of dots) {
      const f = (p.y + time * (0.048 + p.v * 0.082)) % 1;
      const y = (1 - f * 0.89) * h,
        x = p.x * w + sin(f * 9 + p.d) * 27;
      const r = p.v * 1.35 + 0.24;
      c.globalAlpha = (1 - f) * (0.7 + 0.29 * sin(time * 3 + p.d));
      c.drawImage(flame, x - r * 6, y - r * 6, r * 12, r * 12);
      c.fillStyle = "#ffbf6d";
      c.fillRect(x, y, r, r * 1.7);
    }
    c.globalAlpha = 1;
  }
  return { paint, resize };
}
