import {
  gameAudio,
  gameOutput,
  releaseGameAudio,
} from "../../src/audio-session.ts";
import { fps, fx, gate, move, type Enemy, type State } from "./sim.ts";
import { encounter } from "./prompts.ts";

let context: AudioContext | undefined;
let mix: DynamicsCompressorNode | undefined;
let noise: AudioBuffer | undefined;
let nextBeat = 0,
  pulse = 0;

export function enable(on: boolean) {
  if (!on) {
    releaseGameAudio();
    context = mix = undefined;
    nextBeat = 0;
    return;
  }
  const ctx = gameAudio();
  if (!ctx || ctx === context) return;
  context = ctx;
  mix = ctx.createDynamicsCompressor();
  mix.threshold.value = -10;
  mix.knee.value = 6;
  mix.ratio.value = 6;
  mix.attack.value = 0.003;
  mix.release.value = 0.14;
  mix.connect(gameOutput(ctx));
  if (noise?.sampleRate !== ctx.sampleRate) {
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }
}

function note(
  start: number,
  end: number,
  length: number,
  volume: number,
  delay = 0,
  wave: OscillatorType | "noise" = "sine",
  attack = 0.004,
) {
  const ctx = context;
  if (!ctx || !mix || !noise) return;
  const t = ctx.currentTime + delay;
  const envelope = ctx.createGain();
  envelope.gain.setValueAtTime(0, t);
  envelope.gain.linearRampToValueAtTime(volume, t + attack);
  envelope.gain.exponentialRampToValueAtTime(0.0001, t + length);
  envelope.connect(mix);
  if (wave === "noise") {
    const source = ctx.createBufferSource();
    source.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(start, t);
    filter.frequency.exponentialRampToValueAtTime(end, t + length);
    source.connect(filter).connect(envelope);
    source.start(t, Math.random() * (noise.duration - length));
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

function bell(f: number, volume: number, delay = 0) {
  note(f, f, 1.38, volume, delay);
  note(f * 2.71, f * 2.69, 0.31, volume * 0.29, delay);
  note(f * 1.006, f, 1.65, volume * 0.32, delay + 0.057, "sine", 0.08);
}

export function chime(win = true) {
  const tones = win ? [293.66, 440, 587.33, 880] : [220, 164.8, 146.83, 73.42];
  tones.forEach((f, i) => bell(f, 0.052, i * (win ? 0.11 : 0.24)));
}

// Eight subdivisions per bar. Digits are pentatonic scale degrees, dots are rests.
const regions = [
  { root: 293.66, scale: [0, 3, 5, 7, 10], step: 0.316 },
  { root: 220, scale: [0, 2, 3, 7, 8], step: 0.348 },
  { root: 246.94, scale: [0, 1, 5, 7, 8], step: 0.29 },
];
const phrases = [
  "0..3.21.",
  "...10...",
  "3.45..3.",
  "2..10...",
  "5..7.65.",
  ".3..4.3.",
  "2.1.3..1",
  "0.......",
  "..34.5.7",
  "8..7.5..",
  "6.5..31.",
  "..2.1...",
  "3.5...43",
  "5..32..1",
  "0...1.3.",
  "5.......",
];

function music(s: State, boss: boolean, now: number) {
  if (now + 0.075 < nextBeat || (!boss && s.travel === gate)) return;
  // Keep a steady tempo through hit stops. Rejoin on a bar after a long pause.
  const region = (s.stage - 1) % 3;
  const { root, scale, step } = regions[region];
  if (!nextBeat || now - nextBeat > step) {
    pulse = Math.floor(s.tick / (fps * step * 8)) * 8;
    nextBeat = now;
  }
  const delay = Math.max(0, nextBeat - now);
  nextBeat = Math.max(now, nextBeat) + step * (boss ? 0.78 : 1);
  const beat = pulse % 8;
  const bar = (Math.floor(pulse / 8) + 4 * region) % phrases.length;
  pulse++;

  if (beat === 0) {
    const bass = (root * [1, 0.75, 1, 0.75, 1.5, 1, 0.75, 1][bar % 8]) / 4;
    note(bass, bass, step * 10, 0.03, delay, "triangle", 0.19);
    note(bass * 2.01, bass * 2, step * 9, 0.017, delay, "sine", 0.31);
  }
  // Taiko downbeat, ghost strokes and a double pickup at the gate.
  if (
    beat === 0 ||
    (beat === 5 && bar % 2) ||
    (boss && [3, 4, 7].includes(beat))
  ) {
    const accent = beat === 0 || beat === 4;
    note(accent ? 138 : 179, 49, 0.52, accent ? 0.072 : 0.04, delay);
    note(810, 220, 0.13, 0.085, delay, "noise");
  }
  const digit = phrases[bar][beat];
  if (digit === ".") return;
  const degree = Number(digit);
  const f = root * 2 ** (scale[degree % 5] / 12 + Math.floor(degree / 5));
  // A short, bright string attack and a softer sympathetic string.
  note(f * 1.012, f, 1.05, 0.028, delay, "triangle");
  note(f * 2.016, f * 2, 0.31, 0.011, delay);
  note(f * 0.998, f, 0.94, 0.009, delay + step * 1.5, "sine", 0.021);
}

// Alternate the sweep direction with the sword arm. The edge rings against
// two inharmonic partials, then the weight of the strike lands underneath.
function blade(combo: number, riposte: boolean, critical: boolean, t: number) {
  const heavy = riposte || combo === 3;
  const up = combo === 2 && !riposte;
  const pitch = 0.92 + Math.random() * 0.16;
  const edge = (riposte ? 1430 : heavy ? 870 : up ? 1240 : 1080) * pitch;
  note(
    up ? 1040 : 4620,
    up ? 7550 : 310,
    heavy ? 0.33 : 0.19,
    heavy ? 0.28 : 0.19,
    Math.max(0, t - (riposte ? 0.11 : 0.036)),
    "noise",
    up ? 0.04 : 0.014,
  );
  note(2900 * pitch, 570, 0.078, heavy ? 0.31 : 0.21, t, "noise", 0.001);
  note(edge * 1.08, edge, heavy ? 0.43 : 0.22, heavy ? 0.048 : 0.03, t);
  note(edge * 2.42, edge * 2.31, 0.12, 0.019, t);
  note(
    218 * pitch,
    heavy ? 45 : 85,
    heavy ? 0.29 : 0.16,
    heavy ? 0.14 : 0.085,
    t,
    "triangle",
  );
  if (critical) {
    note(6900, 970, 0.15, 0.21, t + 0.026, "noise");
    note(edge * 1.52, edge * 1.49, 0.64, 0.046, t + 0.029);
  }
}

function release(kind: number, boss: boolean, count: number, contact: number) {
  // Line the second transient up with the silhouette breaking into cinders.
  const t = contact + (boss ? 0.49 : kind === fx.tide ? 0.37 : 0.32);
  const weight = Math.min(count, 4);
  note(boss ? 122 : 163, 48, boss ? 0.95 : 0.36, boss ? 0.18 : 0.085, contact);
  note(1150, 280, 0.43, 0.12 + 0.036 * weight, t, "noise", 0.012);
  if (boss) {
    bell(146.83, 0.084, t);
    bell(220, 0.055, t + 0.16);
  } else if (kind === fx.tide) {
    note(570, 1190, 0.32, 0.032, t);
    note(860, 1730, 0.26, 0.018, t + 0.068);
  } else if (kind === fx.dash) {
    note(2300, 240, 0.41, 0.14, t, "noise", 0.045);
    note(1174, 880, 0.48, 0.027, t);
  } else if (kind === fx.bolt || kind === fx.ember) {
    for (let i = 0; i < 3; i++)
      note(5800, 630, 0.09, 0.12, t + i * 0.047, "noise");
  } else {
    const f = [440, 587.33, 880, 1174.66][weight - 1];
    note(f, f * 1.49, 0.37, 0.021, t, "sine", 0.063);
  }
}

// Only the captain sounds the warning. Later cues follow the live countdown,
// so an interrupted attack never plays a stray lunge or dodge prompt.
function warning(e: Enemy) {
  const first = e.tell === e.windup - 1;
  if (first) {
    switch (e.move) {
      case move.howl:
        note(307, 587, 0.74, 0.062, 0, "triangle", 0.18);
        note(455, 830, 0.58, 0.032, 0.092, "sine", 0.13);
        break;
      case move.wall:
        for (const t of [0, 0.144]) {
          note(201, 72, 0.31, 0.105, t, "triangle");
          note(1430, 329, 0.16, 0.19, t, "noise");
        }
        break;
      case move.barrage:
        for (const [i, f] of [660, 880, 1175].entries())
          note(f, f * 0.98, 0.54, 0.042, i * 0.095);
        break;
      case move.rain:
        // The falling whistle follows the mark over the runner.
        note(1397, 698, 0.66, 0.045, 0, "sine", 0.076);
        note(1865, 930, 0.62, 0.031, 0.097, "sine", 0.09);
        note(4100, 580, 0.71, 0.119, 0, "noise", 0.17);
        break;
      case move.feint:
        note(420, 3380, 0.37, 0.16, 0, "noise", 0.09);
        note(208, 329, 0.46, 0.069, 0, "triangle", 0.07);
        break;
      default: {
        const f =
          e.move === move.orb || e.move === move.volley || e.move === move.wave
            ? 262
            : 131;
        note(f * 0.72, f * 1.22, 0.69, 0.09, 0, "triangle", 0.095);
        note(f, f * 1.52, 0.63, 0.058, 0.037, "sine", 0.09);
        note(390, 2300, 0.61, 0.17, 0, "noise", 0.19);
      }
    }
  }
  if (e.move === move.feint && e.tell === 25)
    note(3200, 490, 0.29, 0.16, 0, "noise", 0.018);
  if (e.tell === 15 && (e.kind === 6 || e.move === move.howl)) {
    note(680, 410, 0.24, 0.052);
    note(1510, 410, 0.14, 0.23, 0, "noise");
  }
}

function scatter(captain: number) {
  // Resolve the howl, the ogre's drum or the lanterns' ascending bells.
  if (captain === 2) note(587, 1175, 0.39, 0.047, 0, "triangle", 0.036);
  else if (captain === 4) {
    note(225, 62, 0.47, 0.11);
    note(1680, 210, 0.26, 0.23, 0, "noise");
  } else bell(1320, 0.047);
}

export function score(s: State, delays: readonly number[] = []) {
  if (!context || context.state !== "running") return;
  const lead = encounter(s.enemies);
  music(s, lead?.kind === 6, context.currentTime);
  if (lead?.tell) warning(lead);
  if (!s.effects.length) return;

  // The renderer resolves travel and overlaps in effect order. Use the first
  // contact per action, plus a single tail for the far side of a sweep.
  const contacts = new Map<number, number>();
  let deaths = 0,
    killedBy = 0,
    bossKill = false,
    critical = false,
    hurt = false;
  let releaseAt = Infinity,
    bladeAt = Infinity,
    lastBlade = 0,
    lastCastHit = 0;
  let captain = 0,
    falling = 0;
  for (const [i, e] of s.effects.entries()) {
    const t = delays[i] ?? 0;
    const k = e.kind;
    if (k === fx.rout) {
      if (e.target > 0) captain = e.target;
      else falling++;
      continue;
    }
    contacts.set(k, Math.min(t, contacts.get(k) ?? Infinity));
    if (k === fx.dash || k === fx.tide || k === fx.bolt)
      lastCastHit = Math.max(t, lastCastHit);
    if (e.target < 0 && k !== fx.banish) {
      deaths++;
      if (e.target === -6) bossKill = true;
      if (e.target === -6 || (!bossKill && t < releaseAt)) {
        killedBy = k;
        releaseAt = t;
      }
    }
    if (k === fx.hit && e.damage) hurt = true;
    if (k === fx.cut || k === fx.finish || k === fx.riposte) {
      bladeAt = Math.min(t, bladeAt);
      lastBlade = Math.max(t, lastBlade);
      if (e.damage < 0) critical = true;
    }
  }
  if (captain) scatter(captain);
  // The simulation staggers these deaths. Keep each one a short, dry tick.
  if (falling) {
    note(2620, 400, 0.093, 0.145, 0, "noise", 0.002);
    note(falling > 1 ? 147 : 294, 98, 0.16, 0.059, 0, "triangle");
  }
  if (bladeAt < Infinity) {
    blade(s.combo, contacts.has(fx.riposte), critical, bladeAt);
    if (lastBlade - bladeAt > 0.045)
      note(3800, 480, 0.105, 0.14, lastBlade, "noise");
  }

  for (const [kind, t] of contacts) {
    switch (kind) {
      case fx.dash:
        note(5700, 145, 0.44, 0.23, 0, "noise", 0.056);
        note(235, 45, 0.39, 0.13, t, "triangle");
        note(1990, 1380, 0.22, 0.031, t);
        if (lastCastHit - t > 0.06)
          note(3600, 580, 0.13, 0.16, lastCastHit, "noise");
        // A light return sweep and a landing, separate from the first cut.
        note(720, 4100, 0.24, 0.13, 0.318, "noise", 0.063);
        note(166, 67, 0.16, 0.06, 0.465, "triangle");
        break;
      case fx.tide:
        note(425, 5250, 0.72, 0.24, 0, "noise", 0.075);
        note(2650, 280, 0.69, 0.19, t, "noise", 0.027);
        note(177, 94, 0.55, 0.085, t);
        if (lastCastHit - t > 0.06)
          note(760, 2840, 0.29, 0.13, lastCastHit, "noise", 0.039);
        break;
      case fx.bolt:
        note(490, 4300, 0.18, 0.117, 0, "noise", 0.098);
        for (const strike of [t, t + 0.033, Math.max(t + 0.061, lastCastHit)])
          note(7400, 390, 0.21, 0.25, strike, "noise", 0.002);
        note(183, 37, 0.79, 0.17, t, "triangle");
        note(820, 110, 0.7, 0.22, t + 0.073, "noise");
        break;
      case fx.bloom:
        note(820, 3520, 0.92, 0.1, 0, "noise", 0.35);
        [440, 660, 880].forEach((f, i) => bell(f, 0.039, i * 0.081));
        break;
      case fx.ember:
        note(880, 320, 0.18, 0.028);
        note(2100, 510, 0.19, 0.105, t, "noise");
        break;
      case fx.parry:
        note(5600, 1700, 0.12, 0.22, t, "noise", 0.001);
        bell(1174.66, 0.062, t);
        break;
      case fx.evade:
        if (!captain) {
          note(3800, 450, 0.31, 0.21, t, "noise", 0.046);
          note(587, 1175, 0.38, 0.051, t + 0.028, "sine", 0.067);
        }
        break;
      case fx.reflect:
        note(370, 1820, 0.22, 0.065, 0, "triangle", 0.063);
        if (!captain) bell(880, 0.057, t);
        else note(880, 660, 0.28, 0.037, t);
        break;
      case fx.hit:
        if (hurt) {
          note(205, 43, 0.32, 0.16, 0, "triangle");
          note(760, 210, 0.28, 0.34, 0, "noise");
        } else if (!contacts.has(fx.reflect)) {
          note(660, 640, 0.27, 0.047);
          note(1630, 740, 0.15, 0.13, 0, "noise");
        }
        break;
      case fx.break:
        note(145, 42, 0.75, 0.15, t);
        note(3400, 310, 0.52, 0.31, t + 0.009, "noise");
        for (const [i, f] of [1820, 2710, 1420, 2240].entries())
          note(f, f * 0.92, 0.52, 0.037, t + 0.022 + i * 0.039);
        break;
      case fx.gate:
        chime();
        break;
    }
  }
  if (deaths) release(killedBy, bossKill, deaths, releaseAt);
}
