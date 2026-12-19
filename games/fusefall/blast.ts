import { W, H, CRATE, ROCK, VOID, type Frame } from "./types.ts";

// First future blast per cell. A burning crate still blocks every ray in
// that tick, including rays from bombs caught in the same chain.
export function blastForecast({ bombs, tiles, warning }: Pick<Frame, "bombs" | "tiles" | "warning">) {
  const eta = new Uint8Array(W * H);
  const direction = new Int8Array(W * H);
  const pending = bombs.slice();
  const falls = (cell: number, tick: number) => warning[cell] && warning[cell] <= tick;
  const fuse = (i: number) => eta[pending[i].cell] || pending[i].fuse;
  while (pending.length) {
    // A blast may have shortened other fuses since the previous iteration.
    let next = 0;
    for (let i = 1; i < pending.length; i++) if (fuse(i) < fuse(next)) next = i;
    const tick = fuse(next);
    const [bomb] = pending.splice(next, 1);
    if (falls(bomb.cell, tick)) continue;
    eta[bomb.cell] = tick;
    direction[bomb.cell] = 0;
    for (const step of [-W, W, -1, 1]) {
      let cell = bomb.cell;
      for (let distance = 1; distance <= bomb.range; distance++) {
        cell += step;
        if (
          cell < 0 ||
          cell >= tiles.length ||
          (Math.abs(step) === 1 && Math.floor(cell / W) !== Math.floor(bomb.cell / W))
        )
          break;
        if (tiles[cell] === ROCK || tiles[cell] === VOID || falls(cell, tick)) break;
        if (!eta[cell]) {
          eta[cell] = tick;
          direction[cell] = step;
        }
        if (tiles[cell] === CRATE && eta[cell] === tick) break;
      }
    }
  }
  return { eta, direction };
}
