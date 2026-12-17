import { gameAudio, releaseGameAudio } from "../../src/audio-session.ts";

// Original pentatonic waltz. Schedule just ahead so a suspended tab cannot
// queue a screenful of train noises while the audio device is unavailable.
export class Sound {
  ctx?: AudioContext;
  master?: GainNode;
  noise?: AudioBuffer;
  muted = false;
  beat = 0;
  next = 0;
  lastChuff = 0;
  lastCreak = 0;
  open() {
    if (this.muted || document.hidden) return;
    try {
      const a = gameAudio();
      if (!a) return;
      if (this.ctx !== a) {
        this.ctx = a;
        const master = (this.master = a.createGain());
        master.connect(a.destination);
        const data = (this.noise = a.createBuffer(
          1,
          Math.floor(a.sampleRate * 0.55),
          a.sampleRate,
        ));
        const x = data.getChannelData(0);
        for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1;
      }
      if (this.master) this.master.gain.value = 0.62;
    } catch {}
  }
  quiet() {
    if (this.master) this.master.gain.value = 0;
    releaseGameAudio();
    if (this.ctx?.state === "running") this.ctx.suspend().catch(() => {});
  }
  toggle() {
    this.muted = !this.muted;
    if (this.muted) this.quiet();
    else this.open();
  }
  note(
    midi: number,
    duration: number,
    vol: number,
    wave: OscillatorType = "sine",
    delay = 0,
    bend = 0,
  ) {
    const a = this.ctx;
    if (!a || !this.master || this.muted || document.hidden) return;
    const t = a.currentTime + delay;
    const o = a.createOscillator(),
      amp = a.createGain();
    o.type = wave;
    const freq = 440 * 2 ** ((midi - 69) / 12);
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(
      freq * 2 ** (bend / 12),
      t + duration,
    );
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(vol, t + Math.min(0.028, duration * 0.12));
    amp.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    o.connect(amp).connect(this.master);
    o.start(t);
    o.stop(t + duration + 0.01);
  }
  hiss(hz: number, duration: number, vol: number) {
    const a = this.ctx;
    if (!a || !this.master || !this.noise || this.muted || document.hidden)
      return;
    const o = a.createBufferSource(),
      amp = a.createGain(),
      filter = a.createBiquadFilter();
    o.buffer = this.noise;
    filter.type = "lowpass";
    filter.frequency.value = hz;
    amp.gain.setValueAtTime(vol, a.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + duration);
    o.connect(filter).connect(amp).connect(this.master);
    o.start();
  }
  cue(
    kind:
      | "place"
      | "reject"
      | "test"
      | "break"
      | "win"
      | "click"
      | "creak"
      | "lose",
  ) {
    if (kind === "place") {
      this.hiss(2400, 0.142, 0.31);
      this.note(71, 0.204, 0.22, "triangle", 0, -19);
      this.note(84, 0.14, 0.074, "sine", 0.027);
    }
    if (kind === "reject") {
      this.note(50, 0.16, 0.16, "triangle", 0, -7);
    }
    if (kind === "click") this.note(78, 0.129, 0.108, "sine", 0, 3);
    if (kind === "test") {
      this.hiss(920, 0.51, 0.24);
      for (const i of [0, 7, 12]) {
        this.note(74 + i, 0.37, 0.092, "sine", 0, 1);
        this.note(74 + i, 0.92, 0.092, "sine", 0.23, -0.64);
      }
    }
    if (kind === "break") {
      this.hiss(3100, 0.45, 0.6);
      this.note(62, 0.332, 0.29, "sawtooth", 0, -36);
    }
    if (kind === "win")
      [62, 66, 69, 74, 78, 81, 86].forEach((v, i) =>
        this.note(v, 0.84, 0.157, "triangle", i * 0.087),
      );
    if (kind === "lose")
      [62, 61, 57, 50].forEach((v, i) =>
        this.note(v, 0.56, 0.18, "triangle", i * 0.156),
      );
    if (kind === "creak" && performance.now() - this.lastCreak > 390) {
      this.lastCreak = performance.now();
      this.note(49, 0.273, 0.048, "sawtooth", 0, 3.4);
    }
  }
  update(moving: boolean, biome: number) {
    const a = this.ctx;
    if (this.muted || a?.state !== "running" || document.hidden) return;
    const t = a.currentTime;
    if (moving && t > this.lastChuff + 0.217) {
      this.lastChuff = t;
      this.hiss(1170, 0.19, 0.19);
      this.note(47, 0.123, 0.12, "triangle", 0, -12);
    }
    if (this.next > t + 0.085) return;
    const at = Math.max(t, this.next),
      wait = at - t,
      b = this.beat++ % 96,
      j = b % 6;
    this.next = at + (moving ? 0.192 : 0.271);
    const root = [
      50, 45, 47, 43, 50, 47, 43, 45, 47, 43, 50, 52, 43, 45, 50, 50,
    ][Math.floor(b / 6)];
    const transpose = [0, -2, 5, -5][biome];
    if (!j) this.note(root + transpose, 1.57, 0.119, "sine", wait);
    if (j === 2 || j === 4) {
      this.note(root + 12 + transpose, 0.489, 0.045, "triangle", wait);
      this.note(root + 19 + transpose, 0.652, 0.034, "sine", wait + 0.034);
    }
    const motif = [
      74, 0, 78, 81, 0, 0, 76, 0, 73, 0, 69, 0, 71, 74, 78, 0, 81, 0, 79, 0, 0,
      76, 0, 0, 78, 0, 74, 0, 69, 73, 74, 0, 0, 71, 0, 0, 67, 0, 71, 74, 78, 0,
      76, 0, 0, 0, 0, 0,
    ][b % 48];
    if (motif)
      this.note(
        motif + transpose - (b > 47 ? 12 : 0),
        0.957,
        0.069,
        "sine",
        wait,
      );
  }
}
