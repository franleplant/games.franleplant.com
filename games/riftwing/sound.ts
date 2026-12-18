import { gameAudio, gameOutput, releaseGameAudio } from "../../src/audio-session.ts";
import { beamLane, dive, driveLength, type Sortie } from "./campaign.ts";
import { F } from "./sim.ts";

// The engine and effects share a noise loop. Reuse it across refits and pauses.
function air(ctx: AudioContext) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  return buffer;
}

function cockpit(ctx: AudioContext, air: AudioBuffer) {
  const mix = ctx.createDynamicsCompressor();
  mix.threshold.value = -10;
  mix.knee.value = 8;
  mix.ratio.value = 5;
  mix.connect(gameOutput(ctx));
  const jet = ctx.createOscillator();
  const intake = ctx.createBiquadFilter();
  const wind = ctx.createBufferSource();
  const turbine = ctx.createBiquadFilter();
  const throttle = ctx.createGain();
  jet.type = "sawtooth";
  jet.frequency.value = 51;
  intake.frequency.value = 243;
  wind.buffer = air;
  wind.loop = true;
  turbine.type = "bandpass";
  turbine.frequency.value = 630;
  turbine.Q.value = 0.48;
  jet.connect(intake).connect(throttle);
  wind.connect(turbine).connect(throttle);
  throttle.gain.value = 0;
  throttle.gain.setTargetAtTime(0.075, ctx.currentTime, 0.14);
  throttle.connect(mix);
  jet.start();
  wind.start();

  // Short voices stop themselves. Disconnecting the shared bus on mute or
  // pause also silences any delayed notes in an arpeggio.
  function voice(
    source: AudioScheduledSourceNode,
    output: AudioNode,
    pitch: AudioParam,
    start: number,
    end: number,
    duration: number,
    level: number,
    pan: number,
    delay: number,
  ) {
    const now = ctx.currentTime + delay;
    const amp = ctx.createGain();
    pitch.setValueAtTime(start, now);
    pitch.exponentialRampToValueAtTime(end, now + duration * (end > start ? 0.54 : 0.8));
    amp.gain.setValueAtTime(0, now);
    amp.gain.linearRampToValueAtTime(level, now + 0.007);
    const decay = Math.max(0.01, duration * (start === end ? 0.24 : 0.12));
    amp.gain.linearRampToValueAtTime(level * 0.56, now + decay);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    output.connect(amp);
    if (pan) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = pan;
      amp.connect(panner).connect(mix);
    } else amp.connect(mix);
    source.start(now);
    source.stop(now + duration);
  }

  function note(
    start: number,
    end: number,
    duration: number,
    level: number,
    pan = 0,
    delay = 0,
    type: OscillatorType = "triangle",
  ) {
    const osc = ctx.createOscillator();
    osc.type = type;
    voice(osc, osc, osc.frequency, start, end, duration, level, pan, delay);
  }
  function hiss(start: number, end: number, duration: number, level: number, pan = 0, delay = 0) {
    const source = ctx.createBufferSource();
    source.buffer = air;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 0.72;
    source.connect(filter);
    voice(source, filter, filter.frequency, start, end, duration, level, pan, delay);
  }
  function chord(notes: number[], volume: number, spacing: number) {
    notes.forEach((hz, i) => note(hz, hz, 0.56, volume, i % 2 ? 0.31 : -0.31, i * spacing, "sine"));
  }

  // One sixteenth per eight ticks, seven in Elite. The same D-minor
  // progression gains a syncopated bass, then a high line during Overdrive.
  function score(age: number, s: Sortie) {
    const length = s.elite ? 7 : 8;
    if (age % length) return;
    const step = age / length;
    const beat = step % 16;
    const boss = s.phase === "boss";
    const root = [73.42, 58.27, 87.31, 65.41][Math.floor(step / 32) % 4];
    if (beat === 0 || beat === 8 || (boss && (beat === 6 || beat === 14)))
      note(172, 42, 0.29, 0.18, 0, 0, "sine");
    if (beat === 4 || beat === 12) {
      hiss(3450, 730, 0.23, 0.098);
      note(174, 121, 0.12, 0.055);
    }
    if (beat % 4 === 2 || (boss && beat % 8 === 7))
      hiss(8700, 5100, 0.062, 0.038, beat < 8 ? 0.37 : -0.37);
    if (beat % 4 === 0 || (boss && (beat === 3 || beat === 10 || beat === 15))) {
      const bass = root * (beat === 12 ? 1.5 : beat % 4 ? 2 : 1);
      note(bass, bass, 0.53, 0.126);
    }
    if (beat === 0 || beat === 10 || (s.overdrive && beat % 2 === 0)) {
      const hz = root * [4, 6, 8, 6, 4, 3, 4, 6][beat / 2];
      note(hz, hz, 0.68, s.overdrive ? 0.071 : 0.045, -0.34);
      note(hz * 1.005, hz, 0.6, 0.025, 0.34, 0.19, "sine");
    }
  }

  let counter = false;
  function update(f: Int32Array, s: Sortie) {
    const t = f[F.tick];
    if (f[F.transition] > 0) {
      if (f[F.transition] === 112) {
        note(148, 27, 1.7, 0.43);
        hiss(3400, 82, 1.78, 0.55);
        hiss(1450, 110, 0.95, 0.32, 0.53, 0.24);
        chord([147, 220, 294, 440, 587], 0.13, 0.14);
      }
      return;
    }
    score(f[F.age] - 1, s);
    if (t % 4 === 0) {
      const speed = Math.hypot(f[F.vx], f[F.vy]) / 44;
      const boost = s.overdrive ? 1 : 0;
      jet.frequency.setTargetAtTime(49 + speed * 23 + boost * 26, ctx.currentTime, 0.12);
      intake.frequency.setTargetAtTime(210 + speed * 168, ctx.currentTime, 0.14);
      turbine.frequency.setTargetAtTime(610 + speed * 1160 + boost * 870, ctx.currentTime, 0.1);
      throttle.gain.setTargetAtTime(0.071 + 0.03 * speed + 0.025 * boost, ctx.currentTime, 0.18);
    }
    if (s.ready) chord([587, 880], 0.072, 0.06);
    if (s.roll === 28) {
      hiss(2450, 260, 0.46, 0.32, s.direction * -0.68);
      hiss(1200, 3600, 0.31, 0.19, s.direction * 0.68, 0.14);
      note(340, 65, 0.41, 0.15);
    }
    if (s.blast === 36) {
      note(310, 36, 0.68, 0.29);
      hiss(2500, 190, 0.83, 0.37, s.burst.x / 1400);
    }
    if (s.overdrive === driveLength) {
      chord([294, 440, 587, 880, 1175], 0.15, 0.071);
      hiss(310, 3800, 0.88, 0.23);
    } else if (s.display === 54 && s.chain > 0 && !s.blast && f[F.pulse] !== 72) {
      const hz = [294, 330, 349, 440, 523, 587][s.chain];
      chord([hz, hz * 1.5], 0.12, 0.061);
    }
    const beam = beamLane(s, f);
    if (beam?.ticks === 74) note(190, 620, 0.95, 0.13);
    if (beam?.ticks === 0) {
      hiss(7200, 320, 0.46, 0.29);
      note(620, 55, 0.42, 0.25);
    }
    const warning = dive(f);
    if (warning?.ticks === 46 || warning?.ticks === 28)
      note(460, warning.ticks === 46 ? 530 : 845, 0.15, 0.095, warning.x / 1500);
    if (s.counter && !counter && !f[F.cooldown]) chord([880, 1175], 0.078, 0.045);
    counter = s.counter;
    const latest = F.shots + ((s.shots + 31) % 32) * 6;
    if (f[latest + 2] === 3540) {
      note(186, 74, 0.31, 0.14);
      hiss(1800, 430, 0.34, 0.19, f[latest] / 1500);
    }
    if (t % 8 === 0 && f[F.locked]) {
      const side = t % 16 ? 0.35 : -0.35;
      note(s.overdrive ? 1250 : 925, 137, 0.14, 0.086, side);
      hiss(4900, 710, 0.086, 0.075, -side);
    }
    if (f[F.pulse] === 72) {
      note(142, 36, 0.58, 0.35);
      note(135, 1530, 0.84, 0.19);
      hiss(4400, 230, 0.72, 0.35);
    }
    if (f[F.shield] === 90 || f[F.shield] === 120) {
      note(243, 24, 0.57, 0.37);
      hiss(3850, 290, 0.39, 0.34);
    }
  }

  note(85, 355, 0.61, 0.12);
  return {
    update,
    stop() {
      jet.stop();
      wind.stop();
      mix.disconnect();
    },
  };
}

export class Sound {
  muted = false;
  private noise?: AudioBuffer;
  private bus?: ReturnType<typeof cockpit>;
  stop() {
    this.bus?.stop();
    this.bus = undefined;
    releaseGameAudio();
  }
  start() {
    if (this.muted || this.bus) return;
    const ctx = gameAudio();
    if (ctx) this.bus = cockpit(ctx, (this.noise ??= air(ctx)));
  }
  update(f: Int32Array, s: Sortie) {
    this.bus?.update(f, s);
  }
}
