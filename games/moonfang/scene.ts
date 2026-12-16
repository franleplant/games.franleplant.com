import {
  dice,
  glow,
  line,
  oval,
  rect,
  sheet,
  spark,
  type Pen,
} from "./pixels.ts";
import { hero } from "./fox.ts";

type Random = () => number;
const dark = "#110d29",
  tile = "#232042",
  ridge = "#655883",
  edge = "#e29499";

function roof(
  p: Pen,
  x: number,
  y: number,
  w: number,
  h: number,
  colors: string[],
) {
  const [body, shadow, trim] = colors;
  for (let i = -w; i <= w; i++) {
    const u = Math.abs(i) / w;
    const a = y - h * (1 - u) ** 2 - h * 0.28 * u ** 10;
    const b = y + 2 - h * 0.28 * u ** 10;
    rect(p, body, x + i, a, 1, b - a + 1);
    rect(p, shadow, x + i, b, 1, 2);
    rect(p, trim, x + i, a);
    if (i % 5 === 0) rect(p, trim, x + i, b + 1);
  }
}

function pagoda(
  p: Pen,
  x: number,
  y: number,
  w: number,
  n: number,
  colors: string[],
  lights: string,
  r: Random,
) {
  const [body, shadow, trim] = colors;
  for (let i = 0; i < n; i++) {
    const a = Math.round(w * (1 - 0.065 * i));
    const h = Math.round(w * 0.35);
    rect(p, body, x - a * 0.58, y - h, a * 1.16, h + 2);
    rect(p, shadow, x - a * 0.62, y - 2, a * 1.24, 3);
    for (let j = -2; j <= 2; j++) {
      if (r() < 0.7)
        rect(p, lights, x + j * a * 0.2 - 1, y - h * 0.54, a * 0.075, h * 0.28);
    }
    rect(p, trim, x - a * 0.68, y - 3, a * 1.36);
    y -= h;
    roof(p, x, y, a, Math.round(h * (i === n - 1 ? 1.9 : 1.15)), colors);
    if (i === n - 1) {
      y -= h * 1.65;
      rect(p, body, x - 1, y - w * 0.59, 2, w * 0.7);
      for (let j = 0; j < 6; j++) rect(p, trim, x - 2, y - j * 3, 4);
      rect(p, body, x, y - w * 0.87, 1, w * 0.5);
    }
  }
}

function cloud(
  p: Pen,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  light: string,
  r: Random,
) {
  const clumps = Array.from({ length: 13 }, () => ({
    cx: r(),
    cy: r() * 0.5 + 0.5,
    size: r() * 0.13 + 0.05,
  }));
  for (let i = 0; i < w; i += 2) {
    const u = i / w;
    let b = 0;
    for (const c of clumps)
      b = Math.max(
        b,
        c.cy * Math.sqrt(Math.max(0, 1 - ((u - c.cx) / c.size) ** 2)),
      );
    const thick = Math.floor((0.1 + b) * h * Math.sin(u * Math.PI) ** 0.6);
    if (!thick) continue;
    rect(p, light, x + i, y - thick, 2, thick);
    if (thick > 1)
      rect(
        p,
        base,
        x + i,
        y - thick + Math.ceil(thick * 0.13),
        2,
        thick * 0.87,
      );
  }
  for (let j = 0; j < 8; j++)
    rect(
      p,
      base,
      x + w * (r() - 0.22),
      y + r() * 5 - 1,
      w * (0.2 + r() * 0.42),
    );
}

function mountain(
  p: Pen,
  w: number,
  h: number,
  y: number,
  amp: number,
  base: string,
  glint: string,
  r: Random,
) {
  let drift = 0;
  const phase = r() * 10;
  for (let i = 0; i < w; i++) {
    drift = drift * 0.975 + (r() - 0.5) * 2;
    const k = (i * 4) / w;
    const a =
      y +
      amp *
        (0.22 * Math.sin(k * 8 + phase) +
          0.53 * Math.sin(k * 3 + phase) +
          0.12 * Math.sin(k * 15 + phase)) +
      drift;
    rect(p, base, i, a, 1, h);
    if (r() > 0.45) rect(p, glint, i, a, 1, r() * 2);
  }
}

function tree(p: Pen, x: number, y: number, dir: number, r: Random) {
  p.save();
  p.translate(x, y);
  p.scale(dir, 1);
  const bark = "#1a0d2a";
  function branch(
    sx: number,
    sy: number,
    len: number,
    angle: number,
    size: number,
    level: number,
  ) {
    const ex = Math.round(sx + len * Math.cos(angle)),
      ey = Math.round(sy + len * Math.sin(angle));
    const mx = Math.round((sx + ex) / 2),
      my = Math.round((sy + ey) / 2 + r() * len * 0.27);
    line(p, bark, sx, sy, mx, my, size);
    line(p, bark, mx, my, ex, ey, Math.max(1, size - 1));
    if (level) {
      branch(
        ex,
        ey,
        len * 0.69,
        angle + r() * 0.8 - 0.53,
        Math.max(1, Math.floor(size * 0.6)),
        level - 1,
      );
      branch(
        mx,
        my,
        len * 0.67,
        angle + r() * 0.65 - 1,
        Math.max(1, Math.floor(size * 0.5)),
        level - 1,
      );
      return;
    }
    const palette = ["#491339", "#801b49", "#bc2756", "#f04465", "#ff7f83"];
    for (let j = 0; j < 5; j++) {
      for (let i = 0; i < 20; i++) {
        const a = (r() - 0.5) * 22,
          b = r() * 8 - j * 2;
        rect(
          p,
          palette[j],
          ex + a,
          ey + b + Math.abs(a) * 0.23,
          1 + r() * 4,
          1 + r() * 3,
        );
      }
    }
    for (let i = 0; i < 9; i++)
      rect(
        p,
        palette[1 + Math.floor(r() * 4)],
        ex + r() * 32 - 16,
        ey + r() * 24 - 10,
        2,
        1,
      );
  }
  branch(0, 0, 56, -0.38, 9, 3);
  branch(-30, 21, 53, -0.02, 6, 3);
  p.restore();
}

function lantern(p: Pen, x: number, y: number, size: number) {
  p.save();
  p.translate(x, y);
  p.scale(size, size);
  rect(p, dark, 0, -15, 1, 15);
  rect(p, dark, -4, -1, 9, 19);
  rect(p, "#c43539", -1, 17, 3, 6);
  rect(p, "#ff9e51", 0, 19, 1, 3);
  oval(p, "#bf193e", 0, 8, 7, 8);
  oval(p, "#ff553c", 0, 8, 6, 7);
  oval(p, "#ffb649", 0, 8, 4, 6);
  for (let i = 2; i < 16; i += 3) rect(p, "#d9363777", -6, i, 13);
  rect(p, "#fff48f", -1, 5, 3, 6);
  glow(p, "#ff642e77", 0, 8, 28);
  p.restore();
}

function tiles(p: Pen, w: number, y: number, h: number, offset: number) {
  rect(p, dark, 0, y, w, h);
  rect(p, tile, 0, y, w, 8);
  rect(p, ridge, 0, y, w, 2);
  rect(p, edge, 0, y, w, 1);
  for (let i = offset; i < w; i += 13) {
    rect(p, dark, i, y + 2, 2, 6);
    rect(p, "#48395e", i + 1, y + 2, 8, 4);
    rect(p, "#a06580", i + 2, y + 2, 5);
    rect(p, tile, i + 1, y + 5, 7);
    rect(p, ridge, i + 3, y + 4, 3);
    rect(p, tile, i, y + 10, 9, 2);
    if ((i - offset) % 52 === 0) {
      rect(p, tile, i, y + 12, 6, 8);
      rect(p, "#403052", i, y + 12, 6);
      rect(p, "#281935", i + 1, y + 20, 4, h);
    }
  }
}

function peak(p: Pen, w: number, h: number, x: number, y: number) {
  rect(p, dark, x - 23, y, w, h);
  for (let i = 0; i < 181; i++) {
    const dx = x - i - 23;
    const dy =
      y + i * 0.64 - i * i * 0.0016 - Math.max(0, i - 130) ** 2 * 0.005;
    rect(p, dark, dx, dy, 1, i > 135 ? 12 + (180 - i) * 1.45 : h);
    rect(p, tile, dx, dy, 1, 9);
    rect(p, ridge, dx, dy, 1, 3);
    if (i % 12 < 3) rect(p, "#504466", dx, dy, 1, 8);
    rect(p, edge, dx, dy, 1, 1);
    if (i % 9 < 4) rect(p, tile, dx, dy + 11, 1, 4);
  }
  lantern(p, x - 190, y + 83, 1);
  for (let j = 0; j < 10; j++) {
    const xx = x - 18 - j * 7;
    const yy = y + 9 + j * 7;
    line(p, "#352f56", xx, yy, xx + 45, yy - 9, 3);
    line(p, "#55466d", xx, yy, xx + 45, yy - 9);
    line(p, "#302950", xx + 46, yy - 9, w, yy - 9, 2);
  }
  for (let j = 0; j < 9; j++) {
    const xx = x - 20 + j * 37;
    line(p, tile, xx, y + 6, xx + 53, h, 4);
    line(p, "#47416d", xx, y + 6, xx + 53, h);
  }
  p.save();
  p.beginPath();
  p.rect(x - 27, y, w, 13);
  p.clip();
  tiles(p, w, y, 0, x - 28);
  p.restore();
}

function background(
  w: number,
  h: number,
  mx: number,
  my: number,
  mr: number,
  title: boolean,
  vertical: boolean,
) {
  const p = sheet(w, h);
  const r = dice(214);
  const horizon = title ? (vertical ? 0.89 : 0.79) : 0.8;
  const sky = p.createLinearGradient(0, 0, 0, h * horizon);
  for (const [k, color] of [
    "#100f38",
    "#242058",
    "#502e85",
    "#9d408d",
    "#ef5a77",
    "#ffa354",
    "#ffcc72",
  ].entries())
    sky.addColorStop(k / 6, color);
  p.fillStyle = sky;
  p.fillRect(0, 0, w, h);
  for (let i = 0; i < w * 0.6; i++) {
    rect(
      p,
      r() > 0.52 ? "#ffeac1aa" : "#e5cbffa8",
      r() * w,
      r() * h * 0.53,
      r() < 0.04 ? 2 : 1,
    );
  }
  glow(p, "#ff875f9a", mx, my, mr * 2.2);
  glow(p, "#ffc472cc", mx, my, mr * 1.35);
  oval(p, "#ffecad50", mx, my, mr + 2);
  oval(p, "#fff8c5", mx, my, mr);
  for (let i = -mr + 1; i < mr; i++) {
    const a = Math.floor(Math.sqrt((mr - 1) ** 2 - i * i));
    rect(
      p,
      i < -mr * 0.34
        ? "#fffbcf"
        : i < mr * 0.2
          ? "#fff3ac"
          : i < mr * 0.62
            ? "#ffe696"
            : "#ffce81",
      mx - a,
      my + i,
      a * 2,
    );
  }
  for (let j = 0; j < 2; j++) {
    const v = j ? -1 : 1;
    for (let i = 0; i < 40; i++) {
      const a = r() * mr * 0.27,
        b = r() * mr * 0.1;
      const x = mx + v * (0.67 * mr + a * 0.35 + r() * mr * 0.15);
      const y = my + v * (r() - 0.5) * mr * 0.75;
      if (
        Math.hypot(Math.abs(mx - x) + a * 0.52, Math.abs(my - y) + b) <
        mr * 0.98
      )
        rect(p, "#ffc47329", x - a / 2, y, a, b);
    }
  }
  for (let i = 0; i < 19; i++) {
    const x = r() * w,
      y = my + mr * (r() * 1.35 - 0.45);
    rect(p, "#ffe5a797", x, y, 3 + r() * 43);
  }
  const y0 = horizon * h;
  cloud(
    p,
    mx + mr * 0.54,
    my + mr * 0.02,
    mr * 1.9,
    mr * 0.32,
    "#ac4381",
    "#ff8790",
    r,
  );
  cloud(
    p,
    mx - mr * 1.93,
    my + mr * 0.31,
    mr * 1.4,
    mr * 0.17,
    "#fb887e",
    "#ffb66e",
    r,
  );
  cloud(
    p,
    mx + mr * 0.46,
    my + mr * 0.51,
    mr * 2,
    mr * 0.2,
    "#f46d71",
    "#ffb16f",
    r,
  );
  for (let i = 0; i < 18; i++) {
    const y = y0 - r() * h * 0.19;
    cloud(
      p,
      r() * w - 100,
      y,
      50 + r() * 156,
      3 + r() * 14,
      "#ec6775",
      "#ffad70",
      r,
    );
  }
  for (let i = 0; i < 6; i++) {
    const x = r() * w;
    if (x < mx - mr * 1.8 || x > mx + mr)
      cloud(
        p,
        x - 60,
        my - r() * mr * 0.58,
        r() * 130 + 52,
        8 + r() * 16,
        "#603080",
        "#97438d",
        r,
      );
  }
  mountain(p, w, h, y0 - h * 0.09, 22, "#c05676", "#db6673", r);
  mountain(p, w, h, y0 - h * 0.045, 17, "#92416d", "#b95377", r);
  for (let i = 0; i < w / 13; i++) {
    const x = Math.floor(r() * w);
    pagoda(
      p,
      x,
      Math.round(y0 + 21),
      Math.round(6 + r() * 8),
      Math.ceil(r() * 4),
      ["#713664", "#683063", "#ae5071"],
      "#ffb170",
      r,
    );
  }
  mountain(p, w, h, y0 + 4, 22, "#662e61", "#773567", r);
  const scale = Math.min(w / 470, h / 300);
  for (let i = 0; i < 3; i++) {
    const x = [0.075, title ? 0.52 : 0.42, 0.943][i];
    const size = Math.floor([22, 17, 25][i] * scale);
    pagoda(
      p,
      Math.round(x * w),
      Math.round(y0 + 21),
      size,
      [4, 3, 5][i],
      ["#472555", "#391f50", "#8f3e68"],
      "#ffaf63",
      r,
    );
  }
  mountain(p, w, h, y0 + 23, 15, "#3d2050", "#4c2955", r);
  for (let i = 0; i < w / 25; i++) {
    const x = Math.floor(r() * w);
    pagoda(
      p,
      x,
      Math.round(y0 + 55),
      Math.round(13 + r() * 16),
      2,
      ["#301b48", "#241739", "#76355c"],
      "#fc9154",
      r,
    );
  }
  mountain(p, w, h, y0 + 50, 22, "#1f1536", "#391c45", r);
  if (!title) {
    rect(p, "#130d35" + (vertical ? "49" : "3e"), 0, 0, w, h);
    tiles(p, w, h - 29, h, -6);
    for (let i = 16; i < w; i += 64) lantern(p, i, h - 14, 0.75);
  } else {
    tree(p, -17, Math.floor(h * 0.965), 1, r);
    tree(p, w + 34, Math.floor(h * 1.025), -1, r);
    if (!vertical) {
      lantern(p, 24, h - 42, 1.6);
      lantern(p, 68, h - 30, 1);
      tree(p, w + 76, 52, -1, r);
    }
  }
  return p.canvas;
}

export class Scene {
  sky: HTMLCanvasElement;
  foreground?: HTMLCanvasElement;
  w: number;
  h: number;
  mx: number;
  my: number;
  mr: number;
  motion: { x: number; y: number; v: number }[] = [];
  constructor(p: Pen, title: boolean) {
    const { width: w, height: h } = p.canvas;
    const vertical = w / h < 1.16;
    const x = Math.floor(w * (title ? (vertical ? 0.57 : 0.741) : 0.68));
    const y = Math.floor(h * (title ? (vertical ? 0.687 : 0.397) : 0.31));
    const r = Math.floor(
      Math.min(
        h * (title ? (vertical ? 0.211 : 0.294) : 0.207),
        w * (vertical ? 0.295 : 0.189),
      ),
    );
    this.w = w;
    this.h = h;
    this.mx = x;
    this.my = y;
    this.mr = r;
    this.sky = background(w, h, x, y, r, title, vertical);
    if (title) {
      const f = sheet(w, h);

      peak(f, w, h, x - Math.round(r * 0.46), y + r + 7);

      this.foreground = f.canvas;
    }
    const rand = dice(3122);
    for (let j = 0; j < 52; j++)
      this.motion.push({ x: rand() * w, y: rand() * h, v: rand() });
  }
  paint(p: Pen, t: number) {
    const { w, h, mx, my, mr } = this;
    p.drawImage(this.sky, 0, 0);
    for (const { x, y, v } of this.motion) {
      if (y > h * 0.48 || Math.hypot(mx - x, my - y) < mr) continue;
      const k = Math.sin(t * (1 + v) + x);
      if (k > 0.35) spark(p, x, y, k * (v > 0.59 ? 2.1 : 1.7), "#ffe3c3");
    }
    if (this.foreground) {
      p.drawImage(this.foreground, 0, 0);
      hero(p, mx, my + mr + 8, mr / 73, t);
    }
    for (const { x, y, v } of this.motion) {
      const dx =
        (x +
          (w + 8) -
          ((t * (9 + 14 * v)) % (w + 8)) +
          Math.sin(t * 2 + y) * 3) %
        (w + 8);
      const dy = (y + t * (6 + v * 8) + Math.sin(t * 1.5 + x) * 4) % (h + 5);
      if (!this.foreground && v < 0.65) continue;
      const a = Math.cos(t * 3 + x);
      rect(p, v < 0.4 ? "#ff99b488" : "#ffa2b1", dx, dy, 1 + Math.abs(a) * 1.5);
      if (v > 0.4) rect(p, "#fc547c", dx + a, dy + 1, 2);
    }
  }
}
