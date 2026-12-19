import { gameAudio, gameOutput, releaseGameAudio } from "../../src/audio-session.ts";

type Scene = "menu" | "play" | "danger" | "silent";
type Cue =
  | "choose"
  | "count"
  | "go"
  | "plant"
  | "blast"
  | "dash"
  | "pickup"
  | "shield"
  | "fall"
  | "ko"
  | "win"
  | "loss"
  | "draw"
  | "crown";

// A 32-bar round in D major. Each voicing starts with the bass note, then
// four strings. The upper part is written in eighths, with zero for a rest.
const D = [38, 54, 57, 62, 64],
  A = [37, 52, 57, 61, 64],
  Bm = [35, 54, 57, 62, 66],
  G = [31, 55, 59, 62, 64];
const Em = [40, 55, 59, 62, 66],
  Asus = [33, 52, 57, 62, 64],
  A7 = [33, 55, 57, 61, 64],
  Fsm = [42, 54, 57, 61, 64];
const score: [number[], number[]][] = [
  [D, [69, 0, 74, 76, 78, 0, 76, 0]],
  [A, [73, 0, 69, 0, 0, 71, 73, 0]],
  [Bm, [74, 0, 78, 0, 81, 78, 76, 74]],
  [G, [71, 0, 0, 69, 0, 67, 0, 0]],
  [Em, [67, 0, 71, 74, 76, 0, 74, 0]],
  [Asus, [69, 0, 71, 0, 74, 76, 0, 0]],
  [D, [78, 0, 76, 74, 0, 69, 0, 0]],
  [A7, [0, 0, 0, 64, 69, 0, 71, 73]],

  [D, [74, 0, 0, 78, 76, 74, 0, 69]],
  [A, [0, 73, 0, 76, 0, 81, 0, 0]],
  [Bm, [83, 0, 81, 78, 0, 76, 74, 0]],
  [G, [79, 0, 0, 0, 78, 0, 76, 74]],
  [Em, [71, 0, 74, 0, 76, 0, 78, 79]],
  [A7, [76, 0, 0, 73, 0, 69, 71, 73]],
  [D, [74, 0, 0, 69, 0, 66, 0, 0]],
  [D, [0, 0, 64, 66, 69, 0, 0, 0]],

  [Bm, [71, 0, 0, 0, 74, 0, 0, 0]],
  [Fsm, [0, 0, 69, 73, 0, 0, 0, 0]],
  [G, [67, 0, 71, 0, 0, 74, 0, 0]],
  [D, [0, 0, 0, 0, 69, 0, 66, 0]],
  [Em, [64, 0, 0, 67, 71, 0, 0, 0]],
  [Bm, [66, 0, 0, 0, 0, 69, 71, 0]],
  [G, [74, 0, 71, 0, 0, 76, 0, 0]],
  [A7, [0, 73, 0, 69, 0, 0, 0, 0]],

  [G, [71, 0, 74, 76, 79, 0, 78, 0]],
  [A7, [76, 0, 73, 0, 0, 69, 0, 0]],
  [Fsm, [69, 0, 73, 0, 76, 78, 0, 81]],
  [Bm, [0, 78, 0, 74, 0, 71, 0, 0]],
  [Em, [67, 0, 71, 74, 76, 0, 78, 79]],
  [A7, [81, 0, 0, 79, 76, 0, 73, 0]],
  [D, [74, 0, 78, 0, 81, 0, 86, 0]],
  [Asus, [0, 0, 0, 0, 76, 0, 74, 0]],
];
const bridge = [78, 76, 79, 78, 76, 74, 71, 73];
const sine = Math.sin,
  exp = Math.exp;

// Build a tiny sample bank once. Inharmonic wooden bars, rapidly damped
// string overtones and a breathy flute each use a distinct envelope.
function instruments(ctx: AudioContext) {
  const rate = 32000;
  function sample(seconds: number, synth: (t: number, noise: number) => number) {
    const buf = ctx.createBuffer(1, Math.ceil(seconds * rate), rate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const t = i / rate;
      data[i] = synth(t, Math.random() * 2 - 1) * Math.min(1, t * 650, (seconds - t) * 90);
    }
    return buf;
  }
  const angle = 2 * Math.PI * 293.665; // D4
  let low = 0,
    prev = 0;
  return {
    marimba: sample(0.88, (t, n) => {
      const a = angle * t;
      return (
        0.76 * sine(a) * exp(-5.7 * t) +
        0.35 * sine(a * 4.01) * exp(-24 * t) +
        (0.17 * sine(a * 9.96) + n * 0.18) * exp(-110 * t)
      );
    }),
    string: sample(0.69, (t, n) => {
      const a = angle * t + 0.12 * (1 - exp(-70 * t));
      return (
        0.59 * sine(a) * exp(-7 * t) +
        (0.32 * sine(2 * a) + 0.14 * sine(3 * a)) * exp(-11 * t) +
        (0.14 * sine(5 * a) + n * 0.17) * exp(-58 * t)
      );
    }),
    bell: sample(1.54, (t) => {
      const a = angle * 2 * t;
      return (
        (0.38 * sine(a) + 0.32 * sine(a * 1.003)) * exp(-3.2 * t) +
        0.18 * sine(a * 2.74) * exp(-6 * t) +
        0.09 * sine(a * 5.43) * exp(-12 * t)
      );
    }),
    flute: sample(1.38, (t, n) => {
      const a =
        angle * 2 * t - 0.46 * (1 - exp(-35 * t)) + 0.39 * sine(32 * t) * Math.min(1, t * 4);
      return (
        (0.72 * sine(a) + 0.12 * sine(2 * a) + 0.08 * sine(3 * a) + 0.021 * n) *
        Math.min(1, t * 12) *
        exp(-1.6 * t)
      );
    }),
    bass: sample(1.1, (t) => {
      const a = (angle * t) / 4 + 0.2 * (1 - exp(-50 * t));
      return (
        (0.72 * sine(a) + 0.25 * sine(a * 2) + 0.15 * sine(a * 3) * exp(-15 * t)) * exp(-4 * t)
      );
    }),
    kick: sample(0.37, (t) => sine(320 * t + 12 * (1 - exp(-60 * t))) * exp(-14 * t)),
    rim: sample(
      0.21,
      (t, n) =>
        (0.68 * sine(t * 2560) + 0.3 * sine(t * 3971)) * exp(-45 * t) + 0.44 * n * exp(-28 * t),
    ),
    seed: sample(0.13, (t, n) => {
      const high = n - prev;
      prev = n;
      return high * Math.min(1, t * 130) * exp(-32 * t) * 0.6;
    }),
    boom: sample(0.87, (t, n) => {
      low += (n - low) * (0.12 + 0.68 * exp(-23 * t));
      return (
        0.63 * low * exp(-4 * t) + 0.54 * sine(255 * t + 21 * (1 - exp(-43 * t))) * exp(-8 * t)
      );
    }),
    rush: sample(0.46, (t, n) => {
      low += (n - low) * (0.04 + 0.25 * sine(t * 7) ** 2);
      return low * sine(t * 6.8) ** 2;
    }),
    pop: sample(0.19, (t) => sine(620 * t + 19 * (1 - exp(-89 * t))) * exp(-25 * t)),
  };
}

function stage(ctx: AudioContext) {
  const bank = instruments(ctx);
  const master = ctx.createGain(),
    music = ctx.createGain(),
    mix = ctx.createDynamicsCompressor();
  mix.threshold.value = -13;
  mix.knee.value = 10;
  mix.ratio.value = 4;
  mix.attack.value = 0.004;
  mix.release.value = 0.14;
  music.connect(mix);
  mix.connect(master).connect(gameOutput(ctx));

  // Short stereo reflections for the pitched instruments.
  const room = ctx.createConvolver(),
    wet = ctx.createGain();
  const impulse = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 0.86), ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = impulse.getChannelData(channel);
    for (let i = 0; i < data.length; i++) {
      const t = i / ctx.sampleRate;
      if (t > 0.018) data[i] = (Math.random() * 2 - 1) * exp(-6.3 * t);
    }
  }
  room.buffer = impulse;
  wet.gain.value = 0.18;
  room.connect(wet).connect(mix);

  function play(
    id: keyof typeof bank,
    at: number,
    volume: number,
    rate = 1,
    pan = 0,
    bus: AudioNode = mix,
    reverb = false,
  ) {
    const src = ctx.createBufferSource(),
      gain = ctx.createGain();
    src.buffer = bank[id];
    src.playbackRate.value = rate;
    gain.gain.value = volume;
    src.connect(gain);
    if (pan) {
      const stereo = ctx.createStereoPanner();
      stereo.pan.value = pan;
      gain.connect(stereo).connect(bus);
    } else gain.connect(bus);
    if (reverb) gain.connect(room);
    src.start(at);
  }
  const roots = { string: 62, marimba: 62, flute: 74, bell: 74, bass: 38 };
  function note(
    id: keyof typeof roots,
    midi: number,
    at: number,
    volume: number,
    pan = 0,
    bus: AudioNode = music,
  ) {
    play(id, at, volume, 2 ** ((midi - roots[id]) / 12), pan, bus, id !== "bass");
  }

  function beat(scene: Scene, step: number, t: number) {
    const menu = scene === "menu",
      urgent = scene === "danger";
    const bar = Math.floor(step / 16),
      measure = bar % score.length,
      k = step % 16;
    const [chord, lead] = score[measure],
      bass = chord[0];
    const section = Math.floor(measure / 8),
      reprise = Math.floor(bar / 32) % 2;
    const answer = (section === 1) !== !!reprise;
    const bridgeBar = section === 2;
    const end = bar % 8 === 7;
    if (k === 0 || (!menu && (k === 6 || k === 10)) || (urgent && k === 14)) {
      note("bass", bass + (k === 6 ? 7 : k === 10 ? 12 : 0), t, k === 0 ? 0.16 : 0.105);
    }
    if (k % 4 === 2 || (urgent && k % 4 === 0)) {
      const shape = answer ? [3, 1, 2, 4] : [1, 3, 2, 4];
      const index = shape[Math.floor(k / 4)];
      note(
        "string",
        chord[index] + (urgent && k % 4 === 0 ? 12 : 0),
        t,
        k % 4 === 2 ? 0.085 : 0.05,
        -0.31,
      );
      if (k === 6 || k === 14) note("string", chord[2], t + 0.013, 0.052, 0.27);
    }
    if (k % 2 === 0 && lead[k / 2]) {
      const midi = lead[k / 2];
      note("marimba", midi, t, k % 4 === 0 ? 0.136 : 0.11, 0.14);
      if ((answer && k === 0) || (end && k === 8)) note("bell", midi + 12, t + 0.018, 0.048, -0.19);
    }
    if (bridgeBar && k === 0) note("flute", bridge[measure - 16], t + 0.024, 0.083, 0.24);
    if (!bridgeBar && measure % 4 === 3 && k === 8) note("flute", chord[3] + 12, t, 0.063, 0.26);
    if (menu) return;

    if (k === 0 || k === 10 || (urgent && k % 4 === 0) || (!bridgeBar && bar % 2 === 1 && k === 7))
      play("kick", t, 0.134, 1, 0, music);
    if (k === 4 || k === 12 || (end && k >= 14))
      play("rim", t, k >= 14 ? 0.044 : 0.085, 1 + k / 145, 0.12, music);
    if (k % 2 === 0 || urgent)
      play("seed", t, k % 4 === 2 ? 0.064 : 0.029, 1 + Math.random() * 0.12, -0.27, music);
    if (urgent && k % 2 === 1) note("marimba", chord[1 + Math.floor(k / 4)] + 12, t, 0.047, 0.39);
  }

  const last: Partial<Record<Cue, number>> = {};
  function cue(id: Cue) {
    const t = ctx.currentTime;
    if (t - (last[id] ?? -1) < 0.054) return;
    last[id] = t;
    const chime = (notes: number[], space = 0.072, volume = 0.18) => {
      notes.forEach((m, i) => note("bell", m, t + i * space, volume, i % 2 ? -0.19 : 0.19, mix));
    };
    const pitch = 0.94 + Math.random() * 0.12;
    switch (id) {
      case "choose":
        play("pop", t, 0.16, 2.55);
        note("marimba", 81, t + 0.026, 0.13, 0, mix);
        break;
      case "count":
        note("marimba", 74, t, 0.29, 0, mix);
        play("rim", t, 0.11);
        break;
      case "go":
        play("kick", t, 0.28);
        chime([74, 81, 86], 0.054, 0.23);
        break;
      case "plant":
        play("pop", t, 0.28, pitch);
        play("rim", t + 0.048, 0.13, 0.7 * pitch);
        break;
      case "blast":
        play("boom", t, 0.63, pitch);
        play("rim", t + 0.054, 0.19, 0.72, -0.18);
        play("seed", t + 0.118, 0.115, 0.6, 0.26);
        break;
      case "dash":
        play("rush", t, 0.52, 1.72);
        play("pop", t, 0.135, 2);
        break;
      case "pickup":
        chime([78, 81, 86]);
        break;
      case "shield":
        chime([86, 81, 78, 74], 0.04, 0.15);
        play("seed", t, 0.18, 0.44);
        break;
      case "fall":
        play("rush", t, 0.61, 0.71);
        play("boom", t + 0.13, 0.48, 0.68);
        break;
      case "ko":
        [74, 69, 64, 59].forEach((n, i) => note("string", n, t + i * 0.076, 0.215, 0, mix));
        break;
      case "loss":
        [71, 69, 66, 62].forEach((n, i) => note("flute", n, t + i * 0.18, 0.16, 0, mix));
        break;
      case "draw":
        chime([69, 71, 69], 0.2);
        break;
      case "win":
        chime([74, 78, 81, 86], 0.117, 0.22);
        note("bass", 38, t, 0.23, 0, mix);
        break;
      case "crown":
        chime([69, 74, 78, 81, 86, 81, 90], 0.115, 0.22);
        [50, 54, 57, 62].forEach((m, i) => note("string", m, t + 0.68 + 0.021 * i, 0.16, 0, mix));
        note("bass", 38, t + 0.68, 0.25, 0, mix);
        break;
    }
  }
  return { ctx, beat, cue, music, master };
}

export class AudioDirector {
  private audio?: ReturnType<typeof stage>;
  private current: Scene = "silent";
  private muted = false;
  private timer?: number;
  private step = 0;
  private next = 0;

  constructor() {
    document.addEventListener("visibilitychange", () => this.update());
  }
  unlock() {
    if (this.muted || this.audio?.ctx.state === "running") return;
    const ctx = gameAudio();
    if (!ctx) return;
    if (this.audio?.ctx !== ctx) this.audio = stage(ctx);
    this.update();
  }
  mute(muted: boolean) {
    if (this.muted === muted) return;
    this.muted = muted;
    this.update();
    if (muted) {
      this.audio = undefined;
      releaseGameAudio();
    } else this.unlock();
  }
  scene(scene: Scene) {
    if (this.current === scene) return;
    if (this.current === "silent" || scene === "menu" || this.current === "menu") {
      this.step = Math.ceil(this.step / 128) * 128;
      this.next = 0;
    }
    this.current = scene;
    this.update();
  }
  cue(id: Cue) {
    if (!this.muted && !document.hidden) this.audio?.cue(id);
  }
  private update() {
    const a = this.audio;
    if (!a) return;
    const t = a.ctx.currentTime;
    const quiet = this.muted || document.hidden;
    a.master.gain.setTargetAtTime(quiet ? 0 : 0.93, t, 0.018);
    a.music.gain.setTargetAtTime(
      this.current === "silent" ? 0 : this.current === "menu" ? 0.62 : 0.81,
      t,
      0.06,
    );
    if (quiet || this.current === "silent") {
      window.clearInterval(this.timer);
      this.timer = undefined;
      return;
    }
    if (this.timer === undefined) this.timer = window.setInterval(() => this.schedule(), 40);
    this.schedule();
  }
  private schedule() {
    const a = this.audio;
    if (!a || a.ctx.state !== "running") return;
    const t = a.ctx.currentTime;
    const length = 15 / (this.current === "menu" ? 88 : this.current === "danger" ? 138 : 112);
    if (this.next < t) this.next = t + 0.01;
    while (this.next < t + 0.14) {
      a.beat(this.current, this.step, this.next + (this.step % 2) * length * 0.074);
      this.step++;
      this.next += length;
    }
  }
}
