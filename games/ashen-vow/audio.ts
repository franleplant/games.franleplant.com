import {
  gameAudio,
  gameOutput,
  releaseGameAudio,
} from "../../src/audio-session.ts";
import { fx, type State } from "./sim.ts";

let context: AudioContext | undefined;
let noise: AudioBuffer | undefined;

export function enable(on: boolean) {
  if (!on) {
    releaseGameAudio();
    context = undefined;
    return;
  }
  context = gameAudio();
  if (context && !noise) {
    noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const channel = noise.getChannelData(0);
    for (let i = 0; i < channel.length; i++) channel[i] = Math.random() * 2 - 1;
  }
}

function note(
  start: number,
  end: number,
  length: number,
  volume: number,
  delay = 0,
  wave: OscillatorType | "noise" = "sine",
  attack = 0.009,
) {
  const ctx = context;
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const envelope = ctx.createGain();
  envelope.gain.setValueAtTime(0, t);
  envelope.gain.linearRampToValueAtTime(volume, t + attack);
  envelope.gain.exponentialRampToValueAtTime(0.0001, t + length);
  envelope.connect(gameOutput(ctx));
  if (wave === "noise") {
    const source = ctx.createBufferSource();
    source.buffer = noise!;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(start, t);
    filter.frequency.exponentialRampToValueAtTime(end, t + length);
    source.connect(filter).connect(envelope);
    source.start(t);
    source.stop(t + length);
  } else {
    const osc = ctx.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(start, t);
    osc.frequency.exponentialRampToValueAtTime(end, t + length);
    osc.connect(envelope);
    osc.start(t);
    osc.stop(t + length);
  }
}

export function chime(win = true) {
  const tones = win ? [293.66, 440, 587.33, 880] : [220, 164.8, 146.83, 73.42];
  tones.forEach((f, i) => {
    note(f, f, 1.45, 0.079, i * 0.107);
    note(f * 2.01, f * 2, 1, 0.025, i * 0.107);
  });
}

// A pentatonic plucked-string pulse over a low taiko beat.
export function score(s: State) {
  if (!context) return;
  const root = [1, 0.749, 1.125][(s.stage - 1) % 3];
  if (s.tick % 10 === 1) {
    const i = Math.floor(s.tick / 10) % 16;
    const melody = [
      294, 0, 330, 440, 0, 494, 0, 440, 392, 294, 0, 220, 0, 247, 294, 0,
    ];
    const f = melody[i] * root;
    if (f) {
      note(f * 1.015, f, 0.66, 0.047, 0, "triangle");
      note(f * 2, f * 2, 0.19, 0.022);
      note(f, f, 0.44, 0.014, 0.22);
    }
    if (i % 4 === 0 || i === 11) note(153, 42, 0.52, 0.15);
    if (i % 8 === 0)
      note(110 * root, 110 * root, 2.6, 0.049, 0, "triangle", 0.14);
  }
  const seen = new Set<number>();
  for (const e of s.effects) {
    if (seen.has(e.kind)) continue;
    seen.add(e.kind);
    switch (e.kind) {
      case fx.cut:
      case fx.finish:
        note(3800, 435, 0.17, 0.19, 0, "noise", 0.027);
        note(174, 62, 0.15, 0.08, 0.05);
        if (e.damage < 0 || e.kind === fx.finish)
          note(1240, 1040, 0.35, 0.03, 0.06);
        break;
      case fx.dash:
        note(130, 45, 0.48, 0.27);
        note(4000, 145, 0.69, 0.4, 0, "noise");
        break;
      case fx.tide:
        note(450, 5200, 0.85, 0.28, 0, "noise", 0.22);
        break;
      case fx.bolt:
        for (let i = 0; i < 3; i++)
          note(8000, 168, 0.39, 0.46, i * 0.074, "noise");
        note(137, 30, 0.72, 0.26);
        break;
      case fx.parry:
        note(1850, 1780, 0.45, 0.08);
        break;
      case fx.ember:
        note(880, 470, 0.16, 0.044);
        break;
      case fx.bloom:
      case fx.gate:
        chime();
        break;
      case fx.hit:
        note(80, 35, 0.26, 0.18);
        break;
    }
  }
}
