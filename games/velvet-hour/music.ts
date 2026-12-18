import {
  gameAudio,
  gameOutput,
  releaseGameAudio,
} from "../../src/audio-session.ts";

type Voice = "lute" | "bow" | "bell" | "bass";
const roots = [50, 46, 53, 48, 43, 45, 46, 45];
const thirds = [3, 4, 4, 4, 3, 4, 4, 4];
const melody = [
  12, 19, 24, -1, 19, 15, 14, 12, 12, 15, 19, 24, -1, 22, 19, 15, 12, 17, 21,
  -1, 24, 21, 17, 16, 16, 14, 19, 12, 16, 19, -1, 12, 19, 22, 17, 15, -1, 12,
  15, 14, 13, 16, 19, 22, 21, 19, 16, 13, 12, 19, 22, 24, 27, 26, 24, 19, 16,
  -1, 13, 12, 9, 7, -1, 4,
];
export class Music {
  muted = false;
  active = false;
  heat = 0;
  chapter = 0;
  next = 0;
  step = 0;
  context?: AudioContext;
  master?: GainNode;
  unlock() {
    if (this.muted || this.active || document.hidden) return;
    const ctx = gameAudio();
    if (!ctx) return;
    this.context = ctx;
    const master = ctx.createGain(),
      delay = ctx.createDelay(),
      feedback = ctx.createGain(),
      wet = ctx.createGain();
    delay.delayTime.value = 0.29;
    feedback.gain.value = 0.24;
    wet.gain.value = 0.18;
    master.gain.value = 0.62;
    master.connect(gameOutput(ctx));
    master.connect(delay);
    delay.connect(wet).connect(gameOutput(ctx));
    delay.connect(feedback).connect(delay);
    this.master = master;
    this.active = true;
    this.next = ctx.currentTime + 0.05;
  }
  stop() {
    this.active = false;
    this.master?.disconnect();
    releaseGameAudio();
  }
  note(
    pitch: number,
    start: number,
    length: number,
    vol: number,
    voice: Voice = "lute",
  ) {
    const ctx = this.context;
    if (!ctx || !this.master || !this.active) return;
    const at = ctx.currentTime + start;
    const layers =
      voice === "bell"
        ? [1, 2.004, 4.08]
        : voice === "bow"
          ? [1, 0.997, 2]
          : [1, 2];
    layers.forEach((partial, j) => {
      const wave = ctx.createOscillator(),
        env = ctx.createGain();
      wave.type = voice === "lute" && !j ? "triangle" : "sine";
      wave.frequency.value = 440 * 2 ** ((pitch - 69) / 12) * partial;
      const peak =
        vol * (j === 0 ? 1 : voice === "bow" && j === 1 ? 0.55 : 0.14);
      const attack = voice === "bow" ? length * 0.28 : 0.009;
      env.gain.setValueAtTime(0.00001, at);
      env.gain.linearRampToValueAtTime(peak, at + attack);
      env.gain.exponentialRampToValueAtTime(0.00001, at + length);
      wave.connect(env).connect(this.master!);
      wave.start(at);
      wave.stop(at + length + 0.04);
    });
  }
  tick() {
    if (!this.active || !this.context) return;
    const now = this.context.currentTime;
    if (this.next < now) this.next = now;
    while (this.next < now + 0.16) {
      const start = this.next - now;
      const speed = 0.31 - this.heat * 0.07;
      const i = this.step % 64,
        bar = Math.floor(i / 8);
      const offset = [0, -2, 3, 0, 5, -2, -5, 0][this.chapter];
      const base = roots[bar] + offset;
      if (i % 8 === 0) {
        this.note(base - 12, start, 3.4, 0.115, "bass");
        this.note(base + 7, start, 2.8, 0.047, "bow");
        this.note(base + thirds[bar], start + 0.15, 2.5, 0.032, "bow");
      }
      if (i % 2 === 1)
        this.note(base + (i % 4 === 1 ? 12 : 7), start, 0.79, 0.042);
      else if (this.heat > 0)
        this.note(base - 12, start, 0.33, this.heat * 0.11, "bass");
      if (melody[i] >= 0)
        this.note(
          50 + melody[i] + offset,
          start,
          1.37,
          0.06,
          bar === 4 || this.step % 128 > 64 ? "bell" : "lute",
        );
      this.step++;
      this.next += speed;
    }
  }
  play(
    cue:
      | "tap"
      | "step"
      | "veil"
      | "alarm"
      | "star"
      | "escape"
      | "bell"
      | "undo",
  ) {
    this.unlock();
    switch (cue) {
      case "tap":
        this.note(74, 0, 0.19, 0.07, "bell");
        break;
      case "step":
        this.note(49, 0, 0.13, 0.09);
        this.note(55, 0.093, 0.16, 0.06);
        break;
      case "veil":
        [62, 65, 69, 74].forEach((p, i) =>
          this.note(p, i * 0.05, 0.7, 0.12, "bell"),
        );
        break;
      case "alarm":
        this.note(46, 0, 0.72, 0.18, "bell");
        this.note(40, 0.14, 0.66, 0.2, "bell");
        break;
      case "star":
        [74, 81, 86].forEach((p, i) =>
          this.note(p, i * 0.09, 1.1, 0.13, "bell"),
        );
        break;
      case "escape":
        [50, 57, 62, 65, 69, 74, 81].forEach((p, i) =>
          this.note(p, i * 0.105, 2.5, 0.12, "bell"),
        );
        break;
      case "bell":
        this.note(50, 0, 1.44, 0.135, "bell");
        break;
      case "undo":
        this.note(67, 0, 0.32, 0.09);
        this.note(62, 0.07, 0.35, 0.09);
        break;
    }
  }
}
