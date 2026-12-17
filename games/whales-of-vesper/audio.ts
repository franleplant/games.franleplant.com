import { gameAudio, gameOutput, releaseGameAudio } from "../../src/audio-session.ts";
import type { Voyage } from "./game.ts";

// Plucked bronze, bowed glass and the four bars of Kit's call.
const melody = [
  7, 12, 14, 19, 16, 14, 12, 7, 4, 7, 11, 14, 16, 11, 7, 2, 0, 7, 9, 16, 14, 9, 7, 4, -3, 4, 7, 12, 9, 7,
  4, 2,
];
const bass = [0, -5, -3, -8, -7, -5, -8, -5];
export class Score {
  wind?: AudioBufferSourceNode;
  ctx?: AudioContext;
  bus?: GainNode;
  echo?: DelayNode;
  air?: GainNode;
  noise?: AudioBuffer;
  next = 0;
  beat = 0;
  last = -1;
  start() {
    if (this.bus) return;
    const ctx = gameAudio();
    if (!ctx) return;
    const output = gameOutput(ctx);
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.connect(output);
    const bus = ctx.createGain();
    bus.gain.value = 0.68;
    bus.connect(limiter);
    const echo = ctx.createDelay(),
      fade = ctx.createGain();
    echo.delayTime.value = 0.363;
    fade.gain.value = 0.28;
    echo.connect(fade);
    fade.connect(bus);
    fade.connect(echo);
    this.ctx = ctx;
    this.bus = bus;
    this.echo = echo;
    this.next = ctx.currentTime + 0.03;
    if (!this.noise) {
      const n = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
      const d = n.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.noise = n;
    }
    const wind = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter(),
      gain = ctx.createGain();
    this.wind = wind;
    wind.buffer = this.noise;
    wind.loop = true;
    filter.type = "lowpass";
    filter.frequency.value = 570;
    this.air = gain;
    gain.gain.value = 0.07;
    wind.connect(filter).connect(gain).connect(bus);
    wind.start();
  }
  stop() {
    if (!this.bus) return;
    this.wind?.stop();
    this.wind = undefined;
    this.bus.disconnect();
    this.bus = undefined;
    this.echo = undefined;
    this.air = undefined;
    releaseGameAudio();
  }
  tone(
    f: number,
    dur: number,
    volume: number,
    delay = 0,
    wave: OscillatorType = "sine",
    end = f,
    attack = 0.012,
    reverb = true,
  ) {
    const c = this.ctx;
    if (!c || !this.bus || !this.echo) return;
    const t = c.currentTime + delay,
      o = c.createOscillator(),
      g = c.createGain();
    o.type = wave;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(end, t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(volume, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.bus);
    if (reverb) g.connect(this.echo);
    o.start(t);
    o.stop(t + dur + 0.03);
  }
  hiss(dur: number, volume: number, f: number, end: number, delay = 0) {
    const c = this.ctx;
    if (!c || !this.bus || !this.noise) return;
    const t = c.currentTime + delay,
      n = c.createBufferSource(),
      g = c.createGain(),
      filter = c.createBiquadFilter();
    n.buffer = this.noise;
    n.loop = true;
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(f, t);
    filter.frequency.exponentialRampToValueAtTime(end, t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(volume, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(filter).connect(g).connect(this.bus);
    n.start(t, Math.random() * 3);
    n.stop(t + dur);
  }
  bell(hz: number, vol = 0.24, time = 0) {
    [1, 2.005, 2.997, 4.17, 5.38].forEach((k, i) =>
      this.tone(hz * k, 3.7 / (1 + i * 0.62), vol / (1 + 2 * i), time),
    );
    this.hiss(0.078, 0.13, 5800, 800, time);
  }
  song(hz: number, delay = 0) {
    this.tone(hz, 3.9, 0.126, delay, "sine", hz * 0.63, 0.9);
    this.tone(hz * 2, 3.1, 0.046, delay, "sine", hz * 1.25, 0.85);
    this.tone(hz * 0.63, 2.8, 0.094, delay + 2, "sine", hz * 0.97, 0.84);
  }
  event = (s: string, n = 0) => {
    switch (s) {
      case "bell":
        this.bell([293.66, 369.99, 440][n]);
        break;
      case "line":
        this.hiss(1.6, 0.28, 7400, 400);
        this.tone(227, 0.84, 0.066, 0, "triangle", 1077);
        this.tone(76, 1, 0.17, 0, "sine", 34);
        break;
      case "jump":
      case "fall":
        this.hiss(0.74, 0.16, 2700, 200);
        this.tone(337, 0.56, 0.045, 0, "sine", s === "jump" ? 559 : 90);
        break;
      case "land":
      case "step":
        this.hiss(0.19, 0.19 + n * 0.09, 1170, 350);
        this.tone(
          125 + Math.random() * 30,
          0.15,
          s === "land" ? 0.24 : 0.13,
          0,
          "sine",
          44,
          0.005,
          false,
        );
        this.hiss(0.13, 0.058, 4100, 650, 0.052);
        break;
      case "warn":
        this.tone(635, 0.23, 0.063);
        break;
      case "thunder":
        this.hiss(3.9, 0.75, 2300, 74);
        this.tone(76, 2.89, 0.38, 0, "sine", 31);
        this.hiss(3, 0.5, 500, 140, 0.24);
        break;
      case "success":
        this.hiss(0.22, 0.2, 3700, 100);
        this.bell(587, 0.084);
        this.bell(880, 0.073, 0.19);
        break;
      case "voice":
        this.hiss(0.21, 0.075, 4600, 740);
        this.tone(n ? 370 : 740, 0.146, 0.043, 0, "triangle", n ? 440 : 587);
        break;
      case "gear":
        for (let i = 0; i < 6; i++) {
          this.hiss(0.167, 0.16, 1700, 480, 0.068 * i);
          this.tone(140, 0.12, 0.07, i * 0.068, "triangle", 56);
        }
        break;
      case "break":
        this.hiss(1, 0.45, 5600, 110);
        this.bell(623, 0.15);
        this.tone(150, 0.85, 0.28, 0, "sine", 33);
        break;
      case "shot":
        this.hiss(0.24, 0.2, 4500, 190);
        this.tone(1274, 0.38, 0.1, 0, "triangle", 160);
        break;
    }
  };
  play(g: Voyage) {
    if (!this.ctx || !this.bus || !this.air) return;
    const t = this.ctx.currentTime,
      storm = g.stormOn;
    this.air.gain.setTargetAtTime(g.riding ? 0.56 : storm ? 0.21 : 0.084, t, 0.36);
    const section = g.end >= 0 ? 5 : g.chapter;
    if (this.last !== section) {
      this.beat = 0;
      this.last = section;
      this.next = t + 0.04;
      this.song(section === 3 ? 227 : 157, 0.46);
    }
    if (this.next < t) this.next = t + 0.01;
    if (this.next > t + 0.23) return;
    const i = this.beat++,
      offset = this.next - t,
      root = [146.83, 164.81, 123.47, 110, 146.83, 196][section];
    const freq = (n: number) => root * 2 ** (n / 12);
    const length = [0.485, 0.342, 0.309, 0.66, 0.39, 0.51][section];
    const chord = bass[(i >> 3) % 8];
    if (i % 8 === 0) {
      for (const note of [0, 7, 12])
        this.tone(
          freq(chord + note - 12),
          length * 12,
          0.086,
          offset,
          "sine",
          freq(chord + note - 12) * 1.005,
          0.63,
        );
    }
    if (storm && i % 2 === 0) this.tone(88, length * 1.86, 0.12, offset, "triangle", 38);
    if (i % 32 < 27 && (!storm || i % 2 === 0)) {
      const note = melody[(i + section * 8) % 32] + (section === 3 ? 12 : 0);
      const f = freq(note);
      this.tone(f, 1.91, 0.076, offset, "triangle", f, 0.037);
      this.tone(f * 2.01, 1, 0.041, offset);
    }
    if (i % 64 === 50) this.song(root * 1.36, offset + 0.25);
    this.next += length;
  }
}
