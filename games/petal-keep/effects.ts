import type { Point, Shot } from "./garden.ts";

type Brush = CanvasRenderingContext2D;
type Project = (point: Point, height: number) => Point;
const tau = Math.PI * 2;
const ink = ["#ed8910", "#1679de", "#d42348"];
const fire = ["#ffd831", "#6ff6ff", "#ff6d36"];

function stroke(c: Brush, color: string, width: number) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}

function disc(c: Brush, x: number, y: number, radius: number, color: string) {
  c.beginPath();
  c.arc(x, y, radius, 0, tau);
  c.fillStyle = color;
  c.fill();
}

function spokes(c: Brush, count: number, inner: number, outer: number, angle: number) {
  c.beginPath();
  for (let i = 0; i < count; i++) {
    const t = (i * tau) / count + angle;
    const dx = Math.cos(t),
      dy = Math.sin(t);
    c.moveTo(inner * dx, inner * dy);
    c.lineTo(outer * dx, outer * dy);
  }
}

function shard(c: Brush, x: number, y: number, r: number) {
  c.beginPath();
  c.moveTo(x, y - r);
  c.lineTo(x + r * 0.52, y);
  c.lineTo(x, y + r);
  c.lineTo(x - r * 0.52, y);
  c.closePath();
  c.fillStyle = "#8ffbff";
  c.fill();
  stroke(c, "#eaffff", Math.max(1, r * 0.16));
}

function snow(c: Brush, size: number, angle: number) {
  c.save();
  c.rotate(angle);
  c.beginPath();
  for (let i = 0; i < 6; i++) {
    c.rotate(tau / 6);
    c.moveTo(0, 0);
    c.lineTo(0, size);
    c.moveTo(-size * 0.2, size * 0.81);
    c.lineTo(0, size * 0.6);
    c.lineTo(size * 0.2, size * 0.81);
  }
  stroke(c, "#127de290", size * 0.21 + 1);
  stroke(c, "#edffff", size * 0.094 + 0.6);
  c.restore();
}

function bolt(c: Brush, e: Shot, from: Point, to: Point, t: number, u: number, bend: number) {
  const [x, y] = from,
    [X, Y] = to;
  const lift = e.kind === 2 ? (e.tier === 2 ? 1.9 : 1.35) : 0.22;
  const dx = X - x,
    dy = Y - y,
    length = Math.hypot(dx, dy) || 1;
  const at = (f: number): Point => {
    const bump = Math.sin(f * Math.PI) * u;
    return [
      x + f * dx - (bump * bend * dy) / length,
      y + f * dy + bump * ((bend * dx) / length - lift),
    ];
  };
  c.beginPath();
  c.moveTo(...at(Math.max(0, t - 0.38)));
  for (let i = 3; i >= 0; i--) c.lineTo(...at(Math.max(0, t - 0.095 * i)));
  stroke(c, ink[e.kind], u * 0.144);
  stroke(c, fire[e.kind], u * 0.09);
  const [px, py] = at(t);
  const r = u * (e.burst || e.kind === 2 ? 0.22 : 0.14);
  disc(c, px, py, r + 1, ink[e.kind]);
  disc(c, px, py, r, fire[e.kind]);
  disc(c, px, py - r * 0.16, r * 0.56, "#fffedd");
}

function impact(c: Brush, e: Shot, [x, y]: Point, u: number, t: number, tilt: number) {
  const radius = u * (e.area || (e.burst || e.end ? 0.82 : 0.48));
  const k = 1 - (1 - t) ** 3;
  c.save();
  c.translate(x, y);
  c.globalAlpha *= 1 - t * t;
  if (e.kind === 0) {
    spokes(c, e.burst ? 10 : 6, radius * k * 0.5, radius * (0.48 + 0.52 * k), t);
    stroke(c, "#fc9515", u * 0.12);
    stroke(c, "#fff4a1", u * 0.064);
    disc(c, 0, 0, u * 0.22 * (1 - k), "#fffce6");
  } else {
    c.save();
    c.scale(1, tilt);
    const r = radius * (0.25 + 0.75 * k);
    disc(c, 0, 0, r, e.kind === 1 ? "#3fdfff40" : "#ff651439");
    stroke(c, ink[e.kind], u * 0.124 * (1 - t) + 1);
    stroke(c, e.kind === 1 ? "#b7ffff" : "#ffed79", u * 0.078 * (1 - t) + 0.8);
    if (e.kind === 1) {
      snow(c, r * 0.93, 0.3 * t);
      for (let j = 0; j < 6; j++) {
        const a = (tau * j) / 6 + 0.3 * t;
        shard(
          c,
          Math.cos(a) * r,
          Math.sin(a) * r - u * 0.23 * k,
          u * (e.burst ? 0.42 : 0.2) * (1 - t),
        );
      }
    } else {
      const big = e.tier === 2;
      for (let j = 0; j < 9; j++) {
        const angle = (tau * j) / 9 + 0.4 * k;
        const x = Math.cos(angle) * r * 0.81,
          y = Math.sin(angle) * r * 0.81 - Math.sin(Math.PI * t) * u * (j % 3) * 0.35;
        disc(c, x, y, u * (big ? 0.31 : 0.21) * (1 - t), "#fa2947");
        disc(c, x, y, u * 0.145 * (1 - t), "#ffde6b");
      }
      disc(c, 0, 0, r * 0.7 * (1 - k), "#fff3ab");
    }
    c.restore();
  }
  c.restore();
}

export function paintShot(
  c: Brush,
  e: Shot,
  from: Point,
  project: Project,
  u: number,
  tilt: number,
  f: number,
) {
  const to = project(e.target, 0.46);
  const travel = e.end ? 0 : e.kind === 2 ? 0.28 : 0.18;
  if (e.end && f < 0.56) {
    c.beginPath();
    c.moveTo(...from);
    c.lineTo(...to);
    c.lineTo(...project(e.end, 0.36));
    const w = (1 - f / 0.56) * u;
    stroke(c, "#ff8a1988", w * 0.45);
    stroke(c, "#ffd633", w * 0.23);
    stroke(c, "#fffee6", w * 0.1);
  }
  if (f < travel) {
    bolt(c, e, from, to, f / travel, u, e.second ? 0.44 : 0);
    if (e.second) bolt(c, e, from, project(e.second, 0.46), f / travel, u, -0.44);
    return;
  }
  const t = (f - travel) / (1 - travel);
  impact(c, e, to, u, t, tilt);
  if (e.second && e.second !== e.target) impact(c, e, project(e.second, 0.46), u, t, tilt);
  for (const pos of e.shatters) {
    const [x, y] = project(pos, 0.62);
    for (let i = 0; i < 7; i++) {
      const a = (i * tau) / 7;
      shard(
        c,
        x + Math.cos(a) * u * t,
        y + Math.sin(a) * u * t * 0.65 - u * Math.sin(Math.PI * t) * 0.53,
        u * (1 - t) * 0.21,
      );
    }
  }
}

export function paintStatus(
  c: Brush,
  [x, y]: Point,
  u: number,
  time: number,
  frost: boolean,
  frozen: boolean,
  burning: boolean,
) {
  if (frozen || frost) {
    if (frozen) {
      disc(c, x, y, u * 0.54, "#77edff70");
      for (let i = -1; i <= 1; i++) shard(c, x + i * u * 0.33, y + 0.18 * u, u * (i ? 0.31 : 0.49));
    }
    shard(c, x + u * 0.4, y - u * 0.31, u * 0.135);
  }
  if (burning)
    for (let n = 0; n < 3; n++) {
      const f = (time * 2.5 + n / 3) % 1;
      const left = x + (n - 1) * 0.24 * u,
        top = y - u * f * 0.84;
      disc(c, left, top, (1 - f) * u * 0.2, "#f84023");
      disc(c, left, top, (1 - f) * u * 0.126, "#ffdf36");
    }
}

export function bloom(
  c: Brush,
  [x, y]: Point,
  target: Point[],
  u: number,
  f: number,
  kind: number,
) {
  for (const [X, Y] of target) {
    const t = Math.min(1, f * 1.42);
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo((x + X) / 2, (y + Y) / 2 - u, X, Y);
    stroke(c, "#fbd845a0", u * 0.09);
    stroke(c, "#fff8ab", u * 0.038);
    disc(c, x + (X - x) * t, y + (Y - y) * t - u * 2 * t * (1 - t), u * 0.13, "#fffdda");
  }
  c.save();
  c.translate(x, y);
  spokes(c, 12, u * (0.32 + 0.92 * f), u * (1 + 0.47 * f), f);
  stroke(c, ink[kind], u * 0.125);
  stroke(c, "#ffffb6", u * 0.074);
  c.restore();
}
