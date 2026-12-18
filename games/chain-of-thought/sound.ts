import { gameAudio, gameOutput, releaseGameAudio } from "../../src/audio-session.ts";
import type { Effect } from "./combat.ts";

let ctx: AudioContext | undefined;
let noise: AudioBuffer | undefined;
let next = 0;
let step = 0;
export function audio(enabled: boolean) {
  if (!enabled) {
    ctx = undefined;
    releaseGameAudio();
    return;
  }
  ctx = gameAudio();
  if (ctx && !noise) {
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }
}
function voice(input: AudioNode, start: number, duration: number, volume: number) {
  if (!ctx) return;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, start);
  g.gain.linearRampToValueAtTime(volume, start + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  input.connect(g).connect(gameOutput(ctx));
}
function note(
  hz: number,
  end: number,
  duration: number,
  volume: number,
  type: OscillatorType = "sine",
  delay = 0,
) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(hz, t);
  osc.frequency.exponentialRampToValueAtTime(end, t + duration * 0.75);
  voice(osc, t, duration, volume);
  osc.start(t);
  osc.stop(t + duration);
}
function noiseHit(hz: number, end: number, duration: number, volume: number, delay = 0) {
  if (!ctx || !noise) return;
  const t = ctx.currentTime + delay;
  const n = ctx.createBufferSource(),
    filter = ctx.createBiquadFilter();
  n.buffer = noise;
  filter.type = "bandpass";
  filter.Q.value = 0.89;
  filter.frequency.setValueAtTime(hz, t);
  filter.frequency.exponentialRampToValueAtTime(end, t + duration * 0.69);
  n.connect(filter);
  voice(filter, t, duration, volume);
  n.start(t);
  n.stop(t + duration);
}
export function sound(e: Effect) {
  switch (e.kind) {
    case "mark": {
      const pitch = [0, 440, 554, 659, 880, 987, 1318][e.size];
      note(pitch * 1.1, pitch, 0.22, 0.078);
      note(pitch * 2, pitch * 2, 0.12, 0.033);
      if (e.angle) note(pitch * 1.5, pitch * 1.5, 0.4, 0.072, "triangle", 0.045);
      break;
    }
    case "kill":
    case "impact":
    case "armor":
      noiseHit(1400, 9800, 0.17, 0.48);
      noiseHit(720, 132, 0.37, 0.41);
      note(162, 29, 0.32, 0.38);
      note(e.kind === "armor" ? 3065 : 1640, 957, 0.55, 0.049, "triangle");
      note(6790, 2800, 0.39, 0.024);
      break;
    case "pulse":
      noiseHit(6000, 75, 0.99, 0.6);
      note(294, 26, 1.6, 0.56);
      note(88, 43, 0.87, 0.14, "sawtooth");
      break;
    case "dodge":
      noiseHit(500, 5400, 0.24, 0.25);
      break;
    case "echo":
      note(610, 110, 0.24, 0.031, "sawtooth");
      break;
    case "fire":
      note(900, 158, 0.31, 0.065, "triangle");
      break;
    case "hurt":
      note(111, 32, 0.62, 0.19, "sawtooth");
      noiseHit(412, 60, 0.48, 0.5);
      break;
    case "spawn":
      note(220, 440, 0.26, 0.019);
      break;
  }
}
export function gong(won: boolean) {
  for (const [i, hz] of (won
    ? [110, 220, 329.63, 440, 554.37, 880]
    : [55, 82, 103.82, 220]
  ).entries()) {
    note(hz, hz * 0.992, 2.3, 0.14 / (1 + i * 0.46), "triangle", i * 0.068);
  }
  noiseHit(1200, 90, 0.88, 0.27);
}
export function music(slow: boolean, boss: boolean) {
  if (!ctx || ctx.currentTime + 0.07 < next) return;
  if (next < ctx.currentTime) next = ctx.currentTime;
  const delay = next - ctx.currentTime;
  const s = step++ % 32;
  const base = [55, 55, 41.203, 48.999][Math.floor(s / 8)];
  if (s % 8 === 0 || s % 8 === 3 || s % 8 === 6) {
    note(148, 29, 0.28, slow ? 0.08 : 0.24, "sine", delay);
    note(base, base, 0.56, 0.113, "triangle", delay);
    if (s % 8 === 0) note(base, base * 0.992, 1.73, 0.041, "sawtooth", delay);
  }
  if (s % 8 === 4) noiseHit(2120, 137, 0.37, 0.1, delay);
  if (!slow && s % 2 === 1) noiseHit(8800, 5400, 0.09, 0.045, delay);
  if (!slow && (boss || s % 4 === 2)) {
    const lead = base * [4, 6, 8, 9, 12, 9, 8, 6][s % 8];
    note(lead, lead, 0.22, 0.031, "triangle", delay);
  }
  next += slow ? 0.31 : boss ? 0.106 : 0.136;
}
