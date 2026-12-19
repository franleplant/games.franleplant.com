import {
  gameAudio,
  gameOutput,
  releaseGameAudio,
} from "../../src/audio-session.ts";
import { fps, fx, gate, move, canFox, type Enemy, type State } from "./sim.ts";
import { encounter } from "./prompts.ts";

let context: AudioContext | undefined;
let mix: DynamicsCompressorNode | undefined;
let noise: AudioBuffer | undefined;
let nextBeat = 0,
  pulse = 0,
  nextThreat = 0,
  charged = false,
  lit = -1,
  fangAt = 0,
  strongFox = false;
const voices: number[] = [];

export function enable(on: boolean) {
  if (!on) {
    releaseGameAudio();
    context = mix = undefined;
    nextBeat = nextThreat = voices.length = 0;
    charged = strongFox = false;
    lit = -1;
    fangAt = 0;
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
  // Two quiet hillside reflections. One shared, filtered send for the entire
  // stage, with no feedback path or extra oscillators per impact.
  const air = ctx.createBiquadFilter();
  air.type = "lowpass";
  air.frequency.value = 2400;
  mix.connect(air);
  for (const [time, level, pan] of [
    [0.143, 0.109, -0.68],
    [0.253, 0.064, 0.68],
  ]) {
    const delay = ctx.createDelay(0.3),
      gain = ctx.createGain(),
      side = ctx.createStereoPanner();
    delay.delayTime.value = time;
    gain.gain.value = level;
    side.pan.value = pan;
    air.connect(delay).connect(gain).connect(side).connect(gameOutput(ctx));
  }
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
  pan = 0,
) {
  const ctx = context;
  if (!ctx || !mix || !noise) return;
  // Count scheduled tails too. Thin quiet overtones before the hard cap.
  if (voices.length >= 40 || (voices.length >= 26 && volume < 0.038)) return;
  const t = ctx.currentTime + delay;
  voices.push(t + length);
  const envelope = ctx.createGain();
  envelope.gain.setValueAtTime(0, t);
  envelope.gain.linearRampToValueAtTime(volume, t + attack);
  envelope.gain.exponentialRampToValueAtTime(0.0001, t + length);
  if (pan) {
    const side = ctx.createStereoPanner();
    side.pan.setValueAtTime(-pan, t);
    side.pan.linearRampToValueAtTime(pan, t + length * 0.76);
    envelope.connect(side).connect(mix);
  } else envelope.connect(mix);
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
  note(f * 1.003, f, 1.38, volume, delay);
  note(f * 2.71, f * 2.69, 0.31, volume * 0.29, delay);
}

export function chime(win = true) {
  const tones = win ? [293.66, 440, 587.33, 880] : [220, 164.8, 146.83, 73.42];
  tones.forEach((f, i) => bell(f, 0.052, i * (win ? 0.11 : 0.24)));
}

export function denied() {
  note(195, 118, 0.082, 0.036, 0, "triangle");
  note(1260, 310, 0.051, 0.064, 0, "noise");
}

// Strike an inharmonic bronze plate under the cut-in. Each keeper's
// answering pair of notes comes from the same mode as the battle music.
export function challenge(keeper: number) {
  const root = [73.42, 110, 61.74, 98, 82.41, 55, 123.47, 87.31, 65.41][keeper];
  note(540, 1680, 0.44, 0.23, 0, "noise", 0.11, -0.56);
  note(195, 38, 0.91, 0.16, 0.087);
  for (const [partial, level] of [
    [1, 0.08],
    [2.03, 0.033],
    [2.69, 0.026],
    [5.33, 0.017],
  ])
    note(
      root * (partial + 0.09),
      root * partial,
      1.84,
      level,
      0.08,
      "sine",
      0.026,
    );
  note(4260, 420, 0.67, 0.17, 0.109, "noise");
  const fifth = keeper % 2 ? 1.5 : 0.75;
  for (const [t, f] of [
    [0.22, root * 2],
    [0.49, root * 2 * fifth],
  ]) {
    note(f * 0.94, f, 0.78, 0.057, t, "triangle", 0.04);
    note(f * 2.04, f * 2, 0.83, 0.025, t, "sine", 0.092);
  }
}

function spirit(slot: number, nine: boolean) {
  const f = [440, 587.33, 659.26, 493.88][slot];
  strongFox = nine;
  fangAt = 0;
  // A drawn breath, a leaping two-part cry, then a wide rush of air.
  note(870, 4270, 0.29, 0.219, 0, "noise", 0.09, 0.55);
  note(f * 0.76, f * 1.25, 0.44, 0.047, 0.068, "sine", 0.072, 0.42);
  note(f * 1.245, f * 0.7, 0.42, 0.044, 0.227, "sine", 0.02);
  note(2130, 174, 0.7, 0.23, 0.11, "noise", 0.16, 0.69);
  note(172, 53, 0.33, 0.13, 0.14, "triangle");
  if (nine) {
    note(66, 36, 0.85, 0.21, 0.19);
    for (const [i, partial] of [1, 1.5, 2, 3].entries())
      note(
        f * partial,
        f * partial * 0.99,
        0.9,
        0.029,
        0.08 + i * 0.066,
        "sine",
        0.027,
      );
  }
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
// One drum pattern per keeper. The melody gives way to shorter drum calls
// and a lower register at the gate, leaving space for the attack warnings.
const drums = [
  "0347",
  "0256",
  "047",
  "036",
  "027",
  "04",
  "0357",
  "0246",
  "03456",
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
  nextBeat = Math.max(now, nextBeat) + step * (boss ? 0.81 : 1);
  const beat = pulse % 8;
  const bar = (Math.floor(pulse / 8) + 4 * region) % phrases.length;
  pulse++;

  if (s.frost || voices.length > 21) return;
  if (beat === 0) {
    const bass = (root * [1, 0.75, 1, 0.75, 1.5, 1, 0.75, 1][bar % 8]) / 4;
    note(bass, bass, step * 10, 0.03, delay, "triangle", 0.19);
    note(bass * 2.01, bass * 2, step * 9, 0.018, delay, "sine", 0.31);
    if (bar % 2 === 0)
      note(bass * 3.02, bass * 3, step * 10, 0.014, delay, "triangle", 0.53);
    if (!boss && bar % 4 === 0)
      note(region === 2 ? 2600 : 460, 1170, 0.94, 0.048, delay, "noise", 0.46);
  }
  const pattern = boss ? drums[s.bossId] : bar % 2 ? "05" : "0";
  if (pattern.includes(String(beat))) {
    const accent = beat === 0 || beat === 4;
    note(accent ? 138 : 179, 49, 0.52, accent ? 0.072 : 0.04, delay);
    note(810, 220, 0.13, 0.085, delay, "noise");
  }
  if (s.fury || s.storm || (boss && beat % 2)) return;
  const digit = phrases[bar][beat];
  if (digit === ".") return;
  const degree = Number(digit);
  const f =
    (boss ? root / 2 : root) *
    2 ** (scale[degree % 5] / 12 + Math.floor(degree / 5));
  // A short, bright string attack and a softer sympathetic string.
  note(f * 1.012, f, 1.05, 0.028, delay, "triangle");
  note(f * 2.016, f * 2, 0.31, 0.011, delay);
  if (!boss && bar % 4 === 2 && beat < 4)
    note(f * 0.981, f, 1.25, 0.012, delay + step * 1.5, "sine", 0.13);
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

// Faster Blood Moon strikes share one low pulse, saving the hard metallic
// edge for the third swing. The rising overtone follows the returning life.
function moonBlade(combo: number, critical: boolean, t: number) {
  const pitch = [220, 293.66, 220, 146.83][combo];
  note(2900, 280, 0.19, 0.18, t, "noise", 0.009);
  note(pitch, 66, 0.21, 0.11, t, "triangle");
  note(pitch * 1.5, pitch * 3, 0.31, 0.026, t + 0.019, "sine", 0.044);
  if (combo === 3 || critical) note(1318, 1160, 0.32, 0.038, t);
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

// A captain or keeper takes priority over coincident road warnings. Trigger
// launch sounds on live countdowns so an interrupt cancels the follow-up.
function warning(e: Enemy) {
  const first = e.tell === e.windup - 1;
  if (first) {
    switch (e.move) {
      case move.snipe:
      case move.crossfire: {
        const volley = e.move === move.crossfire;
        note(330, 690, 0.38, volley ? 0.052 : 0.03, 0, "triangle", 0.073);
        note(1900, 3800, 0.29, 0.087, 0, "noise", 0.098);
        if (volley) note(660, 980, 0.35, 0.043, 0.092);
        break;
      }
      case move.brace:
        note(318, 218, 0.33, 0.056, 0, "triangle");
        note(1430, 1320, 0.24, 0.026, 0.021);
        break;
      case move.hex:
      case move.ritual:
        note(415, 207, 0.61, 0.042, 0, "triangle", 0.091);
        note(419, 226, 0.63, 0.033, 0.033, "sine", 0.09);
        if (e.move === move.ritual)
          note(207, 103, 0.83, 0.07, 0, "triangle", 0.19);
        break;
      case move.roots:
        // Woody knocks chase the thorn line along the ground.
        for (const [i, f] of [196, 247, 293].entries())
          note(f, f * 0.62, 0.23, 0.069, i * 0.113, "triangle");
        note(1190, 380, 0.58, 0.15, 0, "noise", 0.046);
        break;
      case move.blink:
        note(1700, 4300, 0.26, 0.14, 0, "noise", 0.064);
        note(970, 712, 0.46, 0.055, 0.014);
        break;
      case move.toll:
        bell(130.81, 0.087);
        note(208, 206, 1.66, 0.045, 0.017);
        note(639, 636, 0.92, 0.019);
        break;
      case move.blizzard:
        note(440, 4400, 0.89, 0.174, 0, "noise", 0.31);
        note(1318, 1110, 0.56, 0.035, 0.035);
        note(1976, 1662, 0.51, 0.022, 0.147);
        break;
      case move.mirror:
        // Opposite glissandi meet as the two masks converge.
        note(349, 880, 0.69, 0.048, 0, "triangle", 0.081);
        note(880, 349, 0.69, 0.047, 0.074, "sine", 0.081);
        break;
      case move.eclipse:
        note(196, 49, 1.08, 0.086, 0, "triangle", 0.17);
        note(206, 61, 1.16, 0.054, 0.044, "sine", 0.13);
        note(2300, 144, 0.93, 0.16, 0, "noise", 0.32);
        break;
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
  if (
    (e.move === move.snipe && e.tell === 13) ||
    (e.move === move.crossfire && e.tell === 24)
  ) {
    note(1570, 470, 0.128, 0.048, 0, "triangle");
    note(4820, 630, 0.275, 0.16, 0, "noise");
  }
  if (e.move === move.blink && e.tell === 9)
    note(5800, 390, 0.26, 0.19, 0, "noise", 0.016);
  if (e.move === move.toll && e.tell === 23) note(261.6, 260, 0.8, 0.044);
  if (e.move === move.ritual && e.tell === 17)
    note(330, 660, 0.23, 0.05, 0, "triangle");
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
  } else if (captain === 7) {
    note(1440, 560, 0.26, 0.042);
    note(2130, 770, 0.35, 0.034, 0.048);
  } else if (captain === 9) {
    note(207, 830, 0.52, 0.057, 0, "triangle", 0.078);
    bell(830, 0.035, 0.117);
  } else bell(1320, 0.047);
}

export function score(s: State, delays: readonly number[] = []) {
  if (!context || context.state !== "running") return;
  const now = context.currentTime;
  let active = 0;
  for (const end of voices) if (end > now) voices[active++] = end;
  voices.length = active;
  const lead = encounter(s.enemies);
  // Winter Seal holds enemy countdowns on the same tick for three seconds.
  if (!s.frost) {
    if (lead?.tell) warning(lead);
    else if (now >= nextThreat) {
      const threat = s.enemies.find(
        (e) =>
          e.kind >= 7 &&
          !e.leader &&
          e.tell > 0 &&
          (e.tell === e.windup - 1 || (e.move === move.snipe && e.tell === 13)),
      );
      if (threat) {
        warning(threat);
        nextThreat = now + 0.28;
      }
    }
  }
  if (s.charge === 100 && !charged) {
    note(659, 659, 0.59, 0.033);
    note(988, 988, 0.73, 0.026, 0.089);
  }
  charged = s.charge === 100;
  const fox = canFox(s) ? s.foxSlot : -1;
  if (fox >= 0 && fox !== lit) {
    note(739.99, 880, 0.27, 0.043);
    note(1318, 1318, 0.49, 0.036, 0.068);
    if (s.foxCombo === 2) bell(1760, 0.032, 0.115);
  }
  lit = fox;
  music(s, lead?.kind === 6, now);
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
    if (s.fury) moonBlade(s.combo, critical, bladeAt);
    else blade(s.combo, contacts.has(fx.riposte), critical, bladeAt);
    if (!s.fury && lastBlade - bladeAt > 0.045)
      note(3800, 480, 0.105, 0.14, lastBlade, "noise");
  }

  for (const [kind, t] of contacts) {
    switch (kind) {
      case fx.fox: {
        const event = s.effects.find((effect) => effect.kind === fx.fox)!;
        spirit(event.damage, event.x === 9);
        break;
      }
      case fx.fang:
        if (now >= fangAt) {
          fangAt = now + 0.066;
          note(5000, 541, 0.135, 0.23, t, "noise", 0.002);
          note(
            231,
            strongFox ? 36 : 72,
            0.24,
            strongFox ? 0.16 : 0.115,
            t,
            "triangle",
          );
        }
        break;
      case fx.fury:
        note(92, 46, 0.88, 0.141, t, "triangle");
        note(144, 440, 0.83, 0.072, t + 0.042, "sine", 0.18);
        note(640, 3160, 0.54, 0.159, t, "noise", 0.133);
        note(121, 51, 0.56, 0.116, t + 0.214);
        break;
      case fx.frost:
        note(3630, 330, 0.84, 0.143, t, "noise", 0.072);
        note(587, 587, 2.63, 0.042, t, "sine", 0.18);
        note(588, 590, 2.54, 0.026, t + 0.04, "sine", 0.33);
        for (const [i, f] of [880, 1175, 1760].entries())
          note(f, f * 1.007, 0.79, 0.024, t + 0.064 * i);
        break;
      case fx.shatter:
        note(5950, 1370, 0.19, 0.217, t, "noise", 0.002);
        note(221, 75, 0.29, 0.084, t);
        for (const [i, f] of [2360, 1480, 1880].entries())
          note(f, f * 0.89, 0.36, 0.022, t + i * 0.038);
        break;
      case fx.storm:
        note(425, 3510, 0.64, 0.194, t, "noise", 0.143);
        bell(293.66, 0.049, t);
        bell(440, 0.044, t + 0.083);
        bell(880, 0.032, t + 0.166);
        break;
      case fx.star: {
        // One note per falling cluster, even for a fully soaked screen.
        const pitch = [440, 587, 659, 880, 1175, 880, 659, 587][
          Math.floor(s.storm / 15) % 8
        ];
        note(4010, 470, 0.2, 0.125, Math.max(0, t - 0.081), "noise", 0.066);
        note(pitch * 1.012, pitch, 0.61, 0.038, t);
        note(158, 62, 0.32, 0.068, t);
        break;
      }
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
        note(146.83, 146.83, 2.3, 0.068, 0, "triangle", 0.025);
        for (const [i, f] of [293.66, 440, 587.33, 739.99, 880].entries())
          bell(f, 0.055, i * 0.09);
        break;
    }
  }
  if (
    deaths &&
    (bossKill || (!s.fury && killedBy !== fx.shatter && killedBy !== fx.star))
  )
    release(killedBy, bossKill, deaths, releaseAt);
}
