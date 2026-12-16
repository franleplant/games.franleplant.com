export type Side = 1 | 2;
export type Kind = "castle" | "mill" | "port" | "grove" | "peak";
export type Island = { owner: Side | 0; ships: number; kind: Kind };
export type Point = { x: number; y: number };
export type Chart = {
  name: string;
  points: Point[];
  initial: Island[];
  links: number[][];
};
export type Move = { from: number; to: number };
export type Position = {
  islands: Island[];
  side: Side;
  round: number;
  used: number[];
  moves: number;
};
export const rounds = 10;
export const actions = 2;
export const rival = (side: Side): Side => (side === 1 ? 2 : 1);
export const bonus = (isle: Island) => isle.kind === "castle" || isle.kind === "mill";

// The two coasts are rotationally symmetric. Connections are listed for
// the western half and mirrored, so both players have the same routes.
function chart(
  name: string,
  west: [number, number, Kind, number, number[]][],
  center = false,
): Chart {
  const n = west.length * 2 + Number(center);
  const points: Point[] = [],
    initial: Island[] = [];
  const links = Array.from({ length: n }, (): number[] => []);
  function connect(a: number, b: number) {
    if (links[a].includes(b)) return;
    links[a].push(b);
    links[b].push(a);
  }
  west.forEach(([x, y, kind, ships, routes], id) => {
    const other = n - id - 1;
    points[id] = { x, y };
    points[other] = { x: 1320 - x, y: 600 - y };
    initial[id] = { kind, ships, owner: id < 3 ? 1 : 0 };
    initial[other] = { kind, ships, owner: id < 3 ? 2 : 0 };
    for (const dst of routes) {
      connect(id, dst);
      connect(other, n - 1 - dst);
    }
  });
  if (center) {
    points[west.length] = { x: 660, y: 300 };
    initial[west.length] = { kind: "mill", ships: 4, owner: 0 };
  }
  return { name, points, initial, links };
}

// Coordinates refer to the shoreline. The central lane runs left to right.
export const charts = [
  chart("Windward Bay", [
    [111, 290, "castle", 8, [1, 2, 4]],
    [210, 96, "port", 5, [3, 4]],
    [202, 482, "grove", 4, [4, 5]],
    [444, 126, "peak", 2, [4, 6, 7]],
    [338, 314, "port", 4, [5, 7]],
    [422, 505, "port", 1, [7, 9]],
    [651, 86, "mill", 3, [7, 8, 10]],
    [545, 293, "grove", 1, [8, 9]],
  ]),
  chart("Twin Straits", [
    [109, 300, "castle", 9, [1, 2, 4]],
    [247, 115, "port", 6, [3, 4]],
    [197, 491, "grove", 5, [4, 5]],
    [487, 86, "mill", 4, [6, 8]],
    [311, 310, "peak", 2, [6]],
    [528, 509, "port", 2, [6, 10]],
    [543, 276, "port", 2, [7]],
  ]),
  chart(
    "Crown Sound",
    [
      [99, 300, "castle", 8, [1, 2, 4]],
      [174, 102, "port", 4, [3]],
      [221, 491, "grove", 5, [5]],
      [417, 95, "grove", 1, [4, 6, 7]],
      [304, 282, "mill", 4, [5, 7]],
      [426, 480, "peak", 3, [7, 10]],
      [661, 120, "port", 2, [8, 11]],
      [485, 309, "port", 2, [8]],
    ],
    true,
  ),
];

export function start(map: Chart): Position {
  return { islands: map.initial, side: 1, round: 1, moves: 0, used: [] };
}
export function score(state: Position, side: Side) {
  const owned = state.islands.filter((i) => i.owner === side);
  return { count: owned.length, ships: owned.reduce((sum, i) => sum + i.ships, 0) };
}
export function ready(state: Position, id: number) {
  const i = state.islands[id];
  return state.moves < actions && i.owner === state.side && i.ships > 1 && !state.used.includes(id);
}
export function canSail(map: Chart, state: Position, from: number, to: number) {
  const dest = state.islands[to];
  return (
    ready(state, from) &&
    map.links[from].includes(to) &&
    (dest.owner === state.side || state.islands[from].ships - 1 > dest.ships)
  );
}
export function choices(map: Chart, state: Position) {
  const moves: Move[] = [];
  for (const [from, links] of map.links.entries()) {
    if (!ready(state, from)) continue;
    for (const to of links) if (canSail(map, state, from, to)) moves.push({ from, to });
  }
  return moves;
}
export function sail(map: Chart, state: Position, { from, to }: Move): Position {
  if (!canSail(map, state, from, to)) throw new Error("Illegal sailing order");
  const islands = state.islands.slice();
  const source = islands[from],
    target = islands[to];
  const capture = target.owner !== state.side;
  islands[from] = { ...source, ships: 1 };
  islands[to] = {
    ...target,
    owner: state.side,
    ships: source.ships - 1 + target.ships * (capture ? -1 : 1),
  };
  const used = [...state.used, from];
  if (capture) used.push(to);
  return { ...state, islands, used, moves: state.moves + 1 };
}
export function next(state: Position): Position {
  const side = rival(state.side);
  const round = state.round + (side === 1 ? 1 : 0);
  const islands = state.islands.map((i) => {
    if (i.owner !== side || round > rounds || round === 1 || i.ships >= 12) return i;
    return { ...i, ships: Math.min(12, i.ships + (bonus(i) ? 2 : 1)) };
  });
  return { islands, side, moves: 0, round, used: [] };
}
export function winner(state: Position): Side | 0 | null {
  if (state.islands[0].owner === 2) return 2;
  if (state.islands.at(-1)!.owner === 1) return 1;
  if (state.round <= rounds) return null;
  const a = score(state, 1),
    b = score(state, 2);
  const lead = a.count - b.count || a.ships - b.ships;
  return lead === 0 ? 0 : lead > 0 ? 1 : 2;
}
