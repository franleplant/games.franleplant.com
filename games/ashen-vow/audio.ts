import {
  gameAudio,
  gameOutput,
  releaseGameAudio,
} from "../../src/audio-session.ts";
import * as audio from "./pkg/ashen_vow.js";
import type { State } from "./sim.ts";
import { ensureWasm } from "./wasm.ts";

ensureWasm();

export function enable(on: boolean) {
  if (!on) {
    releaseGameAudio();
    audio.enable(false);
    return;
  }
  const ctx = gameAudio();
  if (ctx) audio.enable(true, ctx, gameOutput(ctx));
}

export function chime(win = true) {
  audio.chime(win);
}

export function denied() {
  audio.denied();
}

export function challenge(keeper: number) {
  audio.challenge(keeper);
}

export function score(s: State, delays: readonly number[] = []) {
  audio.score(s, delays.length ? Float64Array.from(delays) : undefined);
}
