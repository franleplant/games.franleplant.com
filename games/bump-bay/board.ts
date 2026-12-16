import { angle, length, names, polar, pegs, radius, rings, sides, steps } from "./game.ts";
import type { Match, Pair, Point, Result, Side } from "./game.ts";
import { blue, burst, gold, gradient, ink, lettering, oval, path, red, white } from "./paint.ts";
import type { Ctx } from "./paint.ts";
import { mascot } from "./mascots.ts";

export const size = 584;
export const aimScale = 0.69;
export const slideTime = 1150;
export const revealTime = 420;
export const playbackTime = (result: Result) => (result.point === null ? 1540 : 1970);
export function stepAt(t: number) {
  return Math.round(steps * (1 - (1 - Math.max(0, Math.min(t / slideTime, 1))) ** 2.35));
}
export type Replay = {
  start: number;
  result: Result;
  from: Match;
  moves: Pair<Point>;
  last: number;
};
function deck(c: Ctx, r: number, shrinks: boolean) {
  oval(c, 0, 14, r + 12, r + 9, "#0571937a");
  oval(c, 0, 8, r + 6, r + 6, "#983d24", 4);
  oval(c, 0, 0, r + 6, r + 6, "#ffcd58", 4);
  c.save();
  c.clip(oval(c, 0, 0, r, r, "#ad522c", 2, "#bc6225"));
  for (let i = -5; i <= 5; i++) {
    const y = i * 48;
    c.fillStyle = gradient(c, y - 23, y + 22, "#ffe597", i % 2 ? "#ffcc70" : "#ffd47f", "#ffc56b");
    c.fillRect(-258, y - 23, 516, 46);
    c.fillStyle = "#ffeaae";
    c.fillRect(-258, y - 23, 516, 4);
    for (let j = 0; j < 12; j++) {
      const x = Math.cos(i * 44 + j * 224) * 235;
      const h = y + 17 * Math.sin(i * 173 + j * 202);
      oval(
        c,
        x,
        h,
        9 + (i + 6) * 1.3 + (j % 3) * 14,
        1 + (j % 2) * 0.5,
        j % 3 ? "#e48c353d" : "#ffeea27a",
      );
    }
    const x = Math.sin(i * 15 + 9) * 175;
    oval(c, x, y + 4, 16, 5, "#dd82353d", 1.4, "#dc8e384f");
    oval(c, x - 1, y + 4, 8, 2, "#d078324f");
  }
  c.restore();
  const color = "#b768344f";
  oval(c, 0, 0, 72, 72, "transparent", 4, color);
  oval(c, 0, 0, 64, 64, "transparent", 1.5, color);
  burst(c, 0, 0, 55, 8, color, 0.48);
  oval(c, 0, 0, 17, 17, "#ffd681", 4, "#b56734");
  for (let i = 0; i < 16; i++) {
    c.rotate(Math.PI / 8);
    oval(c, r - 10, 0, 3, 3, "#af512b");
    oval(c, r - 10, 1, 2, 2, "#ffe588");
  }
  if (!shrinks) return;
  c.save();
  c.setLineDash([10, 9]);
  const next = rings[rings.indexOf(r) + 1];
  oval(c, 0, 0, next, next, "transparent", 5, "#fff2c9");
  oval(c, 0, 0, next, next, "transparent", 3, "#c35637");
  c.restore();
}
function buoy(c: Ctx, p: Point) {
  c.save();
  c.translate(p.x, p.y);
  oval(c, 0, 8, 25, 23, "#71342269");
  oval(c, 0, 2, 23, 23, "#ec562b", 3);
  oval(c, 0, -3, 23, 22, gradient(c, -25, 17, "#fffb85", "#ffdb29", "#ff920a"), 3);
  oval(c, 0, -5, 15, 14, "#ff8d12", 2, "#e45321");
  burst(c, 0, -5, 12, 5, "#fff896", 0.57);
  oval(c, -11, -19, 6, 2, white, 0, ink, -0.56);
  c.restore();
}
function arrow(c: Ctx, p: Point, v: Point, id: Side, t: number) {
  const power = length(v);
  if (power < 1) return;
  c.save();
  c.translate(p.x, p.y);
  c.rotate(angle(v));
  const end = Math.max(radius + 28, power * aimScale);
  const d = `M15 -8 H${end - 24}v-11L${end + 2} 0l-26 19v-11H15Z`;
  path(c, d, ink, 10, white);
  path(c, d, id ? blue : red, 4);
  for (let i = 34 + ((t * 0.05) % 21); i < end - 32; i += 21)
    path(c, `M${i - 3} -4l5 4-5 4`, "transparent", 3, white);
  c.restore();
}
function splash(c: Ctx, p: Point, t: number) {
  if (t < 0 || t > 1) return;
  c.save();
  c.globalAlpha = 1 - t;
  oval(c, p.x, p.y, 20 + t * 58, 15 + t * 45, "#08cdea", 6, white);
  for (let i = 0; i < 13; i++) {
    const a = (i * Math.PI * 2) / 13,
      d = 20 + (40 + Math.cos(i * 13) * 36) * t;
    oval(
      c,
      p.x + Math.cos(a) * d,
      p.y + Math.sin(a) * d - 47 * Math.sin(Math.PI * t),
      6,
      9,
      white,
      0,
      ink,
      -a,
    );
  }
  c.restore();
}

export function paintBoard(
  c: Ctx,
  game: Match,
  side: Side,
  move: Point | null,
  now: number,
  play: Replay | null,
) {
  const k = c.canvas.width / size;
  c.setTransform(k, 0, 0, k, c.canvas.width / 2, c.canvas.height / 2);
  c.clearRect(-size / 2, -size / 2, size, size);
  const turn = game.turn;
  const elapsed = play ? now - play.start : 0;
  const frames = play?.result.frames;
  const index = stepAt(elapsed);
  const frame = frames?.[index];
  const points: Pair<Point> = frame?.positions ?? game.positions;
  const tide = Math.min(1, Math.max(0, (elapsed - slideTime) / 280));
  const closing = tide && frames && !frames.at(-1)!.out.some(Boolean) && turn + 1 < rings.length;
  const r = rings[turn] - (closing ? tide * (rings[turn] - rings[turn + 1]) : 0);
  for (let j = 0; j < 26; j++) {
    const a = (j * Math.PI) / 13;
    const d = r + 6 + Math.sin(j * 51 + now / 570) * 4;
    oval(c, d * Math.cos(a), d * Math.sin(a) + 7, 26, 11, "#d3ffffc7", 0, ink, a + Math.PI / 2);
  }
  deck(c, r, turn + 1 < rings.length && !closing);
  for (const post of pegs(game)) buoy(c, post);
  if (play && elapsed < 0) {
    // Split overlapping arrows to show both choices in a head-on charge.
    for (const i of sides) {
      const v = play.moves[i];
      const a = angle(v) + Math.PI / 2;
      const offset = polar(a, 13);
      arrow(c, { x: points[i].x + offset.x, y: points[i].y + offset.y }, v, i, now);
    }
  }
  if (move) {
    const p = points[side];
    oval(c, p.x, p.y, 46, 46, "#fffef14a", 5, white);
    oval(c, p.x, p.y, 44, 44, "transparent", 3, side ? blue : red);
    arrow(c, p, move, side, now);
  }
  for (const i of sides) {
    const { x, y } = points[i];
    if (frame?.out[i] || (tide > 0.55 && play?.result.sunk[i])) {
      const fall = frame?.out[i] ? frames!.findIndex((f) => f.out[i]) : -1;
      const start = fall < 0 ? slideTime + 154 : slideTime * (1 - (1 - fall / steps) ** (1 / 2.35));
      splash(c, points[i], (elapsed - start) / 620);
      continue;
    }
    const bob = Math.sin(now / 380 + i) * 1.45;
    if (frames && elapsed < slideTime) {
      for (let j = Math.max(0, index - 20); j < index; j += 3) {
        const p = frames[j].positions[i];
        oval(c, p.x, p.y, 30, 30, i ? "#0073ff1f" : "#ff34001f");
      }
    }
    oval(c, x, y + 6, radius, radius, "#8a412656");
    oval(c, x, y, radius, radius, i ? blue : red, 3);
    oval(c, x, y, 32, 32, "#fffbe1");
    mascot(c, i, x, y + 3 + bob, 35, bob * 0.03, now % 4500 > 4370);
  }
  if (move) {
    const p = points[side];
    const y = p.y + (p.y < -194 ? 65 : -62);
    const x = p.x + Math.max(-32, Math.min(32, -move.x / 4));
    lettering(c, "YOU", x, y, 20, white, 6);
  }
  if (frames && play) {
    for (let j = Math.max(0, index - 19); j <= index && elapsed < slideTime; j++) {
      for (const hit of frames[j].hits) {
        const q = (index - j) / 20;
        c.globalAlpha = 1 - q;
        burst(c, hit.x, hit.y, 44 + q * 26, 9, gold, 0.42, 4, ink);
        burst(c, hit.x, hit.y, 28 + q * 22, 9, white, 0.4);
        c.globalAlpha = 1;
      }
    }
    const point = play.result.point;
    if (point !== null && elapsed > slideTime + 180)
      lettering(c, point === "tie" ? "Draw!" : names[point] + " +1", 0, 0, 65, gold, 13);
  }
}
