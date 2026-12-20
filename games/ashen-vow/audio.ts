import {
  gameAudio,
  gameOutput,
  releaseGameAudio,
} from "../../src/audio-session.ts";
import {
  fps,
  fx,
  gate,
  move,
  outcome,
  canFox,
  type Enemy,
  type State,
} from "./sim.ts";
import { encounter } from "./prompts.ts";

const tau = 2 * Math.PI;
const random = () => Math.random() * 2 - 1;

// The first arrival is dry. Short clusters of scattered reflections give way
// to an independent diffuse field in each ear. Air loss increases with time.
function temple(ctx: AudioContext) {
  const hz = ctx.sampleRate;
  const ir = ctx.createBuffer(2, Math.ceil(hz * 1.7), hz);
  for (let ear = 0; ear < 2; ear++) {
    const out = ir.getChannelData(ear);
    let low = 0,
      energy = 0;
    for (let i = Math.ceil(hz * 0.022); i < out.length; i++) {
      const t = i / hz;
      const cutoff = 850 + 4600 * Math.exp(-3 * t);
      low += (random() - low) * (1 - Math.exp((-tau * cutoff) / hz));
      out[i] = low * Math.min(1, (t - 0.022) / 0.048) * Math.exp(-3.7 * t);
      energy += out[i] ** 2;
    }
    const scale = 0.84 / Math.sqrt(energy);
    for (let i = 0; i < out.length; i++) out[i] *= scale;
    for (const [j, ms] of [12, 19, 27, 38, 51, 69, 82].entries()) {
      const start = Math.round(
        (hz * (ms + (ear ? (-1) ** j * 2.3 : 0))) / 1000,
      );
      for (let i = 0; i < 0.005 * hz; i++) {
        out[start + i] +=
          random() * 0.09 * Math.exp(-i / (0.001 * hz) - j * 0.16);
      }
    }
  }
  return ir;
}

function bake(ctx: AudioContext) {
  const hz = ctx.sampleRate;
  function sample(seconds: number, render: (t: number, i: number) => number) {
    const buffer = ctx.createBuffer(1, Math.ceil(seconds * hz), hz);
    const out = buffer.getChannelData(0);
    let peak = 0.001;
    for (let i = 0; i < out.length; i++) {
      out[i] =
        render(i / hz, i) * Math.min(1, (out.length - i - 1) / (0.02 * hz));
      peak = Math.max(peak, Math.abs(out[i]));
    }
    for (let i = 0; i < out.length; i++) out[i] /= peak;
    return buffer;
  }

  const white = sample(3, random);
  const grain = white.getChannelData(0);
  // Sum three relaxation times for pink, use a leaky integrator for brown.
  let a = 0,
    b = 0,
    c = 0,
    d = 0;
  const pink = sample(3, (_, i) => {
    const x = grain[i];
    a = 0.997 * a + 0.055 * x;
    b = 0.963 * b + 0.26 * x;
    c = 0.57 * c + x;
    return a + b + c + 0.19 * x;
  });
  const brown = sample(3, (_, i) => (d = 0.996 * d + grain[i]));

  // Fractional-delay Karplus–Strong. The two-point bridge filter contributes
  // half a sample of delay. A comb in the excitation sets the picking point.
  function string(f: number) {
    const period = hz / f - 0.5;
    const n = Math.floor(period),
      frac = period - n;
    const pick = Math.round(n * 0.18);
    const wire = new Float32Array(Math.ceil(1.85 * hz));
    let body = 0;
    return sample(1.85, (_, i) => {
      if (i < n) {
        // Release a displaced string along with the pick noise. This keeps
        // the fundamental present even when the random pick is very bright.
        const displacement = i < pick ? i / pick : (n - i) / (n - pick);
        wire[i] =
          displacement - 0.5 + 0.65 * (grain[(i + pick) % n] - grain[i]);
      } else {
        const k = i - n;
        wire[i] =
          0.497 *
          ((1 - frac) * wire[k] +
            (wire[k - 1] ?? 0) +
            frac * (wire[k - 2] ?? 0));
      }
      body += 0.35 * (wire[i] - body);
      return body + 0.27 * (wire[i] - body);
    });
  }

  // Integrate an exponential pitch fall. Drive the skin modes together, then
  // let the membrane decay more slowly than the beater and rim.
  function skin(
    start: number,
    end: number,
    bend: number,
    length: number,
    drive: number,
  ) {
    return sample(length, (t, i) => {
      const phase =
        tau * (end * t + (start - end) * bend * (1 - Math.exp(-t / bend)));
      const modes =
        Math.sin(phase) +
        0.38 * Math.sin(1.59 * phase) * Math.exp(-14 * t) +
        0.21 * Math.sin(2.14 * phase) * Math.exp(-30 * t);
      return (
        Math.tanh(drive * modes) *
          Math.min(1, t / 0.002) *
          Math.exp((-4.8 * t) / length) +
        grain[i] * 0.13 * Math.exp(-160 * t)
      );
    });
  }

  // Mode triples are frequency ratio, amplitude, and decay time in seconds.
  function resonator(f: number, length: number, modes: number[][]) {
    // Advance each damped sinusoid by recurrence to keep startup bounded.
    const poles = modes.map(([ratio, level, decay]) => {
      const radius = Math.exp(-1 / (hz * decay));
      const angle = (tau * f * ratio) / hz;
      return {
        a: 2 * radius * Math.cos(angle),
        b: radius * radius,
        previous: 0,
        current: level * radius * Math.sin(angle),
      };
    });
    return sample(length, () => {
      let value = 0;
      for (const p of poles) {
        value += p.previous;
        const next = p.a * p.current - p.b * p.previous;
        p.previous = p.current;
        p.current = next;
      }
      return value;
    });
  }
  const wood = resonator(840, 0.16, [
    [1, 1, 0.027],
    [1.57, 0.65, 0.018],
    [2.96, 0.57, 0.011],
    [4.2, 0.31, 0.009],
  ]);
  const bronze = resonator(110, 4, [
    [1, 1, 1.16],
    [1.012, 0.47, 0.98],
    [2.03, 0.52, 0.74],
    [2.71, 0.44, 0.49],
    [4.15, 0.22, 0.38],
    [5.38, 0.16, 0.2],
    [8.2, 0.11, 0.12],
  ]);
  const jade = resonator(587.33, 2, [
    [1, 1, 0.43],
    [1.005, 0.36, 0.56],
    [2, 0.24, 0.28],
    [2.76, 0.31, 0.19],
    [4.1, 0.12, 0.09],
  ]);
  const breath = pink.getChannelData(0);
  const flute = sample(4, (t, i) => {
    const phase =
      tau * 220 * t + 0.22 * Math.sin(tau * 4.7 * t) + 0.45 * Math.sin(7 * t);
    return (
      Math.sin(phase) +
      0.31 * Math.sin(2 * phase) +
      0.13 * Math.sin(3 * phase) +
      0.24 * breath[i % grain.length]
    );
  });

  return {
    room: temple(ctx),
    white,
    pink,
    brown,
    wood,
    bronze,
    jade,
    flute,
    low: string(146.83),
    mid: string(293.66),
    high: string(587.33),
    punch: skin(135, 44, 0.046, 0.34, 1.7),
    drop: skin(86, 36, 0.095, 0.92, 1.4),
    taiko: skin(152, 57, 0.022, 0.88, 1.24),
    shime: skin(312, 174, 0.012, 0.31, 1.16),
  };
}

type Bank = ReturnType<typeof bake>;
type Noise = "white" | "pink" | "brown";
type Shape = {
  attack?: number;
  pan?: number;
  sweep?: number;
  music?: boolean;
};

let bank: Bank | undefined;
let stage: Stage | undefined;

class Stage {
  readonly bank: Bank;
  readonly dry: GainNode;
  private voices: { end: number; music: boolean; cost: number }[] = [];
  private nextBeat = 0;
  private pulse = 0;
  private nextThreat = 0;
  private charged = false;
  private lit = -1;
  private fangAt = 0;
  private strongFox = false;
  private priority = false;

  readonly ctx: AudioContext;
  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    if (bank?.white.sampleRate !== ctx.sampleRate) bank = bake(ctx);
    this.bank = bank;
    this.dry = ctx.createGain();
    const send = ctx.createBiquadFilter();
    send.type = "highpass";
    send.frequency.value = 180;
    const hall = ctx.createConvolver();
    hall.normalize = false;
    hall.buffer = bank.room;
    const wet = ctx.createGain();
    wet.gain.value = 0.24;

    const drive = ctx.createWaveShaper();
    drive.curve = Float32Array.from(
      { length: 4097 },
      (_, i) => 0.94 * Math.tanh(1.6 * (i / 2048 - 1)),
    );
    drive.oversample = "2x";
    const rumble = ctx.createBiquadFilter();
    rumble.type = "highpass";
    rumble.frequency.value = 28;
    rumble.Q.value = -3;
    const glue = ctx.createDynamicsCompressor();
    glue.threshold.value = -12;
    glue.knee.value = 8;
    glue.ratio.value = 3;
    glue.attack.value = 0.004;
    glue.release.value = 0.16;
    // Catch coincident peaks escaping the compressor attack. Half-scale
    // input leaves 6 dB of space inside the lookup table. Unity below 0.75.
    const trim = ctx.createGain();
    trim.gain.value = 0.5;
    const ceiling = ctx.createWaveShaper();
    ceiling.curve = Float32Array.from({ length: 4097 }, (_, i) => {
      const x = i / 1024 - 2;
      if (Math.abs(x) <= 0.75) return x;
      return (
        Math.sign(x) * (0.75 + 0.15 * Math.tanh((Math.abs(x) - 0.75) / 0.15))
      );
    });
    this.dry.connect(send).connect(hall).connect(wet).connect(drive);
    this.dry
      .connect(drive)
      .connect(rumble)
      .connect(glue)
      .connect(trim)
      .connect(ceiling)
      .connect(gameOutput(ctx));
  }

  // Count pending starts as well as tails. FM takes two source slots.
  private envelope(
    t: number,
    duration: number,
    level: number,
    shape: Shape,
    decay: boolean,
    cost = 1,
  ) {
    const now = this.ctx.currentTime;
    let live = 0,
      total = 0,
      musical = 0;
    for (const voice of this.voices) {
      if (voice.end <= now) continue;
      this.voices[live++] = voice;
      total += voice.cost;
      if (voice.music) musical += voice.cost;
    }
    this.voices.length = live;
    const music = !!shape.music;
    // Leave space for live tells, deflections and the keeper's death bell.
    if (total + cost > (this.priority ? 56 : 44)) return;
    if (music && (musical + cost > 10 || total >= 30)) return;
    if (music) level *= 0.64;
    this.voices.push({ end: t + duration, music, cost });

    const gain = this.ctx.createGain();
    const rise = Math.min(shape.attack ?? 0.001, duration * 0.7);
    const end = t + duration;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(level, t + rise);
    if (decay)
      gain.gain.exponentialRampToValueAtTime(level * 0.008, end - 0.002);
    else gain.gain.setValueAtTime(level, end - Math.min(0.15, duration * 0.23));
    gain.gain.linearRampToValueAtTime(0, end);
    const pan = shape.sweep ?? shape.pan;
    if (pan) {
      const side = this.ctx.createStereoPanner();
      side.pan.setValueAtTime(shape.sweep ? -pan : pan, t);
      if (shape.sweep)
        side.pan.linearRampToValueAtTime(
          pan,
          t + rise + (duration - rise) * 0.39,
        );
      gain.connect(side).connect(this.dry);
    } else gain.connect(this.dry);
    return gain;
  }

  play(
    name: Exclude<keyof Bank, Noise | "room">,
    delay: number,
    level: number,
    rate = 1,
    shape: Shape = {},
    length = Infinity,
  ) {
    const buffer = this.bank[name];
    const duration = Math.min(buffer.duration / rate, length);
    const t = this.ctx.currentTime + delay;
    const gain = this.envelope(t, duration, level, shape, false);
    if (!gain) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    src.connect(gain);
    src.start(t);
    src.stop(t + duration);
  }

  air(
    color: Noise,
    delay: number,
    level: number,
    start: number,
    end: number,
    duration: number,
    shape: Shape = {},
    q = 0.85,
  ) {
    const t = this.ctx.currentTime + delay;
    const gain = this.envelope(t, duration, level, shape, true);
    if (!gain) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.bank[color];
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = q;
    filter.frequency.setValueAtTime(start, t);
    filter.frequency.exponentialRampToValueAtTime(end, t + duration * 0.68);
    src.connect(filter).connect(gain);
    src.start(t, Math.random() * (src.buffer.duration - duration));
    src.stop(t + duration);
  }

  // Audio-rate FM. The noisy sidebands die away before the ringing carrier.
  fm(
    delay: number,
    level: number,
    pitch: number,
    ratio: number,
    index: number,
    duration: number,
    shape: Shape = {},
    endPitch = pitch,
    modulator: OscillatorType = "sine",
  ) {
    const t = this.ctx.currentTime + delay;
    const gain = this.envelope(t, duration, level, shape, true, 2);
    if (!gain) return;
    const carrier = this.ctx.createOscillator();
    const mod = this.ctx.createOscillator();
    mod.type = modulator;
    const depth = this.ctx.createGain();
    mod.frequency.value = pitch * ratio;
    depth.gain.setValueAtTime(index * mod.frequency.value, t);
    depth.gain.exponentialRampToValueAtTime(1, t + duration * 0.55);
    mod.connect(depth).connect(carrier.frequency);
    carrier.frequency.setValueAtTime(pitch, t);
    carrier.frequency.exponentialRampToValueAtTime(
      endPitch,
      t + duration * 0.72,
    );
    carrier.connect(gain);
    for (const osc of [mod, carrier]) {
      osc.start(t);
      osc.stop(t + duration);
    }
  }

  pluck(f: number, t: number, level: number, pan: number, music = false) {
    const octave = f < 210 ? 0 : f < 420 ? 1 : 2;
    const name = (["low", "mid", "high"] as const)[octave];
    this.play(name, t, level, f / (146.83 * 2 ** octave), { pan, music });
  }

  chime(win: boolean) {
    this.play("bronze", 0, 0.23, win ? 1.335 : 0.89, { attack: 0.012 });
    const tones = win
      ? [293.66, 440, 587.33, 880]
      : [293.66, 220, 164.81, 146.83];
    tones.forEach((f, i) => {
      const t = i * (win ? 0.115 : 0.23);
      this.pluck(f, t, 0.24, i % 2 ? 0.32 : -0.32);
      if (win && i >= 2)
        this.play("jade", t, 0.093, f / 587.33, { pan: 0.3 - i * 0.19 });
    });
  }

  challenge(keeper: number) {
    const root =
      [73.42, 110, 61.74, 98, 82.41, 55, 123.47, 87.31, 65.41][keeper] ?? 73.42;
    this.air("pink", 0, 0.65, 530, 3100, 0.56, { attack: 0.11, sweep: -0.62 });
    this.play("taiko", 0.09, 0.37);
    this.play("bronze", 0.1, 0.21, root / 110, { attack: 0.032 });
    this.air("brown", 0.11, 0.58, 230, 62, 1.3, { attack: 0.05 });
    this.pluck(root * 2, 0.24, 0.25, -0.42);
    this.pluck(root * (keeper % 2 ? 3 : 1.5), 0.53, 0.23, 0.42);
  }

  private crack(t: number, level: number) {
    this.air("white", t, level, 5100, 880, 0.067, { attack: 0.003 }, 0.52);
    this.air("pink", t + 0.004, level * 1.15, 1360, 240, 0.16, {}, 0.46);
  }

  blade(
    combo: number,
    riposte: boolean,
    critical: boolean,
    t: number,
    moon = false,
  ) {
    const heavy = riposte || combo === 3 || critical;
    const up = combo === 2 && !riposte;
    const pitch =
      (riposte ? 1390 : up ? 1190 : heavy ? 825 : 970) * (1 + random() * 0.063);
    const sweep = up ? -0.74 : 0.74;
    const wind = Math.max(0, t - (heavy ? 0.09 : 0.042));
    this.air(
      "pink",
      wind,
      0.84,
      up ? 420 : 2800,
      up ? 5200 : 240,
      heavy ? 0.39 : 0.24,
      { attack: heavy ? 0.056 : 0.026, sweep },
      0.61,
    );
    this.air("white", wind, 0.39, up ? 2100 : 6100, up ? 7100 : 640, 0.2, {
      attack: 0.023,
      sweep,
    });
    this.crack(t, heavy ? 0.59 : 0.5);
    this.play("punch", t, moon ? 0.24 : 0.32, moon ? 1.27 : 1);
    this.fm(
      t,
      0.104,
      pitch,
      1.426,
      1.8,
      heavy ? 0.52 : 0.23,
      { pan: sweep * 0.35 },
      pitch * 0.95,
    );
    if (heavy) {
      this.play("drop", t + 0.027, 0.32);
      this.fm(t + 0.013, 0.088, pitch * 2.18, 1.19, 0.72, 0.8, {
        pan: -sweep * 0.55,
      });
    }
    if (moon)
      this.fm(
        t + 0.019,
        0.071,
        320,
        2.01,
        0.75,
        0.32,
        { attack: 0.042, sweep: -sweep },
        690,
      );
  }

  private clash(t: number, blocked: boolean, reflected: boolean) {
    const f = blocked ? 731 : reflected ? 1320 : 1167;
    this.crack(t, blocked ? 0.47 : 0.69);
    this.play("shime", t, blocked ? 0.24 : 0.33, 0.85);
    this.fm(t, 0.18, f, 1.413, 2.52, blocked ? 0.31 : 0.93);
    this.fm(t + 0.006, 0.128, f * 1.531, 1.21, 1.4, 0.53, { pan: -0.31 });
    if (!blocked) {
      this.fm(t + 0.012, 0.08, f * 2.006, 1.31, 0.69, 0.73, { pan: 0.43 });
      this.play("jade", t + 0.014, 0.09, f / 587.33, { attack: 0.019 });
      this.air("white", t + 0.015, 0.32, 7900, 2600, 0.23, { sweep: 0.6 });
    }
  }

  private dash(t: number, last: number) {
    this.air(
      "white",
      0,
      0.58,
      6300,
      190,
      0.41,
      { attack: 0.046, sweep: 0.87 },
      0.56,
    );
    this.air("brown", 0, 0.88, 280, 48, 0.54, { attack: 0.079 }, 0.52);
    this.play("punch", t, 0.33, 0.89);
    if (last - t > 0.06) this.crack(last, 0.29);
    this.air("pink", 0.29, 0.64, 410, 3500, 0.28, {
      attack: 0.06,
      sweep: -0.81,
    });
    this.play("shime", 0.452, 0.18, 0.64);
    for (const offset of [0, 0.019, 0.051, 0.089])
      this.air(
        "white",
        0.45 + offset,
        0.29 - offset * 2,
        2900 + random() * 600,
        510,
        0.092,
        { pan: -0.42 },
      );
  }

  private tide(t: number, last: number) {
    this.air(
      "brown",
      0,
      1.05,
      68,
      410,
      1.92,
      { attack: 0.28, sweep: 0.54 },
      0.48,
    );
    this.air(
      "pink",
      0,
      0.57,
      370,
      3600,
      1.19,
      { attack: 0.21, sweep: -0.7 },
      0.56,
    );
    this.play("punch", t, 0.3);
    this.fm(t, 0.14, 184, 1.63, 1.21, 0.32, { attack: 0.009 }, 73);
    this.air(
      "white",
      t,
      0.26,
      3500,
      860,
      1.48,
      { attack: 0.13, sweep: 0.51 },
      0.51,
    );
    const wash = Math.max(t + 0.19, last);
    this.air("pink", wash, 0.48, 660, 2800, 1.36, {
      attack: 0.24,
      sweep: -0.57,
    });
    // Small rising resonances in the wake of the breaking crest.
    for (const offset of [0, 0.083, 0.139, 0.31, 0.39]) {
      const f = 820 + random() * 340;
      this.air(
        "white",
        wash + offset,
        0.54,
        f,
        f * 2.24,
        0.116,
        { pan: random() * 0.69 },
        12,
      );
    }
  }

  private bolt(t: number, last: number, overload: boolean) {
    this.air("white", 0, 0.36, 930, 7400, 0.16, { attack: 0.072 });
    this.crack(t, 0.66);
    this.play("drop", t + 0.018, 0.4, 1.12);
    for (const [i, offset] of [
      0,
      0.017,
      0.068,
      Math.max(0.147, last - t),
    ].entries()) {
      const f = 1540 + random() * 620;
      this.fm(
        t + offset,
        0.2,
        f,
        1.37,
        3.6,
        0.054,
        { pan: i % 2 ? 0.51 : -0.51 },
        142,
        "sawtooth",
      );
      this.air("white", t + offset, 0.38, 7200, 370, 0.16);
    }
    this.air("brown", t + 0.05, 0.95, 340, 58, 1.48, { attack: 0.042 }, 0.49);
    this.air(
      "pink",
      t + 0.12,
      0.75,
      760,
      90,
      1.12,
      { attack: 0.072, sweep: -0.49 },
      0.55,
    );
    if (overload) {
      const roll = Math.max(last, t + 0.18);
      this.play("taiko", roll, 0.31, 0.78);
      this.air("brown", roll + 0.12, 0.81, 94, 190, 1.37, {
        attack: 0.18,
        sweep: 0.57,
      });
      for (const offset of [0, 0.052, 0.077])
        this.fm(
          roll + offset,
          0.15,
          930,
          2.35,
          3.9,
          0.073,
          { sweep: -0.72 },
          136,
          "sawtooth",
        );
    }
  }

  private bloom(t: number) {
    this.play("drop", t, 0.24, 1.17, { attack: 0.025 });
    this.air("pink", t, 0.38, 740, 4100, 1.25, { attack: 0.32, sweep: 0.62 });
    [293.66, 349.23, 440, 523.25, 587.33, 880].forEach((f, i) =>
      this.pluck(f, t + i * 0.068, 0.24 - i * 0.016, -0.6 + i * 0.24),
    );
    this.play("jade", t + 0.18, 0.16, 1, { attack: 0.022 });
  }

  private surge(t: number) {
    this.play("punch", t, 0.27, 1.15);
    this.play("bronze", t, 0.31, 1, { attack: 0.167 });
    for (const [i, f] of [220, 330, 440, 660].entries())
      this.play(
        "flute",
        t + i * 0.019,
        0.071 - i * 0.009,
        f / 220,
        { attack: 0.09, pan: -0.45 + i * 0.3 },
        0.58 - i * 0.05,
      );
  }

  private blood(t: number) {
    this.play("drop", t, 0.41);
    this.play("punch", t + 0.225, 0.36, 0.88);
    for (const dir of [-1, 1]) {
      const at = dir < 0 ? t : t + 0.21;
      this.air("white", at, 0.45, 640, 5800, 0.36, {
        attack: 0.073,
        sweep: dir * 0.78,
      });
      this.fm(
        at + 0.054,
        0.14,
        1200 + dir * 230,
        1.417,
        1.86,
        0.59,
        { sweep: dir * 0.7 },
        1320 + dir * 170,
      );
    }
  }

  private ice(t: number, freeze: boolean) {
    if (freeze) {
      this.play("jade", t, 0.17, 0.75, { attack: 0.21 });
      this.air("white", t, 0.46, 670, 7200, 1.18, {
        attack: 0.27,
        sweep: -0.57,
      });
      t += 0.18;
    }
    this.crack(t, 0.53);
    this.play("shime", t, 0.3, 0.88);
    for (const [i, f] of [1760, 2637, 1175, 3520, 2217].entries()) {
      const shard = t + i * i * (freeze ? 0.024 : 0.012);
      const pan = i % 2 ? -0.62 : 0.62;
      this.fm(shard, 0.103 - i * 0.012, f, 1.29, 0.49, freeze ? 1.21 : 0.49, {
        pan,
      });
      if (i > 1) this.air("white", shard, 0.22, 7400, 2100, 0.059, { pan });
    }
  }

  private meteor(t: number, opening: boolean) {
    const lead = opening ? 0.38 : 0.106;
    const start = opening ? t : Math.max(0, t - lead);
    const impact = opening ? t + lead : t;
    const sweep = random() * 0.72;
    this.air(
      "pink",
      start,
      0.79,
      4300,
      320,
      lead + 0.29,
      { attack: lead * 0.86, sweep },
      0.84,
    );
    this.air(
      "white",
      start,
      0.96,
      2350 + random() * 310,
      740,
      lead + 0.22,
      { attack: lead * 0.71, sweep },
      17,
    );
    this.play(opening ? "drop" : "punch", impact, opening ? 0.43 : 0.27);
    this.air("brown", impact, 0.87, 390, 56, opening ? 1.28 : 0.52, {}, 0.45);
    this.air("pink", impact, 0.64, 3300, 190, 0.55, {}, 0.54);
  }

  private spirit(slot: number, nine: boolean) {
    const f = [440, 587.33, 659.26, 493.88][slot] ?? 440;
    this.strongFox = nine;
    this.fangAt = 0;
    this.air("pink", 0, 0.72, 870, 4270, 0.42, { attack: 0.09, sweep: 0.55 });
    this.fm(
      0.059,
      0.13,
      f * 0.76,
      2.01,
      0.61,
      0.41,
      { attack: 0.087, pan: 0.42 },
      f * 1.25,
    );
    this.fm(
      0.244,
      0.094,
      f * 1.245,
      2.01,
      0.46,
      0.48,
      { attack: 0.044 },
      f * 0.7,
    );
    this.air("brown", 0.14, 0.77, 480, 66, 0.83, { attack: 0.14, sweep: 0.68 });
    this.play(nine ? "drop" : "punch", 0.16, 0.34);
    if (nine) this.surge(0.22);
  }

  private collapse(
    kind: number,
    boss: boolean,
    count: number,
    contact: number,
  ) {
    const t = contact + (boss ? 0.49 : kind === fx.tide ? 0.37 : 0.32);
    this.play(
      boss ? "drop" : "taiko",
      contact + 0.058,
      boss ? 0.41 : 0.2,
      0.86,
    );
    this.air("brown", contact + 0.06, 0.52, 285, 82, 0.44, {}, 0.47);
    this.air(
      "pink",
      t,
      0.38 + Math.min(count, 4) * 0.074,
      2700,
      470,
      boss ? 1.82 : 0.74,
      { attack: 0.036, sweep: -0.35 },
      0.5,
    );
    if (boss) {
      this.play("bronze", t, 0.29, 0.667, { attack: 0.023 });
      this.play("bronze", t + 0.127, 0.13, 1, { attack: 0.069, pan: 0.25 });
    }
  }

  private clack(t: number, rate: number, level = 0.24) {
    this.play("wood", t, level, rate);
    this.air("white", t, level * 0.85, 3200, 1150, 0.054);
  }

  // Only the draw is scheduled at windup. Release follows the live countdown
  // so an interrupt or freeze also stops the launch cue.
  private warning(e: Enemy) {
    if (e.tell === e.windup - 1) {
      switch (e.move) {
        case move.snipe:
        case move.crossfire:
          this.air("pink", 0, 0.55, 820, 3600, 0.51, { attack: 0.21 }, 2);
          this.fm(0, 0.092, 167, 2.98, 0.95, 0.39, { attack: 0.19 }, 232);
          this.clack(0, 1.26, 0.14);
          if (e.move === move.crossfire) this.clack(0.084, 1.48, 0.17);
          break;
        case move.toll:
          this.play("bronze", 0, 0.24, 1.189);
          break;
        case move.roots:
        case move.barrage:
          for (let i = 0; i < 3; i++)
            this.clack(
              i * 0.106,
              (e.move === move.roots ? 0.49 : 0.91) + i * 0.16,
            );
          break;
        case move.blink:
        case move.feint:
        case move.mirror:
          this.air("white", 0, 0.31, 1240, 5130, 0.39, {
            attack: 0.09,
            sweep: 0.69,
          });
          this.pluck(440, 0, 0.28, -0.57);
          if (e.move === move.mirror) this.pluck(659, 0.11, 0.24, 0.57);
          break;
        case move.rain:
        case move.blizzard:
          this.air("pink", 0, 0.63, 460, 4100, 0.88, {
            attack: 0.26,
            sweep: -0.68,
          });
          this.play("jade", 0.03, 0.14, e.move === move.rain ? 1.5 : 2);
          break;
        case move.wall:
        case move.brace:
          this.play("shime", 0, 0.21, 0.83);
          this.clack(0.022, 0.72);
          if (e.move === move.wall) this.play("taiko", 0.15, 0.25);
          break;
        case move.ritual:
        case move.eclipse:
        case move.hex:
        case move.howl:
          this.play("bronze", 0, 0.23, e.move === move.eclipse ? 0.63 : 0.89, {
            attack: 0.084,
          });
          this.play(
            "flute",
            0,
            0.13,
            e.move === move.howl ? 1.33 : 0.67,
            { attack: 0.19 },
            0.73,
          );
          this.air("brown", 0, 0.46, 135, 530, 0.85, { attack: 0.23 });
          break;
        default: {
          const ranged =
            e.move === move.orb ||
            e.move === move.volley ||
            e.move === move.wave;
          this.clack(0, ranged ? 1.32 : 0.94);
          this.play("taiko", 0.024, 0.18, ranged ? 1.32 : 0.95);
          this.play(
            "flute",
            0,
            0.092,
            ranged ? 1 : 0.5,
            { attack: 0.177 },
            0.53,
          );
        }
      }
    }
    if (
      (e.move === move.snipe && e.tell === 13) ||
      (e.move === move.crossfire && e.tell === 24)
    ) {
      this.pluck(330, 0, 0.31, -0.17);
      this.air("white", 0, 0.36, 5140, 410, 0.24, { sweep: -0.68 });
    }
    if (
      (e.move === move.blink && e.tell === 9) ||
      (e.move === move.feint && e.tell === 25)
    )
      this.air("white", 0, 0.45, 5400, 410, 0.26, {
        attack: 0.016,
        sweep: 0.65,
      });
    if (e.move === move.toll && e.tell === 23)
      this.play("jade", 0, 0.15, 0.445);
    if (e.move === move.ritual && e.tell === 17) this.clack(0, 1.18);
    if (e.tell === 15 && (e.kind === 6 || e.move === move.howl))
      this.clack(0, 0.81);
  }

  private music(s: State, boss: boolean, now: number) {
    if (now + 0.075 < this.nextBeat || (!boss && s.travel === gate)) return;
    const region = (s.stage - 1) % 3;
    const { root, scale, step } = regions[region];
    const interval = step * (boss ? 0.81 : 1);
    if (!this.nextBeat || now - this.nextBeat > step) {
      this.pulse = Math.floor(s.tick / (fps * step * 8)) * 8;
      this.nextBeat = now;
    }
    const t = Math.max(0, this.nextBeat - now);
    this.nextBeat = Math.max(this.nextBeat, now) + interval;
    const beat = this.pulse % 8;
    const bar = (Math.floor(this.pulse / 8) + 4 * region) % phrases.length;
    this.pulse++;
    if (s.frost) return;

    const pattern = boss ? drums[s.bossId] : bar % 2 ? "05" : "0";
    const accent = beat === 0 || beat === 4;
    const intensity = boss ? 1 + 0.14 * (bar % 4) : 0.82;
    if (pattern?.includes(String(beat))) {
      const hit = t + (accent ? 0 : Math.random() * 0.012);
      const rate = (accent ? 1 : 1.08) + random() * 0.026;
      this.play(
        accent ? "taiko" : "shime",
        hit,
        (accent ? 0.137 : 0.079) * intensity,
        rate,
        { music: true, pan: accent ? 0 : 0.26 },
      );
      this.play("wood", hit + 0.003, 0.064 * intensity, rate * 0.87, {
        music: true,
        pan: -0.24,
      });
    }
    if (boss && beat === 7 && bar % 2)
      this.play("shime", t + interval * 0.51, 0.072, 1.12, {
        music: true,
        pan: -0.24,
      });
    if (!beat) {
      const bass = root * (bar % 4 === 3 ? 0.375 : 0.25);
      this.play(
        "flute",
        t,
        0.033,
        bass / 220,
        { attack: 0.46, music: true },
        interval * 8.6,
      );
      if (!boss && bar % 2 === 0) {
        this.play(
          "flute",
          t,
          0.025,
          (root * 0.75) / 220,
          { attack: 0.59, pan: 0.32, music: true },
          interval * 6,
        );
        this.air("pink", t, 0.082, 640, 1480, 1.93, {
          attack: 0.55,
          pan: 0.32,
          music: true,
        });
      }
    }
    if (s.fury || s.storm || (boss && beat % 2)) return;
    const digit = phrases[bar][beat];
    if (digit === ".") return;
    const degree = Number(digit);
    const f =
      (boss ? root / 2 : root) *
      2 ** (scale[degree % 5] / 12 + Math.floor(degree / 5));
    this.pluck(
      f,
      t + 0.009,
      0.121 + random() * 0.012,
      beat % 3 ? 0.34 : -0.31,
      true,
    );
  }

  score(s: State, delays: readonly number[]) {
    const now = this.ctx.currentTime;
    const lead = encounter(s.enemies);
    // Winter Seal holds enemy countdowns on the same tick for three seconds.
    if (!s.frost) {
      this.priority = true;
      if (lead?.tell) this.warning(lead);
      else if (now >= this.nextThreat) {
        const threat = s.enemies.find(
          (e) =>
            e.kind >= 7 &&
            !e.leader &&
            e.tell > 0 &&
            (e.tell === e.windup - 1 ||
              (e.move === move.snipe && e.tell === 13)),
        );
        if (threat) {
          this.warning(threat);
          this.nextThreat = now + 0.28;
        }
      }
      this.priority = false;
    }

    if (s.charge === 100 && !this.charged) {
      this.pluck(659, 0, 0.16, -0.26);
      this.play("jade", 0.089, 0.083, 1.5);
    }
    this.charged = s.charge === 100;
    const fox = canFox(s) ? s.foxSlot : -1;
    if (fox >= 0 && fox !== this.lit) {
      this.pluck(440, 0, 0.17, -0.32);
      this.pluck(660, 0.061, 0.16, 0.32);
      if (s.foxCombo === 2) this.play("jade", 0.115, 0.076, 2);
    }
    this.lit = fox;
    this.music(s, lead?.kind === 6, now);
    if (s.outcomes & outcome.resonance) this.surge(0.047);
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

    if (captain) {
      this.pluck(captain === 2 ? 587 : 440, 0, 0.25, -0.39);
      if (captain === 4) this.play("taiko", 0, 0.28);
      else this.play("jade", 0.083, 0.13, captain === 7 ? 0.75 : 1.5);
    }
    if (falling) this.clack(0, falling > 1 ? 0.52 : 0.72, 0.17);

    // Give the counter and keeper bell priority over multi-hit skill tails.
    this.priority = true;
    if (bossKill) this.collapse(killedBy, true, deaths, releaseAt);
    const counter = contacts.get(fx.parry) ?? contacts.get(fx.reflect);
    if (counter !== undefined)
      this.clash(counter, false, contacts.has(fx.reflect));
    this.priority = false;
    if (bladeAt < Infinity) {
      this.blade(
        contacts.has(fx.finish) ? 3 : s.combo,
        contacts.has(fx.riposte),
        critical,
        bladeAt,
        !!s.fury,
      );
      if (!s.fury && lastBlade - bladeAt > 0.045) this.crack(lastBlade, 0.31);
    }

    for (const [kind, t] of contacts) {
      switch (kind) {
        case fx.fox: {
          const event = s.effects.find((e) => e.kind === fx.fox)!;
          this.spirit(event.damage, event.x === 9);
          break;
        }
        case fx.fang:
          if (now >= this.fangAt) {
            this.fangAt = now + 0.066;
            this.air("white", t, 0.42, 5100, 460, 0.155, {
              sweep: random() * 0.66,
            });
            this.play(
              "punch",
              t,
              this.strongFox ? 0.32 : 0.22,
              this.strongFox ? 0.82 : 1.3,
            );
          }
          break;
        case fx.fury:
          this.blood(t);
          break;
        case fx.frost:
          this.ice(t, true);
          break;
        case fx.shatter:
          this.ice(t, false);
          break;
        case fx.storm:
          this.meteor(t, true);
          break;
        case fx.star:
          this.meteor(t, false);
          break;
        case fx.dash:
          this.dash(t, lastCastHit);
          break;
        case fx.tide:
          this.tide(t, lastCastHit);
          break;
        case fx.bolt:
          this.bolt(t, lastCastHit, !!(s.outcomes & outcome.overload));
          break;
        case fx.bloom:
          this.bloom(t);
          break;
        case fx.ember:
          this.air("pink", t, 0.42, 3100, 540, 0.24);
          break;
        case fx.evade:
          if (!captain) {
            this.air("white", t, 0.43, 4300, 320, 0.33, {
              attack: 0.046,
              sweep: -0.72,
            });
            this.pluck(880, t + 0.045, 0.19, 0.52);
          }
          break;
        case fx.hit:
          if (hurt) {
            this.play("punch", t, 0.43, 0.83);
            this.crack(t, 0.51);
            this.air("brown", t, 0.64, 550, 134, 0.31);
          } else if (counter === undefined) this.clash(t, true, false);
          break;
        case fx.break:
          this.play("drop", t, 0.36);
          this.ice(t, false);
          break;
        case fx.gate:
          this.play("bronze", t, 0.27, 1.335);
          [293.66, 440, 587.33, 739.99, 880].forEach((f, i) =>
            this.pluck(f, t + i * 0.09, 0.24, -0.48 + i * 0.24),
          );
          break;
      }
    }
    if (deaths && !bossKill) this.collapse(killedBy, false, deaths, releaseAt);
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

export function enable(on: boolean) {
  if (!on) {
    releaseGameAudio();
    stage = undefined;
    return;
  }
  const ctx = gameAudio();
  if (ctx && stage?.ctx !== ctx) stage = new Stage(ctx);
}

export function chime(win = true) {
  stage?.chime(win);
}

export function denied() {
  stage?.play("wood", 0, 0.18, 0.61);
  stage?.play("shime", 0.032, 0.117, 0.68);
}

export function challenge(keeper: number) {
  stage?.challenge(keeper);
}

export function score(s: State, delays: readonly number[] = []) {
  if (stage?.ctx.state === "running") stage.score(s, delays);
}
