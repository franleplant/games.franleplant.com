// Render small mono samples once, on demand. The audio thread plays a
// buffer per stroke instead of running an oscillator per resonant mode.
export const sampleRate = 32000;
const tau = Math.PI * 2;
type PartialTone = [hz: number, level: number, decay: number];

class Stroke {
  pcm: Float32Array;
  private seed: number;
  constructor(seconds: number) {
    this.pcm = new Float32Array(Math.ceil(seconds * sampleRate));
    this.seed = this.pcm.length * 7993;
  }

  private noise() {
    this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0;
    return this.seed / 2147483648 - 1;
  }

  // A short pitch bend at the onset gives the head of a drum its snap.
  tone(hz: number, level: number, decay: number, at = 0, from = hz, bend = 0.03, attack = 0.001) {
    const offset = Math.floor(at * sampleRate);
    const stop = Math.min(this.pcm.length, offset + Math.ceil(decay * sampleRate));
    const drop = Math.exp(-6 / (decay * sampleRate));
    const relax = Math.exp(-1 / (bend * sampleRate));
    const gain = 1 / (sampleRate * attack);
    let phase = 0,
      pitch = from - hz;
    for (let i = offset; i < stop; i++) {
      phase += ((hz + pitch) * tau) / sampleRate;
      this.pcm[i] += Math.sin(phase) * level * Math.min(1, (i - offset) * gain);
      level *= drop;
      pitch *= relax;
    }
    return this;
  }

  ring(tones: PartialTone[], at = 0) {
    for (const [hz, level, decay] of tones) this.tone(hz, level, decay, at);
    return this;
  }

  // State-variable bandpass. Move the resonance logarithmically through a
  // noise exciter. Different attack lengths separate the rush from contact.
  rush(
    start: number,
    end: number,
    level: number,
    duration: number,
    at = 0,
    attack = 0.002,
    q = 1,
  ) {
    const offset = Math.floor(at * sampleRate),
      count = duration * sampleRate;
    const stop = Math.min(this.pcm.length, offset + Math.ceil(count));
    const k = 1 / q;
    let a = 0,
      b = 0,
      c = 0,
      s1 = 0,
      s2 = 0;
    for (let i = offset; i < stop; i++) {
      const n = i - offset;
      if ((n & 31) === 0) {
        const g = Math.tan((Math.PI * start * Math.pow(end / start, n / count)) / sampleRate);
        a = 1 / (1 + g * (g + k));
        b = a * g;
        c = b * g;
      }
      const signal = this.noise() - s2;
      const band = a * s1 + b * signal;
      const low = s2 + b * s1 + c * signal;
      s1 = 2 * band - s1;
      s2 = 2 * low - s2;
      const edge = n / (sampleRate * attack);
      const env = edge < 1 ? edge : (1 - n / count) / (1 - attack / duration);
      this.pcm[i] += band * level * env * env;
    }
    return this;
  }

  // A damped, recirculating delay line produces a plucked string. A second
  // slightly shorter string sympathetically vibrates against the first.
  pluck(hz: number, level: number) {
    const period = Math.round(sampleRate / hz - 0.5);
    const string = new Float32Array(period);
    for (let i = 0; i < period; i++) string[i] = this.noise();
    let previous = 0;
    for (let i = 0; i < this.pcm.length; i++) {
      const n = i % period;
      const value = string[n];
      string[n] = 0.986 * (value + previous) * 0.5;
      previous = value;
      this.pcm[i] += value * level * Math.min(1, i / 39);
    }
    return this;
  }

  // DC rejection, a short tail fade, then peak match before mixing.
  finish() {
    let previous = 0,
      hp = 0,
      peak = 0.0001;
    for (let i = 0; i < this.pcm.length; i++) {
      const sample = this.pcm[i];
      hp = sample - previous + 0.996 * hp;
      previous = sample;
      const v = hp * Math.min(1, (this.pcm.length - i) / 384);
      const shaped = v / (1 + 0.44 * Math.abs(v));
      this.pcm[i] = shaped;
      peak = Math.max(peak, Math.abs(shaped));
    }
    for (let i = 0; i < this.pcm.length; i++) this.pcm[i] /= peak;
    return this.pcm;
  }
}

// Inharmonic pairs and different decay rates distinguish a ringing blade
// from a deadened block. The long steel modes are reserved for a clean parry.
function steel(full: boolean) {
  const length = full ? 1.12 : 0.38;
  return new Stroke(length)
    .rush(3700, 8200, 0.59, 0.043)
    .rush(860, 3800, 0.44, 0.115, 0.004)
    .tone(108, 0.75, 0.24, 0, 296, 0.009)
    .ring(
      [
        [583, 0.31, length * 0.84],
        [589, 0.19, length * 0.74],
        [1483, 0.35, length],
        [2108, 0.22, length * 0.61],
        [3261, 0.16, length * 0.36],
        [5479, 0.09, 0.092],
      ],
      0.004,
    )
    .tone(3540, 0.12, 0.085, 0.024, 4460, 0.017);
}

function weight(body: number) {
  return new Stroke(0.47)
    .tone(body, 0.76, 0.39, 0.005, body * 3.9, 0.019)
    .tone(body * 2.13, 0.37, 0.21, 0.003, body * 4.7, 0.009)
    .rush(1900, 370, 0.65, 0.074)
    .rush(490, 118, 1.04, 0.26, 0.003, 0.01);
}

function drum(low: number) {
  return new Stroke(0.88)
    .tone(low, 0.8, 0.82, 0, low * 2.9, 0.009, 0.003)
    .tone(low * 1.55, 0.39, 0.45, 0.004, low * 2.12, 0.011)
    .ring([
      [low * 2.27, 0.24, 0.29],
      [low * 3.17, 0.17, 0.17],
      [low * 4.28, 0.1, 0.12],
    ])
    .rush(1220, 132, 0.78, 0.176);
}

export const bank = {
  parry: () => steel(true),
  clash: () => steel(false),
  block: () =>
    weight(139)
      .ring(
        [
          [446, 0.31, 0.27],
          [912, 0.24, 0.23],
          [1795, 0.32, 0.15],
          [3710, 0.18, 0.072],
        ],
        0.003,
      )
      .rush(7000, 1260, 0.34, 0.165, 0.013, 0.024),
  hit: () => weight(84).rush(6200, 1270, 0.61, 0.118).tone(975, 0.16, 0.11, 0.006, 1810, 0.018),
  cut: () =>
    weight(65)
      .rush(8200, 2200, 0.44, 0.198, 0.01, 0.017)
      .ring(
        [
          [815, 0.19, 0.38],
          [2141, 0.15, 0.26],
          [4988, 0.13, 0.19],
        ],
        0.009,
      ),
  slash: () =>
    new Stroke(0.19)
      .rush(245, 2100, 1.24, 0.145, 0, 0.048)
      .rush(1500, 7200, 0.56, 0.109, 0.009, 0.036)
      .rush(4300, 230, 0.67, 0.103, 0.06, 0.004)
      .tone(231, 0.21, 0.16, 0, 705, 0.057, 0.027),
  draw: () =>
    new Stroke(0.43)
      .rush(520, 4100, 0.64, 0.214, 0, 0.044)
      .rush(8500, 1270, 0.57, 0.14, 0.027, 0.008)
      .ring(
        [
          [1061, 0.19, 0.31],
          [2513, 0.22, 0.39],
          [3479, 0.09, 0.175],
        ],
        0.044,
      ),
  dash: () =>
    new Stroke(0.39)
      .rush(780, 118, 0.86, 0.355, 0, 0.05)
      .rush(1650, 4120, 0.2, 0.123, 0, 0.032)
      .tone(67, 0.1, 0.28, 0.018, 195, 0.041, 0.027),
  shards: () => {
    const s = new Stroke(0.77);
    for (let i = 0; i < 9; i++) {
      const t = 0.008 + i * i * 0.006;
      s.rush(6860, 2200, 0.63 / (i + 1), 0.079, t).tone(
        1281 + ((i * 1877) % 4273),
        0.13 / (1 + i * 0.56),
        0.17,
        t,
      );
    }
    return s;
  },
  gong: () =>
    new Stroke(2.51)
      .ring([
        [109, 0.45, 2.41],
        [147, 0.44, 2.5],
        [149, 0.25, 2.24],
        [224, 0.25, 2.39],
        [389, 0.14, 1.66],
        [521, 0.09, 1.71],
        [927, 0.06, 0.94],
        [1565, 0.08, 0.37],
      ])
      .rush(680, 108, 0.69, 0.55),
  drop: () =>
    new Stroke(1.03)
      .tone(45, 0.88, 1.01, 0, 216, 0.032)
      .tone(71, 0.44, 0.74, 0.015, 154, 0.047)
      .rush(830, 84, 1.2, 0.59, 0.016, 0.02),
  crack: () =>
    new Stroke(0.65)
      .rush(6400, 2410, 0.71, 0.09)
      .rush(2960, 300, 0.64, 0.29, 0.035)
      .rush(490, 138, 0.92, 0.51, 0.053, 0.02)
      .tone(104, 0.57, 0.55, 0, 231, 0.014),
  roar: () =>
    new Stroke(1.77)
      .tone(53, 0.69, 1.54, 0, 114, 0.39, 0.082)
      .tone(84, 0.31, 1.6, 0.04, 175, 0.49, 0.101)
      .rush(180, 670, 1.9, 0.72, 0, 0.23, 4)
      .rush(506, 111, 1.27, 1.42, 0.31, 0.07, 2.7)
      .rush(1900, 320, 0.49, 1.24, 0.14, 0.14),
  warning: () =>
    new Stroke(0.74)
      .tone(82, 0.57, 0.79, 0, 404, 0.112)
      .tone(129, 0.34, 0.67, 0, 558, 0.125)
      .rush(920, 240, 0.82, 0.67, 0.011, 0.064, 2.9),
  rising: () =>
    new Stroke(0.87)
      .rush(130, 4600, 0.63, 0.86, 0, 0.63, 2)
      .rush(219, 1940, 0.61, 0.76, 0, 0.56, 4),
  echo: () =>
    new Stroke(0.4)
      .rush(5200, 157, 0.52, 0.33, 0.013, 0.092)
      .tone(192, 0.13, 0.37, 0, 915, 0.111, 0.071),
  // Two notes slide into a fifth as the hands set the blade. The upper
  // partials linger just long enough to carry on small phone speakers.
  tension: () =>
    new Stroke(0.31)
      .rush(480, 4620, 0.79, 0.289, 0, 0.198, 2.4)
      .tone(293.66, 0.72, 0.45, 0, 112, 0.086, 0.105)
      .tone(440, 0.41, 0.58, 0, 203, 0.065, 0.22)
      .tone(881, 0.23, 0.52, 0.046, 547, 0.09, 0.19),
  release: () =>
    new Stroke(0.48)
      .rush(800, 5900, 0.47, 0.029)
      .ring([
        [439.9, 0.52, 0.46],
        [882.8, 0.23, 0.38],
        [1323, 0.3, 0.32],
        [3262, 0.15, 0.12],
      ])
      .tone(87, 0.47, 0.18, 0, 219, 0.02),
  shear: () =>
    new Stroke(0.29)
      .rush(410, 7200, 2.1, 0.172, 0, 0.047, 1.15)
      .rush(4400, 380, 1.05, 0.205, 0.061, 0.02, 1.9)
      .tone(69, 0.85, 0.258, 0.042, 287, 0.024)
      .tone(146.83, 0.28, 0.23, 0.047, 396, 0.046),
  cue: () =>
    new Stroke(0.27)
      .ring([
        [1097, 0.37, 0.257],
        [2133, 0.28, 0.124],
        [3927, 0.13, 0.065],
      ])
      .rush(2187, 745, 0.68, 0.035),
  chime: () =>
    new Stroke(0.86)
      .ring([
        [587, 0.41, 0.84],
        [1178, 0.23, 0.5],
        [1603, 0.08, 0.42],
        [2421, 0.05, 0.24],
      ])
      .rush(2254, 981, 0.25, 0.035),
  click: () =>
    new Stroke(0.165)
      .ring([
        [392, 0.16, 0.158],
        [934, 0.18, 0.107],
        [1578, 0.12, 0.053],
      ])
      .rush(2230, 724, 0.51, 0.042),
  drum: () => drum(66),
  stick: () => drum(143),
  harp: () =>
    new Stroke(1.72).pluck(146.83, 0.82).pluck(147.9, 0.53).tone(146.83, 0.08, 1.52, 0.005),
  wind: () =>
    new Stroke(3.3)
      .rush(158, 364, 0.39, 3.19, 0, 1.21, 1.67)
      .rush(914, 311, 0.17, 3.28, 0, 1.77, 1.85),
};
export type Sample = keyof typeof bank;
