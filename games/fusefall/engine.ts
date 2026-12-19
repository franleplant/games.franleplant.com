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
  rush_start(course: number): void;
  rush_limit(course: number): number;
  rush_gold(course: number): number;
  rush_medal(): number;
  run_inputs(): number;
  load_run(ticks: number): number;
  ghost_pose(): number;
  ghost_split(stars: number): number;
  forecast(): number;
  advance(flags: number, one: number, two: number, three: number, four: number): number;
  alive(): number;
  replay_inputs(): number;
  replay(seat: number, steps: number): void;
  score(): number;
  tally(): number;
  champion(one: number, two: number, three: number, four: number): number;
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
  readonly wasm: ArenaExports;
  private readonly data: Uint8Array<ArrayBuffer>;

  constructor(module: WebAssembly.Module) {
    this.wasm = new WebAssembly.Instance(module).exports as ArenaExports;
    if (this.wasm.size() !== bytes) throw new Error("Incompatible Fusefall engine");
    this.data = new Uint8Array(this.wasm.memory.buffer, this.wasm.state(), bytes);
  }

  reset(seed: number, botMask: number, difficulty: number) {
    this.wasm.reset(seed, botMask, Math.max(0, Math.min(2, difficulty)));
  }

  rush(course: number, replay?: Uint8Array) {
    if (!Number.isInteger(course) || course < 0 || course > 2)
      throw new RangeError("Unknown course");
    this.wasm.rush_start(course);
    if (!replay?.length || replay.length > this.rushLimit(course)) return 0;
    new Uint8Array(this.wasm.memory.buffer, this.wasm.run_inputs(), replay.length).set(replay);
    return this.wasm.load_run(replay.length);
  }

  winningRun() {
    const medal = this.wasm.rush_medal();
    if (!medal) return;
    const ticks = this.data[4] + 256 * this.data[5];
    const inputs = new Uint8Array(this.wasm.memory.buffer, this.wasm.run_inputs(), ticks).slice();
    return { inputs, medal };
  }

  ghost() {
    const at = this.wasm.ghost_pose();
    if (at) return this.decodePlayer(new Uint8Array(this.wasm.memory.buffer, at, stride), 0);
  }

  rushLimit(course: number) {
    return this.wasm.rush_limit(course);
  }

  rushGold(course: number) {
    return this.wasm.rush_gold(course);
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

  private decodePlayer(d: Uint8Array, i: number): Player {
    return {
      x: d[i + 1] + d[i] / 256,
      z: d[i + 3] + d[i + 2] / 256,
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
    };
  }

  player(seat: number) {
    return this.decodePlayer(this.data, playersAt + seat * stride);
  }

  read(): Frame {
    const d = this.data;
    const players = [this.player(0), this.player(1), this.player(2), this.player(3)];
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
    const memory = this.wasm.memory.buffer;
    const forecast = new Uint8Array(memory, this.wasm.forecast(), cells * 2).slice();
    return {
      rush: d[10],
      stars: d[11],
      forecast: {
        eta: forecast.subarray(0, cells),
        direction: new Int8Array(forecast.buffer, cells, cells),
      },
      tick: d[4] + 256 * d[5],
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
