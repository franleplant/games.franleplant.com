import * as wasm from "./wasm.ts";

type StoragePort = Pick<Storage, "getItem" | "setItem">;
type Progress = { kills: number; stage: number };

export function rootOf(id: number) {
  wasm.ensureWasm();
  return wasm.rootOf(id);
}

export function mastery(storage?: StoragePort) {
  wasm.ensureWasm();
  return bindMastery(new wasm.Mastery(storage as Storage | undefined));
}

// The talent dialog and run progression share the same Rust book.
export function bindMastery(book: wasm.Mastery) {
  function stats() {
    const stats = book.stats();
    const { xp, level, progress, goal, points, ranks } = stats;
    stats.free();
    return { xp, level, progress, goal, points, ranks: Array.from(ranks) };
  }
  return {
    stats,
    earn: ({ kills, stage }: Progress, seed: number) =>
      book.earn(kills, stage, seed),
    runXP: ({ kills, stage }: Progress) => wasm.runXP(kills, stage),
    learn: (id: number) => Number.isInteger(id) && book.learn(id),
    refund: (id: number) => Number.isInteger(id) && book.refund(id),
    sync: () => book.sync(),
  };
}
