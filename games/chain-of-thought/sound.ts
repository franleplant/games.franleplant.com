import { gameAudio, gameOutput, releaseGameAudio } from "../../src/audio-session.ts";
import type { Effect, Fight } from "./combat.ts";
import { chargeVisible } from "./rhythm.ts";
import { bank, sampleRate, type Sample } from "./sound-bank.ts";

const samples = new Map<Sample, AudioBuffer>();
function buffer(ctx: AudioContext, name: Sample) {
  let result = samples.get(name);
  if (!result) {
    const data = bank[name]().finish();
    result = ctx.createBuffer(1, data.length, sampleRate);
    result.getChannelData(0).set(data);
    samples.set(name, result);
  }
  return result;
}
const position = (x: number) => Math.max(-0.58, Math.min(0.58, x * 0.085));
const pitch = (semitones: number) => 2 ** (semitones / 12);
const vary = () => 0.944 + Math.random() * 0.112;

class Stage {
  ctx: AudioContext;
  action: GainNode;
  score: GainNode;
  air: BiquadFilterNode;
  next = 0;
  step = 0;
  beat = 0;
  hits = 0;
  lastCut = -1;
  tension?: GainNode;
  drawReady = false;
  crest = false;
  rising = false;
  sliced = false;
  bait = false;
  thrust = false;
  dash?: Fight["dash"];
  skipUntil = new Map<string, number>();
  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    const master = ctx.createDynamicsCompressor();
    master.threshold.value = -10;
    master.knee.value = 6;
    master.ratio.value = 5;
    master.attack.value = 0.002;
    master.release.value = 0.105;
    master.connect(gameOutput(ctx));
    this.action = ctx.createGain();
    this.action.connect(master);
    this.score = ctx.createGain();
    this.air = ctx.createBiquadFilter();
    this.air.frequency.value = 9200;
    this.air.Q.value = -4;
    this.score.connect(this.air).connect(master);
    // Short, asymmetric courtyard reflections. Each path has one tap and
    // falls silent with its source, even if the game is paused mid-swing.
    const send = ctx.createBiquadFilter();
    send.frequency.value = 3650;
    send.Q.value = -2;
    this.action.connect(send);
    this.air.connect(send);
    for (const [seconds, pan, level] of [
      [0.046, -0.63, 0.116],
      [0.075, 0.67, 0.088],
      [0.135, -0.29, 0.044],
    ]) {
      const delay = ctx.createDelay(0.2),
        gain = ctx.createGain(),
        side = ctx.createStereoPanner();
      delay.delayTime.value = seconds;
      side.pan.value = pan;
      gain.gain.value = level;
      send.connect(delay).connect(gain).connect(side).connect(master);
    }
  }
  // Limit simultaneous effects of one kind. An area hit can kill ten units
  // in one tick, and a single charge can produce several thunder events.
  allow(name: string, gap: number) {
    const t = this.ctx.currentTime;
    if (t < (this.skipUntil.get(name) ?? -1)) return false;
    this.skipUntil.set(name, t + gap);
    return true;
  }
  duck(duration = 0.16) {
    const t = this.ctx.currentTime,
      g = this.score.gain;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(0.29, t, 0.009);
    g.setTargetAtTime(1, t + duration, 0.114);
  }
  play(name: Sample, level: number, rate = 1, pan = 0, delay = 0, musical = false, endPan = pan) {
    const ctx = this.ctx;
    const data = buffer(ctx, name);
    const voice = ctx.createBufferSource(),
      gain = ctx.createGain();
    voice.buffer = data;
    voice.playbackRate.value = rate;
    gain.gain.value = level;
    const when = ctx.currentTime + delay;
    const bus = musical ? this.score : this.action;
    voice.connect(gain);
    if (pan || endPan) {
      const p = ctx.createStereoPanner();
      p.pan.setValueAtTime(pan, when);
      if (endPan !== pan)
        p.pan.linearRampToValueAtTime(endPan, when + (0.64 * data.duration) / rate);
      gain.connect(p).connect(bus);
    } else gain.connect(bus);
    voice.start(when);
    return gain;
  }
}

let mix: Stage | undefined;
export function audio(enabled: boolean) {
  if (!enabled) {
    mix = undefined;
    releaseGameAudio();
    return;
  }
  const ctx = gameAudio();
  if (ctx && mix?.ctx !== ctx) mix = new Stage(ctx);
}

// Wind-up and impact follow the actual dash and hit events, even if a
// cinematic slows the simulation in between them. A recoil vault has no edge.
export function swordSwing(dash: Fight["dash"]) {
  const m = mix;
  if (!m || !dash?.id || dash.time === 0 || m.dash === dash) return;
  m.dash = dash;
  if (dash.thrust) {
    m.play("shear", 0.32, 1.48, position(dash.from.x), 0, false, position(dash.to.x));
    return;
  }
  const length = Math.hypot(dash.to.x - dash.from.x, dash.to.z - dash.from.z);
  const weight = Math.min(1, length / 7);
  m.play(
    "slash",
    0.221 + 0.068 * weight,
    (1.13 - 0.23 * weight) * vary(),
    position(dash.from.x),
    0,
    false,
    position(dash.to.x),
  );
}

// Parry and reversal require different buttons. Keep their leading edges
// distinct even on a mono speaker, with a dry high tick versus a rising pair.
export function reverseCue(action: "parry" | "reverse" = "reverse") {
  const m = mix;
  if (!m || !m.allow(action + "Cue", 0.087)) return;
  m.duck(0.09);
  if (action === "parry") {
    m.play("cue", 0.21);
    m.play("click", 0.14, 1.3);
  } else {
    m.play("chime", 0.19, 1.12);
    m.play("chime", 0.15, 1.68, 0, 0.055);
  }
}

// Advance on the fight's time, not a schedule begun by a pointer press.
// Early release, a defence cancel and a pause must never sound the cue.
export function bladeCue(f: Fight) {
  const m = mix;
  if (!m) return;
  const p = position(f.hero.x);
  const sky = f.dash?.sky;
  if (sky && !m.rising) {
    m.duck(0.17);
    m.play("draw", 0.19, 0.89, p);
    m.play("shear", 0.29, 1.21, p, 0.06, false, -p);
  }
  if (sky?.sliced && !m.sliced) {
    m.play("cut", 0.3, 1.34, -p);
    m.play("harp", 0.135, pitch(7), p);
  }
  if (sky?.ready && !m.crest) {
    m.duck(0.13);
    m.play("release", 0.3, 1.28, p);
    m.play("chime", 0.22, 1.75, -p, 0.023);
  }
  m.rising = !!sky;
  m.crest = !!sky?.ready;
  m.sliced = !!sky?.sliced;
  if (f.canThrust && !m.thrust) {
    m.play("harp", 0.24, pitch(12), p);
    m.play("stick", 0.15, 1.22, p, 0.038);
  }
  m.thrust = f.canThrust;
  const bait = !!(f.fox?.reading || f.prediction);
  if (bait && !m.bait) {
    m.play("block", 0.19, 0.83, -p);
    m.play("stick", 0.14, 1.67, -p, 0.07);
  }
  m.bait = bait;
  if (chargeVisible(f) && !f.drawReady) {
    if (!m.tension) {
      m.duck(0.17);
      m.tension = m.play("tension", 0.205, 1, p);
    }
  } else if (m.tension) {
    m.tension.gain.setTargetAtTime(0, m.ctx.currentTime, 0.009);
    m.tension = undefined;
  }
  if (f.drawReady && !m.drawReady) {
    m.duck(0.12);
    m.play("release", 0.31, 1, p);
  }
  m.drawReady = f.drawReady;
}

export function sound(e: Effect) {
  const m = mix;
  if (!m) return;
  const p = position(e.x),
    v = vary();
  switch (e.kind) {
    case "clash":
      m.duck(0.08);
      m.play("clash", 0.42, v * 1.08, p);
      break;
    case "leap":
      m.duck(0.34);
      m.play("warning", 0.39, 1, p);
      m.play("stick", 0.27, 1.8, p);
      m.play("stick", 0.27, 1.46, p, 0.104);
      break;
    case "slam":
      m.duck(0.27);
      m.play("drop", 0.5, 0.82, p);
      m.play("crack", 0.36, 0.74, p, 0.012);
      m.play("shards", 0.19, 0.76, p, 0.089);
      break;
    case "parry":
      m.duck(0.245);
      m.play("parry", 0.51, v, p);
      m.play("drum", 0.33, 1.25, p, 0.009);
      m.play("shards", 0.18, 1.1, -p, 0.02);
      break;
    case "draw":
      // The hands draw in three pairs before the thrust. Leave the last
      // quarter-second clear for the single high parry cue.
      for (let i = 0; i < 3; i++) {
        m.play("draw", 0.17, 0.69 + 0.17 * i, i % 2 ? -0.32 : 0.32, 0.1 * i);
      }
      m.play("gong", 0.105, 0.82, p, 0.18);
      break;
    case "guard":
      m.play("draw", 0.19, v, p);
      m.play("click", 0.12, 0.68, p);
      break;
    case "finisher":
      m.duck(0.29);
      m.skipUntil.set("contact", m.ctx.currentTime + 0.064);
      if (e.size >= 4) {
        const meteor = e.size >= 5;
        m.play("drop", 0.54, meteor ? 0.72 : 0.93, p);
        m.play("shear", 0.39, 0.85, -p, 0.018, false, p);
        m.play("crack", 0.33, 0.74, p, 0.027);
        if (meteor) {
          m.play("gong", 0.155, 1.15, -p, 0.079);
          for (const [i, note] of [7, 12, 14, 19].entries())
            m.play("harp", 0.168, pitch(note), p, 0.036 + i * 0.052);
        }
        break;
      }
      if (e.size >= 3) {
        const from = p || 0.48;
        m.play("shear", 0.49, 1.2, -from, 0, false, from);
        m.play("shear", 0.35, 0.74, from, 0.057, false, -from);
        m.play("parry", 0.189, 0.53, p, 0.05);
        m.play("harp", 0.15, pitch(7), -from, 0.095);
        m.play("shards", 0.26, 0.79, -from, 0.13);
        break;
      }
      m.play("cut", 0.45, 0.81, p);
      m.play("drop", 0.375, 0.91, p, 0.011);
      m.play("parry", 0.157, 0.76, p, 0.047);
      m.play("shards", 0.211, 0.9, -p, 0.086);
      break;
    case "mark":
      if (m.allow("mark", 0.028)) {
        const rate = pitch([0, 0, 2, 5, 7, 10, 12][e.size] ?? 0);
        m.play("click", 0.108, rate, p);
        if (e.angle) m.play("chime", 0.064, rate, p, 0.017);
      }
      break;
    case "kill":
    case "impact":
    case "armor": {
      if (!m.allow("contact", 0.047)) return;
      const heavy = e.size > 1.55;
      if (e.kind === "armor") {
        m.play("block", 0.39, v, p);
        m.play("clash", 0.126, 0.8 * v, p, 0.011);
        return;
      }
      if (m.ctx.currentTime - m.lastCut > 0.66) m.hits = 0;
      m.lastCut = m.ctx.currentTime;
      const rise = pitch(Math.min(m.hits++, 4) * 0.82);
      const kill = e.kind === "kill";
      m.play(kill ? "cut" : "hit", heavy ? 0.46 : 0.377, heavy ? 0.75 : v * rise, p);
      if (kill) m.play("shards", 0.124, 0.94 * rise, p, 0.037);
      if (heavy) m.play("drum", 0.285, 0.94, p, 0.01);
      break;
    }
    case "pulse":
      m.duck(0.25);
      m.play("drop", 0.42, 0.78);
      m.play("crack", 0.33, 0.9, p);
      m.play("dash", 0.23, 0.57, -0.46, 0.027, false, 0.54);
      break;
    case "dodge":
      m.play("dash", 0.245, v, p);
      break;
    case "reverse":
      m.duck(0.18);
      m.play("clash", 0.31, 0.74, p);
      m.play("slash", 0.25, 0.68, p, 0.024, false, -p);
      for (const [i, n] of [0, 5, 7, 12].entries())
        m.play("harp", 0.122, pitch(n + 7), -p, 0.022 + i * 0.041);
      break;
    case "spark":
      m.play("chime", 0.21, 1.48, p);
      m.play("click", 0.139, 1.31, p);
      break;
    case "roar":
      m.duck(0.35);
      m.play("roar", 0.374, v, p);
      m.play("drum", 0.271, 0.68, p);
      break;
    case "charge":
      m.play("rising", 0.197, 1, p);
      break;
    case "thunder":
      if (m.allow("thunder", 0.137)) {
        m.play("crack", 0.36, 0.86 * v, p);
        m.play("drop", 0.331, 0.79, p, 0.037);
      }
      break;
    case "shatter":
      if (m.allow("shatter", 0.22)) {
        m.duck(0.31);
        m.play("crack", 0.381, 0.76, p);
        m.play("drop", 0.327, 0.77, p, 0.037);
        m.play("shards", 0.265, 0.6, p, 0.013);
        m.play("gong", 0.145, 0.69, 0, 0.123);
      }
      break;
    case "rift":
      m.play("rising", 0.16, 0.83, p);
      m.play("chime", 0.11, 0.69, p);
      break;
    case "breach":
      if (m.allow("breach", 0.12)) {
        m.play("block", 0.234, 0.6, p);
        m.play("warning", 0.216, 0.85, p);
      }
      break;
    case "saved":
      m.play("chime", 0.15, 1.5, p);
      m.play("chime", 0.146, 2, p, 0.11);
      break;
    case "echo":
      if (m.allow("echo", 0.106)) m.play("echo", 0.146, v, p);
      break;
    case "fire":
      if (m.allow("fire", 0.08)) m.play("slash", e.size > 1 ? 0.23 : 0.121, 0.7 * v, p);
      break;
    case "hurt":
      m.duck(0.21);
      m.play("hit", 0.39, 0.71, p);
      m.play("drum", 0.32, 0.83, 0, 0.093);
      break;
    case "spawn":
      if (m.allow("spawn", 0.32)) m.play("draw", 0.115, 0.63, p);
      break;
  }
}
export function gong(won: boolean, lost = false) {
  const m = mix;
  if (!m) return;
  m.play("gong", 0.29, lost ? 0.72 : 1);
  m.play("drum", 0.276, won ? 1.09 : 0.8);
  if (lost) {
    m.play("drop", 0.31, 0.7, 0, 0.09);
    m.play("harp", 0.193, 0.75, 0, 0.36);
  } else if (won) {
    for (const [i, n] of [0, 7, 12, 14, 19].entries())
      m.play("harp", 0.245, pitch(n), i % 2 ? -0.21 : 0.21, 0.066 + i * 0.107);
    m.play("chime", 0.163, 1.5, 0, 0.54);
  } else m.play("draw", 0.172, 0.75, 0.21, 0.12);
}

// D-based pentatonic fragments. The long rests leave the timing calls a
// clear register. The live score strips back to skin and air during focus.
const themes = [
  [0, 7, 12, 10, 5, 2, 7, 0],
  [12, 7, 2, 5, 7, 14, 12, 7],
  [1, 5, 7, 12, 13, 7, 5, 1],
  [0, 1, 5, 7, 8, 7, 5, 1],
  [7, 12, 14, 17, 12, 7, 5, 0],
  [12, 10, 5, 2, 0, 5, 7, 12],
];
export function music(slow: boolean, boss: boolean, stage: number, phase: boolean) {
  const m = mix;
  if (!m) return;
  const now = m.ctx.currentTime;
  if (now + 0.076 < m.next) return;
  const region = stage === -1 ? 5 : stage % 5;
  m.air.frequency.setTargetAtTime(slow ? 860 : 9200, now, 0.047);
  const tempo = slow ? 74 : boss ? (phase ? 139 : 119) : 94 + 3 * region;
  const beat = 15 / tempo;
  if (m.next < now - 0.16) m.next = now;
  while (m.next < now + 0.076) {
    const t = Math.max(0, m.next - now);
    const k = m.step++ % 64,
      bar = Math.floor(k / 16),
      s = k % 16;
    const phrase = themes[region];
    const hit = s === 0 || s === 10 || (boss && s === 6);
    if (!k || k === 20 || k === 43) m.play("wind", 0.044, 0.9, k === 20 ? -0.35 : 0.35, t, true);
    if (hit) {
      m.play("drum", slow ? 0.119 : s === 0 ? 0.204 : 0.152, s === 0 ? 0.94 : 1.09, 0, t, true);
      if (!s) m.play("harp", 0.144, pitch([0, -5, -7, -5][bar] - 12), 0.18, t, true);
    }
    if (!slow) {
      if (s === 4 || s === 12 || (phase && s === 14))
        m.play("stick", 0.114, vary(), -0.17, t, true);
      if (boss && (s === 7 || s === 15)) m.play("click", 0.08, 0.72, 0.22, t, true);
      if (s === 2 || s === 8) {
        const n = phrase[bar * 2 + Number(s === 8)];
        m.play("harp", 0.177, pitch(n), s === 8 ? 0.26 : -0.26, t, true);
        if (s === 8 && bar % 2 === 1)
          m.play("harp", 0.092, pitch(n + 7), -0.19, t + beat * 0.49, true);
      }
      if (!s && region === 5)
        m.play("chime", 0.079, pitch(phrase[bar] - 7), -0.14, t + 0.09, true);
    }
    m.next += beat;
  }
}
