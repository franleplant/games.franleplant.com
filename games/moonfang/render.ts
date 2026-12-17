import { Run, along, distance, type Point } from "./game.ts";
import { rect, oval, glow, line, spark, poly, type Pen } from "./pixels.ts";
import { fighter, spirit, thorn } from "./spirits.ts";

const cream = "#fffddf",
  aqua = "#7dffff",
  yellow = "#ffdb66",
  danger = "#ff6051",
  ink = "#170e2c";

function ring(
  p: Pen,
  pt: Point,
  r: number,
  c: string,
  n = 28,
  start = 0,
  amount = 1,
) {
  for (let j = 0; j < n * amount; j++) {
    const a = start + (j * Math.PI * 2) / n;
    rect(p, c, pt.x + r * Math.cos(a), pt.y + r * Math.sin(a), 2, 2);
  }
}
function tag(
  p: Pen,
  x: number,
  y: number,
  text: string,
  color: string,
  size = 11,
) {
  p.save();
  p.textAlign = "center";
  p.font = "800 " + size + "px Barlow, sans-serif";
  p.lineWidth = 2.7;
  p.lineJoin = "round";
  p.strokeStyle = ink;
  p.fillStyle = color;
  p.strokeText(text, x, y);
  p.fillText(text, x, y);
  p.restore();
}
function guide(p: Pen, a: Point, b: Point, t: number, color: string) {
  const d = distance(a, b);
  for (let i = (t * 37) % 8; i < d; i += 8) {
    const x = a.x + ((b.x - a.x) * i) / d,
      y = a.y + ((b.y - a.y) * i) / d;
    rect(p, ink, x - 1, y - 1, 4, 4);
    rect(p, color, x, y, 2, 2);
  }
}
function streak(p: Pen, run: Run) {
  if (!run.slash) return;
  const { from: a, to: b, age, length } = run.slash;
  if (length === 0) return;
  p.save();
  const dx = (b.x - a.x) / length,
    dy = (b.y - a.y) / length;
  p.translate(Math.round(a.x), Math.round(a.y));
  p.rotate(Math.atan2(dy, dx));
  const end = length * Math.min(1, age / 0.087) ** 0.65;
  const start = Math.max(0, (age - 0.11) / 0.21) * length;
  p.globalAlpha = Math.max(0, 1 - Math.max(0, age - 0.12) / 0.2);
  poly(p, "#3378db94", start, 0, end, -15, end + 10, 0, end, 14);
  poly(p, "#64ffffb5", start, 0, end, -9, end + 18, 0, end, 10);
  poly(p, "#fff", start, -1, end, -4, end + 16, 0, end, 5, start, 1);
  for (let i = 0; i < 10; i++) {
    const x = end - ((end - start) * (i % 5)) / 5,
      y = (8 + i * age * 6) * (i % 2 ? 1 : -1);
    rect(p, aqua, x, y, -10 - (i % 4) * 7, 1);
  }
  if (age < 0.16) {
    for (let i = -17; i <= 17; i++) {
      const x = Math.round(Math.sqrt(289 - i * i));
      rect(p, aqua, end + x - 5, i, 6);
      rect(p, cream, end + x - 3, i, 4);
    }
  }
  p.restore();
}
export function paint(
  p: Pen,
  g: Run,
  t: number,
  aim: Point | undefined,
  hold: number,
  focused = true,
) {
  const a = g.player;
  if (aim && focused) {
    rect(p, "#100a2c55", 0, 0, g.w, g.h);
  }
  if (g.shake > 0.1) {
    p.save();
    p.translate(
      Math.round((Math.random() - 0.5) * g.shake * 2),
      Math.round((Math.random() - 0.5) * g.shake * 2),
    );
  }
  const target = aim ? g.destination(aim) : undefined;
  const dangerPoint = target ? g.blocked(target) : undefined;
  const end = dangerPoint || target;
  const boss = g.lord;
  if (boss && g.shield) {
    for (const e of g.enemies)
      if (e !== boss) {
        line(p, "#ed9bff63", boss.x, boss.y, e.x, e.y);
      }
  }
  if (g.intro && !aim) {
    guide(p, a, g.enemies[1], t, aqua);
    ring(p, g.enemies[1], 22 + Math.cos(t * 5), aqua, 21, t);
  }
  for (const e of g.enemies) {
    const warning = e.timer <= 0.65;
    if (warning) {
      if (e.kind === "wisp" || e.kind === "guard") {
        line(p, "#f8244c88", e.x, e.y, e.aim.x, e.aim.y, 2);
        ring(p, e.aim, 9, danger, 11, t);
      }
      ring(p, e, e.radius + 3 + e.timer * 19, "#fffcb8", 21);
    }
    if (e.kind === "lord") {
      if (g.shield) {
        oval(p, "#541b86a6", e.x, e.y, 37);
        ring(p, e, 38, "#f4a2ff", 50, t);
      } else ring(p, e, 38 + Math.sin(t * 6) * 2, goldColor(t), 50, -t);
      for (let i = 0; i < 4; i++) {
        rect(p, ink, e.x - 26 + i * 13, e.y + 31, 14, 6);
        rect(
          p,
          i < e.hp ? danger : "#473059",
          e.x - 24 + i * 13,
          e.y + 32,
          10,
          3,
        );
      }
      tag(
        p,
        e.x,
        e.y + 48,
        g.shield ? "SHIELDED" : "STRIKE!",
        g.shield ? "#efb6ff" : yellow,
        10,
      );
    }
    if (e.age < 0.35) ring(p, e, 28 - 23 * e.age, yellow, 23, t * 2);
    spirit(p, e.x, e.y, t + e.seed, e.kind, e.hp > 1, e.flash);
    if (end && along(e, a, end) < e.radius + 9)
      ring(p, e, e.radius + 6, aqua, 32, t * 2);
  }
  for (const m of g.thorns) thorn(p, m.x, m.y, t * 1.4);
  for (const s of g.shots) {
    glow(p, "#ff3f4a99", s.x, s.y, 17);
    oval(p, "#820d41", s.x, s.y, 6);
    oval(p, "#ff3d31", s.x, s.y, 5);
    oval(p, "#fff278", s.x, s.y, 3);
    oval(p, "#fffce0", s.x, s.y, 1);
  }
  const shadow = clampShadow(g.floor - a.y);
  oval(p, "#160e27a0", a.x, g.floor + 16, shadow, 2);
  if (aim && end) {
    const c = dangerPoint ? danger : g.ready ? aqua : yellow;
    guide(p, a, end, t, c);
    ring(p, end, 9, c, 16, -t);
    if (dangerPoint) tag(p, end.x, end.y - 22, "THORNS", danger, 10);
  }
  streak(p, g);
  let x = a.x,
    y = a.y;
  const s = g.slash;
  if (s && s.age < 0.087) {
    const k = (s.age / 0.087) ** 0.65;
    x = s.from.x + (s.to.x - s.from.x) * k;
    y = s.from.y + (s.to.y - s.from.y) * k;
  }
  if (g.immune > 0.24) ring(p, a, 20, cream, 17, t * 2);
  if (aim && focused && hold < 1.2)
    ring(p, a, 23, aqua, 47, -Math.PI * 0.5, 1 - hold / 1.2);
  glow(p, "#43e9ff55", x, y, 31);
  fighter(p, x, y, t, aim ? (aim.x > x ? 1 : -1) : g.face, y < g.floor - 1);
  if (!g.ghost && !g.between) {
    rect(p, ink, x - 12, y + 16, 24, 4);
    rect(
      p,
      g.ready ? aqua : yellow,
      x - 11,
      y + 17,
      (1 - g.cooldown / g.lastDelay) * 22,
      2,
    );
  }
  for (const e of g.effects) {
    p.globalAlpha = Math.min(1, e.time * 6);
    if (e.text) tag(p, e.x, e.y, e.text, e.color);
    else if (e.time / e.life > 0.68) spark(p, e.x, e.y, 2, e.color);
    else rect(p, e.color, e.x, e.y, 2, 2);
  }
  p.globalAlpha = 1;
  if (g.shake > 0.1) p.restore();
  if (g.immune > 1.18) {
    p.strokeStyle = "#ff315988";
    p.lineWidth = 10;
    p.strokeRect(0, 0, g.w, g.h);
  }
}
function clampShadow(d: number) {
  return Math.max(5, 16 - 0.05 * d);
}
function goldColor(t: number) {
  return Math.cos(t * 8) > 0.5 ? cream : yellow;
}
