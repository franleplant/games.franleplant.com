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
export function reverseCue() {
  note(1760, 1760, 0.18, 0.081);
  note(2637, 2637, 0.24, 0.056, "sine", 0.033);
}
export function sound(e: Effect) {
  switch (e.kind) {
    case "parry":
      noiseHit(830, 8800, 0.15, 0.44);
      note(328, 58, 0.55, 0.25);
      for (const h of [1260, 2496, 3768]) note(h * 1.09, h, 0.88, 0.102, "sine", 0.012);
      note(616, 611, 1.29, 0.08, "triangle", 0.04);
      break;
    case "guard":
      note(740, 342, 0.14, 0.062, "triangle");
      noiseHit(4200, 520, 0.13, 0.16);
      break;
    case "finisher":
      noiseHit(7200, 800, 0.42, 0.41);
      note(176, 24, 0.78, 0.27);
      note(2217, 1840, 0.64, 0.035, "triangle", 0.08);
      break;
    case "spark":
      note(784, 985, 0.25, 0.09, "triangle");
      note(1175, 1175, 0.43, 0.049, "sine", 0.042);
      break;
    case "roar":
      noiseHit(71, 275, 1.38, 0.48);
      note(56, 28, 1.91, 0.21, "triangle");
      for (const x of [1, 1.02, 1.51]) note(102 * x, 46 * x, 1.48, 0.069, "sawtooth", 0.13);
      break;
    case "charge":
      noiseHit(300, 3600, 0.81, 0.16);
      note(161, 715, 0.76, 0.054, "triangle");
      break;
    case "thunder":
      noiseHit(9300, 111, 0.73, 0.58);
      noiseHit(450, 63, 0.94, 0.55, 0.061);
      note(113, 25, 0.88, 0.28);
      break;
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
    case "reverse":
      noiseHit(500, 9200, 0.24, 0.38);
      for (const [i, hz] of [293.66, 440, 587.33, 880].entries())
        note(hz * 1.03, hz, 0.76, 0.11, "triangle", i * 0.045);
      break;
    case "shatter":
      note(168, 26, 1.7, 0.51);
      noiseHit(5100, 260, 0.91, 0.61);
      for (const [i, hz] of [110, 164.81, 220, 329.63].entries())
        note(hz, hz * 0.87, 1.54, 0.052, "sawtooth", 0.13 * i);
      break;
    case "rift":
      note(185, 740, 0.88, 0.079, "triangle");
      noiseHit(140, 3300, 0.86, 0.2);
      break;
    case "breach":
      noiseHit(7600, 320, 0.66, 0.36);
      note(659, 112, 0.7, 0.17, "triangle");
      note(196, 62, 0.56, 0.23, "triangle", 0.085);
      break;
    case "saved":
      for (const [i, hz] of [1318.51, 1760, 2217.46].entries())
        note(hz, hz, 1.25, 0.058, "sine", 0.11 + i * 0.094);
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
// Each arena has its own pentatonic phrase.
const themes = [
  [4, 6, 8, 9, 12, 9, 8, 6],
  [6, 8, 12, 13.45, 12, 9, 8, 6],
  [8, 12, 9, 6, 8, 6, 4, 6],
  [4, 4.5, 6, 8, 9, 8, 6, 4.5],
  [8, 9, 12, 16, 18, 16, 12, 9],
  [12, 16, 18, 24, 18, 16, 12, 8],
];
export function music(slow: boolean, boss: boolean, stage: number, phase: boolean) {
  if (!ctx || ctx.currentTime + 0.07 < next) return;
  if (next < ctx.currentTime) next = ctx.currentTime;
  const delay = next - ctx.currentTime;
  const s = step++ % 32;
  const region = stage === -1 ? 5 : stage % 5;
  if (region === 5 && s % 8 === 1) {
    const pitch = [659.25, 587.33, 440, 392][Math.floor(s / 8)];
    note(pitch, pitch, 1.8, 0.061, "sine", delay);
    note(pitch * 2.012, pitch * 2, 0.84, 0.027, "triangle", delay + 0.065);
  }
  const base = [55, 55, 41.203, 48.999][Math.floor(s / 8)];
  if (s % 8 === 0 || s % 8 === 3 || s % 8 === 6) {
    note(148, 29, 0.28, slow ? 0.08 : 0.24, "sine", delay);
    note(base, base, 0.56, 0.113, "triangle", delay);
    if (s % 8 === 0) note(base, base * 0.992, 1.73, 0.041, "sawtooth", delay);
  }
  if (s % 8 === 4) noiseHit(2120, 137, 0.37, 0.1, delay);
  if (!slow && s % 2 === 1) noiseHit(8800, 5400, 0.09, 0.045, delay);
  if (!slow && (boss || s % 4 === 2)) {
    const lead = base * themes[region][s % 8];
    note(lead, lead, 0.22, 0.031, "triangle", delay);
  }
  if (s % 4 === 0) {
    const bell = 55 * themes[region][Math.floor(s / 4)];
    note(bell * 1.006, bell, 1.25, 0.057, "sine", delay);
    note(2.011 * bell, bell * 2, 0.82, 0.037, "sine", delay);
    note(2.99 * bell, bell * 3, 0.42, 0.013, "sine", delay);
    if (boss) note(bell / 4, bell / 4, 1.05, 0.084, "triangle", delay);
  }
  if (phase && s % 4 === 2) {
    noiseHit(980, 120, 0.36, 0.2, delay);
    note(192, 47, 0.28, 0.21, "triangle", delay);
  }
  next += slow ? 0.31 : boss ? (phase ? 0.094 : 0.106) : 0.14 - 0.003 * region;
}
