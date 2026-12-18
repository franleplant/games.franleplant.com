import {
  gameAudio,
  gameOutput,
  releaseGameAudio,
} from "../../src/audio-session.ts";
import type { FX, Road } from "./road.ts";
import { Dialogue } from "./dialogue.ts";

type Voice = { o: OscillatorNode; g: GainNode };
const notes = [38, 38, 41, 36, 31, 34];
const freq = (m: number) => 440 * 2 ** ((m - 69) / 12);

export class Mixer {
  ctx?: AudioContext;
  master?: GainNode;
  noise?: AudioBuffer;
  engine: Voice[] = [];
  beat = 0;
  next = 0;
  muted = false;
  private voice = new Dialogue();
  silence() {
    this.voice.stop();
    if (this.master && this.ctx)
      this.master.gain.setTargetAtTime(0.53, this.ctx.currentTime, 0.14);
  }
  speak(line: string, done?: () => void) {
    if (this.muted || !this.master || !this.ctx || !line) return;
    this.master.gain.setTargetAtTime(0.25, this.ctx.currentTime, 0.04);
    void this.voice.play(line, () => {
      this.silence();
      done?.();
    });
  }
  on() {
    if (this.muted || this.ctx) return;
    const c = gameAudio();
    if (!c) return;
    this.ctx = c;
    const bus = c.createGain(),
      limiter = c.createDynamicsCompressor();
    bus.gain.value = 0.54;
    limiter.threshold.value = -13;
    limiter.ratio.value = 6;
    bus.connect(limiter);
    limiter.connect(gameOutput(c));
    this.master = bus;
    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const x = this.noise.getChannelData(0);
    for (let j = 0; j < x.length; j++) x[j] = Math.random() * 2 - 1;
    for (const kind of [
      "sawtooth",
      "triangle",
      "sine",
      "sawtooth",
    ] as OscillatorType[]) {
      const o = c.createOscillator(),
        g = c.createGain(),
        low = c.createBiquadFilter();
      o.type = kind;
      low.frequency.value = this.engine.length === 3 ? 148 : 290;
      g.gain.value = 0;
      o.connect(low);
      low.connect(g);
      g.connect(bus);
      o.start();
      this.engine.push({ o, g });
    }
    this.next = c.currentTime;
  }
  off() {
    this.silence();
    this.engine.forEach((v) => v.o.stop());
    this.engine = [];
    this.master?.disconnect();
    this.ctx = undefined;
    releaseGameAudio();
  }
  sound(
    kind: OscillatorType | "noise",
    f: number,
    to: number,
    duration: number,
    gain: number,
    wait = 0,
    attack = 0.004,
  ) {
    const c = this.ctx;
    if (!c) return;
    const time = c.currentTime + wait;
    const g = c.createGain();
    g.gain.setValueAtTime(0, time);
    g.gain.linearRampToValueAtTime(gain, time + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    g.connect(this.master!);
    if (kind === "noise") {
      const n = c.createBufferSource(),
        b = c.createBiquadFilter();
      b.type = "bandpass";
      b.Q.value = 0.83;
      b.frequency.setValueAtTime(f, time);
      b.frequency.exponentialRampToValueAtTime(to, time + duration);
      n.buffer = this.noise!;
      n.connect(b);
      b.connect(g);
      n.start(time);
      n.stop(time + duration);
    } else {
      const o = c.createOscillator();
      o.type = kind;
      o.frequency.setValueAtTime(f, time);
      o.frequency.exponentialRampToValueAtTime(to, time + duration);
      o.connect(g);
      o.start(time);
      o.stop(time + duration);
    }
  }
  fx(k: FX | "select" | "win" | "loss") {
    const beep = (f: number, delay = 0) =>
      this.sound("sine", f, f, 0.235, 0.113, delay);
    switch (k) {
      case "pierce":
      case "counter":
      case "ram": {
        // Bass transient and ringing metal, with the octave rising on a reversal.
        this.sound("sine", 151, 28, 0.62, 0.59);
        this.sound("noise", 3700, 110, 0.47, 0.54);
        this.sound("noise", 790, 45, 0.83, 0.29, 0.084);
        if (k === "counter") {
          this.sound("triangle", 177, 716, 0.26, 0.18);
          beep(1432, 0.13);
        } else if (k === "pierce") {
          this.sound("sawtooth", 1220, 44, 0.34, 0.17);
        } else {
          this.sound("noise", 1530, 2750, 0.32, 0.24, 0.11);
        }
        break;
      }
      case "select":
        this.sound("triangle", 650, 990, 0.127, 0.12);
        break;
      case "gun":
        this.sound("noise", 3500, 210, 0.114, 0.197);
        this.sound("triangle", 190, 64, 0.074, 0.156);
        break;
      case "boom":
      case "hit":
        this.sound("noise", 1450, 60, 0.68, 0.514);
        this.sound("sine", 133, 38, 0.53, 0.488);
        break;
      case "slip":
        this.sound("noise", 850, 2900, 0.61, 0.185);
        break;
      case "heal":
      case "fuel":
      case "tape":
      case "gate":
        beep(k === "fuel" ? 712 : 514);
        beep(k === "tape" ? 1413 : 938, 0.087);
        break;
      case "radio":
        this.sound("noise", 3100, 450, 0.15, 0.071);
        beep(352);
        break;
      case "boost":
      case "jump":
        this.sound("noise", 4400, 161, 0.728, 0.22);
        this.sound("triangle", 96, 747, 0.6, 0.132);
        break;
      case "land":
        this.sound("sine", 103, 43, 0.36, 0.33);
        break;
      case "warn":
        this.sound("triangle", 720, 650, 0.154, 0.176);
        this.sound("triangle", 720, 650, 0.154, 0.142, 0.18);
        break;
      case "shot":
        this.sound("noise", 5400, 146, 0.318, 0.244);
        break;
      case "shock":
        this.sound("sawtooth", 552, 31, 0.97, 0.114);
        this.sound("noise", 3800, 91, 0.95, 0.418);
        break;
      case "win":
      case "loss":
        (k === "win" ? [50, 57, 62, 65, 69] : [53, 50, 45, 38]).forEach(
          (m, i) =>
            this.sound("triangle", freq(m), freq(m), 1.12, 0.206, i * 0.119),
        );
        break;
    }
  }
  tick(r?: Road) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    this.engine.forEach(({ o, g }, i) => {
      const gear = r ? Math.min(5, Math.floor(r.speed / 13)) : 0;
      const rpm = r
        ? 33 + 4 * gear + (r.speed - 13 * gear) * 2.65 + Math.sin(t * 41) * 0.87
        : 33;
      o.frequency.setTargetAtTime(rpm * [1.006, 2, 0.5, 0.981][i], t, 0.063);
      const volume = r
        ? r.boosted
          ? 0.12
          : r.t < 1.65
            ? 0.21
            : r.sliding
              ? 0.105
              : 0.076
        : 0;
      g.gain.setTargetAtTime(volume * [0.86, 0.58, 1.32, 0.68][i], t, 0.082);
    });
    if (t < this.next - 0.06) return;
    const beat = this.beat++,
      n = beat % 16,
      bar = Math.floor(beat / 16) % 4;
    const root = notes[r?.route.region ?? 0] + [0, -2, -5, -7][bar];
    const step = r?.boss ? 0.119 : r ? 0.139 : 0.202;
    const note = (
      m: number,
      len: number,
      gain: number,
      type: OscillatorType = "triangle",
    ) =>
      this.sound(
        type,
        freq(m),
        freq(m),
        len,
        gain,
        Math.max(0, this.next - t),
        0.018,
      );
    if (n === 0) {
      note(root, step * 19, 0.172);
      note(root + 19, step * 16, 0.078, "sine");
      note(root + 15, step * 21, 0.066, "sine");
    }
    if (n % 4 === 2 || n === 9)
      note(root + 12 + [12, 7, 0, 3][Math.floor(n / 4)], step * 4, 0.067);
    if (r) {
      if (n % 2 === 0) note(root + (n % 8 === 6 ? 12 : 0), 0.213, 0.182);
      if (n % 4 === 0) this.sound("sine", 160, 38, 0.271, 0.344);
      if (n % 8 === 4) this.sound("noise", 2055, 381, 0.236, 0.217);
      if (n % 2 || r.boss) this.sound("noise", 7444, 5800, 0.098, 0.101);
    }
    this.next = Math.max(t, this.next) + step;
  }
}
