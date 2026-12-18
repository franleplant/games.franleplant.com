import { jobs, type Job } from "./jobs.ts";

export const names = ["Nico", "Teo", "Iva"];
export const skills = ["Veil", "Snare", "Aria"];
export const kits = [
  { name: "Lavender", rule: "Erase two alarm marks." },
  { name: "Espresso", rule: "Restore two actions to the selected thief." },
  { name: "Blackout", rule: "Blind every watchman until the beat changes." },
];
export const kitCost = [0, 2, 4];

export type Result = {
  alarm: number;
  beat: number;
  letter: boolean;
  side: number;
};
export type RecordBook = { jobs: Result[]; kit: number; gentle: boolean };
export type Watch = {
  step: number;
  stunned: number;
  lure: number;
  song: number;
};
export type Board = {
  crew: number[];
  energy: number[];
  cooldown: number[];
  guards: Watch[];
  taken: number[];
  door: boolean;
  alarm: number;
  beat: number;
  veiled: boolean;
  letter: boolean;
  used: boolean;
  won: boolean;
  lead: number;
  duet: "empty" | "ready" | "spent";
  mist: boolean;
};
export type Action =
  | { kind: "move" | "skill"; who: number; dest: number }
  | { kind: "kit" | "encore" | "smoke"; who: number }
  | { kind: "end" };
export type Scene = {
  level: Job;
  size: number;
  tile: string;
  index: number;
  path: number[][];
  targets: number[];
  boat: number;
  teo: number;
  iva: number;
  letters: number;
  kit: number;
  limit: number;
};
export function scene(book: RecordBook): Scene {
  const index = book.jobs.length,
    level = jobs[index],
    size = level.rows.length,
    tile = level.rows.join("");
  const teo = book.jobs.filter((j) => j.side === 1).length;
  const iva = book.jobs.length - teo;
  return {
    level,
    size,
    tile,
    index,
    path: level.guards.map((g) => g.path.map(([x, y]) => x + y * size)),
    targets: Array.from(tile.matchAll(/\*/g), (m) => m.index),
    boat: tile.indexOf(">"),
    teo,
    iva,
    letters: book.jobs.filter((j) => j.letter).length,
    kit: book.kit,
    limit: book.gentle ? 9 : 4,
  };
}
export function begin(s: Scene): Board {
  const crew = ["n", "t", "i"]
    .map((c) => s.tile.indexOf(c))
    .filter((i) => i >= 0);
  return {
    crew,
    energy: crew.map(() => 2),
    cooldown: crew.map(() => 0),
    guards: s.path.map(() => ({ step: 0, stunned: 0, lure: -1, song: 0 })),
    door: s.teo >= 2,
    taken: [],
    alarm: 0,
    beat: 1,
    veiled: false,
    letter: false,
    used: false,
    won: false,
    lead: -1,
    duet: "empty",
    mist: false,
  };
}
export function distance(s: Scene, a: number, b: number) {
  return (
    Math.abs((a % s.size) - (b % s.size)) +
    Math.abs(Math.floor(a / s.size) - Math.floor(b / s.size))
  );
}
export function neighbors(s: Scene, i: number) {
  return [i + 1, i + s.size, i - 1, i - s.size].filter(
    (c) => c >= 0 && c < s.tile.length && distance(s, i, c) === 1,
  );
}
export function facing(s: Scene, a: number, b: number) {
  const dx = (b % s.size) - (a % s.size),
    dy = Math.floor(b / s.size) - Math.floor(a / s.size);
  return Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 0 : 2) : dy > 0 ? 1 : 3;
}
export function post(s: Scene, b: Board, j: number) {
  const g = b.guards[j],
    p = s.path[j],
    level = s.level.guards[j];
  const at = p[g.step % p.length],
    next = p[(g.step + 1) % p.length];
  const face =
    g.song > 0
      ? facing(s, at, g.lure)
      : p.length > 1
        ? facing(s, at, next)
        : (level.face + g.step) % 4;
  return {
    at,
    face,
    next: g.stunned || g.song ? at : next,
    inactive: g.stunned > 0,
  };
}
export function solid(s: Scene, b: Board, i: number) {
  return s.tile[i] === "#" || (!b.door && s.tile[i] === "|");
}
export function plate(s: Scene, b: Board, i: number) {
  return (
    s.tile[i] === "!" &&
    ((i % s.size) + Math.floor(i / s.size) + b.beat) % 2 === 0
  );
}

// The cone is sampled at tile centres. Topiary and iron gates occlude the
// line, canals do not, velvet conceals just its own tile.
export function vision(s: Scene, b: Board, j: number) {
  const { at, face, inactive } = post(s, b, j);
  const danger: number[] = [];
  if (inactive || b.mist) return danger;
  const x = at % s.size,
    y = Math.floor(at / s.size);
  const reach = s.level.guards[j].reach;
  const ax = [1, 0, -1, 0][face],
    ay = [0, 1, 0, -1][face];
  for (let forward = 1; forward <= reach; forward++) {
    for (
      let side = -Math.floor(forward * 0.75);
      side <= Math.floor(forward * 0.75);
      side++
    ) {
      const dx = ax * forward + ay * side,
        dy = ay * forward + ax * side;
      if (x + dx < 0 || x + dx >= s.size || y + dy < 0 || y + dy >= s.size)
        continue;
      const i = at + dx + dy * s.size;
      if (s.tile[i] === "~" || s.tile[i] === "-") continue;
      let open = true;
      for (let k = 1; k <= forward; k++) {
        const point =
          Math.round(x + (dx * k) / forward) +
          s.size * Math.round(y + (dy * k) / forward);
        if (solid(s, b, point)) {
          open = false;
          break;
        }
      }
      if (open) danger.push(i);
    }
  }
  return danger;
}
export function threats(s: Scene, b: Board) {
  const danger = new Set<number>();
  b.guards.forEach((_, j) => vision(s, b, j).forEach((i) => danger.add(i)));
  return danger;
}
function tick(s: Scene, b: Board) {
  b.beat++;
  b.cooldown = b.cooldown.map((t) => Math.max(0, t - 1));
  b.energy.fill(2);
  const bump: number[] = [];
  b.guards.forEach((g, j) => {
    if (g.stunned > 0) g.stunned--;
    else if (g.song === 0) {
      const { at, next } = post(s, b, j);
      if (at === next || !b.crew.includes(next)) g.step++;
      else bump.push(next);
    }
    if (g.song > 0) g.song--;
  });
  return bump;
}
export function forecast(s: Scene, b: Board) {
  const next = structuredClone(b);
  const bump = tick(s, next),
    danger = threats(s, next);
  return { next, bump, danger };
}
export function exposure(s: Scene, b: Board) {
  const { next, bump, danger } = forecast(s, b);
  return b.crew.flatMap((at, who) =>
    plate(s, next, at) ||
    bump.includes(at) ||
    (!(who === 0 && b.veiled) && danger.has(at))
      ? [who]
      : [],
  );
}

export type Route = { path: number[]; risk: boolean };
export function pace(s: Scene, who: number) {
  return who === 0 || (who === 1 ? s.teo : s.iva) >= 4 ? 3 : 2;
}
export function routes(s: Scene, b: Board, who: number, skill: boolean) {
  const out = new Map<number, Route>();
  if (
    !b.energy[who] ||
    b.won ||
    b.alarm >= s.limit ||
    (skill && b.cooldown[who] > 0)
  )
    return out;
  const start = b.crew[who],
    danger = threats(s, b);
  const guards = b.guards.map((_, j) => post(s, b, j).at);
  const free = (i: number) =>
    !solid(s, b, i) &&
    s.tile[i] !== "~" &&
    !guards.includes(i) &&
    !b.crew.includes(i);
  if (skill) {
    for (let i = 0; i < s.tile.length; i++) {
      const r = distance(s, start, i);
      if (who === 0 && r <= 4 && free(i))
        out.set(i, { path: [i], risk: plate(s, b, i) });
      if (
        who === 1 &&
        r <= 5 &&
        (guards.includes(i) || (s.tile[i] === "|" && !b.door))
      )
        out.set(i, { path: [i], risk: false });
      if (who === 2 && affected(s, b, i).length)
        out.set(i, { path: [i], risk: false });
    }
    return out;
  }
  // There are at most three steps. Prefer a safe detour over a direct sprint.
  function walk(at: number, path: number[], risk: boolean) {
    if (path.length >= pace(s, who)) return;
    for (const i of neighbors(s, at)) {
      if (!free(i) || path.includes(i)) continue;
      const crossed =
        risk || plate(s, b, i) || (danger.has(i) && !(who === 0 && b.veiled));
      const old = out.get(i);
      if (
        old &&
        ((!old.risk && crossed) ||
          (old.risk === crossed && old.path.length <= path.length + 1))
      )
        continue;
      const more = path.concat(i);
      out.set(i, { path: more, risk: crossed });
      walk(i, more, crossed);
    }
  }
  walk(start, [], false);
  return out;
}
export function affected(s: Scene, b: Board, i: number) {
  return b.guards.flatMap((_, j) => {
    const { at } = post(s, b, j);
    return !s.level.guards[j].captain &&
      i !== at &&
      distance(s, i, at) <= (s.iva >= 2 ? 5 : 3)
      ? [j]
      : [];
  });
}
export function apply(s: Scene, source: Board, a: Action): Board | undefined {
  if (source.won || source.alarm >= s.limit) return;
  const b = structuredClone(source);
  if (a.kind === "end") {
    const seen = exposure(s, b);
    tick(s, b);
    b.veiled = false;
    b.mist = false;
    b.lead = -1;
    b.alarm += seen.length;
    return b;
  }
  const who = a.who;
  if (b.crew[who] === undefined) return;
  if (a.kind === "encore" || a.kind === "smoke") {
    if (b.duet !== "ready") return;
    b.duet = "spent";
    if (a.kind === "encore") {
      b.energy[who]++;
      b.cooldown[who] = 0;
    } else b.mist = true;
    return b;
  }
  if (a.kind === "kit") {
    if (b.used || s.letters < kitCost[s.kit]) return;
    if (s.kit === 0) {
      if (b.alarm === 0) return;
      b.alarm = Math.max(0, b.alarm - 2);
    }
    if (s.kit === 1) b.energy[who] += 2;
    if (s.kit === 2)
      b.guards.forEach((g) => (g.stunned = Math.max(1, g.stunned)));
    b.used = true;
    return b;
  }
  if (!("dest" in a)) return;
  const skill = a.kind === "skill",
    dest = a.dest,
    route = routes(s, b, who, skill).get(dest);
  if (!route) return;
  b.energy[who]--;
  if (skill) {
    if (b.duet === "empty" && b.lead !== -1 && b.lead !== who) b.duet = "ready";
    b.lead = who;
    b.cooldown[who] = 3;
    if (who === 0) b.veiled = true;
    if (who === 1) {
      if (s.tile[dest] === "|") b.door = true;
      else
        b.guards.forEach((g, j) => {
          if (post(s, b, j).at === dest) g.stunned = 2;
        });
    }
    if (who === 2) {
      for (const j of affected(s, b, dest)) {
        b.guards[j].song = 2;
        b.guards[j].lure = dest;
      }
    }
  }
  if (!skill || who === 0) {
    b.crew[who] = dest;
    if (route.risk) b.alarm++;
    for (const i of route.path) {
      if (s.tile[i] === "+") b.door = true;
      if (s.tile[i] === "$") b.letter = true;
      if (s.tile[i] === "*" && !b.taken.includes(i)) b.taken.push(i);
    }
    if (
      b.alarm < s.limit &&
      b.taken.length === s.targets.length &&
      b.crew.includes(s.boat)
    )
      b.won = true;
  }
  return b;
}
