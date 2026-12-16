export type Side = 0 | 1;
export type Pair<T> = [T, T];
export type Point = { x: number; y: number };
export type Match = {
  score: Pair<number>;
  round: number;
  turn: number;
  positions: Pair<Point>;
  winner: Side | null;
};
export const sides = [0, 1] as const;
export const names = ["Tango", "Finn"] as const;
export const steps = 144;
export const radius = 38;
export const pegRadius = 23;
export const range = 346;
export const rings = [250, 211, 172, 136, 104];
export const length = ({ x, y }: Point) => Math.hypot(x, y);
export const vector = (a: Point, b: Point): Point => ({ x: b.x - a.x, y: b.y - a.y });
export const polar = (a: number, r: number): Point => ({ x: r * Math.cos(a), y: r * Math.sin(a) });
export const angle = (v: Point) => Math.atan2(v.y, v.x);
export function limit(v: Point): Point {
  const scale = Math.max(1, length(v) / range);
  return { x: v.x / scale, y: v.y / scale };
}
export function validMove(v: unknown): v is Point {
  if (!v || typeof v !== "object" || !("x" in v) || !("y" in v)) return false;
  return (
    typeof v.x === "number" && typeof v.y === "number" && Math.hypot(v.x, v.y) <= range + 0.001
  );
}
const roundAngle = (round: number) => [0, -0.56, 0.74, 0.35, -0.86][(round - 1) % 5];
export function newRound(round = 1, score: Pair<number> = [0, 0]): Match {
  const a = roundAngle(round);
  return { round, score, turn: 0, winner: null, positions: [polar(a, -103), polar(a, 103)] };
}
export function pegs(game: Match): Point[] {
  if (game.turn >= 3) return [];
  const axis = roundAngle(game.round);
  const offset = [0, 0.49, -0.43, 0.3, -0.52][(game.round - 1) % 5];
  return [polar(axis + Math.PI / 2 + offset, 137), polar(axis - Math.PI / 2 - offset, 137)];
}
export type Frame = { positions: Pair<Point>; out: Pair<boolean>; hits: Point[] };
export type Result = {
  game: Match;
  frames: Frame[];
  point: Side | "tie" | null;
  sunk: Pair<boolean>;
};
const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y;
function add(p: Point, v: Point, k: number) {
  p.x += v.x * k;
  p.y += v.y * k;
}
// Velocity is the remaining free travel. Integrating in equal distance steps
// keeps contacts accurate even on a slow phone. Playback supplies the drag curve.
export function resolve(game: Match, moves: Pair<Point>, record = false): Result {
  const p: Pair<Point> = [{ ...game.positions[0] }, { ...game.positions[1] }];
  const v: Pair<Point> = [limit(moves[0]), limit(moves[1])];
  const posts = pegs(game);
  const out: Pair<boolean> = [false, false];
  const frames: Frame[] = [];
  const rim = rings[game.turn];
  let hits: Point[] = [];
  const save = () => {
    if (!record) return;
    frames.push({ positions: [{ ...p[0] }, { ...p[1] }], out: [...out], hits });
    hits = [];
  };
  save();
  for (let step = 0; step < steps; step++) {
    for (const i of sides) {
      if (out[i]) continue;
      add(p[i], v[i], 1 / steps);
      for (const post of posts) {
        const d = vector(post, p[i]),
          dist = length(d);
        if (dist >= radius + pegRadius) continue;
        const n = polar(angle(d), 1);
        add(p[i], n, radius + pegRadius - dist);
        const approach = dot(v[i], n);
        if (approach < 0) {
          add(v[i], n, -1.96 * approach);
          if (record) hits.push(post);
        }
      }
    }
    const d = vector(p[0], p[1]),
      dist = length(d);
    if (!out[0] && !out[1] && dist < radius * 2) {
      const n = polar(angle(d), 1);
      add(p[0], n, dist / 2 - radius);
      add(p[1], n, radius - dist / 2);
      const approach = dot(vector(v[0], v[1]), n);
      if (approach < 0) {
        add(v[0], n, 0.94 * approach);
        add(v[1], n, -0.94 * approach);
        if (record) hits.push({ x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 });
      }
    }
    for (const i of sides) if (length(p[i]) > rim) out[i] = true;
    save();
  }
  // The tide advances only if both survived the shot.
  if (!out[0] && !out[1] && game.turn + 1 < rings.length) {
    for (const i of sides) out[i] = length(p[i]) > rings[game.turn + 1];
  }
  let point: Result["point"] = null;
  if (out[0] || out[1]) point = out[0] && out[1] ? "tie" : out[0] ? 1 : 0;
  else if (game.turn + 1 === rings.length) {
    const delta = length(p[1]) - length(p[0]);
    point = Math.abs(delta) < 0.01 ? "tie" : delta > 0 ? 0 : 1;
  }
  const score: Pair<number> = [...game.score];
  if (typeof point === "number") score[point]++;
  const winner = typeof point === "number" && score[point] === 3 ? point : null;
  const next =
    point === null
      ? { ...game, turn: game.turn + 1, positions: p }
      : winner === null
        ? newRound(game.round + 1, score)
        : { ...game, score, positions: p, winner };
  return { game: next, frames, point, sunk: out };
}

export function practiceMove(game: Match): Point {
  const [opponent, me] = game.positions;
  const toward = angle(vector(me, opponent));
  // Mix attacks with a dodge against a hypothetical full-power charge.
  // The CPU never reads the human's aim.
  const tactic = Math.random();
  if (tactic < 0.18) return polar(toward, range);
  if (tactic < 0.51) {
    const sign = Math.random() < 0.5 ? 1 : -1;
    for (const turn of [sign, -sign]) {
      const dodge = polar(toward + (turn * Math.PI) / 2, 162);
      if (resolve(game, [polar(toward + Math.PI, range), dodge]).point === 1) return dodge;
    }
  }
  return polar(
    toward + (Math.random() - 0.5) * 0.62,
    Math.min(range, length(vector(me, opponent)) * (0.55 + Math.random() * 0.97)),
  );
}
