import {
  gameAudio,
  gameOutput,
  releaseGameAudio,
} from "../../src/audio-session.ts";
import type { Action } from "./sim.ts";
import { random } from "./art.ts";

const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);
const chords = [
  [38, 45, 53, 57, 64],
  [34, 41, 50, 57, 60],
  [41, 48, 52, 57, 60],
  [36, 43, 50, 55, 64],
  [38, 45, 53, 60, 65],
  [31, 43, 50, 53, 57],
  [34, 41, 48, 53, 62],
  [33, 45, 52, 55, 61],
];
const solo = [
  74, 0, 81, 77, 0, 76, 72, 0, 69, 0, 72, 74, 77, 0, 0, 0, 77, 81, 84, 0, 81,
  79, 77, 0, 76, 0, 74, 72, 0, 67, 69, 0,
];
export class Score {
  ctx?: AudioContext;
  out?: GainNode;
  feedback?: GainNode;
  send?: GainNode;
  noise?: AudioBuffer;
  engine?: OscillatorNode;
  rumble?: GainNode;
  next = 0;
  step = 0;
  last = 0;
  unlock() {
    if (this.out || document.hidden) return;
    const c = gameAudio();
    if (!c) return;
    this.ctx = c;
    const bus = (this.out = c.createGain()),
      compress = c.createDynamicsCompressor();
    compress.threshold.value = -16;
    compress.ratio.value = 5;
    bus.gain.value = 0.65;
    bus.connect(compress);
    compress.connect(gameOutput(c));
    const d = c.createDelay(1),
      fb = (this.feedback = c.createGain()),
      filter = c.createBiquadFilter();
    this.send = c.createGain();
    this.send.gain.value = 0.33;
    filter.frequency.value = 2400;
    fb.gain.value = 0.37;
    d.delayTime.value = 0.38;
    this.send.connect(d);
    d.connect(filter);
    filter.connect(fb);
    fb.connect(d);
    filter.connect(bus);
    const rng = random(42);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const samples = this.noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = rng() * 2 - 1;
    this.engine = c.createOscillator();
    this.engine.type = "triangle";
    this.engine.frequency.value = 40;
    this.rumble = c.createGain();
    this.rumble.gain.value = 0.001;
    this.engine.connect(this.rumble);
    this.rumble.connect(bus);
    this.engine.start();
    this.next = c.currentTime + 0.05;
    this.step = 0;
  }
  release() {
    if (!this.out) return;
    this.engine?.stop();
    this.feedback?.disconnect();
    this.send?.disconnect();
    this.out.disconnect();
    this.out = undefined;
    this.ctx = undefined;
    releaseGameAudio();
  }
  tone(
    h: number,
    end: number,
    duration: number,
    level: number,
    wave: OscillatorType = "sine",
    when = 0,
    attack = 0.008,
    echo = false,
  ) {
    const c = this.ctx;
    if (!c || !this.out) return;
    const source = c.createOscillator(),
      g = c.createGain(),
      start = c.currentTime + when;
    source.type = wave;
    source.frequency.setValueAtTime(h, start);
    source.frequency.exponentialRampToValueAtTime(end, start + duration * 0.86);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(level, start + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(g);
    g.connect(this.out);
    if (echo) g.connect(this.send!);
    source.start(start);
    source.stop(start + duration + 0.05);
  }
  hiss(freq: number, end: number, duration: number, level: number, when = 0) {
    const c = this.ctx;
    if (!c || !this.out) return;
    const src = c.createBufferSource(),
      g = c.createGain(),
      f = c.createBiquadFilter(),
      start = c.currentTime + when;
    src.buffer = this.noise!;
    f.type = "lowpass";
    f.Q.value = 2;
    f.frequency.setValueAtTime(freq, start);
    f.frequency.exponentialRampToValueAtTime(end, start + duration);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(level, start + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    src.connect(f);
    f.connect(g);
    g.connect(this.out);
    src.start(start);
    src.stop(start + duration);
  }
  effect(k: Action | "clear" | "lost" | "ui") {
    if (!this.ctx) return;
    switch (k) {
      case "bolt":
        this.tone(936, 96, 0.15, 0.108, "triangle");
        this.tone(333, 60, 0.13, 0.094, "sawtooth");
        break;
      case "burst":
        if (this.ctx.currentTime - this.last < 0.065) return;
        this.last = this.ctx.currentTime;
        this.hiss(4400, 110, 0.82, 0.51);
        this.tone(152, 28, 0.81, 0.59);
        this.hiss(680, 50, 1.3, 0.6, 0.12);
        break;
      case "hurt":
        this.hiss(3400, 280, 0.39, 0.6);
        this.tone(185, 29, 0.45, 0.31, "square");
        break;
      case "break":
        this.hiss(6200, 1500, 0.26, 0.12);
        this.tone(780, 257, 0.12, 0.1, "triangle");
        break;
      case "shield":
        this.tone(525, 44, 0.93, 0.13, "sawtooth");
        this.hiss(7800, 70, 1.1, 0.31);
        break;
      case "charge":
        this.tone(220, 80, 0.22, 0.096, "triangle");
        break;
      case "zip":
      case "boost":
        this.hiss(270, 6300, 1.14, 0.54);
        this.tone(59, 146, 0.77, 0.23, "triangle");
        break;
      case "reflect":
        this.tone(350, 1870, 0.47, 0.2, "triangle", 0, 0.01, true);
        break;
      case "radio":
        this.tone(670, 710, 0.07, 0.05, "square");
        this.hiss(3900, 850, 0.18, 0.06);
        break;
      case "echo":
        for (const n of [38, 50, 57, 62, 69, 77])
          this.tone(hz(n) * 0.6, hz(n), 2, 0.11, "triangle", 0, 0.14, true);
        break;
      case "scan":
        this.tone(1860, 396, 0.96, 0.155, "sine", 0, 0.08, true);
        this.tone(120, 36, 1.86, 0.45);
        break;
      case "salvo":
        this.hiss(7800, 150, 0.68, 0.29);
        this.tone(65, 420, 0.67, 0.28, "triangle");
        break;
      case "tow":
        this.tone(140, 710, 1.12, 0.086, "triangle", 0, 0.78);
        break;
      case "lock":
        this.tone(1410, 1410, 0.12, 0.068);
        break;
      case "vent":
        this.hiss(7400, 440, 1.3, 0.15);
        this.tone(183, 135, 0.44, 0.075, "square");
        break;
      case "danger":
        this.tone(249, 249, 0.28, 0.1, "square");
        this.tone(249, 249, 0.28, 0.09, "square", 0.37);
        break;
      case "lost":
        this.hiss(8000, 80, 1.94, 0.58);
        this.tone(277, 28, 1.89, 0.38, "triangle");
        break;
      case "ui":
        this.tone(523, 784, 0.19, 0.14, "sine", 0, 0.01, true);
        break;
      case "clear":
      case "pickup":
      case "ring":
        (k === "clear"
          ? [50, 57, 62, 64, 69, 77]
          : k === "pickup"
            ? [69, 74, 81, 86]
            : [74, 81]
        ).forEach((m, j) =>
          this.tone(hz(m), hz(m), 1.28, 0.145, "sine", j * 0.091, 0.018, true),
        );
    }
  }
  tick(c: number, combat: number, speed: number) {
    const a = this.ctx;
    if (!a) return;
    this.engine!.frequency.setTargetAtTime(
      24 + speed * 0.58,
      a.currentTime,
      0.08,
    );
    this.rumble!.gain.setTargetAtTime(
      speed ? 0.075 : 0.002,
      a.currentTime,
      0.18,
    );
    if (this.next < a.currentTime - 0.25) this.next = a.currentTime + 0.01;
    while (this.next < a.currentTime + 0.14) {
      const beat = this.step++,
        sub = beat % 16,
        bar = (beat >> 4) % 8,
        chord = chords[bar];
      const shift = [0, 5, -2, -5, 3, 0][c],
        delay = Math.max(0, this.next - a.currentTime);
      const unit = 15 / (combat === 2 ? 120 : combat ? 101 : 79);
      this.next += unit;
      if (!sub) {
        for (const [j, note] of chord.entries()) {
          const freq = hz(note + shift);
          this.tone(
            freq,
            freq * 1.004,
            unit * 27,
            j ? 0.074 : 0.21,
            "sine",
            delay,
            0.43,
            true,
          );
          this.tone(
            freq * 0.999,
            freq * 0.995,
            unit * 24,
            0.044,
            "triangle",
            delay,
            0.61,
          );
        }
      }
      if (beat % 4 === 0) {
        const m = solo[(beat >> 2) % 32];
        if (m)
          this.tone(
            hz(m + shift),
            hz(m + shift),
            1.9,
            0.102,
            "sine",
            delay,
            0.073,
            true,
          );
      }
      if (combat) {
        if (sub % 4 === 0 || sub === 11 || (combat === 2 && sub === 6))
          this.tone(167, 32, 0.38, 0.34, "sine", delay);
        if (sub === 4 || sub === 12) {
          this.hiss(3800, 400, 0.32, 0.165, delay);
          this.tone(196, 70, 0.24, 0.17, "triangle", delay);
        }
        if (beat % 2 === 0 || combat === 2)
          this.hiss(8100, 3300, 0.07, 0.042, delay);
        if (sub % 2 === 0 || combat === 2) {
          const freq = hz(
            chord[[0, 2, 1, 3, 1, 2, 4, 3][sub % 8]] +
              shift +
              (sub % 2 ? 12 : 0),
          );
          this.tone(freq, freq, 0.33, 0.095, "triangle", delay, 0.012, true);
        }
      }
    }
  }
}
