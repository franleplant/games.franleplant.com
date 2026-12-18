import {
  gameAudio,
  gameOutput,
  releaseGameAudio,
} from "../../src/audio-session.ts";
import { fps, fx, gate, move, type State } from "./sim.ts";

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
function blade(combo: number, riposte: boolean, critical: boolean) {
  const heavy = riposte || combo === 3;
  const up = combo === 2 && !riposte;
  const pitch = 0.92 + Math.random() * 0.16;
  const edge = (riposte ? 1430 : heavy ? 870 : up ? 1240 : 1080) * pitch;
  note(
    up ? 1040 : 4620,
    up ? 7550 : 310,
    heavy ? 0.33 : 0.19,
    heavy ? 0.28 : 0.19,
    0,
    "noise",
    up ? 0.04 : 0.014,
  );
  const t = riposte ? 0.016 : 0.032;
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

function release(kind: number, boss: boolean, count: number) {
  // Line the second transient up with the silhouette breaking into cinders.
  const t = boss ? 0.43 : 0.22;
  const weight = Math.min(count, 4);
  note(boss ? 122 : 163, 48, boss ? 0.95 : 0.36, boss ? 0.18 : 0.085, 0.056);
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

export function score(s: State) {
  if (!context || context.state !== "running") return;
  const boss = s.enemies.find((e) => e.kind === 6);
  music(s, !!boss, context.currentTime);
  // Windups are decremented once on their first tick. Cue the attack and
  // the dodge window separately so a parry cancels the second warning.
  if (boss && boss.tell > 0) {
    if (boss.tell === boss.windup - 1) {
      const ranged =
        boss.move === move.orb ||
        boss.move === move.volley ||
        boss.move === move.wave;
      const f = ranged ? 262 : 131;
      note(f * 0.72, f * 1.22, 0.69, 0.09, 0, "triangle", 0.095);
      note(f, f * 1.52, 0.63, 0.058, 0.037, "sine", 0.09);
      note(390, 2300, 0.61, 0.17, 0, "noise", 0.19);
    }
    if (boss.tell === 15) {
      note(680, 410, 0.24, 0.052);
      note(1510, 410, 0.14, 0.23, 0, "noise");
    }
  }
  if (!s.effects.length) return;
  // A whole pack can be struck at once. Preserve criticals and boss kills
  // from any target, but play each action and the release only once.
  const kinds = new Set<number>();
  let deaths = 0,
    killedBy = 0,
    bossKill = false,
    critical = false,
    hurt = false;
  for (const e of s.effects) {
    kinds.add(e.kind);
    if (e.target < 0 && e.kind !== fx.banish) {
      deaths++;
      killedBy = e.kind;
      if (e.target === -6) bossKill = true;
    }
    if (e.kind === fx.hit && e.damage) hurt = true;
    if (
      e.damage < 0 &&
      (e.kind === fx.cut || e.kind === fx.finish || e.kind === fx.riposte)
    )
      critical = true;
  }
  if (kinds.has(fx.cut) || kinds.has(fx.finish) || kinds.has(fx.riposte))
    blade(s.combo, kinds.has(fx.riposte), critical);

  if (kinds.has(fx.dash)) {
    note(5700, 145, 0.55, 0.27, 0, "noise", 0.019);
    note(235, 45, 0.44, 0.14, 0.016, "triangle");
    note(730, 4100, 0.34, 0.16, 0.095, "noise", 0.081);
  }
  if (kinds.has(fx.tide)) {
    note(425, 5250, 0.77, 0.24, 0, "noise", 0.19);
    note(2650, 280, 0.69, 0.19, 0.18, "noise", 0.027);
    note(177, 94, 0.55, 0.085, 0.15);
  }
  if (kinds.has(fx.bolt)) {
    for (const t of [0, 0.033, 0.115])
      note(7400, 390, 0.21, 0.27, t, "noise", 0.002);
    note(183, 37, 0.79, 0.17, 0.029, "triangle");
    note(820, 110, 0.7, 0.22, 0.14, "noise");
  }
  if (kinds.has(fx.bloom)) {
    note(820, 3520, 0.92, 0.1, 0, "noise", 0.35);
    [440, 660, 880].forEach((f, i) => bell(f, 0.039, i * 0.081));
  }
  if (kinds.has(fx.ember)) {
    note(880, 320, 0.18, 0.028);
    note(2100, 510, 0.19, 0.105, 0, "noise");
  }
  if (kinds.has(fx.parry)) {
    note(5600, 1700, 0.12, 0.28, 0, "noise", 0.001);
    bell(1174.66, 0.075);
    note(1740, 1760, 0.54, 0.042, 0.018);
  }
  if (kinds.has(fx.evade)) {
    note(3800, 450, 0.31, 0.21, 0, "noise", 0.046);
    note(587, 1175, 0.38, 0.051, 0.028, "sine", 0.067);
  }
  if (kinds.has(fx.reflect)) {
    note(370, 1820, 0.22, 0.065, 0, "triangle", 0.063);
    bell(880, 0.057, 0.082);
  }
  if (hurt) {
    note(205, 43, 0.32, 0.16, 0, "triangle");
    note(760, 210, 0.28, 0.34, 0, "noise");
  } else if (kinds.has(fx.hit) && !kinds.has(fx.reflect)) {
    note(660, 640, 0.27, 0.047);
    note(1630, 740, 0.15, 0.13, 0, "noise");
  }
  if (kinds.has(fx.break)) {
    note(145, 42, 0.75, 0.15, 0.055);
    note(3400, 310, 0.52, 0.31, 0.064, "noise");
    for (const [i, f] of [1820, 2710, 1420, 2240].entries())
      note(f, f * 0.92, 0.52, 0.037, 0.077 + i * 0.039);
  }
  if (deaths) release(killedBy, bossKill, deaths);
  if (kinds.has(fx.gate)) chime();
}
