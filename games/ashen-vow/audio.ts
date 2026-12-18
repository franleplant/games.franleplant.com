import {
  gameAudio,
  gameOutput,
  releaseGameAudio,
} from "../../src/audio-session.ts";
import type { State } from "./sim.ts";

let context: AudioContext | undefined;
let noise: AudioBuffer | undefined;

export function enable(on: boolean) {
  if (!on) {
    releaseGameAudio();
    context = undefined;
    return;
  }
  context = gameAudio();
  if (context && !noise) {
    noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const channel = noise.getChannelData(0);
    for (let i = 0; i < channel.length; i++) channel[i] = Math.random() * 2 - 1;
  }
}

function note(
  start: number,
  end: number,
  length: number,
  volume: number,
  delay = 0,
  wave: OscillatorType | "noise" = "sine",
  attack = 0.009,
) {
  const ctx = context;
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const envelope = ctx.createGain();
  envelope.gain.setValueAtTime(0, t);
  envelope.gain.linearRampToValueAtTime(volume, t + attack);
  envelope.gain.exponentialRampToValueAtTime(0.0001, t + length);
  envelope.connect(gameOutput(ctx));
  if (wave === "noise") {
    const source = ctx.createBufferSource();
    source.buffer = noise!;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(start, t);
    filter.frequency.exponentialRampToValueAtTime(end, t + length);
    source.connect(filter).connect(envelope);
    source.start(t);
    source.stop(t + length);
  } else {
    const osc = ctx.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(start, t);
    osc.frequency.exponentialRampToValueAtTime(end, t + length);
    osc.connect(envelope);
    osc.start(t);
    osc.stop(t + length);
  }
}

export function chime(win = true) {
  const tones = win ? [293.66, 440, 587.33, 880] : [220, 164.8, 146.83, 73.42];
  tones.forEach((f, i) => {
    note(f, f, 1.45, 0.079, i * 0.107);
    note(f * 2.01, f * 2, 1, 0.025, i * 0.107);
  });
}

export function score(s: State) {
  if (!context) return;
  if (s.tick % 60 === 1) {
    const bar = Math.floor(s.tick / 60) % 8;
    const root = [73.42, 73.42, 58.27, 65.41, 73.42, 87.31, 58.27, 55][bar];
    for (const pitch of [1, 1.506, 2.003]) {
      note(root * pitch, root * pitch * 0.996, 4.8, 0.044, 0, "triangle", 0.72);
    }
    note(root * 4, root * 4, 3, 0.036, 0.38);
  }
  if (s.tick % 30 === 0) note(110, 39, 0.55, 0.096);
  const seen = new Set<number>();
  for (const e of s.effects) {
    if (seen.has(e.kind)) continue;
    seen.add(e.kind);
    switch (e.kind) {
      case 1:
        note(5800, 340, 0.2, 0.17, 0, "noise", 0.034);
        note(186, 52, 0.19, 0.105, 0.033);
        if (e.value < 0) note(1340, 1280, 0.4, 0.049, 0.03);
        break;
      case 3:
        note(230, 64, 0.45, 0.24, 0, "triangle", 0.28);
        break;
      case 4:
        note(1300, 8000, 0.68, 0.19, 0, "noise", 0.15);
        for (let i = 0; i < 6; i++)
          note(950 + i * 255, 950 + i * 255, 0.6, 0.046, i * 0.05);
        break;
      case 5:
        for (let i = 0; i < 4; i++)
          note(9800, 160, 0.28, 0.42, i * 0.069, "noise");
        note(135, 33, 0.9, 0.23);
        break;
      case 6:
        chime();
        break;
      case 7:
        note(170, 27, 0.82, 0.4);
        note(1400, 60, 0.95, 0.54, 0, "noise");
        break;
      case 9:
        note(95, 50, 0.19, 0.11);
        break;
    }
  }
}
