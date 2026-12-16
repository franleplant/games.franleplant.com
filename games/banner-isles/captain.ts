import { choices, next, sail, winner, type Position, type Chart, type Move } from "./game.ts";

// Score from red's perspective. A fleet can threaten several neighbours,
// but can only take one, so count the best opening per port.
function value(map: Chart, state: Position) {
  const result = winner(state);
  if (result !== null) return result === 0 ? 0 : result === 2 ? 10000 : -10000;
  let sum = 0;
  for (const [id, island] of state.islands.entries()) {
    if (!island.owner) continue;
    const sign = island.owner === 2 ? 1 : -1;
    const active = state.side === island.owner;
    let opening = 0,
      frontier = false;
    for (const dest of map.links[id]) {
      const target = state.islands[dest];
      if (target.owner === island.owner) continue;
      frontier = true;
      const edge = island.ships - target.ships - 1;
      if (edge <= 0) continue;
      opening = Math.max(
        opening,
        target.kind === "castle" ? 60 : (target.owner ? 6 : 2) + Math.min(2, edge * 0.4),
      );
    }
    const economy = island.kind === "mill" ? 4 : 0;
    sum +=
      sign *
      (10 + economy + island.ships * (frontier ? 0.95 : 0.55) + opening * (active ? 1 : 0.4));
  }
  return sum;
}

type Plan = { orders: Move[]; end: Position; score: number };
function plans(map: Chart, start: Position) {
  const result: Plan[] = [];
  function consider(pos: Position, orders: Move[]) {
    const end = next(pos);
    result.push({ orders, end, score: value(map, end) });
    if (winner(pos) !== null) return;
    for (const move of choices(map, pos)) consider(sail(map, pos, move), [...orders, move]);
  }
  consider(start, []);
  return result;
}

// The admiral looks ahead through the player's best reply. All levels
// can hold position instead of exposing a vulnerable castle.
export function ordersFor(map: Chart, start: Position, level: number, random = Math.random) {
  if (level === 0) {
    const orders: Move[] = [];
    let state = start;
    while (!winner(state)) {
      const ranked = choices(map, state)
        .map((move) => {
          const target = state.islands[move.to];
          const priority =
            target.owner === 2 ? 0 : target.kind === "castle" ? 10 : target.owner === 1 ? 1.3 : 1;
          return { move, rank: priority + random() };
        })
        .sort((a, b) => b.rank - a.rank);
      if (!ranked.length || (ranked[0].rank < 1 && random() < 0.4)) break;
      orders.push(ranked[0].move);
      state = sail(map, state, ranked[0].move);
    }
    return orders;
  }
  let options = plans(map, start);
  if (level === 2) {
    const seen = new Set<string>();
    options.sort((a, b) => b.score - a.score);
    options = options
      .filter((p) => {
        const key = p.end.islands.map((i) => i.owner * 1000 + i.ships).join(",");
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 18);
    for (const option of options) {
      if (winner(option.end) !== null) continue;
      const reply = plans(map, option.end).reduce((worst, p) => Math.min(worst, p.score), Infinity);
      option.score = reply * 0.85 + option.score * 0.15;
    }
  }
  for (const plan of options) {
    if (Math.abs(plan.score) < 9000) plan.score += random() * (level === 2 ? 1 : 28);
  }
  return options.sort((a, b) => b.score - a.score)[0].orders;
}
