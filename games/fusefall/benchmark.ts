// node games/fusefall/benchmark.ts [rooms] [simulated seconds per case]
import { readFileSync } from "node:fs";
import { Engine } from "./engine.ts";
import { advance } from "./match.ts";
import { BOMB, DASH, DOWN, HZ, LEFT, RIGHT, UP } from "./types.ts";

const count = Number(process.argv[2] ?? 128);
const seconds = Number(process.argv[3] ?? 90);
if (
  !Number.isInteger(count) ||
  count < 1 ||
  count > 1024 ||
  !Number.isInteger(seconds) ||
  seconds < 1 ||
  seconds > 300
) {
  throw new Error("Expected 1–1024 rooms and 1–300 simulated seconds");
}

const module = new WebAssembly.Module(readFileSync(new URL("engine.wasm", import.meta.url)));
const rooms = Array.from({ length: count }, () => ({
  game: new Engine(module),
  packet: new Uint8Array(9),
  tick: 0,
}));
const memory = new WebAssembly.Instance(module).exports.memory as WebAssembly.Memory;
console.log(
  `Node ${process.version} ${process.platform}/${process.arch}, ${count} rooms, ${seconds}s at ${HZ} Hz per case`,
);
console.log(
  `Per room: ${memory.buffer.byteLength} B initial Wasm linear memory, ${rooms[0].game.snapshot().byteLength} B snapshot`,
);

// Run the same two-step packet and frame read as the room server, as fast
// as possible on one thread. Alternate bombing the two exits, then retreat.
const routes = [
  [RIGHT, LEFT, DOWN, UP],
  [LEFT, RIGHT, UP, DOWN],
  [LEFT, RIGHT, DOWN, UP],
  [RIGHT, LEFT, UP, DOWN],
];
function scriptedInput(tick: number, seat: number, room: number) {
  const cycle = 112 + 2 * ((room + seat * 3) % 9);
  const turn = tick % cycle;
  const lane = Math.floor(tick / cycle) % 2 === 0 ? 0 : 2;
  const route = routes[seat];
  if (turn < 16) return route[lane];
  if (turn < 32) return route[lane + 1] | (turn === 16 ? BOMB : 0);
  if (turn < 38) return route[2 - lane] | (turn === 32 ? DASH : 0);
  if (turn >= cycle - 20) return route[3 - lane];
  return 0;
}
function run(mask: number, batches: number) {
  let seed = 1,
    steps = 0,
    finished = 0;
  for (const room of rooms) {
    room.game.reset(seed++, mask, 1);
    room.tick = 0;
    room.packet.fill(0);
    room.packet[0] = mask;
  }
  const times: number[] = [];
  const start = performance.now();
  for (let batch = 0; batch < batches; batch++) {
    const begin = performance.now();
    for (let index = 0; index < rooms.length; index++) {
      const room = rooms[index];
      const { game, packet, tick } = room;
      for (let i = 0; i < 4; i++) {
        if (mask & (1 << i)) continue;
        packet[i + 1] = scriptedInput(tick, i, index);
      }
      const frame = advance(game, packet);
      steps += frame.tick - tick;
      room.tick = frame.tick;
      if (frame.winner !== -2) {
        finished++;
        game.reset(seed++, mask, 1);
        room.tick = 0;
      }
    }
    times.push(performance.now() - begin);
  }
  const elapsed = performance.now() - start;
  const rate = (steps * 1000) / elapsed;
  times.sort((a, b) => a - b);
  return {
    steps,
    finished,
    ms: elapsed.toFixed(1),
    "steps/s": Math.round(rate),
    "30 Hz headroom": (rate / (count * HZ)).toFixed(2) + "x",
    "p95 batch ms": times[Math.ceil(times.length * 0.95) - 1].toFixed(2),
  };
}

const results = [];
for (const [bots, mask] of [
  [0, 0],
  [3, 14],
  [4, 15],
]) {
  run(mask, 45);
  results.push({ scripted: 4 - bots, bots, ...run(mask, (seconds * HZ) / 2) });
}
console.table(results);
console.log(
  "Each batch advances every room by up to two ticks. Headroom compares measured steps/s with rooms × 30.",
);
console.log(
  "Local CPU only. Excludes network, Worker timers, Durable Object isolation, compilation and startup.",
);
