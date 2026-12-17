import {
  gameAudio,
  gameOutput,
  releaseGameAudio,
} from "../../src/audio-session.ts";
import type { FX } from "./engine.ts";

const scale = [0, 2, 3, 7, 9, 12, 14, 15, 19, 21];
const phrase = [
  5, -1, 3, 4, 2, -1, 1, -1, 0, 2, 4, -1, 3, -1, -1, -1, 5, -1, 7, 8, 6, -1, 4,
  -1, 3, 4, 2, 1, 0, -1, -1, -1,
];
export class Sound {
  context?: AudioContext;
  output?: GainNode;
  noise?: AudioBuffer;
  next = 0;
  beat = 0;
  enabled = true;
  active = true;
  unlock() {
    if (!this.enabled || document.hidden) return;
    try {
      const c = gameAudio();
      if (!c) return;
      if (!this.output || this.context !== c) {
        this.context = c;
        const out = (this.output = c.createGain());
        const limit = c.createDynamicsCompressor();
        out.gain.value = 0.48;
        out.connect(limit);
        limit.connect(gameOutput(c));
        if (!this.noise || this.noise.sampleRate !== c.sampleRate) {
          const buf = (this.noise = c.createBuffer(
            1,
            c.sampleRate * 0.55,
            c.sampleRate,
          ));
          const data = buf.getChannelData(0);
          for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        }
        this.next = c.currentTime + 0.05;
        c.onstatechange = () => {
          if (c.state === "running") this.next = c.currentTime + 0.05;
        };
      }
      this.active = true;
      this.volume();
    } catch {}
  }
  volume() {
    if (!this.active || !this.enabled) {
      releaseGameAudio();
      this.output = undefined;
    }
    if (this.context && this.output)
      this.output.gain.setTargetAtTime(
        this.enabled && this.active ? 0.48 : 0,
        this.context.currentTime,
        0.03,
      );
  }
  mute() {
    this.enabled = !this.enabled;
    if (this.enabled) this.unlock();
    this.volume();
  }
  tone(
    freq: number,
    duration: number,
    level: number,
    wave: OscillatorType = "sine",
    slide = 1,
    delay = 0,
    attack = 0.009,
  ) {
    const c = this.context!;
    const osc = c.createOscillator(),
      g = c.createGain(),
      t = c.currentTime + delay;
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * slide, t + duration);
    g.gain.setValueAtTime(0.00001, t);
    g.gain.exponentialRampToValueAtTime(level, t + attack);
    g.gain.exponentialRampToValueAtTime(0.00001, t + duration);
    osc.connect(g);
    g.connect(this.output!);
    osc.start(t);
    osc.stop(t + duration + 0.01);
  }
  air(hz: number, length: number, gain: number, slide: number, delay = 0) {
    const c = this.context!,
      t = c.currentTime + delay,
      source = c.createBufferSource(),
      filter = c.createBiquadFilter(),
      g = c.createGain();
    source.buffer = this.noise!;
    filter.type = "bandpass";
    filter.Q.value = 0.79;
    filter.frequency.setValueAtTime(hz, t);
    filter.frequency.exponentialRampToValueAtTime(hz * slide, t + length);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.019);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    source.connect(filter);
    filter.connect(g);
    g.connect(this.output!);
    source.start(t);
    source.stop(t + length);
  }
  pluck(f: number, d: number, v: number) {
    this.tone(f, 1.42, v, "triangle", 0.995, d);
    this.tone(f * 2.01, 0.46, v * 0.31, "sine", 0.99, d);
    this.tone(f * 3.003, 0.23, v * 0.21, "sine", 0.98, d);
  }
  playFrame(events: FX[]) {
    // Keep every visual, but play a single transient for simultaneous contacts.
    const cues = new Map<string, FX>();
    for (const f of events) {
      if (["flame", "note", "number", "heal"].includes(f.kind)) continue;
      const key = f.kind === "cut" && f.value === "foe" ? "hostile" : f.kind;
      const prior = cues.get(key);
      if (!prior || f.n > prior.n) cues.set(key, f);
    }
    for (const f of cues.values()) this.fx(f);
  }
  fx(e: FX) {
    if (
      !this.enabled ||
      !this.active ||
      !this.output ||
      this.context?.state !== "running"
    )
      return;
    switch (e.kind) {
      case "ready":
        this.tone(740, 0.22, 0.1, "sine", 1.18);
        this.tone(1110, 0.27, 0.065, "sine", 1.05);
        break;
      case "cut": {
        const drawn = e.value === "draw",
          end = e.value === "end",
          reverse = e.value === "back";
        const heavy = drawn || end;
        this.air(
          drawn ? 3100 : reverse ? 5500 : 4200,
          heavy ? 0.32 : 0.18,
          heavy ? 0.49 : 0.34,
          0.14,
        );
        this.tone(
          drawn ? 183 : end ? 234 : reverse ? 392 : 310,
          heavy ? 0.23 : 0.13,
          0.115,
          "triangle",
          0.34,
        );
        if (drawn) this.tone(987, 0.42, 0.105, "sine", 0.77);
        break;
      }
      case "spark": {
        const heavy = e.n > 8;
        this.air(heavy ? 2900 : 3900, 0.11, 0.42, 0.32);
        this.tone(
          heavy ? 121 : 156,
          heavy ? 0.25 : 0.14,
          heavy ? 0.52 : 0.32,
          "sine",
          0.37,
          0,
          0.003,
        );
        this.tone(heavy ? 880 : 1190, 0.11, 0.075, "triangle", 0.82, 0, 0.002);
        break;
      }
      case "fall":
        this.air(920, 0.37, 0.28, 0.22);
        this.tone(280, 0.4, 0.145, "triangle", 0.2);
        break;
      case "shot":
        this.tone(e.n ? 784 : 512, 0.13, e.n ? 0.083 : 0.045, "triangle", 0.51);
        break;
      case "step":
        this.air(690, 0.33, 0.38, 4);
        this.tone(182, 0.25, 0.12, "sine", 2.3);
        break;
      case "hurt":
      case "boom":
      case "wave":
        this.tone(128, 0.55, 0.59, "sine", 0.19);
        this.air(830, 0.5, 0.79, 0.16);
        if (e.kind === "wave") this.pluck(660, 0.025, 0.16);
        break;
      case "break":
      case "counter":
        this.air(6600, 0.28, 0.71, 0.19);
        this.tone(1310, 0.78, 0.29);
        this.tone(1957, 0.52, 0.16);
        this.tone(240, 0.4, 0.31, "triangle", 0.32);
        break;
      case "win":
      case "level":
      case "bell":
        for (const [i, f] of [294, 440, 588, 880].entries())
          this.pluck(f, i * 0.092, 0.14);
        break;
      case "boss":
        this.tone(64, 2.4, 0.42, "triangle", 0.63);
        this.air(343, 0.52, 0.74, 0.41);
        break;
    }
  }
  tick(act: number, fight: boolean, boss: boolean) {
    const c = this.context;
    if (!this.enabled || !this.active || !this.output || c?.state !== "running")
      return;
    if (this.next < c.currentTime - 0.04) this.next = c.currentTime + 0.04;
    while (this.next < c.currentTime + 0.13) {
      const b = this.beat++,
        d = Math.max(0, this.next - c.currentTime);
      const root = [146.83, 130.81, 110][act],
        bass = [0, -5, -2, -7][(b >> 3) % 4];
      const f = root * 2 ** (bass / 12);
      if (b % 8 === 0) {
        this.tone(f / 2, 3.4, 0.139, "sine", 1, d, 0.15);
        this.tone(f * 1.501, 3.1, 0.048, "triangle", 0.998, d, 0.34);
      }
      if (b % 4 === 0 || (fight && [3, 6].includes(b % 8))) {
        this.tone(
          b % 4 ? 143 : 96,
          0.45,
          fight ? 0.115 : 0.084,
          "sine",
          0.39,
          d,
        );
        this.air(484, 0.2, fight ? 0.087 : 0.054, 0.56, d);
      }
      if (fight && b % 2) this.air(7500, 0.11, 0.071, 0.68, d);
      const deg = phrase[(b + act * 8) % 32];
      if (deg >= 0)
        this.pluck(
          root * 2 ** (scale[deg] / 12) * (b % 64 < 32 ? 2 : 1),
          d,
          fight ? 0.053 : 0.084,
        );
      else if (fight) this.pluck(f * (b % 2 ? 2 : 1), d, 0.058);
      this.next += boss ? 0.17 : fight ? 0.214 : 0.305;
    }
  }
}
