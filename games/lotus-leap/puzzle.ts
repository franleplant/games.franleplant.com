// Each pad holds the number of departures it can still support.
// Dots are water. Gold pads take two visits. Violet pads force an exit.
export const arrows = ["↑", "→", "↓", "←"];
const directions = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

export type Pond = ReturnType<typeof pond>;
export type State = { at: number; pads: number[] };

export function pond(map: string) {
  const rows = map.split("/");
  const width = rows[0].length;
  const tiles = rows.join("");
  const at = tiles.indexOf("F");
  const goal = tiles.indexOf("L");
  const pads: number[] = Array.from(tiles, (t) => (t === "." ? 0 : t === "2" ? 2 : 1));
  const lanes = pads.map((_, i) =>
    directions.map(([dx, dy], d) => {
      const line: number[] = [];
      if (arrows.includes(tiles[i]) && tiles[i] !== arrows[d]) return line;
      let x = (i % width) + dx;
      let y = Math.floor(i / width) + dy;
      while (x >= 0 && x < width && y >= 0 && y < rows.length) {
        line.push(y * width + x);
        x += dx;
        y += dy;
      }
      return line;
    }),
  );
  return { width, height: rows.length, tiles, goal, lanes, start: { at, pads } };
}

export function remaining(state: State) {
  return state.pads.reduce((a, b) => a + b, 0) - 1;
}

export function moves(level: Pond, state: State) {
  const last = remaining(state) === 1;
  return level.lanes[state.at].map((line) => {
    const next = line.find((i) => state.pads[i]);
    return next === level.goal && !last ? undefined : next;
  });
}

export function hop(state: State, to: number): State {
  const pads = state.pads.slice();
  pads[state.at]--;
  return { at: to, pads };
}

// Find the next winning move, or indicate that this position needs an undo.
export function hint(level: Pond, state: State): number | undefined {
  const dead = new Set<string>();
  function search(s: State): number | undefined {
    const key = s.at + "/" + s.pads.join("");
    if (dead.has(key)) return;
    for (const next of moves(level, s)) {
      if (next === undefined) continue;
      if (next === level.goal || search(hop(s, next)) !== undefined) return next;
    }
    dead.add(key);
  }
  return search(state);
}
