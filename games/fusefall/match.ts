import type { Engine } from "./engine.ts";
import { BOMB, DASH } from "./types.ts";

export const names = ["Kiri", "Pip", "Sol", "Vesper"];
export const goal = 2;
export const countdown = 2400,
  ceremony = 3300;
export const protocol = "fusefall.v1";
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const roomPattern = /^[A-HJ-NP-Z2-9]{6}$/;
export const makeCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => alphabet[n & 31]).join("");
export const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

export type Score = { round: number; wins: number[]; kos: number[]; seconds: number };
export function newScore(): Score {
  return { round: 1, wins: [0, 0, 0, 0], kos: [0, 0, 0, 0], seconds: 0 };
}
export function tally({ wasm }: Engine, score: Score): Score {
  const totals = new Uint32Array(wasm.memory.buffer, wasm.score(), 9);
  totals.set(score.wins);
  totals.set(score.kos, 4);
  totals[8] = score.seconds;
  if (!wasm.tally()) throw new Error("Round is still running");
  return {
    round: score.round,
    wins: Array.from(totals.subarray(0, 4)),
    kos: Array.from(totals.subarray(4, 8)),
    seconds: totals[8],
  };
}
export function champion({ wasm }: Engine, { wins }: Score) {
  return wasm.champion(wins[0], wins[1], wins[2], wins[3]);
}
export type RoomStatus =
  | { phase: "lobby" | "results"; seat: number; present: number; ready: number; score: Score }
  | { phase: "round"; seed: number; bots: number; round: number }
  | { phase: "break"; score: Score; winner: number }
  | { phase: "error"; reason: string };

// Ordered WebSockets guarantee no missing turns. Each server packet carries
// the bot mask, the four accepted inputs and their sequence numbers. The
// worker only needs the result. Client code reads a frame after advancement.
export function advance({ wasm }: Engine, packet: Uint8Array) {
  return wasm.advance(packet[0], packet[1], packet[2], packet[3], packet[4]);
}
// Preserve a brief direction tap or the direction at dash press even if the
// key has already been released when we package the next pair of ticks.
export function combine(previous: number, keys: number) {
  const dir = previous & DASH ? previous & 15 : keys & 15 || previous & 15;
  return dir | ((previous | keys) & (BOMB | DASH));
}
export class Controls {
  inputs = new Uint8Array(4);
  private queued = new Uint8Array(4);
  sequences = new Uint8Array(4);
  last = [0, 0, 0, 0];
  receive(seat: number, data: ArrayBuffer, now: number) {
    if (data.byteLength !== 2) return;
    const [keys, sequence] = new Uint8Array(data);
    const d = keys & 15;
    if (keys > 63 || d & (d - 1)) return;
    this.last[seat] = now;
    this.queued[seat] = combine(this.queued[seat], keys);
    this.inputs[seat] = keys & 15;
    this.sequences[seat] = sequence;
  }
  packet(now: number, bots: number, fast: boolean) {
    const bytes = new Uint8Array(9);
    bytes[0] = bots | (fast ? 128 : 0);
    for (let i = 0; i < 4; i++) {
      if (now - this.last[i] > 1200 || bots & (1 << i)) this.inputs[i] = this.queued[i] = 0;
      bytes[i + 1] = this.queued[i] || this.inputs[i];
      bytes[i + 5] = this.sequences[i];
      this.queued[i] = 0;
    }
    return bytes;
  }
}
