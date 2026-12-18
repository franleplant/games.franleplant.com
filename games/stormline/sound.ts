import {
  gameAudio,
  gameOutput,
  releaseGameAudio,
} from "../../src/audio-session.ts";
import type { State } from "./sim.ts";

let ctx: AudioContext | undefined, noise: AudioBuffer | undefined;
let beat = 0,
  next = 0;
export function enable(on: boolean) {
  if (!on) {
    releaseGameAudio();
    ctx = undefined;
    return;
  }
  ctx = gameAudio();
  if (!ctx || noise) return;
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const wave = noise.getChannelData(0);
  for (let i = 0; i < wave.length; i++) wave[i] = Math.random() * 2 - 1;
}

function tone(
  start: number,
  end: number,
  length: number,
  level: number,
  wave: OscillatorType | "noise" = "sine",
  delay = 0,
  pan = 0,
) {
  if (!ctx || !noise || document.hidden) return;
  const when = ctx.currentTime + delay;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, when);
  gain.gain.linearRampToValueAtTime(level, when + 0.009);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + length);
  const stereo = ctx.createStereoPanner();
  stereo.pan.value = Math.max(-1, Math.min(1, pan));
  gain.connect(stereo).connect(gameOutput(ctx));
  if (wave === "noise") {
    const src = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter();
    src.buffer = noise;
    filter.type = "bandpass";
    filter.Q.value = 0.68;
    filter.frequency.setValueAtTime(start, when);
    filter.frequency.exponentialRampToValueAtTime(end, when + length);
    src.connect(filter).connect(gain);
    src.start(when);
    src.stop(when + length);
  } else {
    const src = ctx.createOscillator();
    src.type = wave;
    src.frequency.setValueAtTime(start, when);
    src.frequency.exponentialRampToValueAtTime(end, when + length);
    src.connect(gain);
    src.start(when);
    src.stop(when + length);
  }
}
export function click() {
  tone(660, 550, 0.09, 0.054);
  tone(1040, 1180, 0.14, 0.03, "sine", 0.045);
}
export function start() {
  next = beat = 0;
  tone(430, 74, 0.66, 0.15, "triangle");
  tone(4400, 220, 0.74, 0.18, "noise");
}
const note = (n: number) => 55 * 2 ** (n / 12);
// Twelve bars of syncopated bass and broken chords. A second ostinato joins in wave two.
const roots = [2, 2, 10, 5, 2, 2, 0, -2, 10, 0, 2, 2];
const lead = [12, 19, 24, 15, 22, 19, 26, 24, 12, 19, 22, 15, 24, 19, 26, 31];
function music(s: State) {
  if (!ctx) return;
  const tick = 60 / (s.wave === 4 ? 158 : 134) / 4;
  if (next < ctx.currentTime - 0.08) next = ctx.currentTime;
  while (next < ctx.currentTime + 0.08) {
    const offset = Math.max(0, next - ctx.currentTime);
    const n = beat % 16;
    const base = roots[Math.floor(beat / 16) % roots.length];
    const tonic = note(base);
    if (n % 4 === 0 || n === 11) {
      tone(158, 38, 0.25, 0.19, "sine", offset);
      tone(3400, 370, 0.06, 0.08, "noise", offset);
    }
    if (n === 4 || n === 12) {
      tone(210, 100, 0.2, 0.06, "triangle", offset);
      tone(2600, 1300, 0.22, 0.09, "noise", offset);
    }
    if (n % 2 || s.wave === 4)
      tone(
        10500,
        6400,
        n === 7 ? 0.2 : 0.055,
        0.032,
        "noise",
        offset,
        n % 4 === 1 ? -0.4 : 0.4,
      );
    if ([0, 3, 6, 7, 10, 14].includes(n)) {
      const bass = tonic * (n === 7 ? 2 : 1);
      tone(bass, bass, 0.31, 0.114, "triangle", offset);
      tone(bass * 2, bass * 2, 0.19, 0.015, "sawtooth", offset);
    }
    if (s.wave > 1 || n % 4 === 2) {
      const pitch = note(base + lead[n] + (s.overload ? 12 : 0));
      tone(pitch, pitch, 0.29, 0.043, "triangle", offset, n % 2 ? 0.45 : -0.45);
      tone(
        pitch * 1.002,
        pitch,
        0.44,
        0.013,
        "sine",
        offset + tick * 3,
        n % 2 ? -0.5 : 0.5,
      );
    }
    if (n === 0) {
      for (const step of [12, 19, 26]) {
        const pitch = note(base + step);
        tone(pitch, pitch * 1.004, 1.8, 0.028, "triangle", offset);
      }
    }
    next += tick;
    beat++;
  }
}

export function score(s: State, prev: State | undefined, side: number) {
  if (!ctx || document.hidden) return;
  if (s.status === "playing") music(s);
  if (!prev || prev === s) return;
  if (s.wave !== prev.wave) {
    tone(80, 29, 1, 0.25);
    tone(260, 66, 0.92, 0.085, "sawtooth");
  }
  const pan = s.pilots[side].x / 850 - 0.75;
  if (
    s.bullets.some(
      (b) => b.side === side && !prev.bullets.some((old) => old.id === b.id),
    )
  ) {
    tone(810, 175, 0.12, 0.029, "triangle", 0, pan);
  }
  if (s.kills > prev.kills) {
    tone(1700, 70, 0.3, 0.21, "noise");
    tone(120, 38, 0.22, 0.095);
    tone(note(24 + s.combo), note(36 + s.combo), 0.082, 0.032, "sine");
  }
  if (
    s.bullets.some(
      (b) =>
        b.side === 3 &&
        !prev.bullets.some((old) => old.id === b.id && old.side === 3),
    )
  ) {
    tone(460, 1720, 0.21, 0.065, "triangle");
    tone(810, 2450, 0.17, 0.04, "sine", 0.03);
  }
  for (const [i, p] of s.pilots.entries()) {
    const old = prev.pilots[i];
    if (p.dash > old.dash)
      tone(
        410,
        4750,
        0.34,
        i === side ? 0.18 : 0.09,
        "noise",
        0,
        p.x / 850 - 0.75,
      );
    if (p.hp < old.hp) {
      tone(220, 42, 0.37, 0.08, "sawtooth");
      tone(3200, 190, 0.4, 0.3, "noise");
    }
    if (!old.hp && p.hp) tone(246, 986, 0.6, 0.12, "triangle");
  }
  if (s.charge >= 100 && prev.charge < 100) {
    for (const i of [0, 1, 2])
      tone(660 + i * 220, 660 + i * 220, 0.34, 0.075, "sine", i * 0.075);
  }
  if (s.overload > prev.overload) {
    tone(60, 1200, 0.8, 0.08, "sawtooth");
    tone(8600, 140, 0.98, 0.32, "noise");
    tone(160, 40, 0.98, 0.22);
  }
  if (s.status !== "playing" && prev.status === "playing") {
    const won = s.status === "won";
    const notes = won ? [14, 21, 26, 30, 33, 38] : [14, 10, 7, 2];
    notes.forEach((n, i) => {
      tone(note(n), note(n), 0.87, 0.16, "triangle", i * 0.14);
      tone(note(n + 12), note(n + 12), 1, 0.05, "sine", i * 0.14);
    });
    tone(1100, 54, 0.97, 0.4, "noise");
  }
}
