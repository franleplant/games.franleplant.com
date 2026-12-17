import { gameAudio, releaseGameAudio } from "../../src/audio-session.ts";
import { clamp, random } from "./courses.ts";
import { type Boat, type Signal } from "./race.ts";
import type { Profile } from "./profile.ts";

export class Sound {
  ctx?: AudioContext;
  prefs: Profile;
  master?: GainNode;
  motor?: GainNode;
  wash?: GainNode;
  rev: OscillatorNode[] = [];
  noise?: AudioBuffer;
  cursor = 0;
  beat = 0;
  constructor(p: Profile) {
    this.prefs = p;
  }
  unlock() {
    if (this.prefs.mute || document.hidden) return;
    try {
      const c = gameAudio();
      if (!c) return;
      if (this.ctx !== c) {
        this.ctx = c;
        this.master = c.createGain();
        const compressor = c.createDynamicsCompressor();
        this.master.connect(compressor).connect(c.destination);
        this.motor = c.createGain();
        this.motor.gain.value = 0;
        const filter = c.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 420;
        this.motor.connect(filter).connect(this.master);
        this.rev = [1, 1.014, 2.01].map((f) => {
          const o = c.createOscillator();
          o.type = f > 2 ? "triangle" : "sawtooth";
          o.frequency.value = 42 * f;
          o.connect(this.motor!);
          o.start();
          return o;
        });
        const rng = random(75);
        this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
        const samples = this.noise.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = rng() * 2 - 1;
        this.wash = c.createGain();
        this.wash.gain.value = 0;
        const spray = c.createBufferSource();
        spray.buffer = this.noise;
        spray.loop = true;
        const rumble = c.createBiquadFilter();
        rumble.type = "bandpass";
        rumble.frequency.value = 1450;
        spray.connect(rumble).connect(this.wash).connect(this.master);
        spray.start();
        this.cursor = 0;
      }
      if (this.master) this.master.gain.value = 0.52;
    } catch {}
  }
  stop() {
    if (this.master) this.master.gain.value = 0;
    releaseGameAudio();
    if (this.ctx) void this.ctx.suspend().catch(() => {});
  }
  note(
    f: number,
    end: number,
    length: number,
    amp: number,
    type: OscillatorType = "sine",
    delay = 0,
  ) {
    const c = this.ctx;
    if (!c || this.prefs.mute) return;
    const o = c.createOscillator(),
      g = c.createGain(),
      t = c.currentTime + delay;
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(end, t + length);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(amp, t + 0.009);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(g).connect(this.master!);
    o.start(t);
    o.stop(t + length + 0.01);
  }
  hiss(f: number, length: number, amp: number, delay = 0) {
    const c = this.ctx;
    if (!c || this.prefs.mute) return;
    const o = c.createBufferSource(),
      g = c.createGain(),
      t = c.currentTime + delay;
    o.buffer = this.noise!;
    const filter = c.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = f;
    g.gain.setValueAtTime(amp, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(filter).connect(g).connect(this.master!);
    o.start(t);
    o.stop(t + length);
  }
  play(s: Signal | "click" | "tick" | "go") {
    switch (s) {
      case "click":
        this.note(622, 880, 0.1, 0.17, "triangle");
        break;
      case "tick":
        this.note(454, 454, 0.28, 0.26, "triangle");
        break;
      case "go":
        this.note(909, 909, 0.47, 0.28, "triangle");
        break;
      case "hit":
        this.hiss(314, 0.48, 1.2);
        this.note(99, 32, 0.4, 0.51, "sawtooth");
        break;
      case "bump":
        this.note(138, 55, 0.19, 0.42, "triangle");
        break;
      case "turbo":
        this.note(94, 556, 0.79, 0.23, "sawtooth");
        this.hiss(2130, 0.85, 0.54);
        break;
      case "land":
        this.hiss(970, 0.71, 0.85);
        this.note(80, 38, 0.25, 0.41);
        break;
      case "wake":
      case "jump":
        this.note(245, 985, 0.4, 0.23, "triangle");
        break;
      case "perfect":
        this.note(1244, 1864, 0.4, 0.24, "triangle", 0.23);
        this.note(932, 932, 0.22, 0.22, "triangle", 0.11);
        this.note(622, 622, 0.2, 0.2, "triangle");
        break;
      case "link":
      case "ready":
      case "lap":
      case "finish":
        (s === "finish"
          ? [293, 370, 440, 587, 740, 880, 1174]
          : s === "lap"
            ? [440, 587, 880]
            : [660, 988]
        ).forEach((f, i) => this.note(f, f, 0.37, 0.21, "triangle", i * 0.095));
    }
  }
  update(b: Boat | undefined, region: number) {
    const c = this.ctx;
    if (!c || c.state !== "running" || this.prefs.mute) return;
    const now = c.currentTime;
    const speed = b ? clamp(b.speed / 45, 0, 1) : 0;
    this.motor!.gain.setTargetAtTime(
      b?.air ? 0.034 : b?.turbo ? 0.107 : b?.speed ? 0.074 : 0,
      now,
      0.06,
    );
    this.wash!.gain.setTargetAtTime(b?.air ? 0.02 : speed * 0.115, now, 0.13);
    const hz = 41 + speed * 68 + (b?.air ? 17 : 0) + 2 * Math.sin(now * 17);
    this.rev.forEach((n, i) =>
      n.frequency.setTargetAtTime(hz * [1, 1.014, 2.01][i], now, 0.035),
    );
    if (!this.prefs.music) return;
    this.cursor = Math.max(now, this.cursor);
    // A sixteen-bar breakbeat cycle. The melody opens up during boost.
    while (this.cursor < now + 0.12) {
      const pos = this.beat++ % 256,
        n = pos % 16,
        delay = this.cursor - now;
      const pitch = (key: number) => 55 * Math.pow(2, (key + region * 2) / 12);
      const root = [0, -3, 5, 2, 0, -3, 5, 7][Math.floor(pos / 32)];
      if (n % 4 === 0 || n === 11)
        this.note(149, 39, 0.24, 0.32, "sine", delay);
      if (n === 4 || n === 12) this.hiss(1900, 0.21, 0.22, delay);
      if (n % 2 === 0 || pos % 32 > 27)
        this.hiss(6820, n % 4 === 2 ? 0.154 : 0.045, 0.064, delay);
      if ([0, 3, 6, 8, 10, 14].includes(n)) {
        const f = pitch(root + (n === 10 || n === 3 ? 12 : 0));
        this.note(f, f * 0.997, 0.23, 0.17, "triangle", delay);
      }
      if (pos % 32 === 0)
        for (const k of [12, 19, 27])
          this.note(
            pitch(root + k),
            pitch(root + k),
            1.52,
            0.049,
            "sine",
            delay,
          );
      if (
        (pos >= 32 || b?.turbo) &&
        (n % 3 === 1 || (b?.turbo && n % 2 === 0))
      ) {
        const f = pitch(
          24 +
            root +
            [0, 7, 12, 15, 14, 7, 3, 12][
              (Math.floor(pos / 3) + Math.floor(pos / 64)) % 8
            ],
        );
        this.note(f, f, 0.32, 0.082, "triangle", delay);
        this.note(f, f, 0.25, 0.031, "sine", delay + 0.227);
      }
      this.cursor += 15 / (b ? 134 + region * 4 : 109);
    }
  }
}
