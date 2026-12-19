import { W, H, type Frame, type Bomb, type Player } from "./types.ts";

export const DASH_TICKS = 90,
  FUSE_TICKS = 72,
  FIRE_TICKS = 14;
export const FALL_TICK = 1950,
  WARNING_TICKS = 90;

type ArenaExports = {
  memory: WebAssembly.Memory;
  state(): number;
  size(): number;
  reset(seed: number, bots: number, level: number): void;
  step(p1: number, p2: number, p3: number, p4: number): void;
};

// repr(C) layout of Arena. The snapshot also contains the RNG, held bot
// directions, action buffers, fire owners and timers needed to resume a tick.
const playersAt = 12,
  stride = 20,
  bombsAt = playersAt + stride * 4;
const tilesAt = bombsAt + 12 * 4,
  cells = W * H,
  bytes = tilesAt + 5 * cells + 1;

export class Engine {
  private readonly wasm: ArenaExports;
  private readonly data: Uint8Array<ArrayBuffer>;

  constructor(module: WebAssembly.Module) {
    this.wasm = new WebAssembly.Instance(module).exports as ArenaExports;
    if (this.wasm.size() !== bytes) throw new Error("Incompatible Fusefall engine");
    this.data = new Uint8Array(this.wasm.memory.buffer, this.wasm.state(), bytes);
  }

  reset(seed: number, botMask: number, difficulty: number) {
    this.wasm.reset(seed, botMask, Math.max(0, Math.min(2, difficulty)));
  }

  setBots(mask: number) {
    this.data[7] = mask & 15;
  }

  step(inputs: readonly number[]) {
    this.wasm.step(inputs[0], inputs[1], inputs[2], inputs[3]);
  }

  snapshot(): Uint8Array<ArrayBuffer> {
    return this.data.slice();
  }

  restore(snapshot: Uint8Array) {
    if (snapshot.length !== bytes || snapshot[9] !== 1)
      throw new Error("Incompatible Fusefall snapshot");
    this.data.set(snapshot);
  }

  read(): Frame {
    const d = this.data;
    const word = (i: number) => d[i] + 256 * d[i + 1];
    const players: Player[] = [];
    for (let i = playersAt; i < bombsAt; i += stride) {
      players.push({
        x: word(i) / 256,
        z: word(i + 2) / 256,
        dir: d[i + 4],
        moving: !!d[i + 5],
        alive: !!d[i + 6],
        shield: !!d[i + 7],
        dash: d[i + 8],
        dashing: !!d[i + 9],
        invulnerable: d[i + 10],
        range: d[i + 11],
        stock: d[i + 12],
        speed: d[i + 13],
        kills: d[i + 14],
      });
    }
    const bombs: Bomb[] = [];
    for (let i = bombsAt; i < tilesAt; i += 4) {
      if (d[i + 1])
        bombs.push({
          cell: d[i],
          fuse: d[i + 1],
          owner: d[i + 2],
          range: d[i + 3],
        });
    }
    const grid = (index: number) => d.slice(tilesAt + index * cells, tilesAt + (index + 1) * cells);
    return {
      tick: word(4),
      winner: (d[6] << 24) >> 24,
      tiles: grid(0),
      items: grid(1),
      fire: grid(2),
      warning: grid(3),
      players,
      bombs,
    };
  }
}
