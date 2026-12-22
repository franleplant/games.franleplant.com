import { initSync, resetBattle, type InitOutput } from "./pkg/ashen_vow.js";
import { fx, type Effect } from "./sim.ts";
export * from "./pkg/ashen_vow.js";

let instance: InitOutput | undefined;
export function ensureWasm() {
  if (instance) return instance;
  // Keep esbuild's binary loader synchronous without importing a .wasm
  // module in Node, where tests read the same bytes from disk.
  const bytes: Uint8Array<ArrayBuffer> =
    typeof process !== "undefined" && process.versions?.node
      ? process
          .getBuiltinModule("node:fs")
          .readFileSync(new URL("./pkg/ashen_vow_bg.wasm", import.meta.url))
      : require("./pkg/ashen_vow_bg.wasm");
  return (instance = initSync({ module: bytes }));
}

// sim.ts owns a separate engine per run. Use the package's battle as a
// scratch frame for Rust queries on snapshots, never the live engine.
export const header = 48,
  stride = 19,
  eventOffset = header + 20 * stride,
  outcomeOffset = eventOffset + 1 + 128 * 5;
let address: number | undefined;
export function snapshot(effects?: Effect[]) {
  const { memory } = ensureWasm();
  address ??= resetBattle(1, 0);
  // Allocations between calls can replace the Wasm memory buffer.
  const frame = new Int32Array(memory.buffer, address, outcomeOffset + 13);
  if (effects) {
    if (effects.length > 128) throw new RangeError("Too many combat effects");
    let i = eventOffset;
    frame[i++] = effects.length;
    for (const { kind, x, target, damage, id } of effects) {
      // Spark.kind is a Rust enum. Only write valid discriminants.
      if (!Number.isInteger(kind) || kind < fx.cut || kind > fx.fang)
        throw new RangeError("Unknown combat effect");
      frame.set([kind, x, target, damage, id], i);
      i += 5;
    }
  }
  return frame;
}
